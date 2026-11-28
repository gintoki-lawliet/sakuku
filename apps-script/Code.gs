/**
 * CatatUang — backend Google Sheet (Google Apps Script)
 * ------------------------------------------------------
 * Cara pakai singkat:
 *  1. Buka Google Sheet → Ekstensi → Apps Script → tempel seluruh file ini.
 *  2. Ganti nilai TOKEN di bawah dengan kata sandi acak milikmu.
 *  3. Pilih fungsi "setup" → Jalankan → izinkan akses.
 *  4. Terapkan → Deployment baru → Aplikasi web
 *       - Jalankan sebagai : Saya
 *       - Akses            : Siapa saja
 *  5. Salin URL /exec → tempel di aplikasi (Pengaturan) bersama TOKEN.
 *
 * Setiap kali file ini diubah: Terapkan → Kelola deployment → ✏️ → Versi: Baru → Terapkan
 * (URL tetap sama).
 */

// ⚠️ GANTI dengan token rahasia milikmu (huruf/angka acak, min. 12 karakter).
const TOKEN = 'GANTI_DENGAN_TOKEN_RAHASIA';

const SHEET_TX = 'Transaksi';
const SHEET_SUM = 'Ringkasan';
const SHEET_CFG = '_Config';
const HEADERS = ['ID', 'Tanggal', 'Bulan', 'Jenis', 'Kategori', 'Akun', 'Akun Tujuan', 'Nominal', 'Catatan', 'Dibuat', 'Diperbarui'];
const COL = { id: 1, date: 2, month: 3, type: 4, cat: 5, acc: 6, to: 7, amount: 8, note: 9, created: 10, updated: 11 };
const TYPE_ID = { expense: 'Pengeluaran', income: 'Pemasukan', transfer: 'Transfer' };
const TYPE_EN = { 'Pengeluaran': 'expense', 'Pemasukan': 'income', 'Transfer': 'transfer' };

/* ===================== Endpoint Web App ===================== */

function doGet(e) {
  return respond_(function () {
    const p = (e && e.parameter) || {};
    auth_(p.token);
    if (p.action === 'ping') {
      return { ok: true, name: ss_().getName(), rows: Math.max(0, txSheet_().getLastRow() - 1) };
    }
    if (p.action === 'list') {
      return { ok: true, rows: listTx_(), config: getConfig_() };
    }
    throw new Error('Aksi tidak dikenal: ' + p.action);
  });
}

function doPost(e) {
  return respond_(function () {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    auth_(body.token);
    if (body.action !== 'sync') throw new Error('Aksi tidak dikenal: ' + body.action);
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      const result = applySync_(body.upsert || [], body.delete || []);
      if (body.config) setConfig_(body.config);
      return Object.assign({ ok: true }, result);
    } finally {
      lock.releaseLock();
    }
  });
}

/* ===================== Inti ===================== */

function applySync_(upserts, deletes) {
  const sh = txSheet_();
  const width = HEADERS.length;
  let updated = 0, added = 0, deleted = 0;

  // Hilangkan duplikat ID dalam satu kiriman (ambil yang terakhir)
  const uniq = new Map();
  upserts.forEach(function (t) { if (t && t.id) uniq.set(String(t.id), t); });

  // Peta ID → nomor baris
  const index = new Map();
  const last = sh.getLastRow();
  if (last > 1) {
    sh.getRange(2, COL.id, last - 1, 1).getValues().forEach(function (r, i) {
      if (r[0] !== '') index.set(String(r[0]), i + 2);
    });
  }

  const toAppend = [];
  uniq.forEach(function (t, id) {
    const row = toRow_(t);
    const r = index.get(id);
    if (r) {
      const rng = sh.getRange(r, 1, 1, width);
      formatRange_(rng);
      rng.setValues([row]);
      updated++;
    } else {
      toAppend.push(row);
      added++;
    }
  });

  if (toAppend.length) {
    const start = sh.getLastRow() + 1;
    if (sh.getMaxRows() < start + toAppend.length - 1) sh.insertRowsAfter(sh.getMaxRows(), toAppend.length + 50);
    const rng = sh.getRange(start, 1, toAppend.length, width);
    formatRange_(rng);
    rng.setValues(toAppend);
  }

  if (deletes.length) {
    const del = new Set(deletes.map(String));
    const l2 = sh.getLastRow();
    if (l2 > 1) {
      const ids = sh.getRange(2, COL.id, l2 - 1, 1).getValues();
      for (let i = ids.length - 1; i >= 0; i--) {
        if (del.has(String(ids[i][0]))) { sh.deleteRow(i + 2); deleted++; }
      }
    }
  }
  return { added: added, updated: updated, deleted: deleted };
}

