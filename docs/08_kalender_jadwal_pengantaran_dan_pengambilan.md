# 08 - Modul Jadwal & Kalender Pengantaran / Pengambilan (Inner KT)

> **Status:** Perencanaan Matang (Dikerjakan **setelah `docs/07`** selesai)  
> **Ketergantungan:** Bergantung pada struktur `pemesanan` + `pemesanan_item` yang sudah ada (tidak memerlukan perubahan skema database baru).  
> **Lingkup:** Menambahkan menu **`Jadwal & Kalender`** (`/kalender`) pada grup navigasi **Utama** di bawah Dashboard, untuk dipakai bersama oleh **Owner**, **Admin Cabang**, maupun **Karyawan** tanpa input data ganda.

---

## 1. Tujuan & Prinsip Desain (Anti-Redundan)

1. **Single Source of Truth (Nol Input Ganda):**
   - Seluruh jadwal acara, jam serah terima/antar, jam pengambilan kembali, lokasi, PIC, dan barang **dibaca langsung** dari tabel `public.pemesanan` dan `public.pemesanan_item` (`status` aktif: `sudah_dp`, `berlangsung`, serta opsi toggle tampilkan `selesai`).
   - Tidak ada tabel jadwal terpisah yang harus diisi manual oleh admin.
2. **Satu Halaman untuk Semua Role (Dengan Privasi Data):**
   - **Owner / Admin Cabang:** Memakai kalender untuk memantau jadwal padat, bentrok jam antar/jemput, dan ringkasan status order cabang.
   - **Karyawan:** Memakai kalender sebagai papan tugas harian/bulanan (tahu tanggal ini ada acara apa, harus antar jam berapa, lokasi di mana, barang apa saja, dan jam berapa harus jemput kembali) **tanpa melihat nominal harga, diskon, atau omzet**.

---

## 2. Desain UI & Fitur `/kalender`

### A. Posisi di Sidebar (`src/components/layout/app-sidebar.tsx`)
- Grup **`Utama`**:
  1. `Dashboard` (`/`)
  2. `Jadwal & Kalender` (`/kalender`, ikon `CalendarDays`)

### B. Sumber Event Kalender (2 Jenis Event per Transaksi)
Setiap transaksi (`sudah_dp` / `berlangsung` / opsional `selesai`) menghasilkan 2 titik jadwal pada kalender:
1. **Antar / Mulai Sewa** (`tanggal_mulai`):
   - Badge/warna biru (`Antar • HH:mm`).
   - Menampilkan jam serah terima/antar, nama event, lokasi event, nama PIC & kontak, serta daftar produk (`jumlah_unit × nama_produk`).
2. **Jemput / Selesai Sewa** (`tanggal_selesai`):
   - Badge/warna oranye/amber (`Jemput • HH:mm`).
   - Menampilkan jam pengambilan kembali, nama event, lokasi event, daftar produk yang harus ditarik kembali, serta nama jaminan (khusus non-karyawan atau bila dibutuhkan saat serah terima balik).

### C. Tata Letak Halaman `/kalender`
1. **Header & Filter Ringkas:**
   - Navigasi bulan (`< Bulan Sebelumnya`, `Hari Ini`, `Bulan Berikutnya >`, judul `Desember 2026`).
   - Filter cepat jenis agenda: `Semua` | `Antar / Mulai` | `Jemput / Selesai`.
   - Toggle opsional: `Tampilkan Yang Sudah Selesai` (default: hanya `Siap Diambil` & `Berlangsung` agar fokus ke pekerjaan aktif).
   - Filter cabang otomatis mengikuti `BranchSwitcher` (Owner bisa pilih semua/per cabang; Admin & Karyawan terkunci di cabangnya).
2. **Grid Kalender Bulanan (Desktop) + Daftar Agenda Terpilih:**
   - Grid 7 kolom (Senin–Minggu). Setiap tanggal menampilkan maksimal 2–3 pill event singkat (`09:00 Antar • Legacy Unsoed`) + indikator `+N lainnya` bila padat.
   - Tanggal hari ini ditandai jelas; klik salah satu tanggal langsung menyorot panel **Agenda Tanggal Terpilih** di samping/bawah kalender.
3. **Panel Detail Agenda Tanggal Terpilih (Responsif di HP & Desktop):**
   - Mengurutkan seluruh jadwal **Antar** & **Jemput** pada tanggal tersebut berdasarkan **jam (`HH:mm`) paling awal**.
   - Setiap kartu agenda menampilkan:
     - **Jam (`09:00 WIB`)** & tipe tugas (`ANTAR BARANG` / `JEMPUT BARANG`).
     - **Nama Event** & **Lokasi Event**.
     - **PIC / Pemesan**, Instansi, & No. Kontak (agar crew di lapangan mudah menghubungi saat pengantaran).
     - **Daftar Barang:** `2x Handy Talky Baofeng BF-888s`, dst.
     - **Status Sewa:** `Siap Diambil` / `Berlangsung` / `Selesai`.
     - **Privasi Karyawan:** Jika `userProfile.role === 'karyawan'`, nominal `total_biaya`, `total_dibayar`, `diskon`, dan link ke `/pemesanan` atau `/transaksi` **tidak ditampilkan**.

---

## 3. Keamanan & RLS Database

- Berdasarkan `001_initial_schema.sql`:
  - `pemesanan_select` sudah menggunakan `public.can_access_cabang(cabang_id)` → mengizinkan `karyawan` membaca jadwal cabangnya saja.
  - `pemesanan_item_select` sudah memeriksa `can_access_cabang(p.cabang_id)`.
  - `customer_select` sudah mengizinkan `authenticated`.
- **Tidak perlu migrasi SQL baru** untuk modul `08` ini.

---

## 4. Checklist Verifikasi `docs/08`
- Login sebagai **Owner**: kalender menampilkan semua cabang atau filter per cabang; klik tanggal menampilkan detail antar/jemput urut jam.
- Login sebagai **Karyawan**: kalender hanya menampilkan transaksi cabangnya sendiri, tanpa menampilkan nominal uang/omzet.
- Uji tampilan mobile/tablet: panel agenda tanggal mudah dibaca tanpa overflow horizontal.
- `npm run lint`, `npx tsc --noEmit`, dan build terisolasi lolos tanpa error/warning.
