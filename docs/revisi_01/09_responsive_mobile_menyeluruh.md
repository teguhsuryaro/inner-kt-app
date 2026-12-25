# 09 — Responsive Mobile & Multi-Device Menyeluruh (Zero Data Loss)

**Urutan Eksekusi:** Tahap 9 dari 11 (Prasyarat: `01`–`08` sudah selesai).  
**Sifat Perubahan:** Penyempurnaan tata letak responsif di seluruh halaman (Mobile `360px–430px`, Tablet `768px–1024px`, dan Desktop `≥1280px`) dengan prinsip **Zero Data Loss** — seluruh informasi tetap tampil utuh dan sangat nyaman dibaca di berbagai perangkat. Tidak ada migrasi database baru.

---

## 1. Prinsip Desain Responsive (Zero Data Loss)

1. **Tidak Ada Data yang Dibuang di Mobile:**
   - Dilarang menyembunyikan kolom penting hanya supaya muat di HP.
   - Solusi standar: **Tabel lengkap di Desktop (`hidden md:block`)** dan **Mobile Card View terstruktur di HP (`md:hidden`)** sehingga seluruh informasi (nama acara, kode nota, PIC, tanggal, nominal, status, dan tombol aksi) tampil lega, rapi, dan mudah dibaca tanpa harus menggeser tabel ke kanan-kiri.
2. **Zero Horizontal Overflow:**
   - Tidak boleh ada elemen yang meluber keluar layar pada lebar `360px–430px`.
   - Teks panjang (nama acara, lokasi, keterangan) menggunakan `break-words` / `line-clamp` yang terukur; angka menggunakan `tabular-nums whitespace-nowrap`.
3. **Form & Modal Nyaman di Layar Kecil:**
   - Semua modal (`DialogContent`) memiliki `w-[calc(100vw-1.5rem)] max-h-[90dvh] overflow-y-auto` agar tidak pernah terpotong di HP.
   - Grid form memakai `grid-cols-1 sm:grid-cols-2` sehingga input tidak menyempit di HP.
   - Tombol aksi memiliki tinggi sentuh nyaman (`min-h-9` / `h-9`–`h-10`) dan tersusun rapi (`flex-wrap` atau full-width di HP).
4. **Toolbar & Pagination Adaptif:**
   - Pastikan `TableToolbar` dan `TablePagination` (dari Tahap 05) otomatis menumpuk rapi di mobile: input search `w-full`, dropdown filter sejajar 2 kolom, dan kontrol pagination tidak meluber.

---

## 2. Shell Navigasi (`Topbar` & `Sidebar` Mobile)

- **`src/components/layout/topbar.tsx`:**
  - Di layar mobile (`< md`), susun topbar ringkas dalam 1 baris bersih: tombol buka Sidebar (hamburger), `BranchSwitcher` dengan `max-w` terukur agar tidak mendorong tombol keluar, dan menu/ikon user ringkas (nama terpotong rapi `truncate max-w-[110px]` atau inisial/ikon + tombol keluar).
- **`src/components/layout/app-sidebar.tsx`:**
  - Pastikan drawer mobile menutup otomatis saat link menu diklik (`onNavigate`), scroll vertikal lancar jika menu panjang, dan tombol `Keluar` tetap mudah dijangkau.

---

## 3. Spesifikasi Tampilan per Halaman (Semua Data Tetap Utuh)

### A. Operasional & Sewa (Full Mobile Card View)

1. **`/prospek` (`src/app/(dashboard)/prospek/page.tsx`)**
   - **Mobile Card (`md:hidden`):**
     - Baris atas: **Nama Acara** (bold) + Badge Status Prospek.
     - Isi kartu: `PIC: <nama>` + tombol pintas **WA**, Instansi, Estimasi Tanggal Sewa, Kebutuhan Produk, Sumber Prospek & Catatan (jika ada).
     - Footer kartu: Tombol **Buat Pesanan** (utama) + tombol Edit/Hapus sesuai hak akses.

