# 05 - Modul Transaksi, Pengeluaran & Pembagian Hasil (Inner KT)

> **Catatan untuk AI Agent:** Tahap ini mengimplementasikan jantung keuangan **Inner KT**: siklus penyewaan hingga selesai, pengeluaran operasional (termasuk aturan khusus bensin), pembagian hasil **45% Gaji / 50% Dividen / 5% Kas**, serta fleksibilitas ubah dividen sebelum pembayaran.

---

## 1. Tujuan Tahap Ini
Membangun modul pencatatan realisasi transaksi dan kalkulasi keuangan otomatis:
1. **Realisasi Transaksi Penyewaan (`/transaksi`)**
2. **Pengeluaran Operasional & Alokasi Bensin (`/pengeluaran`)**
3. **Engine Pembagian Hasil: Gaji, Dividen & Kas (`/pembagian-hasil`)**
4. **Pemantauan Kas Bisnis (`/kas`)**

---

## 2. Spesifikasi Detail & Aturan Bisnis

### A. Modul Realisasi Transaksi (`/transaksi`)
- Menampilkan pemesanan yang siap dijalankan (`sudah_dp`), sedang berjalan (`berlangsung`), dan selesai (`selesai`).
- **Transisi Status Operasional:**
  1. `sudah_dp` $\rightarrow$ Klik **"Mulai Penyewaan (Serah Terima Barang)"** $\rightarrow$ status menjadi `berlangsung`.
  2. `berlangsung` $\rightarrow$ Klik **"Selesaikan Penyewaan"** $\rightarrow$ memunculkan dialog konfirmasi pengembalian barang & status pelunasan.
- **Pemicu Pembagian Hasil (Aturan 15):**
  - Pembagian hasil **HANYA** dapat diproses setelah status pemesanan menjadi `selesai` (bukan saat baru DP).
  - Saat penyewaan diselesaikan, sistem menyiapkan/membuat draf `pembagian_hasil` untuk transaksi tersebut.

### B. Modul Pengeluaran Operasional (`/pengeluaran`)
- Form tambah pengeluaran per cabang dengan kategori:
  - `bensin` (Bensin / Transportasi)
  - `parkir`
  - `operasional_lain`
- **Aturan Khusus Pengeluaran Bensin (Aturan 13 & 14):**
  - Jika kategori yang dipilih adalah `bensin`:
    1. **Wajib memilih Penerima Bensin** dari dropdown daftar **karyawan aktif pada cabang tersebut** (`is_active = true`).
    2. **Alokasi Proporsional per Produk:**
       - Sistem mengambil data pendapatan masing-masing produk pada periode/transaksi terkait (atau admin dapat memilih periode pendapatan acuan / transaksi terkait).
       - Sistem menghitung proporsi persentase tiap produk: $\text{Proporsi}_i = \frac{\text{Pendapatan Produk}_i}{\text{Total Pendapatan}} \times 100\%$.
       - Biaya bensin dialokasikan secara proporsional ke masing-masing produk dan disimpan ke tabel `alokasi_bensin_produk` untuk transparansi laporan.
- Untuk kategori `parkir` dan `operasional_lain`, dicatat terpisah tanpa pembebanan proporsional bensin.

### C. Modul Pembagian Hasil (`/pembagian-hasil`)
Menampilkan daftar transaksi yang sudah `selesai` beserta rincian alokasi:
- **Komposisi Baku (Aturan 9):**
  - **45%** $\rightarrow$ Pool Gaji Karyawan
  - **50%** $\rightarrow$ Dividen Pemilik
  - **5%** $\rightarrow$ Kas Bisnis
- **Rincian Perhitungan Otomatis:**
  1. **Gaji Karyawan (45% — Aturan 10):**
     - Mengambil `persentase_gaji` karyawan aktif pada cabang transaksi tersebut (total wajib 100%).
     - $\text{Gaji Karyawan}_i = \text{Alokasi Gaji 45\%} \times \frac{\text{Persentase}_i}{100}$.
  2. **Dividen Pemilik (50% — Aturan 11):**
     - Dihitung **per item produk** yang disewakan dalam transaksi tersebut berdasarkan tabel `kepemilikan_aset` produk bersangkutan (bukan rata-rata global).
     - $\text{Dividen Pemilik}_j = \sum_{\text{produk } k} \left( (\text{Subtotal Produk}_k \times 50\%) \times \frac{\text{Persentase Kepemilikan}_{j,k}}{100} \right)$.
  3. **Kas Bisnis (5%):**
     - Otomatis dicatat sebagai mutasi masuk (`jenis = 'masuk'`) pada tabel `mutasi_kas` cabang terkait.
- **Fitur Ubah Pembagian Dividen Khusus Transaksi Ini (Aturan 12):**
  - Menyediakan tombol **"Ubah Komposisi Dividen"** pada transaksi yang status pembayarannya masih `belum_dibayar` (belum ada satu pun karyawan atau pemilik yang ditandai sudah dibayar).
  - Admin/Owner dapat menyesuaikan persentase pembagian dividen khusus untuk transaksi ini (total tetap wajib 100%) dan **WAJIB mengisi kolom `alasan_perubahan`**.
  - **Kunci Permanen:** Begitu ada satu saja pembayaran kepada karyawan atau pemilik yang ditandai **"Sudah Dibayar"** (`sudah_dibayar = true`), tombol ubah komposisi dividen **dikunci/dihilangkan secara permanen** dan riwayat perubahannya ditampilkan sebagai jejak audit.
- **Pencatatan Pembayaran Gaji & Dividen:**
  - Tombol **"Tandai Dibayar"** per penerima (karyawan/pemilik) yang mencatat `tanggal_bayar` dan memperbarui `total_modal_kembali` pada profil pemilik terkait.

### D. Modul Kas Bisnis (`/kas`)
- Menampilkan saldo kas bisnis per cabang dan gabungan seluruh cabang (akumulasi alokasi 5% dikurangi pengeluaran kas jika ada).
- Tabel riwayat `mutasi_kas` lengkap dengan referensi ke transaksi penyewaan sumber dana kas tersebut.

---

## 3. Verifikasi Akhir Tahap 05
- Simulasikan transaksi Rp1.000.000 $\rightarrow$ pastikan terpecah tepat Rp450.000 (Gaji), Rp500.000 (Dividen sesuai kepemilikan produk), dan Rp50.000 (Kas).
- Uji penguncian edit dividen setelah salah satu penerima ditandai sudah dibayar.
- Pastikan `npm run build` sukses tanpa *error*.