# 09 - Pembatasan Otoritas & Tampilan Khusus Karyawan (Inner KT)

> **Status:** Perencanaan Matang (Dikerjakan **setelah `docs/07` dan `docs/08`** selesai)  
> **Ketergantungan:** Bergantung pada menu `/kalender` (`docs/08`) sebagai halaman utama Karyawan, dan fitur tracking bensin + rekap hak per akun (`docs/07`).  
> **Lingkup:** Merapikan hak akses role `karyawan` pada Sidebar, Proteksi Rute, Tampilan Khusus `/pembagian-hasil` (*Pendapatan Saya*), serta penyesuaian RLS database bila diperlukan.

---

## 1. Tujuan & Batasan Hak Akses Karyawan

Saat seorang user ber-role **`karyawan`** login:
1. **Menu yang BOLEH dilihat (hanya 3 menu):**
   - **`Jadwal & Kalender`** (`/kalender` — menjadi halaman utama setelah login).
   - **`Pendapatan Saya`** (memakai rute `/pembagian-hasil` dengan tampilan khusus karyawan agar tidak ada duplikasi halaman/rute).
   - **`Stok Cabang`** (`/stok` — mode lihat saja / *read-only*, tanpa tombol tambah/edit).
2. **Menu yang DISEMBUNYIKAN & DIBATASI dari Karyawan:**
   - `Dashboard` (`/`), `Prospek`, `Pemesanan`, `Pembayaran`, `Transaksi`, `Pengeluaran`, `Kas`, `Laporan`, `Cabang`, `Akun Pengguna`, `Pemilik`, `Karyawan`, `Produk`, dan `Kepemilikan Aset`.
   - Karyawan tidak boleh melihat omzet kotor perusahaan, margin, kas bisnis, setoran modal pemilik, maupun rincian gaji/dividen orang lain.

---

## 2. Rincian Perubahan Teknis

### A. Sidebar & Navigasi (`src/components/layout/app-sidebar.tsx`)
- Menambahkan konfigurasi visibilitas role per item/grup menu (`allowedRoles?: UserRole[]`):
  - Untuk `owner`: melihat seluruh menu.
  - Untuk `admin_cabang`: melihat seluruh menu operasional & keuangan cabang (kecuali `Akun Pengguna` yang khusus `owner`).
  - Untuk `karyawan`: hanya merender **`Jadwal & Kalender`** (`/kalender`), **`Pendapatan Saya`** (`/pembagian-hasil`), dan **`Stok`** (`/stok`).
- Grup menu yang kosong untuk role tertentu otomatis tidak dirender (tidak ada label grup yatim seperti `"KEUANGAN"` jika isinya kosong).

### B. Redirect & Proteksi Rute Karyawan
1. **Halaman Login & Root (`/`):**
   - Di `src/app/(dashboard)/page.tsx` (atau layout/server check): jika `userProfile.role === 'karyawan'`, otomatis `redirect('/kalender')` agar karyawan langsung mendarat di **Jadwal & Kalender** dan tidak pernah melihat KPI keuangan eksekutif di Dashboard.
2. **Proteksi Halaman Terbatas:**
   - Untuk halaman khusus manajemen (`prospek`, `pemesanan`, `pembayaran`, `transaksi`, `pengeluaran`, `kas`, `laporan`, `cabang`, `akun`, `pemilik`, `karyawan`, `produk`, `kepemilikan-aset`): jika diakses langsung lewat URL oleh `karyawan`, tampilkan pesan **Akses Terbatas** atau arahkan kembali ke `/kalender`.

