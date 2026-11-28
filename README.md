# CatatUang — Aplikasi Pencatatan Keuangan Harian

Aplikasi web (PWA) untuk mencatat pemasukan, pengeluaran, dan transfer harian. Setiap catatan **otomatis masuk ke Google Sheet** milikmu. Bisa di-deploy gratis ke **GitHub Pages** dan dipasang di layar utama HP seperti aplikasi biasa.

## Isi folder

```
catatuang/
├── docs/                   ← folder yang dipublikasikan GitHub Pages
│   ├── index.html          ← seluruh aplikasi (HTML + CSS + JS, tanpa library luar)
│   ├── manifest.webmanifest, sw.js, icon.svg, icon-192.png, icon-512.png
│   └── .nojekyll           ← supaya GitHub Pages menyajikan file apa adanya
├── apps-script/Code.gs     ← backend Google Sheet (ditempel ke Apps Script, BUKAN dari repo)
├── .gitignore
└── README.md
```

## Fitur (diadaptasi dari aplikasi populer)

| Fitur | Terinspirasi dari |
|---|---|
| **Catat cepat 2 ketukan**: ketuk kategori di Beranda → isi nominal → Simpan | Monefy |
| Tombol **+** besar di tengah, default langsung ke Pengeluaran | Pola umum aplikasi keuangan |
| **Keypad kalkulator** bawaan (bisa `12000+8000`), tombol `000`, dukungan keyboard | Monefy, Money Manager |
| Donat pengeluaran per kategori di Beranda & Statistik | Monefy, Spendee |
| Banyak **akun** (Tunai, Bank, E-Wallet) + saldo awal + **transfer** antar-akun | Money Manager, Wallet |
| Riwayat dikelompokkan **per hari** dengan total harian, mode **Kalender** | Money Manager |
| **Anggaran** bulanan per kategori, peringatan saat ≥ 80% | Money Lover, Wallet |
| Statistik: per kategori, tren harian, perbandingan 6 bulan | Money Manager, Spendee |
| Pencarian, filter, “Catat lagi” (salin transaksi), saran catatan otomatis | — |
| **Offline-first**: tetap bisa mencatat tanpa internet, terkirim otomatis saat online | Monefy |
| Mode gelap, bisa di-install (PWA), ekspor CSV, cadangan/pulihkan JSON | — |
| **Multi-perangkat**: data, kategori, akun, dan anggaran tersinkron lewat Sheet | Money Lover |

---

## Langkah 1 — Siapkan Google Sheet (± 5 menit)

1. Buka <https://sheets.new> untuk membuat spreadsheet baru, beri nama (mis. *Keuangan Saya*).
2. Menu **Ekstensi → Apps Script**.
3. Hapus semua isi `Code.gs`, lalu **tempel seluruh isi** file `apps-script/Code.gs`.
4. Di baris atas, ganti `GANTI_DENGAN_TOKEN_RAHASIA` dengan kata sandi acak, contoh `kU8xP2-rendy-2026`. **Simpan** (ikon disket).
5. Di toolbar, pilih fungsi **`setup`** → klik **Jalankan** → **Tinjau izin** → pilih akun Google → *Lanjutan* → *Buka (tidak aman)* → **Izinkan**.
   *(Peringatan ini normal karena skripnya buatan sendiri.)*
   Sheet **Transaksi** dan **Ringkasan** akan dibuat otomatis.
6. Klik **Terapkan → Deployment baru** → ikon ⚙️ → **Aplikasi web**:
   - **Jalankan sebagai:** Saya
   - **Siapa yang memiliki akses:** **Siapa saja**
7. Klik **Terapkan** → salin **URL aplikasi web** (berakhiran `/exec`).

> Jika nanti mengubah `Code.gs`: **Terapkan → Kelola deployment → ✏️ → Versi: Versi baru → Terapkan**. URL tetap sama.

## Langkah 2 — Deploy ke GitHub Pages

> GitHub Pages gratis untuk repo **Public** (repo Private butuh GitHub Pro/Team). Kode aplikasinya aman dipublikasikan: token rahasia **tidak** disimpan di repo, hanya di Apps Script dan di browser kamu.

**A. Lewat browser (tanpa Git)**
1. Login ke <https://github.com> → **New repository** → nama mis. `sakuku` → **Public** → *Create repository*.
2. Klik **uploading an existing file** → seret **isi** folder `catatuang/` (folder `docs`, `apps-script`, `README.md`, `.gitignore`) → **Commit changes**.
   *Pastikan file `docs/.nojekyll` ikut terunggah; jika tersembunyi di komputer, lewati saja — aplikasi tetap jalan.*
3. Buka **Settings → Pages**. Di *Build and deployment*:
   - **Source:** Deploy from a branch
   - **Branch:** `main` · folder **`/docs`** → **Save**
