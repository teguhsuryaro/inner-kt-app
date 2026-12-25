# 13 - Redesign Dashboard (Chart & Tipografi), Kalender, & Kanban List Konten

> **Tahap:** 13 dari 15 (Revisi 01 — Fase Redesign UI & Vibes)  
> **Migrasi SQL:** Tidak ada  
> **Prasyarat:** Tahap 12 sudah selesai.  
> **Aturan Mutlak:** Tidak mengubah query Supabase, rumus keuangan, maupun alur CRUD/status. Agregasi data chart hanya mengolah state yang sudah ada di halaman.

---

## 1. Tujuan

Menjadikan 3 halaman yang paling sering dibuka setiap hari (**Dashboard**, **Jadwal & Kalender**, dan **List Konten**) benar-benar terasa *fresh*, informatif dalam sekali pandang, dan punya estetika khas referensi yang dipilih pengguna.

---

## 2. Detail Perubahan per Halaman

### A. Dashboard Eksekutif (`src/app/(dashboard)/page.tsx`)
1. **Header dengan Sentuhan Tipografi Hangat:**
   - Tambahkan sapaan personal kecil di atas judul (misal: *"Halo, [Nama Lengkap]"* dari `userProfile`) diikuti judul tegas *"Ringkasan Kanal Tiga"* + pill cabang aktif & tanggal hari ini (terinspirasi sapaan hangat Fluento).
   - Filter periode diletakkan rapi di sisi kanan dalam gaya `rounded-xl`.
2. **Blok "Perlu Perhatian Hari Ini" (Quick Attention Cards):**
   - Redesain 3 kartu perhatian (*Jadwal Hari Ini*, *Menunggu DP*, *Bagi Hasil Belum Lunas*) menjadi kartu berlatar pastel sangat lembut (Sky, Amber, Mint) dengan ikon bulat/rounded-xl cerah, hover lift halus, dan panah interaktif (ala *Quick Actions* Flowio).
3. **5 Kartu KPI Keuangan (Soft Pastel Wash):**
   - Terinspirasi kartu KPI Fluento & Flowio:
     - Latar putih bersih dengan **gradasi pastel sangat tipis di pojok kanan atas** sesuai kategori (Mint untuk Pendapatan, Rose untuk Pengeluaran, Sky untuk Dana Gaji, Emerald untuk Dividen, Amber untuk Kas).
     - Ikon di dalam badge `rounded-xl` berwarna cerah & lembut.
     - Angka utama besar (`text-2xl font-bold tabular-nums tracking-tight`) + keterangan ringkas di bawahnya.
4. **Upgrade Diagram / Chart (Tidak Lagi Monoton!):**
   Mengganti 1 diagram batang tunggal yang kaku menjadi **2 visualisasi saling melengkapi** dalam grid 12 kolom (`lg:grid-cols-12`):
   - **Chart Kiri (`lg:col-span-8`) — Tren Arus Keuangan (`AreaChart` dengan Gradient Fill):**
     - Mengelompokkan data `pembagianList`, `hangusList`, dan `expenses` yang **sudah dimuat** berdasarkan **bulan** (atau tanggal jika rentang ≤ 31 hari) untuk menampilkan kurva halus **Pendapatan vs Pengeluaran** dengan area gradasi pastel (Emerald lembut vs Rose lembut) — persis seperti *Weekly Performance* di referensi Flowio!
     - Dilengkapi *custom tooltip* putih `rounded-xl shadow-lg` dengan format Rupiah yang rapi.
     - Jika hanya ada 1 titik periode, tetap tampil mulus dengan dot yang jelas (fallback rapi).
   - **Chart Kanan (`lg:col-span-4`) — Komposisi Alokasi Hasil (`PieChart` / Donut Chart):**
     - Menampilkan proporsi **Dana Gaji vs Dividen Pemilik vs Kas Bisnis** dalam bentuk **Donut Chart** modern dengan total nominal di tengah dan legend ringkas beserta persentase & nominal di bawahnya.
     - Sekali lihat, pemilik langsung paham ke mana uang terdistribusi tanpa perlu membaca tabel panjang.
