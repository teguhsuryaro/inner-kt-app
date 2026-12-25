# 11 — Kalender Ketersediaan Stok & Perbaikan Akurasi `/stok` per Tanggal

**Urutan Eksekusi:** Tahap 11 dari 11 — Tahap Penutup Revisi 01 (Prasyarat: `01`–`10` sudah selesai, khususnya revamp `/kalender` di Tahap 08 dan pola Mobile-First di Tahap 09).  
**Migrasi SQL:** Tidak ada (seluruh data sudah tersedia di `stok_cabang`, `produk`, `pemesanan`, dan `pemesanan_item`).  
**Tujuan:** Menghilangkan angka "Terkunci DP" yang menyesatkan di `/stok` (karena sebelumnya menjumlahkan booking beda tanggal) dengan menghadirkan **Tab Kalender Ketersediaan Stok** di `/kalender` serta **pemilih tanggal ketersediaan** di `/stok`.

---

## 1. Perbaikan Logika Ketersediaan Stok (Berbasis Tanggal)

### Masalah Sebelumnya
Di `src/app/(dashboard)/stok/page.tsx`, seluruh pesanan berstatus `sudah_dp` dan `berlangsung` dijumlahkan tanpa memfilter tanggalnya. Akibatnya, dua acara di tanggal berbeda yang tidak bentrok ikut dikurangkan sekaligus dari stok fisik.

### Aturan Perhitungan Baru (Helper Terpusat `src/lib/stock-calendar.ts`)
1. **Unit Layak Sewa:**
   - `layakSewa = Math.max(0, total_stok - stok_rusak_maintenance)` (mengikuti `selectedBranchId`: jika spesifik cabang → stok cabang itu; jika `"all"` → agregasi seluruh cabang).
2. **Booking yang Mengunci Stok pada Tanggal `D`:**
   - Hanya menghitung pemesanan dengan `status IN ("sudah_dp", "berlangsung")` (karena `menunggu_dp` belum mengunci stok, dan `selesai` / `gagal` / `batal_customer` sudah selesai/batal).
   - Sebuah pemesanan terhitung memakai unit pada tanggal `D` jika rentangnya beririsan dengan hari `D`:
     `parseISO(tanggal_mulai) <= endOfDay(D)` **DAN** `parseISO(tanggal_selesai) >= startOfDay(D)`.
3. **Sisa Tersedia pada Tanggal `D`:**
   - `terpakai = SUM(jumlah_unit)` dari semua booking aktif yang beririsan dengan hari `D` untuk produk (dan cabang) tersebut.
   - `sisaTersedia = Math.max(0, layakSewa - terpakai)`.
   - *(Pendekatan konservatif harian ini aman agar tim tidak salah janji; di panel detail tanggal tetap ditampilkan jam mulai–selesai tiap acara sehingga admin bisa melihat langsung bila ada sewa pagi & malam di hari yang sama.)*

---

## 2. Tab Baru di `/kalender`: `Ketersediaan Stok`

Pada `src/app/(dashboard)/kalender/page.tsx`:
1. **Tambahkan 2 Tab Utama di Bagian Atas Halaman:**
   - **Tab 1: `Jadwal Antar & Jemput`** (default, sesuai Tahap 08).
   - **Tab 2: `Ketersediaan Stok`** (juga bisa dibuka langsung via URL query `/kalender?tab=stok`).
2. **Kontrol di Tab `Ketersediaan Stok`:**
   - Dropdown **Pilih Produk** (default: produk aktif pertama, misal `Handy Talkie Baofeng BF-888s`).
   - Navigasi bulan (`<`, `Bulan Ini`, `>`).
   - Bar ringkas status stok produk terpilih: `Total Fisik`, `Rusak/Maintenance`, `Layak Sewa`.
   - **Legenda 3 Warna Ketersediaan:**
     - **Hijau (`emerald`):** Stok lega (`sisa > 30%` dari layak sewa)
     - **Amber (`amber`):** Stok menipis (`sisa 1%–30%` atau sebagian terpakai)
     - **Merah (`rose`):** Penuh / habis (`sisa === 0` dan `layakSewa > 0`)
3. **Tampilan Grid Kalender Stok (Desktop & Mobile):**
   - Di setiap sel tanggal langsung tampil angka **`Sisa: X`** (atau `X/Y` di desktop, angka sisa + warna latar lembut di mobile) sehingga 1 bulan penuh langsung terbaca dalam sekali lirik.
   - Jika ada booking pada tanggal tersebut, tampilkan indikator kecil jumlah acara (misal `2 acara`).
