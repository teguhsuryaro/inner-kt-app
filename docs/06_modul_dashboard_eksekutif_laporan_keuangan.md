# 06 - Modul Dashboard Eksekutif & Laporan Keuangan (Inner KT)

> **Catatan untuk AI Agent:** Ini adalah tahap akhir pengembangan **Inner KT**. Bangun Dashboard Utama (Bagian 11 Spesifikasi) dan seluruh 5 Laporan Keuangan (Bagian 9 Spesifikasi) beserta fitur filter periode/cabang dan ekspor CSV/cetak laporan.

---

## 1. Tujuan Tahap Ini
1. Mengganti halaman utama (`/`) menjadi **Dashboard Utama Inner KT** yang kaya informasi, responsif, dan real-time.
2. Membangun halaman **Laporan Keuangan (`/laporan`)** dengan 5 tab laporan komprehensif sesuai spesifikasi.

---

## 2. Spesifikasi Detail Dashboard Utama (`/`)

Dashboard wajib mendukung filter global **Cabang** (Semua Cabang / Cabang Tertentu) dan filter **Periode Tanggal** (Bulan Ini, 3 Bulan Terakhir, Tahun Ini, Custom Range):

### A. Bagian 1: Ringkasan Keuangan (KPI Cards)
- **Total Pendapatan** (Penyewaan selesai + DP hangus)
- **Total Pengeluaran** (Bensin + Parkir + Operasional lain)
- **Total Dana Gaji (45%)**
- **Total Dividen Pemilik (50%)**
- **Total Kas Bisnis (5%)**
- Grafik perbandingan Pendapatan vs Pengeluaran & Alokasi Hasil (menggunakan Recharts).

### B. Bagian 2: Ringkasan Operasional
- Kartu statistik jumlah:
  - Total Pemesanan
  - Pemesanan Menunggu DP
  - Pemesanan Sudah DP (Stok Terkunci)
  - Pemesanan Gagal (Kalah DP)
  - Penyewaan Sedang Berlangsung
  - Penyewaan Selesai
- Daftar **"Pemesanan Aktif & Butuh Perhatian"** (menampilkan pemesanan yang sedang berlangsung hari ini dan pemesanan `menunggu_dp` yang berisiko kalah stok).

### C. Bagian 3: Ringkasan Aset & Modal
- **Total Nilai Aset** (berdasarkan stok fisik $\times$ nilai aset per unit)
- **Total Stok Barang** (tersedia vs terkunci vs disewa)
- **Komposisi Kepemilikan & Progress Pengembalian Modal (ROI)** masing-masing pemilik dalam bentuk visualisasi kartu/grafik.

---

## 3. Spesifikasi Detail 5 Laporan Keuangan (`/laporan`)

Sediakan filter Cabang dan Rentang Tanggal di bagian atas halaman, serta tombol **"Ekspor CSV"** dan **"Cetak / Save PDF"** (`window.print()` dengan styling `@media print` yang rapi):

1. **Tab 1: Laporan Pendapatan**
   - Total pendapatan keseluruhan, per cabang, dan per produk.
   - Tabel riwayat transaksi penyewaan dengan rincian durasi, harga normal/khusus, dan status pembayaran.
2. **Tab 2: Laporan Pengeluaran**
   - Total pengeluaran keseluruhan dan per kategori (`bensin`, `parkir`, `operasional_lain`).
   - Tabel rincian pengeluaran bensin lengkap dengan nama **karyawan penerima bensin** serta breakdown **alokasi proporsional per produk**.
3. **Tab 3: Laporan Pembagian Hasil**
   - Rekap total pool gaji & rincian gaji diterima tiap karyawan.
   - Rekap total dividen & rincian dividen diterima tiap pemilik per produk.
   - Rekap dana masuk ke kas bisnis (5%).
   - **Log Audit Perubahan Dividen:** tabel khusus yang menampilkan transaksi yang pernah diubah komposisi dividennya beserta persentase awal, persentase final, dan alasan perubahannya.
4. **Tab 4: Laporan Modal & Aset**
   - Total modal bisnis, rincian modal per pemilik, riwayat penambahan modal, nilai aset saat ini, jumlah stok per cabang, persentase kepemilikan per produk, dan sisa target pengembalian modal tiap pemilik.
5. **Tab 5: Laporan DP & Pembatalan**
   - Total DP diterima, DP per customer, dan DP per transaksi.
   - Sorotan khusus **Total DP Hangus Akibat Pembatalan Customer** (tetap masuk pembukuan pendapatan).
   - Riwayat pemesanan berstatus `gagal` beserta alasan kegagalan stoknya.

---

## 4. Penyelesaian & Checklist Akhir Proyek
Setelah seluruh kode selesai dan `npm run build` lolos tanpa peringatan atau *error*:
1. Berikan ringkasan lengkap kepada pengguna mengenai seluruh fitur **Inner KT** yang telah berhasil dibangun.
2. Berikan panduan singkat cara menjalankan aplikasi secara lokal (`npm run dev`) dan cara mendaftarkan akun admin cabang maupun karyawan baru.