### C. Tampilan Khusus `/pembagian-hasil` untuk Role `karyawan`
Agar tidak membuat rute ganda, halaman `/pembagian-hasil` (dan `/pembagian-hasil/[id]` bila perlu) mendeteksi `userProfile.role === 'karyawan'`:
1. **Yang TAMPIL untuk Karyawan:**
   - **3 Kartu Ringkas Pribadi:**
     1. **Total Hak Saya** (`Gaji semua jabatan + Reimburse Bensin + Dividen milik sendiri`).
     2. **Sudah Diterima (Dibayar)**.
     3. **Belum Dibayarkan (Piutang Hak Saya)**.
   - **Tabel Riwayat Hak Saya:**
     - Kolom: `Tanggal Transaksi`, `Kode & Event`, `Peran / Pos` (misal: *Gaji Sales*, *Gaji Akuntan*, *Bensin*, *Dividen Produk HT*), `Nominal`, dan `Status` (*Dibayar + Tanggal Bayar* / *Belum Dibayar*).
2. **Yang DISEMBUNYIKAN untuk Karyawan:**
   - Tidak menampilkan kartu `Total Kas Bisnis (5%)`, `Pendapatan Kotor Transaksi`, `Dasar Pembagian Bersih`, rekap gaji karyawan lain, ataupun tombol ubah komposisi / tandai dibayar.
   - Navigasi ke `/pembagian-hasil/[id]` (yang memuat angka kotor & hak orang lain) juga dibatasi hanya untuk `owner` & `admin_cabang`.

---

## 3. Audit & Penyesuaian RLS Database (Migrasi `009` bila Diperlukan)

Sebelum mengeksekusi `docs/09`, lakukan verifikasi query sebagai user ber-role `karyawan`:
1. **`pembagian_gaji_detail` & `pembagian_dividen_detail`:** Sudah aman di `001_initial_schema.sql` (`k.profile_id = auth.uid()` dan `pm.profile_id = auth.uid()`).
2. **`pembagian_hasil` (Header) & `pengeluaran` (Bensin milik karyawan):**
   - Pada `001_initial_schema.sql`, `pembagian_hasil_select` dan `pengeluaran_select` mengizinkan `can_access_cabang(cabang_id)` (bisa membaca seluruh baris cabang jika ditembak langsung via API).
   - **Penguatan Keamanan Opsional di Migrasi `009`:**
     - Pada `pengeluaran_select`: jika `role = 'karyawan'`, batasi hanya baris di mana `penerima_karyawan_id` tertaut ke `profile_id = auth.uid()`.
     - Pada `pembagian_hasil_select`: jika `role = 'karyawan'`, batasi hanya header yang memiliki detail gaji/dividen/bensin milik `auth.uid()` (dan di UI karyawan hanya memilih `id, tanggal_transaksi, pemesanan(kode_pemesanan, nama_event)` tanpa memuat kolom `pendapatan_kotor` / `alokasi_kas_5`!).
   - *(Catatan penting: jika `karyawan` adalah pemilik aset di produk yang disewakan di cabang lain selain `cabang_id` default-nya, policy `pembagian_hasil_select` berbasis kepemilikan detail `auth.uid()` justru memastikan ia tetap bisa melihat dividen miliknya lintas cabang!)*

---

## 4. Checklist Verifikasi `docs/09`
- Login sebagai akun **Karyawan** (misal *Mufadhol* atau *Teguh*):
  - Otomatis mendarat di `/kalender`.
  - Sidebar hanya menampilkan `Jadwal & Kalender`, `Pendapatan Saya`, dan `Stok`.
  - Di **Pendapatan Saya** (`/pembagian-hasil`), terlihat akumulasi hak milik sendiri (`Gaji semua jabatan + Bensin + Dividen`), berapa yang sudah dibayar, dan berapa yang belum dibayar, tanpa membocorkan omzet/kas atau gaji orang lain.
  - Akses langsung ke `/kas`, `/laporan`, `/pemilik`, `/akun` tertolak/diarahkan ke `/kalender`.
- Login sebagai **Owner** & **Admin Cabang**: seluruh fitur manajemen tetap berjalan normal tanpa gangguan.
- `npm run lint`, `npx tsc --noEmit`, dan build terisolasi lolos tanpa error/warning.
