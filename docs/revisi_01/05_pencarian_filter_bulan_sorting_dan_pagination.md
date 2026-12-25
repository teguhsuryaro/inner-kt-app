# 05 — Pencarian, Filter Bulan, Sorting, dan Pagination Seragam

**Urutan Eksekusi:** Tahap 5 dari 11 (Prasyarat: `01`–`04` sudah selesai).  
**Sifat Perubahan:** Komponen UI reusable (`TableToolbar`, `TablePagination`) dan penerapan filter/pencarian/pagination di seluruh halaman operasional & keuangan agar ringan dan mudah dipakai saat data bertambah banyak.

---

## 1. Latar Belakang & Masalah yang Diselesaikan

Saat transaksi masih sedikit, tabel polos masih terasa nyaman. Namun seiring bertambahnya data bulanan:
1. Hampir semua halaman operasional (`/prospek`, `/pemesanan`, `/pembayaran`, `/transaksi`, `/pembagian-hasil`, `/pengeluaran`, `/kas`) **belum memiliki kolom pencarian (search), filter bulan/periode, dan pagination**.
2. Di halaman `/pembayaran`, pesanan yang sudah **Lunas** hilang dari tabel atas (*Pemesanan Menunggu Pembayaran / Pelunasan*), sehingga user kesulitan jika ingin mencetak ulang Nota dari halaman `/pembayaran`.
3. Tidak ada pengaturan urutan (*sorting*) tanggal di `/pemesanan` untuk melihat acara terdekat vs terbaru diinput.

---

## 2. Komponen Reusable Baru (Ringan & Konsisten)

Buat 2 komponen ringan tanpa library tambahan (murni React + Tailwind + Lucide icons agar bundle tetap ringan):

### A. `src/components/ui/table-toolbar.tsx`
Props utama:
- `searchValue: string` & `onSearchChange: (v: string) => void`
- `searchPlaceholder?: string` (contoh: *"Cari nama, kode nota, acara..."*)
- `monthValue?: string` (`"ALL"` atau `"YYYY-MM"`) & `onMonthChange?: (v: string) => void`
- `monthOptions?: { value: string; label: string }[]` (otomatis di-generate dari data yang tersedia atau 12 bulan terakhir + `"Semua Bulan"`)
- `extraFilters?: React.ReactNode` (slot untuk dropdown Status / Kategori / Jenis / Asal / Sort / Toggle Lunas)
- `totalFiltered: number` & `totalAll: number` (menampilkan ringkasan *"Menampilkan X dari Y data"*)
- `onReset?: () => void` (muncul hanya ketika ada filter aktif)

Desain layout:
- Responsive flex-wrap bar yang rapi (1 baris di desktop, turun rapi di mobile), warna netral sesuai gaya `Inner KT`.
- Tombol `×` di dalam input search untuk hapus cepat.

### B. `src/components/ui/table-pagination.tsx`
Props utama:
- `currentPage: number`
- `totalItems: number`
- `pageSize: number` (pilihan: `20`, `50`, atau `0` untuk `"Semua"`)
- `onPageChange: (page: number) => void`
- `onPageSizeChange: (size: number) => void`

Aturan perilaku:
- Jika `totalItems === 0`, sembunyikan pagination.
- Jika filter/search berubah, otomatis reset `currentPage` ke `1` (hindari halaman kosong saat hasil filter lebih sedikit).
- Menampilkan info: *"Menampilkan 1–20 dari 87 data"*, dropdown jumlah baris (`20 / 50 / Semua`), serta tombol `Sebelumnya` / nomor halaman / `Berikutnya`.

### C. Helper Ringan: `src/lib/table-utils.ts`
- `buildMonthOptions(dates: (string | null | undefined)[]): { value: string; label: string }[]` — mengekstrak daftar unik `YYYY-MM` dari data yang ada, diurutkan terbaru dulu, dengan label Bahasa Indonesia (misal `"Oktober 2026"`).
- `matchesMonth(dateStr: string | null | undefined, selectedMonth: string): boolean` — jika `selectedMonth === "ALL"` return `true`, selain itu cocokkan prefix `YYYY-MM` dalam zona waktu lokal/WIB.
- `paginateItems<T>(items: T[], page: number, pageSize: number): T[]` — jika `pageSize === 0` kembalikan semua, selain itu slice sesuai halaman.

---

## 3. Spesifikasi Penerapan per Halaman (8 Halaman)

Gunakan `useMemo` untuk proses filtering, sorting, dan pagination agar render tetap cepat dan tidak memicu re-fetch database yang tidak perlu.

