# 14 - Penyelarasan Semua Halaman, Poles Minor Mobile, & Audit Pop-up Konfirmasi

> **Tahap:** 14 dari 15 (Revisi 01 — Fase Redesign UI & Vibes)  
> **Migrasi SQL:** Tidak ada  
> **Prasyarat:** Tahap 12 & 13 sudah selesai.  
> **Aturan Mutlak:** Fokus pada konsistensi visual lintas halaman, kerapihan responsive mobile, dan kelengkapan/kerapihan pop-up konfirmasi. Dilarang mengubah logic transaksi/akuntansi/database.

---

## 1. Tujuan

Memastikan **tidak ada satu pun halaman, tab, atau modal yang tertinggal** dari DNA *Warm Soft-Pastel Kanal Tiga*, merapikan detail-detail minor mobile (posisi badge, ukuran konten/font, jarak tombol), serta mengaudit seluruh aksi sensitif agar pop-up konfirmasinya berjalan baik dan tidak tumpang tindih.

---

## 2. Ruang Lingkup Pekerjaan

### A. Penyelarasan DNA Visual di Seluruh Halaman
Menyeragamkan struktur header halaman, kartu ringkasan, toolbar, badge status, dan spacing di seluruh halaman berikut:
1. **Operasional & Sewa:**
   - `/prospek` (`src/app/(dashboard)/prospek/page.tsx`)
   - `/pemesanan` (`src/app/(dashboard)/pemesanan/page.tsx`) + `src/components/modals/edit-pemesanan-modal.tsx`
   - `/pembayaran` (`src/app/(dashboard)/pembayaran/page.tsx`)
   - `/transaksi` (`src/app/(dashboard)/transaksi/page.tsx`)
2. **Keuangan & Audit:**
   - `/pengeluaran` (`src/app/(dashboard)/pengeluaran/page.tsx`)
   - `/pembagian-hasil` (`src/app/(dashboard)/pembagian-hasil/page.tsx`)
   - `/pembagian-hasil/[id]` (`src/app/(dashboard)/pembagian-hasil/[id]/page.tsx`)
   - `/kas` (`src/app/(dashboard)/kas/page.tsx`)
   - `/riwayat` (`src/app/(dashboard)/riwayat/page.tsx`)
3. **Master Data & Aset:**
   - `/cabang`, `/akun`, `/pemilik`, `/karyawan`, `/produk`, `/stok`, `/kepemilikan-aset`
4. **Komponen Pendukung:**
   - `src/components/ui/table-toolbar.tsx` & `src/components/ui/table-pagination.tsx` (selaraskan radius `rounded-xl`, warna filter aktif, dan jarak antar elemen).

### B. Perbaikan Detail Minor Mobile (Kerapihan di Layar `360px–430px`)
Menyisir dan merapikan hal-hal yang sempat dikeluhkan pengguna (*badge tidak teratur, konten terlalu besar/rapat*):
1. **Badge & Status Pill:**
   - Gunakan `flex-wrap items-center gap-1.5` dan ukuran seragam (`text-[10.5px] leading-tight`) pada semua deretan badge di Mobile Card View agar tidak pernah saling menabrak atau meluber keluar kartu.
2. **Skala Tipografi & Padding Mobile:**
   - Judul halaman (`h1`) pakai `text-xl sm:text-2xl` agar proporsional di HP (tidak terlalu besar memakan layar).
   - Angka KPI di HP pakai `text-lg sm:text-xl` + `break-words` agar nominal jutaan tidak memaksa kartu melebar.
   - Deretan tombol aksi di bagian bawah Mobile Card View disusun dalam grid rapi (`grid-cols-2` atau `flex flex-wrap gap-1.5`) dengan tinggi tombol konsisten (`h-8 text-xs`).
3. **Modal Form di Layar HP:**
   - Pastikan semua `DialogContent` memiliki `max-h-[90dvh] overflow-y-auto`, padding `p-4 sm:p-6`, dan footer tombol (`Batal` / `Simpan`) tertata rapi tanpa terpotong di layar pendek.

### C. Audit Pop-up Konfirmasi & Anti-Tumpang-Tindih
Melakukan pengecekan menyeluruh pada setiap tombol keputusan penting di seluruh proyek:
1. **Daftar Aksi Wajib Konfirmasi yang Diaudit:**
   - Hapus Prospek / Pemesanan / Pembayaran / Pengeluaran / Mutasi Kas / Produk / Karyawan / Pemilik / Cabang / Konten.
   - Pembatalan Customer (DP Hangus) & Batalkan Selesai Transaksi.
   - Tandai Dibayar (Gaji, Bensin, Dividen) & Undo Dibayar.
   - Selesaikan Transaksi & Konfirmasi Serah Terima Barang.
   - Keluar dari Akun (Sidebar & Topbar).
2. **Jaminan Teknis Anti-Tumpang-Tindih:**
   - Pastikan setiap konfirmasi memakai `ConfirmDialog` (atau modal konfirmasi terdedikasi dengan input Alasan untuk aksi audit) dan **tidak ada pemanggilan `window.confirm()` bawaan browser** yang tersisa.
   - Jika konfirmasi dipicu dari dalam modal lain, pastikan z-index layer dan backdrop (`DialogPortal`) bertingkat bersih sehingga pop-up konfirmasi selalu berada di paling depan, fokus jelas, dan tombol dapat diklik tanpa terhalang.
   - Jika ditemukan aksi destruktif yang masih langsung jalan tanpa konfirmasi, tambahkan `ConfirmDialog` yang seragam tanpa mengubah handler intinya.

---

## 3. Kriteria Selesai (Acceptance Criteria)
- [ ] Seluruh halaman Operasional, Keuangan, Audit, dan Master Data memiliki DNA visual yang seragam (header, card, badge pastel, toolbar, pagination, modal).
- [ ] Detail minor mobile (badge rapi, ukuran judul/angka proporsional, tombol kartu sejajar, tidak ada overflow horizontal) sudah dibereskan di semua halaman.
- [ ] Seluruh aksi destruktif/penting terkonfirmasi memakai pop-up rapi (nol `window.confirm`) dan bebas tumpang tindih.
- [ ] Lolos `npx tsc --noEmit`, `eslint`, dan isolated `next build`.