2. **`/pemesanan` (`src/app/(dashboard)/pemesanan/page.tsx`)**
   - **Mobile Card (`md:hidden`):**
     - Baris atas: **Nama Acara** (bold) + Badge Status Pemesanan.
     - Sub-header: `Kode Nota` (`font-mono`) + tombol **Copy 1-klik** + badge Asal/Tarif.
     - Isi kartu: `PIC: <nama>` + tombol **WA**, Lokasi, Jadwal Mulai → Selesai (`durasi_hari` hari), serta blok ringkas **Total Biaya** & **Terbayar** (`tabular-nums`).
     - Footer kartu: Tombol **Nota**, **Edit**, dan **Tandai Gagal / Hapus** (Owner).
   - **Form Buat & Edit Pemesanan:** Grid 1 kolom di HP; tiap baris item produk tersusun vertikal rapi (dropdown produk full-width, lalu qty + diskon item + subtotal sejajar rapi di bawahnya).

3. **`/pembayaran` (`src/app/(dashboard)/pembayaran/page.tsx`)**
   - **Tabel Atas (*Menunggu Pembayaran / Lunas*) → Mobile Card (`md:hidden`):**
     - Header: **Nama Acara** + Badge Status.
     - Sub-header: `Kode Nota` + Copy + `PIC: <nama>`.
     - Grid 3 kolom ringkas: `Total Biaya` | `Terbayar` | `Sisa` (`tabular-nums`).
     - Footer: Tombol **Bayar / Pelunasan**, **Nota**, **Kunci Sponsor** (jika Rp 0), **Batal DP**.
   - **Tabel Bawah (*Riwayat Pembayaran*) → Mobile Card (`md:hidden`):**
     - Header: Tanggal & Jam Bayar + Badge Jenis (`DP` / `Cicilan` / `Pelunasan`) + Badge Status (`Valid` / `DP Hangus`).
     - Isi: **Nama Acara** & `Kode Nota`, Metode Pembayaran, Keterangan (jika ada), dan **Nominal** besar & tegas (`tabular-nums`).
     - Footer (khusus Owner): Tombol **Edit** & **Hapus**.

4. **`/transaksi` (`src/app/(dashboard)/transaksi/page.tsx`)**
   - **Mobile Card (`md:hidden`):**
     - Header: **Nama Acara** (bold) + Badge Status (`Sudah DP` / `Berlangsung` / `Selesai` / `Dibatalkan`).
     - Sub-header: `Kode Nota` + Copy + `PIC: <nama>`.
     - Isi: Lokasi acara, Jadwal Mulai → Selesai, ringkasan unit disewa, dan status pembayaran/nominal.
     - Footer: Tombol aksi sesuai status (`Mulai Sewa` / `Selesaikan` / `Lihat Bagi Hasil` langsung ke `[id]` / `Batalkan Selesai` khusus Owner).

---

### B. Keuangan & Audit (Full Mobile Card View)

5. **`/pembagian-hasil` (`src/app/(dashboard)/pembagian-hasil/page.tsx`)**
   - 4 kartu KPI menggunakan `grid-cols-2 lg:grid-cols-4`.
   - Tab `Daftar Transaksi` & Tab `Rekap Pembayaran` keduanya memiliki **Mobile Card View (`md:hidden`)**:
     - Kartu Daftar Transaksi: **Nama Acara**, `Kode Nota`, Tanggal, Badge Status Pembayaran, Total Pendapatan Bersih, Gaji / Dividen / Kas, dan tombol **Lihat Detail** (full-width di HP).
     - Kartu Rekap Pembayaran (Gaji, Bensin, Dividen): Nama penerima, grid 3 kolom (`Total Hak` | `Sudah Dibayar` | `Sisa Belum Dibayar`).