function listTx_() {
  const sh = txSheet_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const rng = sh.getRange(2, 1, n, HEADERS.length);
  const v = rng.getValues();
  const dv = rng.getDisplayValues();
  const tz = ss_().getSpreadsheetTimeZone();
  const out = [];
  const fixes = []; // baris yang diketik manual di Sheet (tanpa ID) → beri ID otomatis

  for (let i = 0; i < v.length; i++) {
    const r = v[i];
    const hasData = r[COL.date - 1] !== '' && r[COL.amount - 1] !== '';
    if (r[0] === '' && !hasData) continue;
    const date = r[COL.date - 1] instanceof Date
      ? Utilities.formatDate(r[COL.date - 1], tz, 'yyyy-MM-dd')
      : normalizeDate_(dv[i][COL.date - 1]);
    if (!date) continue;
    let type = TYPE_EN[String(r[COL.type - 1]).trim()] || String(r[COL.type - 1]).trim().toLowerCase();
    if (['expense', 'income', 'transfer'].indexOf(type) < 0) type = 'expense';
    const t = {
      id: String(r[0]),
      date: date,
      type: type,
      category: String(r[COL.cat - 1] || (type === 'transfer' ? 'Transfer' : 'Lainnya')),
      account: String(r[COL.acc - 1] || 'Tunai'),
      toAccount: String(r[COL.to - 1] || ''),
      amount: typeof r[COL.amount - 1] === 'number' ? Math.abs(r[COL.amount - 1]) : (Number(String(r[COL.amount - 1]).replace(/\D/g, '')) || 0),
      note: String(r[COL.note - 1] || ''),
      createdAt: String(dv[i][COL.created - 1] || ''),
      updatedAt: String(dv[i][COL.updated - 1] || ''),
    };
    if (!t.id) {
      const now = new Date().toISOString();
      t.id = 'sh' + Utilities.getUuid().replace(/-/g, '').slice(0, 14);
      t.createdAt = t.createdAt || now;
      t.updatedAt = now;
      fixes.push({ row: i + 2, t: t });
    }
    out.push(t);
  }

  if (fixes.length) {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      fixes.forEach(function (f) {
        const rng = sh.getRange(f.row, 1, 1, HEADERS.length);
        formatRange_(rng);
        rng.setValues([toRow_(f.t)]);
      });
    } finally { lock.releaseLock(); }
  }
  return out;
}

function toRow_(t) {
  return [
    String(t.id),
    toDate_(t.date),
    String(t.date || '').slice(0, 7),
    TYPE_ID[t.type] || t.type,
    t.category || '',
    t.account || '',
    t.toAccount || '',
    Number(t.amount) || 0,
    t.note || '',
    t.createdAt || '',
    t.updatedAt || new Date().toISOString(),
  ];
}

function toDate_(s) {
  const p = String(s || '').split('-').map(Number);
  if (p.length !== 3 || !p[0]) return '';
  return new Date(p[0], p[1] - 1, p[2], 12, 0, 0); // jam 12 siang: aman dari selisih zona waktu
}

function normalizeDate_(s) {
  // Terima "yyyy-mm-dd" atau "dd/mm/yyyy" (pemisah - / .)
  var parts = String(s || '').trim().split(' ')[0].split(new RegExp('[-/.]'));
  if (parts.length !== 3) return '';
  var a = parts.map(Number);
  if (isNaN(a[0]) || isNaN(a[1]) || isNaN(a[2])) return '';
  var y, m, d;
  if (parts[0].length === 4) { y = a[0]; m = a[1]; d = a[2]; }
  else if (parts[2].length === 4) { d = a[0]; m = a[1]; y = a[2]; }
  else return '';
  return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2);
}

function formatRange_(rng) {
  const sh = rng.getSheet(), r = rng.getRow(), n = rng.getNumRows();
  sh.getRange(r, COL.date, n, 1).setNumberFormat('yyyy-mm-dd');
  sh.getRange(r, COL.month, n, 1).setNumberFormat('@');
  sh.getRange(r, COL.amount, n, 1).setNumberFormat('#,##0');
  sh.getRange(r, COL.created, n, 2).setNumberFormat('@');
  sh.getRange(r, COL.id, n, 1).setNumberFormat('@');
}

/* ===================== Konfigurasi (kategori, akun, anggaran) ===================== */

