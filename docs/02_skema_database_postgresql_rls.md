# 02 - Skema Database PostgreSQL & RLS (Inner KT)

> **Catatan untuk AI Agent:** Pada tahap ini, Anda harus merancang skema database lengkap untuk **Inner KT**, menyimpan file migrasinya di folder `supabase/migrations/001_initial_schema.sql` (sebagai dokumentasi kode), dan **WAJIB menampilkan seluruh isi skrip SQL tersebut langsung di dalam respons chat** agar pengguna dapat langsung melakukan *copy-paste* dan menjalankannya di **Supabase SQL Editor**.

---

## 1. Spesifikasi Entitas & Relasi Database

Skema database harus mendukung seluruh 16 aturan bisnis Kanal Tiga:

1. **`cabang`** (Multi-cabang):
   - `id` (UUID, PK), `kode_cabang` (TEXT, UNIQUE), `nama_cabang` (TEXT), `alamat` (TEXT), `no_telepon` (TEXT), `is_active` (BOOLEAN), `created_at` (TIMESTAMPTZ).
2. **`profiles`** (Pengguna Sistem terhubung ke `auth.users`):
   - `id` (UUID, PK references `auth.users`), `nama_lengkap` (TEXT), `email` (TEXT), `role` (`owner` | `admin_cabang` | `karyawan`), `cabang_id` (UUID, nullable untuk owner), `is_active` (BOOLEAN), `created_at` (TIMESTAMPTZ).
3. **`pemilik`** (Pemilik Aset & Modal):
   - `id` (UUID, PK), `profile_id` (UUID, nullable), `nama_pemilik` (TEXT), `kontak` (TEXT), `total_modal_disetor` (NUMERIC(15,2) default 0), `total_modal_kembali` (NUMERIC(15,2) default 0), `created_at` (TIMESTAMPTZ).
4. **`riwayat_modal`** (Pencatatan Penambahan Modal & Target ROI):
   - `id` (UUID, PK), `pemilik_id` (UUID FK -> `pemilik`), `cabang_id` (UUID FK -> `cabang`, nullable), `nominal` (NUMERIC(15,2)), `tanggal` (DATE), `keterangan` (TEXT), `created_at` (TIMESTAMPTZ).
5. **`karyawan`** (Karyawan per Cabang & Persentase Pool Gaji):
   - `id` (UUID, PK), `profile_id` (UUID, nullable), `cabang_id` (UUID FK -> `cabang`), `nama_karyawan` (TEXT), `jabatan` (TEXT), `no_hp` (TEXT), `persentase_gaji` (NUMERIC(5,2) default 0), `is_active` (BOOLEAN default true), `created_at` (TIMESTAMPTZ).
   - *Catatan Aturan 10:* Total `persentase_gaji` seluruh karyawan aktif dalam satu cabang harus valid 100% dari *salary pool* (45%).
6. **`produk`** (Multi-produk & Harga Khusus $\ge 2$ Hari):
   - `id` (UUID, PK), `kode_produk` (TEXT, UNIQUE), `nama_produk` (TEXT), `kategori` (TEXT), `harga_normal_per_hari` (NUMERIC(15,2)), `harga_khusus_per_hari` (NUMERIC(15,2)), `nilai_aset_per_unit` (NUMERIC(15,2)), `deskripsi` (TEXT), `is_active` (BOOLEAN default true), `created_at` (TIMESTAMPTZ).
7. **`stok_cabang`** (Stok Terisolasi per Cabang):
   - `id` (UUID, PK), `cabang_id` (UUID FK -> `cabang`), `produk_id` (UUID FK -> `produk`), `total_stok` (INT default 0), `stok_rusak_maintenance` (INT default 0), `updated_at` (TIMESTAMPTZ).
   - `UNIQUE(cabang_id, produk_id)`.
8. **`kepemilikan_aset`** (Persentase Kepemilikan Pemilik per Produk):
   - `id` (UUID, PK), `produk_id` (UUID FK -> `produk`), `pemilik_id` (UUID FK -> `pemilik`), `persentase` (NUMERIC(5,2)), `updated_at` (TIMESTAMPTZ).
   - `UNIQUE(produk_id, pemilik_id)`.
   - *Catatan Aturan 11 & 16:* Total `persentase` per `produk_id` harus tepat 100%, dan terpisah dari jumlah stok.
