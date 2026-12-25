# 08 — Redesign UI Clean (Non-Slop), Revamp Kalender, & UX Mobile

**Urutan Eksekusi:** Tahap 8 dari 11 (Prasyarat: `01`–`07` sudah selesai).  
**Sifat Perubahan:** Perbaikan fondasi tipografi & warna (*design tokens*), pembaruan total tampilan `/kalender` (termasuk status `selesai` bertanda warna berbeda + responsif desktop & mobile), blok "Perlu Perhatian" di Dashboard, serta memastikan seluruh modal form lama memakai `preventOutsideClose`. Tidak ada migrasi database baru.

---

## 1. Perbaikan Fondasi UI (Clean, Modern, Bukan Slop AI)

### A. Perbaikan Bug Font & Tipografi (`src/app/layout.tsx` & `src/app/globals.css`)
**Masalah saat ini:** `layout.tsx` belum memuat webfont apa pun dan `globals.css` mendefinisikan `--font-sans: var(--font-sans);` (referensi melingkar), sehingga seluruh aplikasi jatuh ke font serif default browser (**Times New Roman**).

**Solusi:**
1. Muat font via `next/font/google` di `src/app/layout.tsx`:
   - **`Plus_Jakarta_Sans`** (`weights: ["400", "500", "600", "700"]`, variable: `--font-jakarta`) — sangat bersih, modern, dan enak dibaca untuk antarmuka bahasa Indonesia.
   - **`JetBrains_Mono`** (`weights: ["400", "500", "600"]`, variable: `--font-mono`) — khusus untuk **Kode Nota** (`KT-YYYYMMDD-XXXX`) dan angka/nominal penting.
2. Pasang `${plusJakartaSans.variable} ${jetbrainsMono.variable}` pada elemen `<html>`.
3. Perbarui `@theme inline` di `src/app/globals.css`:
   - `--font-sans: var(--font-jakarta), ui-sans-serif, system-ui, sans-serif;`
   - `--font-heading: var(--font-jakarta), ui-sans-serif, system-ui, sans-serif;`
   - `--font-mono: var(--font-mono), ui-monospace, monospace;`
4. Terapkan `tabular-nums` pada tampilan nominal Rupiah dan kolom angka tabel agar digit selalu lurus rapi secara vertikal.

### B. Hierarki Permukaan & Palet Warna Kanal Tiga (`src/app/globals.css`)
Prinsip desain: **tenang, tajam, profesional, tanpa gradien norak, tanpa animasi berlebihan, dan nyaman dipakai berjam-jam**.
- **Kanvas halaman (`--background`):** Abu-putih lembut (`#F8FAFC` / `oklch(0.984 0.003 247.858)`) agar kartu putih terlihat terpisah rapi tanpa perlu shadow tebal.
- **Permukaan kartu (`--card`):** Putih bersih (`#FFFFFF`) dengan border halus (`#E2E8F0`) dan `shadow-xs` sangat tipis.
- **Warna Utama (`--primary`):** Charcoal elegan (`#111827` / `oklch(0.205 0.015 260)`).
- **Aksen Brand Halus:** Amber/Oranye Kanal Tiga (`#D97706` / `amber-500`) dipakai secara terukur (misal indikator aktif halus, highlight logo/badge penting, fokus input), bukan memenuhi seluruh layar.
- **Tabel & Header:** Header tabel dengan latar abu sangat lembut (`bg-muted/40`), ukuran font jelas (`13px–14px`), padding sel yang lega (*breathable*), dan hover row halus.

---

## 2. Revamp Kalender (`/kalender` — `src/app/(dashboard)/kalender/page.tsx`)