| No | Halaman | Search Mencari di | Filter Bulan Berdasarkan | Extra Filter / Sort | Pagination |
|---|---|---|---|---|---|
| 1 | `/prospek` | Nama customer, no HP, nama acara, lokasi | `tanggal_prospek` / `created_at` | Filter Status (`Semua`, `Baru`, `Negosiasi`, `Deal`, `Batal`) | 20 / 50 / Semua |
| 2 | `/pemesanan` | Kode nota, nama customer, no HP, nama acara, lokasi | `tanggal_mulai` | Filter Status (`Semua`, `Menunggu DP`, `Sudah DP`, `Berlangsung`, `Selesai`, `Dibatalkan`, `Gagal`), Filter Asal (`Semua`, `Umum`, `Unsoed`), **Sort** (`Terbaru Dibuat`, `Acara Terdekat`, `Acara Terlama`) | 20 / 50 / Semua |
| 3 | `/pembayaran` | **Tabel Atas:** Kode nota, nama customer, acara.<br>**Tabel Riwayat:** Kode nota, metode, keterangan | **Tabel Riwayat:** `tanggal_bayar` | **Tabel Atas:** Toggle checkbox `Tampilkan yang sudah Lunas` (default `false`; jika dicentang, pesanan `berlangsung`/`selesai` atau lunas ikut muncul dengan tombol **Nota** agar mudah cetak ulang).<br>**Tabel Riwayat:** Filter Jenis (`Semua`, `DP`, `Cicilan`, `Pelunasan`) & Status (`Valid`, `DP Hangus`) | 20 / 50 / Semua (masing-masing tabel) |
| 4 | `/transaksi` | Kode nota, nama customer, nama acara, lokasi | `tanggal_mulai` | Filter Status (`Semua`, `Sudah DP`, `Berlangsung`, `Selesai`, `Dibatalkan`) | 20 / 50 / Semua |
| 5 | `/pembagian-hasil` | Kode nota, nama customer, nama acara | `tanggal_mulai` / `created_at` | Filter Status Pembayaran (`Semua`, `Belum Dibayar`, `Sebagian`, `Lunas`) | 20 / 50 / Semua (pada daftar transaksi) |
| 6 | `/pengeluaran` | Deskripsi/keterangan, kategori, kode nota (jika terkait transaksi) | `tanggal` | Filter Kategori (`Semua`, `Bensin`, `Operasional`, `Maintenance`, `Lainnya`) & Sumber (`Semua`, `Mandiri`, `Dari Transaksi`) | 20 / 50 / Semua |
| 7 | `/kas` | Keterangan, sumber | `tanggal` | Filter Jenis (`Semua`, `Masuk`, `Keluar`) & Sumber (`Semua`, `Manual`, `Auto: Bagi Hasil`, `Auto: Pengeluaran`) | 20 / 50 / Semua |
| 8 | `/riwayat` | Sudah punya filter dari Tahap 1 — seragamkan kontrol pagination menggunakan `TablePagination` | `created_at` (sudah ada dari Tahap 1) | Tetap pertahankan filter Entity, Action, dan Aktor dari Tahap 1 | 20 / 50 / Semua |

> [!TIP]
> **Catatan Performa & Konsistensi KPI:**
> - Kartu ringkasan/KPI di halaman keuangan (seperti Total Saldo Kas di `/kas`, Total Pengeluaran di `/pengeluaran`) sebaiknya jelas membedakan antara **Total Keseluruhan (Cabang Aktif)** vs **Total Sesuai Filter** (misal menampilkan subtitle kecil *"Sesuai filter: Rp ..."* saat filter aktif, sehingga user tidak salah baca saldo kas riil).

---

## 4. Rencana Perubahan File Kode

1. **`src/lib/table-utils.ts`** (Baru)
2. **`src/components/ui/table-toolbar.tsx`** (Baru)
3. **`src/components/ui/table-pagination.tsx`** (Baru)
4. **`src/app/(dashboard)/prospek/page.tsx`** (Edit)
5. **`src/app/(dashboard)/pemesanan/page.tsx`** (Edit)
6. **`src/app/(dashboard)/pembayaran/page.tsx`** (Edit)
7. **`src/app/(dashboard)/transaksi/page.tsx`** (Edit)
8. **`src/app/(dashboard)/pembagian-hasil/page.tsx`** (Edit)
9. **`src/app/(dashboard)/pengeluaran/page.tsx`** (Edit)
10. **`src/app/(dashboard)/kas/page.tsx`** (Edit)
11. **`src/app/(dashboard)/riwayat/page.tsx`** (Edit — seragamkan `TablePagination`)

---

## 5. Checklist Verifikasi

- [ ] Search bekerja case-insensitive dan responsif tanpa lag di seluruh 8 halaman.
- [ ] Filter bulan menampilkan pilihan bulan yang akurat dari data dan otomatis mereset halaman pagination ke halaman 1 saat diubah.
- [ ] Sorting di `/pemesanan` (`Terbaru Dibuat`, `Acara Terdekat`, `Acara Terlama`) mengurutkan data dengan benar.
- [ ] Toggle `Tampilkan yang sudah Lunas` di `/pembayaran` memunculkan pesanan lunas lengkap dengan tombol **Nota** untuk cetak ulang, tanpa memunculkan tombol bayar tambahan yang tidak relevan.
- [ ] Pagination (`20 / 50 / Semua`) berfungsi normal di semua tabel.
- [ ] Saldo Kas riil di `/kas` tetap akurat dan tidak membingungkan ketika filter bulan/jenis aktif.
- [ ] Tidak ada fitur bisnis existing (prospek → buat pesanan via URL param, pop-up otomatis, nota modal, edit/hapus dari tahap 2–4) yang rusak.
- [ ] Build verifikasi terisolasi (`$env:NEXT_DIST_DIR=".next-verify"; npm run build`) lulus tanpa error, lalu bersihkan `.next-verify` dan `tsconfig.json`.