5. **Ringkasan Operasional, Asal Order, & Progress ROI Pemilik:**
   - Kartu status operasional memakai aksen dot/pill warna pastel yang lebih bersih.
   - Progress bar ROI Pemilik diperhalus (`h-2.5 rounded-full` dengan warna track pastel lembut dan persentase tegas ala *Class Performance Summary* Fluento).

### B. Jadwal & Kalender (`src/app/(dashboard)/kalender/page.tsx` & `src/components/kalender/stock-availability-calendar.tsx`)
1. **Gaya Kalender yang Lebih Lega & Enak Dipindai:**
   - Sel kalender lebih bersih dengan sudut lembut, penanda tanggal hari ini berupa lingkaran amber lembut (`bg-amber-500 text-white`), dan *pill* agenda berwarna pastel lembut sesuai status (Sky untuk Antar, Amber untuk Jemput, Mint lembut `✓` untuk Selesai).
2. **Panel Detail Agenda Harian (Terinspirasi *Upcoming Sessions* Fluento):**
   - Setiap item agenda pada panel detail & tampilan daftar mobile diberi **garis aksen warna vertikal di sisi kiri** (`border-l-4`) sesuai jenis/statusnya, tipografi jam yang tegas (`font-mono`), nama acara utama, PIC, serta tombol pintas rapi.
3. **Tab Ketersediaan Stok (`StockAvailabilityCalendar`):**
   - Selaraskan kartu ringkasan stok, legend warna ketersediaan (Mint *Tersedia*, Amber *Menipis*, Rose *Habis*), dan panel detail acara per tanggal agar punya DNA pastel yang identik.

### C. Menu List Konten (`src/app/(dashboard)/konten/page.tsx`)
Terinspirasi langsung dari referensi **Design Boards (Kanban 4 Kolom Pastel)**:
1. **Desktop (`lg+`) — Papan Kanban 4 Kolom Pastel:**
   - 4 kolom tahap tampil berdampingan dengan **latar kolom pastel lembut** (`rounded-2xl p-3`):
     - `Ide` → Krem / Amber lembut (`bg-amber-50/70`)
     - `Proses` → Lavender lembut (`bg-violet-50/70`)
     - `Siap Upload` → Mint / Hijau lembut (`bg-emerald-50/70`)
     - `Sudah Upload` → Pink / Rose lembut (`bg-rose-50/60`) atau Sky lembut
   - Di dalam tiap kolom, setiap item konten tampil sebagai **kartu putih bersih (`bg-white rounded-xl shadow-xs`)** berisi judul konten, badge platform/kategori pastel, target tanggal, catatan singkat, dan tombol pindah tahap / edit / hapus yang rapi.
   - Tetap tersedia filter/tab cepat di mobile agar nyaman di layar HP tanpa perlu geser 4 kolom lebar.
2. **Quick-Add Bar:**
   - Tampil dalam kartu putih `rounded-2xl` yang ringan dengan tombol `+ Tambah` berwarna brand Warm Amber.
   - **Semua fitur CRUD, filter, catatan, dan status tidak berubah sedikit pun.**

---

## 3. Kriteria Selesai (Acceptance Criteria)
- [ ] Dashboard memiliki sapaan tipografi hangat, KPI dengan pastel wash, serta 2 chart baru (AreaChart tren + Donut Chart komposisi alokasi) yang responsif di desktop maupun HP.
- [ ] Kalender & Stok Kalender memakai gaya pastel yang bersih dengan garis aksen vertikal pada daftar agenda.
- [ ] List Konten tampil sebagai Kanban 4 kolom pastel di desktop dan daftar bersih di mobile.
- [ ] Tidak ada perubahan rumus/angka keuangan maupun regresi fitur.
- [ ] Lolos `npx tsc --noEmit`, `eslint`, dan isolated `next build`.
