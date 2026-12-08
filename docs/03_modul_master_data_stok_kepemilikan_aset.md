# 03 - Modul Master Data, Stok & Kepemilikan Aset (Inner KT)

> **Catatan untuk AI Agent:** Pastikan skema database dari tahap `02` sudah dijalankan pengguna. Bangun modul pengelolaan data inti bisnis secara lengkap (CRUD + validasi aturan bisnis).

---

## 1. Tujuan Tahap Ini
Membangun antarmuka dan logika server/client untuk mengelola fondasi operasional & kepemilikan:
1. **Cabang (`/cabang`)**
2. **Pemilik & Modal (`/pemilik`)**
3. **Karyawan Cabang (`/karyawan`)**
4. **Produk & Harga Khusus (`/produk`)**
5. **Manajemen Stok per Cabang (`/stok`)**
6. **Komposisi Kepemilikan Aset (`/kepemilikan-aset`)**

---

## 2. Spesifikasi Detail Per Halaman & Aturan Bisnis

### A. Modul Cabang (`/cabang`)
- Daftar cabang dengan status aktif/nonaktif, kode cabang, nama cabang, alamat, dan kontak.
- Form tambah/edit cabang (hanya dapat diubah oleh `owner`).

### B. Modul Pemilik & Modal (`/pemilik`)
- Menampilkan kartu ringkasan: **Total Modal Bisnis** (`SUM(total_modal_disetor)` seluruh pemilik), **Total Modal Sudah Kembali**, dan **Sisa Target Pengembalian Modal**.
- Tabel daftar pemilik beserta:
  - Total modal disetor
  - Total dividen/modal yang sudah kembali
  - Persentase progress pengembalian modal (*progress bar*)
- Fitur **Tambah Setoran Modal** (`riwayat_modal`):
  - Input: Pemilik, Cabang (opsional), Nominal, Tanggal, Keterangan.
  - Otomatis menambah `total_modal_disetor` pada tabel `pemilik` tanpa mengubah persentase kepemilikan produk (Aturan 16).

### C. Modul Karyawan (`/karyawan`)
- Filter berdasarkan cabang aktif.
- Tabel karyawan per cabang: Nama, Jabatan, No HP, Status Aktif, dan **Persentase Pool Gaji (%)**.
- **Validasi Aturan Bisnis 10 (Wajib):**
  - Tampilkan indikator total persentase gaji karyawan aktif pada cabang terpilih.
  - Berikan peringatan keras (*warning banner*) jika total `persentase_gaji` karyawan aktif di cabang tersebut **tidak sama dengan 100%**.
  - Sediakan mode **"Atur Komposisi Gaji Cabang"** dalam satu modal/tabel sehingga admin/owner bisa mengatur persentase seluruh karyawan cabang secara bersamaan dan menyimpan hanya jika totalnya tepat `100%` (karyawan boleh `0%`).

### D. Modul Produk (`/produk`)
- CRUD Produk: Kode Produk, Nama Produk, Kategori (misal: HT, Sound System, Lighting, Multimedia, dll.), **Harga Normal (1 Hari)**, **Harga Khusus ($\ge 2$ Hari)**, Nilai Aset per Unit, dan Deskripsi.
- Pastikan tampilan tabel membedakan dengan jelas harga 1 hari dan harga khusus $\ge 2$ hari (Aturan 6).

### E. Modul Stok per Cabang (`/stok`)
- Filter cabang & pencarian produk.
- Menampilkan status stok riil per produk per cabang:
  - **Total Stok Fisik**
  - **Stok Rusak / Maintenance**
  - **Stok Terkunci DP (Hari Ini / Mendatang)**
  - **Stok Sedang Disewa**
  - **Stok Tersedia Siap Sewa**
- Fitur **Penyesuaian / Tambah Stok Cabang**: menambah jumlah unit barang atau mencatat barang rusak/diperbaiki per cabang.
- Tegaskan catatan pada UI bahwa menambah unit stok tidak mengubah persentase kepemilikan aset (Aturan 16).

### F. Modul Kepemilikan Aset (`/kepemilikan-aset`)
- Pilih Produk dari dropdown.
- Tampilkan form alokasi kepemilikan aset untuk seluruh pemilik terdaftar.
- **Validasi Aturan Bisnis 11 (Wajib):**
  - Total persentase kepemilikan seluruh pemilik pada produk tersebut **wajib tepat 100%** sebelum tombol "Simpan Komposisi Kepemilikan" aktif.
  - Tampilkan grafik batang horizontal (*stacked bar*) komposisi kepemilikan produk tersebut.

---

## 3. Verifikasi Akhir Tahap 03
- Pastikan semua form memiliki validasi Zod dan notifikasi *toast* (berhasil/gagal).
- Pastikan `npm run build` berjalan sukses tanpa *error* tipe data.