6. **`/pembagian-hasil/[id]` (`src/app/(dashboard)/pembagian-hasil/[id]/page.tsx`)**
   - Ringkasan Pool (`Pendapatan Bersih`, `Pool Gaji`, `Pool Dividen`, `Pool Kas`): `grid-cols-2 lg:grid-cols-4`.
   - Daftar **Gaji Karyawan**, **Reimburse Bensin**, **Dividen Pemilik**, dan **Ringkasan Total Hak per Orang**:
     - Desktop (`hidden md:block`): tabel penuh seperti sekarang.
     - Mobile (`md:hidden`): **Card List** per baris dengan nama penerima, peran/produk, porsi `%`, nominal tegas, status *Dibayar / Belum*, dan tombol **Tandai Dibayar** / **Batalkan (Undo)**.
   - Modal **Ubah Komposisi Gaji / Dividen** & **Ubah Skema Pool**: tiap penerima/komponen tersusun sebagai mini-card vertikal di HP (input `%` dan input `Rp` berdampingan 2 kolom yang lega).

7. **`/pengeluaran` (`src/app/(dashboard)/pengeluaran/page.tsx`)**
   - **Mobile Card (`md:hidden`):**
     - Baris atas: Tanggal + Badge Kategori + Badge Sumber (`Mandiri` / `Dari Transaksi`).
     - Isi: Deskripsi/keterangan lengkap + Nominal (`tabular-nums`).
     - Footer (khusus Owner & Mandiri): Tombol **Edit** & **Hapus**.

8. **`/kas` (`src/app/(dashboard)/kas/page.tsx`)**
   - Kartu ringkasan Saldo Kas, Total Masuk, Total Keluar: `grid-cols-1 sm:grid-cols-3`.
   - **Mobile Card (`md:hidden`):**
     - Baris atas: Tanggal + Badge Jenis (`Masuk` hijau / `Keluar` merah) + Badge Sumber (`Manual` / `Auto: Bagi Hasil` / `Auto: Pengeluaran`).
     - Isi: Keterangan lengkap + Nominal besar (`+Rp ...` / `-Rp ...`).
     - Footer (khusus Owner & Manual): Tombol **Edit** & **Hapus**.

9. **`/riwayat` (`src/app/(dashboard)/riwayat/page.tsx`)**
   - **Mobile Card Timeline (`md:hidden`):**
     - Baris atas: Waktu + Badge Modul + Badge Aksi.
     - Isi: Pelaku & Role, Objek (`entity_label`), Ringkasan 1 kalimat, kotak kutipan **Alasan** (jika ada).
     - Footer: Tombol **Lihat Perubahan**.
   - **Modal Detail *Before vs After*:** Pada layar `< md`, panel **Sebelum** dan **Sesudah** otomatis bertumpuk vertikal (`grid-cols-1 md:grid-cols-2`) agar teks nilai tidak terpotong.

---

### C. Master Data, Aset, Dashboard, Nota, & Laporan

10. **`/` (Dashboard — `src/app/(dashboard)/page.tsx`)**
    - Blok *Perlu Perhatian Hari Ini* (dari Tahap 08) & kartu KPI memakai `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`.
    - Grafik/chart tetap dalam `ResponsiveContainer width="100%"` dengan tinggi proporsional di HP (`h-[240px] sm:h-[300px]`).

11. **`/produk` & `/stok`**
    - **`/produk` (Mobile Card):** Nama Produk + Kode + Kategori + Status Aktif, Harga Asli (coret jika aktif) + Tarif Umum (1 hr / ≥2 hr) & Tarif Unsoed (1 hr / ≥2 hr), Nilai Aset, tombol Edit.
    - **`/stok`:** Perbaikan kolom berbasis tanggal + Mobile Card View lengkap dikerjakan sekaligus di **Tahap 11** agar tidak kerja dua kali (di Tahap 09 cukup pastikan tidak ada overflow horizontal).