function getConfig_() {
  const sh = ss_().getSheetByName(SHEET_CFG);
  if (!sh) return null;
  const raw = sh.getRange('A1').getValue();
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function setConfig_(cfg) {
  let sh = ss_().getSheetByName(SHEET_CFG);
  if (!sh) {
    sh = ss_().insertSheet(SHEET_CFG);
    sh.getRange('A2').setValue('Jangan diubah manual — konfigurasi aplikasi CatatUang (kategori, akun, anggaran).');
    sh.hideSheet();
  }
  sh.getRange('A1').setNumberFormat('@').setValue(JSON.stringify(cfg));
}

/* ===================== Sheet & ringkasan ===================== */

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function txSheet_() {
  let sh = ss_().getSheetByName(SHEET_TX);
  if (!sh) {
    sh = ss_().insertSheet(SHEET_TX, 0);
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
      .setFontWeight('bold').setBackground('#4f46e5').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.setColumnWidths(1, HEADERS.length, 120);
    sh.setColumnWidth(COL.note, 240);
    formatRange_(sh.getRange(2, 1, sh.getMaxRows() - 1, HEADERS.length));
    sh.getRange(2, COL.type, sh.getMaxRows() - 1, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(['Pengeluaran', 'Pemasukan', 'Transfer'], true).setAllowInvalid(false).build());
  }
  return sh;
}

function setupSummary_() {
  let sh = ss_().getSheetByName(SHEET_SUM);
  if (!sh) sh = ss_().insertSheet(SHEET_SUM, 1);
  sh.clear();
  const month = Utilities.formatDate(new Date(), ss_().getSpreadsheetTimeZone(), 'yyyy-MM');
  sh.getRange('A1').setValue('📊 Ringkasan CatatUang').setFontSize(16).setFontWeight('bold');
  sh.getRange('A3').setValue('Bulan (YYYY-MM):').setFontWeight('bold');
  sh.getRange('B3').setNumberFormat('@').setValue(month).setBackground('#eef2ff').setFontWeight('bold');
  sh.getRange('C3').setValue('← ganti untuk melihat bulan lain').setFontColor('#6b7392');

  sh.getRange('A5').setValue('Pemasukan bulan ini').setFontWeight('bold');
  sh.getRange('B5').setFormula('=SUMIFS(Transaksi!H:H,Transaksi!C:C,B3,Transaksi!D:D,"Pemasukan")');
  sh.getRange('A6').setValue('Pengeluaran bulan ini').setFontWeight('bold');
  sh.getRange('B6').setFormula('=SUMIFS(Transaksi!H:H,Transaksi!C:C,B3,Transaksi!D:D,"Pengeluaran")');
  sh.getRange('A7').setValue('Selisih').setFontWeight('bold');
  sh.getRange('B7').setFormula('=B5-B6');
  sh.getRange('B5:B7').setNumberFormat('#,##0');

  sh.getRange('A9').setValue('Pengeluaran per kategori (bulan di B3)').setFontWeight('bold');
  sh.getRange('A10').setFormula('=IFERROR(QUERY(Transaksi!A2:K,"select E, sum(H) where D = \'Pengeluaran\' and C = \'"&B3&"\' group by E order by sum(H) desc label E \'Kategori\', sum(H) \'Total\'",0),"Belum ada data")');
  sh.getRange('D9').setValue('Pemasukan per kategori (bulan di B3)').setFontWeight('bold');
  sh.getRange('D10').setFormula('=IFERROR(QUERY(Transaksi!A2:K,"select E, sum(H) where D = \'Pemasukan\' and C = \'"&B3&"\' group by E order by sum(H) desc label E \'Kategori\', sum(H) \'Total\'",0),"Belum ada data")');
  sh.getRange('G9').setValue('Rekap per bulan').setFontWeight('bold');
  sh.getRange('G10').setFormula('=IFERROR(QUERY(Transaksi!A2:K,"select C, sum(H) where C is not null and D <> \'Transfer\' group by C pivot D order by C desc label C \'Bulan\'",0),"Belum ada data")');

  sh.getRange('B10:B200').setNumberFormat('#,##0');
  sh.getRange('E10:E200').setNumberFormat('#,##0');
  sh.getRange('H10:I200').setNumberFormat('#,##0');
  sh.setColumnWidth(1, 210); sh.setColumnWidth(4, 190); sh.setColumnWidth(7, 110);
}

/* ===================== Menu & setup ===================== */

/** Jalankan sekali dari editor untuk membuat sheet & memberi izin akses. */
function setup() {
  txSheet_();
  setupSummary_();
  if (TOKEN === 'GANTI_DENGAN_TOKEN_RAHASIA') {
    Logger.log('⚠️ Jangan lupa ganti TOKEN di baris atas Code.gs, lalu simpan.');
  }
  Logger.log('Siap! Sekarang: Terapkan → Deployment baru → Aplikasi web.');
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('CatatUang')
    .addItem('Siapkan / perbaiki sheet', 'setup')
    .addItem('Urutkan transaksi per tanggal (terbaru di atas)', 'sortByDate')
    .addToUi();
}

function sortByDate() {
  const sh = txSheet_(), n = sh.getLastRow() - 1;
  if (n > 1) sh.getRange(2, 1, n, HEADERS.length).sort([{ column: COL.date, ascending: false }, { column: COL.created, ascending: false }]);
}

/* ===================== Util ===================== */

function auth_(token) {
  if (!TOKEN || TOKEN === 'GANTI_DENGAN_TOKEN_RAHASIA') throw new Error('TOKEN di Code.gs belum diganti');
  if (String(token || '') !== TOKEN) throw new Error('Token salah');
}

function respond_(fn) {
  let out;
  try { out = fn(); } catch (err) { out = { ok: false, error: String((err && err.message) || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
