# 07 - Revisi Tracking Bensin, Halaman Detail Pembagian Hasil, & Editor Nominal Fleksibel (Inner KT)

> **Status:** Draf Spesifikasi (Siap Dieksekusi Setelah Persetujuan Owner)  
> **Lingkup:** Pelacakan pencairan bensin sebagai hak karyawan, penyederhanaan daftar per-transaksi di `/pembagian-hasil` dengan halaman detail `/pembagian-hasil/[id]`, serta editor komposisi gaji & dividen per transaksi berbasis **Nominal Rupiah (Rp)** dengan penyesuaian persentase otomatis.

---

## 1. Latar Belakang & Masalah yang Diselesaikan

1. **Tracking Pembayaran Bensin ke Karyawan:**
   - Saat ini pengeluaran kategori `bensin` sudah memotong pendapatan kotor transaksi sebelum dibagi 45% / 50% / 5%, **namun** belum tercatat sebagai item yang harus ditandai dibayarkan (`Tandai Dibayar`) kepada karyawan penerima bensin, dan belum masuk ke akumulasi **Rekap Total Hak per Orang / Akun**.
   - Contoh kasus: jika *Teguh Surya Romadon* menerima/menalangi bensin `Rp 12.000` pada suatu transaksi, maka di Pembagian Hasil harus tampil baris **`Bensin — Teguh Surya Romadon: Rp 12.000`** dengan status **Belum Dibayar / Tandai Dibayar**, serta ikut terjumlahkan ke total hak transfer Teguh.
2. **Tampilan Daftar Per-Transaksi di `/pembagian-hasil` Terlalu Ramai:**
   - Bagian atas `/pembagian-hasil` (4 KPI + 3 tabel rekap global: *Rekap Gaji*, *Rekap Dividen*, dan *Rekap Total Hak per Orang / Akun*) **tetap dipertahankan**.
   - Bagian bawah (per transaksi) diubah menjadi **1 daftar/tabel ringkas** berisi ringkasan per transaksi + tombol **`Detail`** yang membuka halaman baru **`/pembagian-hasil/[id]`** agar tetap rapi saat transaksi sudah banyak.
3. **Pengaturan Komposisi Gaji & Dividen Per Transaksi Langsung Menggunakan Nominal Rupiah (`Rp`):**
   - Sebelumnya: hanya **Dividen** yang bisa diubah per transaksi (itu pun inputnya berupa `%`, bukan nominal uang), sedangkan **Gaji** per transaksi tidak bisa disesuaikan dari persentase master.
   - Kebutuhan baru: untuk **Gaji (45%)** maupun **Dividen (50%)** per transaksi, admin/owner harus bisa **langsung mengetik nominal uang (`Rp`)** yang diterima masing-masing orang, dan **persentase (`%`) otomatis menyesuaikan** (`Nominal / Total Pool × 100%`).
   - Penerima boleh bernilai `Rp 0` (`0%`)—tidak wajib semua orang mendapat bagian di transaksi tersebut—selama **total nominal yang dibagikan tepat 100% dari Pool** (boleh 1 orang, 2 orang, atau semua).

---

## 2. Perubahan Skema Database (Migrasi `008`)

File migrasi baru: `supabase/migrations/008_bensin_tracking_dan_fleksibel_gaji.sql`

1. **Tracking status pembayaran pada `public.pengeluaran` (untuk reimburse/bensin karyawan):**
   - `sudah_dibayar BOOLEAN NOT NULL DEFAULT false`
   - `tanggal_bayar TIMESTAMPTZ`
   - *(Catatan: Pengeluaran kategori `bensin` yang tertaut ke `pemesanan_id` tampil di detail pembagian hasil transaksi tersebut dan ikut menentukan `status_pembayaran` pada `pembagian_hasil`.)*