### A. Status `Selesai` Tampil Secara Default dengan Warna Berbeda
1. Ubah default state agar agenda dari pemesanan berstatus `selesai` **langsung tampil** (`statusFilter = "semua"`, mencakup `sudah_dp`, `berlangsung`, dan `selesai`).
2. Sediakan 2 kontrol filter yang ringkas dan jelas:
   - **Filter Status:** `Semua` | `Aktif Saja` (`sudah_dp`, `berlangsung`) | `Selesai Saja` (`selesai`)
   - **Filter Jenis:** `Semua` | `Antar` | `Jemput`
3. **Sistem 3 Warna + Legenda Jelas** (konsisten di *dot* mobile, *pill* desktop, dan kartu detail agenda):
   - **Antar (Aktif):** Biru (`bg-blue-50 text-blue-700 border-blue-200`, dot `bg-blue-500`)
   - **Jemput (Aktif):** Amber/Oranye (`bg-amber-50 text-amber-700 border-amber-200`, dot `bg-amber-500`)
   - **Selesai (`booking.status === "selesai"`):** Hijau lembut (`bg-emerald-50 text-emerald-700 border-emerald-200`, dot `bg-emerald-500`, disertai ikon centang `✓` dan label `Selesai`) — sehingga dalam sekali lirik langsung terlihat mana tugas yang masih harus dikerjakan dan mana yang sudah tuntas.
4. Tampilkan **bar legenda warna** tepat di atas grid kalender (`● Antar`, `● Jemput`, `● Selesai ✓`).

### B. Tampilan Enak Dibaca & Responsif (Desktop + Mobile)
- **Desktop (`lg:` ke atas):**
  - Grid kalender (7–8 kolom) berdampingan dengan panel detail agenda tanggal terpilih (4–5 kolom, `lg:sticky lg:top-6`).
  - Setiap *pill* di sel tanggal menampilkan: jam (`08:00`) + **Nama Acara** terpotong rapi (`truncate`) + indikator ikon/warna (Antar / Jemput / Selesai ✓).
  - Jika dalam 1 tanggal ada > 3 agenda, tampilkan `+N lainnya` yang jelas.
- **Mobile (`< lg`):**
  - Tambahkan toggle tampilan di bagian atas: **`Kalender`** (default) | **`Daftar Agenda`** (list kronologis bulan ini, sangat cepat dibaca sambil di jalan).
  - Pada mode `Kalender` di mobile:
    - Sel tanggal dibuat *compact* (`min-h-[54px]`) dengan angka tanggal tajam dan dot warna (biru/amber/hijau) di bawahnya agar seluruh bulan tidak memakan layar terlalu panjang.
    - Saat user men-tap sebuah tanggal, otomatis scroll halus (`scrollIntoView({ behavior: "smooth", block: "nearest" })`) ke panel detail agenda tanggal tersebut.
- **Kartu Detail Agenda (Desktop & Mobile):**
  - Baris atas: Jam besar & tegas (`08:00 WIB`, `font-mono tabular-nums`), badge jenis (`Antar` / `Jemput`), dan badge status (`Selesai ✓` / `Sudah DP` / `Berlangsung`).
  - Judul utama: **Nama Acara** (bold, mudah dibaca).
  - Sub-info terstruktur dengan ikon: Lokasi acara, daftar unit peralatan yang diantar/dijemput, `PIC: <nama>` + tombol pintas **WhatsApp** 1-klik, dan tombol **Buka Transaksi** (khusus non-karyawan).

---

## 3. Peningkatan UX Harian & Mobile

### A. Pastikan Seluruh Modal Form Eksisting Memakai `preventOutsideClose`
*(Prop `preventOutsideClose` di `DialogContent` sudah dibuat sejak Tahap 01 dan dipasang di modal-modal baru Tahap 02–04.)*  
Di Tahap 08 ini, pastikan juga modal form lama yang belum tersentuh (misal `/prospek`, `/produk`, `/cabang`, `/pemilik`, `/karyawan`) ikut mengaktifkan `<DialogContent preventOutsideClose>` agar konsisten di seluruh aplikasi. Modal pratinjau read-only (`NotaModal`, detail `/riwayat`) tetap boleh ditutup dengan klik area luar.