9. **`prospek`** (Calon Customer):
   - `id` (UUID, PK), `cabang_id` (UUID FK -> `cabang`), `nama` (TEXT), `kontak` (TEXT), `kebutuhan_produk` (TEXT), `estimasi_tanggal_sewa` (DATE, nullable), `status_prospek` (`baru` | `follow_up` | `negosiasi` | `konversi_customer` | `batal`), `catatan` (TEXT), `created_at` (TIMESTAMPTZ).
10. **`customer`** (Pelanggan):
    - `id` (UUID, PK), `nama` (TEXT), `kontak` (TEXT), `email` (TEXT, nullable), `alamat` (TEXT, nullable), `status_hubungan` (`aktif` | `langganan` | `blacklist`), `catatan` (TEXT), `created_at` (TIMESTAMPTZ).
11. **`pemesanan`** (Header Pemesanan & Status Penguncian Stok):
    - `id` (UUID, PK), `kode_pemesanan` (TEXT, UNIQUE), `cabang_id` (UUID FK -> `cabang`), `customer_id` (UUID FK -> `customer`), `tanggal_mulai` (TIMESTAMPTZ), `tanggal_selesai` (TIMESTAMPTZ), `durasi_hari` (INT), `total_biaya` (NUMERIC(15,2)), `total_dibayar` (NUMERIC(15,2) default 0), `status` (`menunggu_dp` | `sudah_dp` | `gagal` | `batal_customer` | `berlangsung` | `selesai`), `waktu_dp` (TIMESTAMPTZ, nullable), `alasan_gagal_atau_batal` (TEXT, nullable), `catatan` (TEXT), `created_by` (UUID FK -> `profiles`), `created_at` (TIMESTAMPTZ).
12. **`pemesanan_item`** (Detail Produk yang Disewa dalam 1 Pemesanan):
    - `id` (UUID, PK), `pemesanan_id` (UUID FK -> `pemesanan` ON DELETE CASCADE), `produk_id` (UUID FK -> `produk`), `jumlah_unit` (INT), `harga_satuan_dipakai` (NUMERIC(15,2)), `is_harga_khusus` (BOOLEAN), `subtotal` (NUMERIC(15,2)).
13. **`pembayaran`** (Pencatatan DP, Cicilan, Pelunasan, dan DP Hangus):
    - `id` (UUID, PK), `pemesanan_id` (UUID FK -> `pemesanan`), `cabang_id` (UUID FK -> `cabang`), `jenis_pembayaran` (`dp` | `cicilan` | `pelunasan`), `nominal` (NUMERIC(15,2)), `metode_pembayaran` (`transfer` | `tunai` | `qris`), `tanggal_bayar` (TIMESTAMPTZ), `is_hangus` (BOOLEAN default false), `keterangan` (TEXT), `created_by` (UUID FK -> `profiles`), `created_at` (TIMESTAMPTZ).
14. **`pengeluaran`** (Pengeluaran Operasional Cabang):
    - `id` (UUID, PK), `cabang_id` (UUID FK -> `cabang`), `kategori` (`bensin` | `parkir` | `operasional_lain`), `nominal` (NUMERIC(15,2)), `tanggal` (DATE), `penerima_karyawan_id` (UUID FK -> `karyawan`, nullable — wajib diisi jika `kategori = 'bensin'`), `keterangan` (TEXT), `created_by` (UUID FK -> `profiles`), `created_at` (TIMESTAMPTZ).
15. **`alokasi_bensin_produk`** (Alokasi Proporsional Bensin Berdasarkan Pendapatan Produk):
    - `id` (UUID, PK), `pengeluaran_id` (UUID FK -> `pengeluaran` ON DELETE CASCADE), `produk_id` (UUID FK -> `produk`), `pendapatan_produk_acuan` (NUMERIC(15,2)), `proporsi_persen` (NUMERIC(5,2)), `nominal_alokasi` (NUMERIC(15,2)).