2. **Audit penyesuaian komposisi gaji per transaksi pada `public.pembagian_gaji_detail`:**
   - `persentase_awal NUMERIC(5, 2)` (backfill dari `persentase` untuk data lama)
   - `alasan_perubahan TEXT`
   - Kolom `persentase` tetap menjadi persentase final yang dipakai.
3. **Dukungan tanggal transaksi masa lampau (Backdate) pada `public.pembagian_hasil`:**
   - `tanggal_transaksi DATE NOT NULL DEFAULT CURRENT_DATE` (backfill dari `created_at::date` untuk data lama) sebagai tanggal acuan resmi laporan & filter periode pembagian hasil.

---

## 3. Spesifikasi Fungsional & UI

### A. Tracking & Pembayaran Bensin
1. **Detail Transaksi (`/pembagian-hasil/[id]`):**
   - Menampilkan bagian **Biaya Pengurang & Penggantian Bensin**:
     - Setiap baris `pengeluaran` dengan `pemesanan_id = transaksi.id` dan `kategori = 'bensin'` tampil dengan format:
       - Label: **`Bensin — <Nama Karyawan>`** *(beserta jabatan/cabang & keterangan)*
       - Nominal: **`Rp 12.000`**
       - Aksi: tombol **`Tandai Dibayar`** (ubah `sudah_dibayar = true`, `tanggal_bayar = now()`) atau badge **`Dibayar`**.
     - Pengeluaran non-bensin (misal `parkir` tanpa penerima karyawan) tetap tampil sebagai pengurang biaya informasi tanpa tombol pembayaran ke karyawan.
2. **Status Pembayaran Transaksi (`pembagian_hasil.status_pembayaran`):**
   - Perhitungan status (`belum_dibayar` / `sebagian_dibayar` / `lunas`) memperhitungkan seluruh item: **`pembagian_gaji_detail` + `pembagian_dividen_detail` + `pengeluaran` kategori `bensin` yang tertaut transaksi**.
3. **Rekap Total Hak per Orang / Akun (`/pembagian-hasil`, `/`, `/laporan`):**
   - Helper `summarizeDistribusiPembagian` di `src/lib/finance-utils.ts` diperluas menerima item `bensin` tertaut per `profile_id` karyawan penerima:
     - Menambahkan field `bensinTotal`, `bensinDibayar`, `bensinSisa`.
     - Menambahkan tag peran **`Bensin`** di kolom **Peran** jika orang tersebut memiliki klaim bensin.
     - `Total Hak = Gaji + Bensin + Dividen`, dan `Harus Dibagikan` mencakup sisa gaji + sisa bensin + sisa dividen.

---

### B. Daftar Ringkas `/pembagian-hasil` & Halaman Baru `/pembagian-hasil/[id]`
1. **Halaman `/pembagian-hasil`:**
   - **Bagian Atas (Tetap):** 4 Kartu KPI + 3 Tabel Rekap (*Rekap Gaji per Posisi*, *Rekap Dividen per Pemilik*, *Rekap Total Hak per Orang / Akun*).
   - **Bagian Bawah (Diubah):** Kartu **Daftar Pembagian Hasil per Transaksi** berbentuk **tabel ringkas**:
     - Kolom:
       1. `Kode Transaksi & Tanggal`
       2. `Customer & Cabang`
       3. `Dasar Pembagian` (jika ada potongan biaya: info kecil `Kotor − Biaya`)
       4. `Ringkasan Pool` (`Gaji 45%`, `Dividen 50%`, `Kas 5%`, + `Bensin` bila ada)
       5. `Status Pembayaran` (`Belum Dibayar` / `Sebagian Dibayar` / `Lunas`)
       6. `Aksi`: tombol **`Detail`** → navigasi ke `/pembagian-hasil/[id]`.