12. **`/cabang`, `/pemilik`, `/karyawan`, `/akun`, `/kepemilikan-aset`**
    - Masing-masing memakai **Mobile Card (`md:hidden`)** yang menampilkan seluruh atribut penting dan tombol aksinya dengan rapi.
    - Khusus **`/kepemilikan-aset`**: di mobile ditampilkan sebagai kartu **per Produk** dengan daftar pemilik & persentasenya di dalam kartu (jauh lebih mudah dibaca daripada matriks lebar).

13. **`/laporan` (`src/app/(dashboard)/laporan/page.tsx`)**
    - Kartu KPI ringkasan: `grid-cols-2 lg:grid-cols-4`.
    - Tabel rekap keuangan multi-kolom dibungkus container `overflow-x-auto` dengan scrollbar halus + hint kecil di mobile (`"Geser tabel ke samping →"`) dan kolom pertama sticky/tegas agar **100% kolom angka tetap utuh** tanpa terpotong.

14. **`NotaModal` (`src/components/nota/nota-modal.tsx`)**
    - Header modal adaptif: judul + kode nota + Copy di atas, tombol **Download JPG** & **Download PDF** sejajar rapi di bawahnya pada layar mobile.
    - Area pratinjau Nota dibungkus `overflow-x-auto` agar layout Nota A4/dokumen tetap proporsional saat dilihat di HP dan hasil export **PDF & JPG** tetap tajam dan konsisten di semua device.

---

## 4. Rencana Perubahan File Kode

1. **`src/components/layout/topbar.tsx`** & **`src/components/layout/app-sidebar.tsx`** (Edit — polish responsif mobile).
2. **`src/components/ui/dialog.tsx`** (Edit — pastikan default `max-h-[90dvh] overflow-y-auto` dan margin aman di layar kecil).
3. **`src/components/ui/table-toolbar.tsx`** & **`src/components/ui/table-pagination.tsx`** (Edit — pastikan layout mobile rapi tanpa overflow).
4. **`src/components/nota/nota-modal.tsx`** (Edit — header tombol & wrapper preview adaptif di mobile).
5. **Halaman Operasional:** `/prospek`, `/pemesanan`, `/pembayaran`, `/transaksi` (tambah Mobile Card View `md:hidden` + form stack 1 kolom di HP).
6. **Halaman Keuangan & Audit:** `/pembagian-hasil`, `/pembagian-hasil/[id]`, `/pengeluaran`, `/kas`, `/riwayat`, `/laporan` (tambah Mobile Card View `md:hidden` / scroll hint rapi untuk `/laporan`).
7. **Halaman Master & Aset:** `/stok`, `/produk`, `/cabang`, `/pemilik`, `/karyawan`, `/akun`, `/kepemilikan-aset` (tambah Mobile Card View `md:hidden`).

---

## 5. Checklist Verifikasi Multi-Device

- [ ] Uji di viewport **Mobile (`375px` & `414px`)**: seluruh halaman bebas horizontal overflow yang tidak diinginkan, tidak ada teks/tombol yang saling menumpuk, dan **tidak ada data penting yang hilang**.
- [ ] Uji di viewport **Tablet (`768px` & `1024px`)**: transisi dari Card View ke Tabel berjalan mulus tanpa ruang kosong janggal.
- [ ] Uji di viewport **Desktop (`1280px` & `1440px`)**: seluruh tampilan tabel, toolbar, dan sidebar tetap tajam, lega, dan profesional.
- [ ] Seluruh modal form (Buat/Edit Pemesanan, Pembayaran, Pengeluaran, Kas, Produk, Ubah Komposisi) dapat diisi & disubmit dengan nyaman di layar HP tanpa tombol simpan terpotong.
- [ ] Download **Nota PDF & JPG** tetap menghasilkan dokumen yang rapi dan identik baik saat diklik dari HP maupun Desktop.
- [ ] Build verifikasi terisolasi (`$env:NEXT_DIST_DIR=".next-verify"; npm run build`) lulus 100% tanpa error TypeScript/ESLint, lalu bersihkan `.next-verify` dan `tsconfig.json`.
