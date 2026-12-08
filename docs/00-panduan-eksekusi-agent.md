# 00 - Panduan Eksekusi & Aturan Utama AI Agent (Inner KT)

Dokumen ini adalah **aturan wajib (System Context)** yang harus dibaca dan dipatuhi oleh AI Agent (Gemini 4 Hydrogen) sebelum mengeksekusi file `01` hingga `06`.

---

## 1. Identitas Proyek & Arsitektur Teknologi
- **Nama Aplikasi:** Inner KT (Sistem Internal Operasional & Keuangan Kanal Tiga)
- **Tech Stack Utama:**
  - **Framework:** Next.js 14/15 (App Router) dengan TypeScript
  - **Styling & UI:** Tailwind CSS + Shadcn/UI + Lucide Icons
  - **Database & Auth:** Supabase (PostgreSQL + Supabase Auth + Row Level Security)
  - **State & Form:** React Hook Form + Zod Validation + TanStack Table
  - **Charting (Dashboard):** Recharts

---

## 2. Aturan Mutlak Eksekusi di Antigravity

1. **WAJIB NGODING DI ROOT FOLDER:**
   - Proyek ini dibuka langsung pada folder utama (*root folder*).
   - **DILARANG KERAS** membuat subfolder proyek baru (seperti `mkdir inner-kt` lalu `cd inner-kt`).
   - Seluruh struktur aplikasi (`package.json`, `src/`, `public/`, `.env.local`, dll.) harus berada sejajar langsung dengan folder `docs/` di dalam *root folder*.
2. **EKSEKUSI BERTAHAP & TERVERIFIKASI:**
   - Kerjakan hanya ruang lingkup yang tertulis pada file markdown yang sedang diminta oleh pengguna.
   - Pastikan tidak ada *error* TypeScript (`npm run build` atau `tsc --noEmit`) sebelum menyatakan satu tahap selesai.
3. **INSTRUKSI MANUAL & QUERY SQL UNTUK PENGGUNA:**
   - Setiap kali ada tindakan yang harus dilakukan secara manual oleh pengguna (seperti membuat proyek Supabase, mengisi `.env.local`, mengatur user awal, atau menjalankan migrasi database), **AI Agent wajib berhenti sejenak dan menuliskan panduan langkah demi langkah yang sangat jelas**.
   - Setiap kali ada skrip **SQL** yang perlu dijalankan di database, **AI Agent wajib menampilkan seluruh kode SQL tersebut secara utuh di dalam chat** agar pengguna dapat langsung *copy-paste* dan menjalankannya di Supabase SQL Editor.

---

## 3. Keputusan Arsitektur untuk Hal yang Belum Ditetapkan di Spesifikasi

Untuk memastikan sistem dapat berjalan utuh tanpa celah (*ambiguous logic*), berikut adalah standar arsitektur yang diterapkan untuk melengkapi Bagian 14 dokumen spesifikasi:

1. **Role & Hak Akses Pengguna (RBAC):**
   - `owner`: Akses penuh ke seluruh cabang, laporan keuangan, modal, persentase kepemilikan aset, perubahan dividen, dan kas bisnis.
   - `admin_cabang`: Akses penuh operasional pada cabang tempat ia ditugaskan (customer, prospek, pemesanan, DP, transaksi, stok cabang, pengeluaran cabang), namun tidak dapat mengubah komposisi kepemilikan aset global.
   - `karyawan`: Akses terbatas untuk melihat jadwal penyewaan, status stok, dan rincian pembagian gaji/bensin miliknya sendiri.
2. **Alur Status Pemesanan & Penyewaan Lengkap:**
   - `menunggu_dp` $\rightarrow$ Pemesanan tercatat, stok **belum** terkunci.
   - `sudah_dp` $\rightarrow$ DP dibayar, stok **terkunci** (*locked*).
   - `gagal` $\rightarrow$ Dibatalkan oleh sistem/admin karena kalah cepat DP saat perebutan stok (wajib isi alasan gagal).
   - `batal_customer` $\rightarrow$ Dibatalkan oleh customer setelah DP; stok dilepas kembali, namun **DP hangus** dan tetap tercatat sebagai pemasukan DP hangus di laporan.
   - `berlangsung` $\rightarrow$ Barang sudah diambil/dikirim ke customer.
   - `selesai` $\rightarrow$ Barang sudah kembali dan pelunasan selesai; memicu proses **Perhitungan Pembagian Hasil (45% Gaji, 50% Dividen, 5% Kas)**.
3. **Mekanisme Harga Khusus ($\ge 2$ Hari):**
   - Setiap produk memiliki dua atribut harga dasar: `harga_normal_per_hari` (untuk durasi 1 hari) dan `harga_khusus_per_hari` (berlaku otomatis jika durasi sewa $\ge 2$ hari). Total biaya dihitung otomatis berdasarkan durasi dan jumlah unit, namun admin tetap dapat melihat rincian perhitungannya sebelum menyimpan.
4. **Mekanisme Pelunasan & Cicilan:**
   - Tabel `pembayaran` mendukung pencatatan multi-pembayaran per pemesanan dengan tipe: `dp`, `cicilan`, `pelunasan`. Total terbayar dihitung otomatis dari akumulasi pembayaran valid.