### B. Blok "Perlu Perhatian Hari Ini" di Dashboard (`src/app/(dashboard)/page.tsx` atau `dashboard/page.tsx`)
**Tujuan:** Memberi pandangan instan begitu owner/admin membuka aplikasi, tanpa perlu keliling mengecek satu per satu menu.

**Solusi:**
- Tambahkan strip/bar kartu ringkas **Perlu Perhatian** di bagian atas Dashboard (hanya muncul jika ada item yang perlu ditindaklanjuti, atau tampil tenang `"Semua operasional hari ini aman"` jika nol):
  1. **Jadwal Antar / Jemput Hari Ini** (jumlah agenda aktif hari ini → klik langsung ke `/kalender`).
  2. **Pesanan Menunggu DP** (jumlah pemesanan `menunggu_dp` → klik ke `/pembayaran`).
  3. **Bagi Hasil Belum Lunas** (jumlah transaksi bagi hasil belum dibayar → klik ke `/pembagian-hasil`).
- Tetap ringan (query ringkas sesuai `selectedBranchId`), tanpa membebani loading Dashboard.

*(Catatan: Tampilan Mobile Card View menyeluruh untuk `/transaksi`, `/pembagian-hasil`, dan seluruh halaman operasional/keuangan/master dikerjakan secara fokus di **Tahap 09**.)*

---

## 4. Rencana Perubahan File Kode

1. **`src/app/layout.tsx`** (Edit — muat `Plus_Jakarta_Sans` & `JetBrains_Mono`).
2. **`src/app/globals.css`** (Edit — perbaiki variabel font, warna permukaan kanvas vs kartu, aksen halus Kanal Tiga, dan utility `tabular-nums`).
3. **`src/app/(dashboard)/kalender/page.tsx`** (Edit — revamp total: default tampilkan `selesai` dengan warna hijau `✓`, legenda 3 warna, filter status & jenis, mode `Kalender` / `Daftar Agenda` di mobile, kartu detail bersih).
4. **`src/app/(dashboard)/page.tsx`** (Edit — tambah blok ringkas *Perlu Perhatian Hari Ini*).
5. **Modal form lama yang tersisa** (`/prospek`, `/produk`, `/cabang`, `/pemilik`, `/karyawan`) — pastikan memakai `preventOutsideClose`.

---

## 5. Checklist Verifikasi

- [ ] Seluruh website kini merender font **Plus Jakarta Sans** (tidak lagi Times New Roman) dan angka/kode nota menggunakan `tabular-nums` / **JetBrains Mono**.
- [ ] Kontras kanvas (`#F8FAFC`) dan kartu putih terlihat bersih, rapi, dan tidak terasa seperti template slop AI.
- [ ] Di `/kalender`, transaksi `selesai` langsung tampil secara default dengan warna **hijau lembut + ikon `✓`**, terpisah jelas dari **Antar (Biru)** dan **Jemput (Amber)**.
- [ ] Filter status (`Semua` / `Aktif Saja` / `Selesai Saja`) dan filter jenis (`Semua` / `Antar` / `Jemput`) di `/kalender` bekerja akurat.
- [ ] Di viewport mobile (~375px), `/kalender` nyaman digunakan (sel ringkas, auto-scroll ke detail tanggal, dan toggle `Daftar Agenda` berfungsi).
- [ ] Klik area luar modal pada form input/edit tidak lagi menutup modal secara tidak sengaja, sedangkan tombol `Batal` / `×` tetap berfungsi normal.
- [ ] Blok *Perlu Perhatian Hari Ini* di Dashboard menampilkan angka akurat sesuai cabang terpilih dan link-nya mengarah ke halaman yang tepat.
- [ ] Build verifikasi terisolasi (`$env:NEXT_DIST_DIR=".next-verify"; npm run build`) lulus 100% tanpa error, lalu bersihkan `.next-verify` dan `tsconfig.json`.