16. **`pembagian_hasil`** (Header Pembagian Hasil Setelah Penyewaan Selesai):
    - `id` (UUID, PK), `pemesanan_id` (UUID FK -> `pemesanan`, UNIQUE), `cabang_id` (UUID FK -> `cabang`), `pendapatan_kotor` (NUMERIC(15,2)), `pengurang_biaya` (NUMERIC(15,2) default 0), `dasar_pembagian` (NUMERIC(15,2)), `alokasi_gaji_45` (NUMERIC(15,2)), `alokasi_dividen_50` (NUMERIC(15,2)), `alokasi_kas_5` (NUMERIC(15,2)), `status_pembayaran` (`belum_dibayar` | `sebagian_dibayar` | `lunas`), `created_at` (TIMESTAMPTZ).
17. **`pembagian_gaji_detail`** (Distribusi 45% Gaji ke Karyawan):
    - `id` (UUID, PK), `pembagian_hasil_id` (UUID FK -> `pembagian_hasil` ON DELETE CASCADE), `karyawan_id` (UUID FK -> `karyawan`), `persentase` (NUMERIC(5,2)), `nominal` (NUMERIC(15,2)), `sudah_dibayar` (BOOLEAN default false), `tanggal_bayar` (TIMESTAMPTZ, nullable).
18. **`pembagian_dividen_detail`** (Distribusi 50% Dividen ke Pemilik per Produk):
    - `id` (UUID, PK), `pembagian_hasil_id` (UUID FK -> `pembagian_hasil` ON DELETE CASCADE), `produk_id` (UUID FK -> `produk`), `pemilik_id` (UUID FK -> `pemilik`), `persentase_awal` (NUMERIC(5,2)), `persentase_final` (NUMERIC(5,2)), `nominal` (NUMERIC(15,2)), `alasan_perubahan` (TEXT, nullable), `sudah_dibayar` (BOOLEAN default false), `tanggal_bayar` (TIMESTAMPTZ, nullable).
19. **`mutasi_kas`** (Buku Besar Kas Bisnis 5% & Penggunaan Kas):
    - `id` (UUID, PK), `cabang_id` (UUID FK -> `cabang`), `pembagian_hasil_id` (UUID FK -> `pembagian_hasil`, nullable), `jenis` (`masuk` | `keluar`), `nominal` (NUMERIC(15,2)), `tanggal` (DATE), `keterangan` (TEXT), `created_by` (UUID FK -> `profiles`), `created_at` (TIMESTAMPTZ).

---

## 2. Database Functions & Views Wajib
Buat juga di dalam skrip SQL:
- **PostgreSQL Function `cek_ketersediaan_stok(p_cabang_id UUID, p_produk_id UUID, p_mulai TIMESTAMPTZ, p_selesai TIMESTAMPTZ, p_exclude_pemesanan_id UUID DEFAULT NULL)`**:
  - Menghitung `total_stok - stok_rusak_maintenance - SUM(jumlah_unit)` dari pemesanan yang berstatus `sudah_dp` atau `berlangsung` pada rentang tanggal yang beririsan (*overlapping*): `(tanggal_mulai < p_selesai AND tanggal_selesai > p_mulai)`.
  - Ini menjamin Aturan 3 & 4 (pemesanan `menunggu_dp` tidak mengurangi stok tersedia, hanya `sudah_dp` dan `berlangsung` yang mengunci stok pada periode tanggal tersebut).
- **Row Level Security (RLS)** aktif di seluruh tabel dengan kebijakan yang mengizinkan user terautentikasi sesuai peran (`owner` akses semua cabang, `admin_cabang` dan `karyawan` difilter berdasarkan `cabang_id`).
- **Trigger `handle_new_user`** otomatis membuat baris di `profiles` saat user baru mendaftar/dibuat di Supabase Auth.

---

## 3. Instruksi Eksekusi untuk AI Agent
1. Generate file `supabase/migrations/001_initial_schema.sql` dan perbarui `src/types/database.ts` agar sesuai 100% dengan skema tabel di atas.
2. **Tampilkan seluruh kode SQL `001_initial_schema.sql` langsung di dalam respons chat Anda** kepada pengguna.
3. Berikan panduan langkah demi langkah kepada pengguna untuk:
   - Membuka **Supabase Dashboard -> SQL Editor -> New Query**.
   - Mem-paste dan menjalankan SQL tersebut.
   - Membuat akun user pertama di **Authentication -> Users** dan mengubah `role` user tersebut di tabel `profiles` menjadi `'owner'` melalui SQL snippet singkat yang juga Anda sediakan.