4. **Panel Detail Tanggal Terpilih (Samping di Desktop, Bawah + Auto-Scroll di Mobile):**
   - Header tanggal (misal *"Sabtu, 24 Oktober 2026"*).
   - 3 kotak metrik mini: **`Layak Sewa`** | **`Terpakai`** | **`Sisa Tersedia`** (`tabular-nums`).
   - **Daftar Acara yang Memakai Produk Ini di Tanggal Tersebut:**
     - **Nama Acara** (bold), `Kode Nota`, jumlah unit dipakai (misal `25 unit`), jam mulai–selesai (`08:00 – 17:00`), badge status (`Sudah DP` / `Berlangsung`), dan nama cabang (jika filter `Semua Cabang`).
     - Jika kosong: pesan bersih *"Belum ada booking pada tanggal ini — seluruh X unit tersedia."*
   - **Ringkasan Produk Lain di Tanggal yang Sama (Opsional Ringkas):** Di bawah daftar acara, tampilkan list mini sisa unit produk aktif lainnya pada tanggal tersebut agar user tidak perlu bolak-balik ganti dropdown kalau customer bertanya 2 produk sekaligus (misal HT + Earphone).

---

## 3. Perbaikan Halaman `/stok` (`src/app/(dashboard)/stok/page.tsx`)

1. **Tambahkan Pemilih Tanggal di Bagian Atas (`Cek Ketersediaan Tanggal`):**
   - Default otomatis ke **Hari Ini** (`format(new Date(), "yyyy-MM-dd")`), dilengkapi tombol cepat `Hari Ini` & `Besok`.
   - Di sebelahnya, tambahkan tombol pintas **`Buka Kalender Stok →`** yang mengarah ke `/kalender?tab=stok`.
2. **Perbarui Kolom Tabel & Mobile Card `/stok` agar 100% Jelas:**
   - `Produk & Cabang`
   - `Total Fisik`
   - `Rusak / Maintenance`
   - `Layak Sewa` (`Total − Rusak`)
   - **`Terpakai (<tanggal terpilih>)`** — lengkap dengan keterangan jumlah acara (misal `25 unit (1 acara)`).
   - **`Sisa Tersedia`** — dengan badge warna jelas (Hijau / Amber / Merah).
   - `Aksi` (Edit Stok Fisik khusus `owner` / `admin_cabang`).
3. **Tetap Aman untuk `karyawan`:**
   - Role `karyawan` tetap dapat melihat `/stok` (read-only tanpa tombol Tambah/Edit) dan menggunakan Tab `Ketersediaan Stok` di `/kalender` untuk membantu menjawab pertanyaan ketersediaan unit di lapangan.

---

## 4. Rencana Perubahan File Kode

1. **`src/lib/stock-calendar.ts`** (Baru — helper murni untuk menghitung `layakSewa`, `terpakai`, `sisaTersedia`, dan daftar booking per produk & tanggal).
2. **`src/app/(dashboard)/kalender/page.tsx`** (Edit — tambah 2 Tab `Jadwal Antar & Jemput` & `Ketersediaan Stok`, dukung query `?tab=stok`, grid kalender stok berkode warna, & panel detail acara + sisa produk lain pada tanggal terpilih).
3. **`src/app/(dashboard)/stok/page.tsx`** (Edit — ganti perhitungan lama yang menjumlahkan semua tanggal dengan perhitungan berbasis tanggal terpilih + date picker + tombol pintas `Buka Kalender Stok →` + Mobile Card View).

---

## 5. Checklist Verifikasi

- [ ] Dua pemesanan `sudah_dp` di tanggal berbeda (misal 10 Nov & 20 Nov) tidak lagi saling menjumlahkan/mengurangi stok di hari lain.
- [ ] Di `/kalender?tab=stok`, memilih produk langsung mewarnai setiap tanggal bulan tersebut (Hijau/Amber/Merah) sesuai sisa stok akurat.
- [ ] Klik tanggal di Kalender Stok menampilkan rincian `Layak Sewa`, `Terpakai`, `Sisa Tersedia`, daftar acara + jam sewanya, serta ringkasan sisa produk lain di tanggal tersebut.
- [ ] Di `/stok`, mengganti tanggal pada *Cek Ketersediaan Tanggal* langsung memperbarui kolom `Terpakai` & `Sisa Tersedia` secara akurat.
- [ ] Klik tombol `Buka Kalender Stok →` di `/stok` langsung membuka `/kalender` pada tab `Ketersediaan Stok`.
- [ ] Login sebagai `karyawan`: dapat menggunakan Tab `Ketersediaan Stok` di `/kalender` dan cek tanggal di `/stok` (tetap read-only tanpa tombol ubah stok fisik).
- [ ] Tampilan bersih & nyaman di Desktop maupun Mobile (`375px`) tanpa horizontal overflow.
- [ ] Build verifikasi terisolasi (`$env:NEXT_DIST_DIR=".next-verify"; npm run build`) lulus 100%, lalu bersihkan `.next-verify` dan `tsconfig.json`.