2. **Halaman `/pembagian-hasil/[id]`:**
   - Breadcrumb / tombol **Kembali ke Pembagian Hasil**.
   - Header kode transaksi, customer, cabang, tanggal, dan status pembayaran.
   - 4 Kartu Pool (`Dasar Pembagian`, `Pool Gaji 45%`, `Dividen Pemilik 50%`, `Kas Bisnis 5%`) + info `Bensin / Biaya Pengurang` bila ada.
   - **Tabel Distribusi Gaji Karyawan (45%) & Bensin:**
     - Menampilkan daftar karyawan penerima gaji (termasuk yang bernilai `Rp 0` / `0%` agar transparan) + baris `Bensin — <Nama Karyawan>`.
     - Tombol **`Ubah Komposisi Gaji`** (tersedia selama belum ada item gaji yang ditandai dibayar).
     - Tombol **`Tandai Dibayar`** per baris gaji dan per baris bensin.
   - **Tabel Distribusi Dividen Pemilik (50%):**
     - Menampilkan pemilik per produk + tombol **`Ubah Komposisi Dividen`** (tersedia selama belum ada item dividen yang ditandai dibayar) + tombol **`Tandai Dibayar`**.

---

### C. Editor Komposisi Gaji & Dividen Berbasis Nominal Rupiah (`Rp`)
Berlaku seragam untuk **Modal Ubah Komposisi Gaji** dan **Modal Ubah Komposisi Dividen** pada `/pembagian-hasil/[id]`:

1. **Input Utama Berupa Nominal Rupiah (`Rp`):**
   - Setiap baris penerima menampilkan `<Input type="number" inputMode="numeric" ...>` berisi nominal uang (`Rp`) yang dapat langsung diketik (boleh `0`).
   - Di samping/bawah input nominal, **persentase (`%`) terhitung dan tampil otomatis secara real-time**:
     $$\text{Persentase}_i = \begin{cases} 0\%, & \text{jika Total Pool} = 0 \\ \frac{\text{Nominal}_i}{\text{Total Pool}} \times 100\%, & \text{jika Total Pool} > 0 \end{cases}$$
2. **Validasi 100% Pool:**
   - **Untuk Gaji:**
     - Target pool = `alokasi_gaji_45` (misal `Rp 55.800`).
     - Menampilkan indikator sisa/selisih secara live dengan pesan jelas, misalnya **`Rp 1.240 belum dialokasikan`** (atau `Kelebihan alokasi Rp 1.240`).
     - Tombol simpan aktif hanya jika **selisih = `Rp 0`** (`totalInputGaji === alokasi_gaji_45`) dan **`alasan_perubahan` terisi**.
   - **Untuk Dividen (dikelompokkan per Produk):**
     - Target pool per produk = `produkPool` (50% dari porsi pendapatan bersih produk tersebut).
     - Setiap produk wajib memiliki `totalInputProduk === produkPool` (selisih `Rp 0`) dan **`alasan_perubahan` terisi**.
   - **Pembulatan:**
     - Persentase yang disimpan ke database dihitung dengan presisi `2` desimal (`Number(((nominal / pool) * 100).toFixed(2))`), sedangkan `nominal` yang disimpan adalah nilai rupiah persis yang diinput user sehingga total rupiah tetap 100% akurat tanpa selisih pembulatan 1 rupiah!
   - **Bantuan Cepat di Modal:**
     - Tombol kecil **"Reset ke Default Master"** (mengembalikan nominal sesuai persentase master data) atau tombol **"Isi Sisa"** di baris tertentu agar admin mudah menggenapkan sisa rupiah jika membagi manual.
3. **Penguncian Independen:**
   - **Komposisi Gaji** terkunci hanya jika sudah ada item gaji yang `sudah_dibayar = true`.
   - **Komposisi Dividen** terkunci hanya jika sudah ada item dividen yang `sudah_dibayar = true`.
   - Jejak audit (`persentase_awal -> persentase`, `alasan_perubahan`) tersimpan dan tampil di halaman detail maupun di **Laporan → Log Audit**.

---