4. Tunggu ±1–2 menit, refresh halaman Pages → muncul alamat
   `https://gintoki-lawliet.github.io/sakuku/`

**B. Lewat Git (terminal)**
```bash
cd sakuku
git init -b main
git add .
git commit -m "CatatUang: aplikasi pencatatan keuangan"
git remote add origin https://github.com/gintoki-lawliet/sakuku.git
git push -u origin main
```
Lalu lakukan langkah **3** di atas (Settings → Pages → `main` + `/docs`).

**Memperbarui aplikasi:** cukup ubah file di folder `docs` lalu commit/push (atau edit langsung di GitHub). Situs diperbarui otomatis dalam 1–2 menit. Proses build bisa dipantau di tab **Actions**.

## Langkah 3 — Hubungkan aplikasi

1. Buka situs GitHub Pages kamu (`https://gintoki-lawliet.github.io/sakuku/`) → ketuk ikon pengaturan (kanan atas).
2. Tempel **URL /exec** dan **token** → **Simpan & tes koneksi**.
3. Muncul “✓ Terhubung ke …”. Mulai sekarang setiap transaksi otomatis masuk ke Sheet. Indikator di kanan atas: **Tersinkron** (hijau), **n menunggu** (kuning), **Gagal** (merah).

**Pasang di HP:** buka situs di Chrome (Android) → menu ⋮ → *Tambahkan ke layar utama*. Di iPhone: Safari → Bagikan → *Tambah ke Layar Utama*.

**Perangkat kedua:** buka situs yang sama, isi URL & token yang sama → semua data, kategori, dan anggaran otomatis ditarik.

---

## Struktur Google Sheet

**Sheet `Transaksi`** (1 baris = 1 transaksi):

| ID | Tanggal | Bulan | Jenis | Kategori | Akun | Akun Tujuan | Nominal | Catatan | Dibuat | Diperbarui |
|---|---|---|---|---|---|---|---|---|---|---|

- Boleh menambah baris **langsung di Sheet** (isi minimal Tanggal, Jenis, Kategori, Akun, Nominal; kosongkan ID). ID diberikan otomatis dan barisnya muncul di aplikasi saat sinkron berikutnya.
- Mengubah/menghapus baris di Sheet juga ikut terbawa ke aplikasi (yang lebih baru menang, berdasarkan kolom *Diperbarui*).
- Jangan ubah kolom ID.

**Sheet `Ringkasan`:** total pemasukan/pengeluaran, rincian per kategori, dan rekap per bulan. Ganti sel **B3** (format `YYYY-MM`) untuk melihat bulan lain.

**Sheet `_Config`** (tersembunyi): kategori, akun, dan anggaran untuk sinkron antarperangkat.

Menu tambahan **CatatUang** muncul di Sheet: *Siapkan / perbaiki sheet* dan *Urutkan transaksi per tanggal*.

## Keamanan & privasi

- Data hanya tersimpan di **browser kamu** dan **Google Sheet milikmu** — tidak ada server pihak ketiga.
- Web App “Siapa saja” berarti siapa pun yang tahu URL bisa memanggilnya, tapi **tanpa token yang benar permintaan ditolak**. Gunakan token panjang & jangan dibagikan.
- File cadangan JSON tidak menyertakan token.

## Mengatasi masalah

| Gejala | Solusi |
|---|---|
| “Token salah” | Token di aplikasi harus sama persis dengan `TOKEN` di Code.gs. Setelah mengubah Code.gs, buat **versi baru** deployment. |
| “TOKEN di Code.gs belum diganti” | Ganti nilai TOKEN, simpan, buat versi deployment baru. |
| “Respons bukan JSON” | URL harus berakhiran `/exec` (bukan `/dev`), dan akses harus **Siapa saja** (bukan “Siapa saja dengan Akun Google”). |
| Status “n menunggu” terus | Cek koneksi, lalu Pengaturan → **Sinkron sekarang**. Data aman di perangkat sampai berhasil terkirim. |
| Tanggal bergeser 1 hari | Atur zona waktu: Apps Script → ⚙️ Setelan proyek, dan Sheet → File → Setelan → Zona waktu (mis. GMT+08:00 Makassar). |
| Halaman GitHub Pages 404 | Pastikan Source = *Deploy from a branch*, branch `main`, folder `/docs`, dan `docs/index.html` ada. Tunggu 1–2 menit lalu refresh. |
| Tampilan belum berubah setelah update | Tutup lalu buka lagi aplikasinya (atau tarik untuk refresh); cache GitHub Pages ±10 menit. |
| Kategori baru tidak muncul di HP lain | Buka aplikasi di HP itu (sinkron saat dibuka), atau Pengaturan → **Ambil dari Sheet**. |