### D. Download Nota & Laporan Keuangan per Transaksi (PDF & JPG)

Setiap dokumen punya **2 tombol download langsung**: **`Download PDF`** dan **`Download JPG`** dengan layout dokumen khusus berlatar putih bersih (`#ffffff`), logo Kanal Tiga, tipografi rapi, dan resolusi tinggi (`pixelRatio: 2` / `quality: 0.95`).

1. **Nota / Kwitansi Customer (per Pemesanan / Transaksi):**
   - **Lokasi tombol:** di halaman **Pemesanan**, **Pembayaran**, dan **Transaksi** (untuk pemesanan yang tidak `gagal` / dapat dibuka lewat modal pratinjau Nota dengan 2 tombol: **`Download PDF`** & **`Download JPG`**).
   - **Isi Nota:**
     - Header: Logo Kanal Tiga, nama cabang, alamat/telepon cabang, judul **NOTA PENYEWAAN**, kode pemesanan, tanggal cetak, dan badge status pembayaran (**LUNAS** / **SUDAH DP** / **BELUM LUNAS** / **SPONSOR**).
     - Identitas Penyewa & Event: Nama Pemesan/PIC, Posisi, Instansi, Kontak, Nama Event, Lokasi Event, Periode & Durasi Sewa, Jaminan.
     - Tabel Item Barang: Nama Produk, Jumlah Unit, Harga Satuan/Hari (beserta keterangan Harga Khusus bila $\ge 2$ hari), Durasi, Subtotal.
     - Ringkasan Tagihan: Subtotal, Diskon (Sponsor/Lainnya bila ada, plus keterangan/catatan), **Total Biaya**, riwayat pembayaran (DP/Cicilan/Pelunasan + metode & tanggal), **Total Terbayar**, dan **Sisa Tagihan**.
2. **Laporan Keuangan per Transaksi (Internal):**
   - **Lokasi tombol:** di halaman detail **`/pembagian-hasil/[id]`** (2 tombol langsung: **`Download PDF`** & **`Download JPG`**, bisa melalui modal pratinjau atau render komponen dokumen tersembunyi).
   - **Isi Laporan:**
     - Header: Logo Kanal Tiga, **LAPORAN KEUANGAN TRANSAKSI**, kode transaksi, cabang, customer/event, tanggal selesai, dan status pelunasan bagi hasil.
     - Ringkasan Perhitungan: Pendapatan Kotor, Rincian Biaya Pengurang (Bensin + Parkir/Operasional), **Dasar Pembagian Bersih**, serta pemecahan **Gaji (45%)**, **Dividen (50%)**, dan **Kas Bisnis (5%)**.
     - Tabel Distribusi Gaji Karyawan & Reimburse Bensin (nama, jabatan/item, %, nominal, status dibayar).
     - Tabel Distribusi Dividen Pemilik per Produk (pemilik, produk, %, nominal, status dibayar, beserta catatan audit bila ada penyesuaian komposisi).
     - Tabel Rekap Total Hak Transfer per Orang/Akun untuk transaksi tersebut (`Gaji + Bensin + Dividen`).
3. **Implementasi Teknis:**
   - Menggunakan library `html-to-image` (`toJpeg` untuk unduh `.jpg` langsung dan rasterisasi beresolusi tinggi) + `jspdf` (untuk unduh file `.pdf` langsung dengan ukuran proporsional A4, sehingga tidak bergantung pada dialog print browser dan aman terhadap warna Tailwind v4 `oklch`).

---

### E. Dukungan Transaksi Masa Lampau (Backdate) Mulai dari Prospek

Agar riwayat transaksi bulan/tahun sebelumnya bisa diinput dari awal (termasuk lewat **Prospek**) dan masuk ke periode laporan yang benar:

1. **Prospek → Pemesanan (`/prospek` & `/pemesanan`):**
   - `estimasi_tanggal_sewa` pada Prospek bebas diisi tanggal masa lampau; saat klik **Buat Pemesanan**, jika terisi, otomatis dijadikan nilai awal `tanggal_mulai` (pukul `09:00`) dan `tanggal_selesai` (+1 hari) di form Pemesanan (tetap bisa diubah).
2. **Pembayaran (`/pembayaran`):**
   - Menambahkan input **`Tanggal Bayar`** (default hari ini, dapat diubah ke tanggal masa lampau) yang disimpan ke `pembayaran.tanggal_bayar` dan menjadi `pemesanan.waktu_dp` saat pembayaran pertama mengunci stok.
3. **Selesaikan Transaksi (`/transaksi` & `generatePembagianHasil`):**
   - Pada modal **Konfirmasi Penyelesaian Penyewaan**, menambahkan input **`Tanggal Selesai / Pencatatan`** (default: tanggal selesai sewa transaksi bila sudah lewat, atau hari ini).
   - Tanggal ini otomatis dipakai sebagai:
     - `pengeluaran.tanggal` (bensin/parkir yang diinput saat selesai),
     - `mutasi_kas.tanggal` (kas masuk 5%), dan
     - `pembagian_hasil.tanggal_transaksi`.
4. **Filter Periode Dashboard & Laporan (`/` & `/laporan`):**
   - Filter periode (`Bulan Ini`, `3 Bulan Terakhir`, `Tahun Ini`, `Custom`) diubah agar:
     - `pemesanan` difilter berdasarkan **`tanggal_mulai`** (bukan `created_at` saat mengetik),
     - `pembagian_hasil` difilter berdasarkan **`tanggal_transaksi`** (bukan `created_at`),
     - `pembayaran` berdasarkan `tanggal_bayar`, dan `pengeluaran` / `mutasi_kas` berdasarkan `tanggal`.

---

## 4. Urutan Eksekusi Implementasi (Nanti Saat Disetujui)

1. Instal library `html-to-image` dan `jspdf`.
2. Buat & jalankan migrasi SQL `008_bensin_tracking_dan_fleksibel_gaji.sql` (termasuk kolom `tanggal_transaksi` di `pembagian_hasil`).
3. Perbarui `src/types/database.ts` dan `src/lib/finance-utils.ts` (`summarizeDistribusiPembagian` mendukung `bensin`, `generatePembagianHasil` mendukung `tanggalTransaksi`, + helper status pembayaran).
4. Buat komponen dokumen & utilitas ekspor PDF/JPG (`src/lib/document-export.ts`, `NotaDocument`, `LaporanTransaksiDocument`).
5. Perbarui `src/app/(dashboard)/pembagian-hasil/page.tsx` menjadi tampilan ringkas (KPI + 3 rekap + tabel ringkas dengan tombol `Detail`).
6. Buat halaman baru `src/app/(dashboard)/pembagian-hasil/[id]/page.tsx` dengan:
   - Tracking & pembayaran `Gaji`, `Bensin`, dan `Dividen`.
   - Modal editor **Komposisi Gaji (Nominal Rp -> % otomatis)**.
   - Modal editor **Komposisi Dividen (Nominal Rp -> % otomatis)**.
   - Tombol **`Download PDF`** dan **`Download JPG`** Laporan Keuangan per Transaksi.
7. Tambahkan tombol/modal **Nota (`Download PDF` & `Download JPG`)** di halaman **Pemesanan**, **Pembayaran**, dan **Transaksi**.
8. Perbarui **Pemesanan**, **Pembayaran**, **Transaksi**, **Dashboard**, dan **Laporan** untuk input & filter tanggal masa lampau (backdate) + tracking bensin per akun, serta hapus dropdown *"Tautkan ke Transaksi (Opsional)"* di halaman **Pengeluaran** agar pencatatan pengeluaran operasional tetap sederhana.
9. Verifikasi `npm run lint`, `npx tsc --noEmit`, dan build terisolasi.
