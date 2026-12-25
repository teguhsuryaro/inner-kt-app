# 12 - Design System Soft-Pastel Kanal Tiga, Shell, Login, & Komponen UI Global

> **Tahap:** 12 dari 15 (Revisi 01 — Fase Redesign UI & Vibes)  
> **Migrasi SQL:** Tidak ada  
> **Aturan Mutlak:** **100% UI/Visual & Kerapihan.** Dilarang mengubah logic bisnis, query Supabase, rumus akuntansi, alur state, atau aturan RBAC.

---

## 1. Tujuan & Filosofi Visual ("Warm Soft-Pastel Kanal Tiga")

Mengubah kesan Inner KT dari *monokrom hitam-putih kaku* menjadi **Modern Soft-Pastel SaaS** yang cerah, *airy*, ramah di mata, dan terasa seperti produk profesional — **tanpa keluar dari identitas brand Kanal Tiga** (`#1F2937` Charcoal Slate & `#F8981C` Warm Amber-Orange dari `public/logo.svg`).

### Palet Warna & Token Desain (`src/app/globals.css`)
| Peran | Nilai / Karakter | Pemakaian |
|---|---|---|
| **Kanvas Utama (`--background`)** | `#F8F9FC` (Off-white sejuk sangat lembut) | Latar belakang halaman utama agar kartu putih bersih tampak mengambang halus |
| **Kartu / Permukaan (`--card`)** | `#FFFFFF` | Semua Card, Modal, Popover, Sidebar |
| **Teks Utama (`--foreground`)** | `#1F2937` (Charcoal Slate logo) | Judul, angka KPI, teks penting (tidak pakai hitam pekat `#000`) |
| **Teks Sekunder (`--muted-foreground`)** | `#64748B` (Cool Slate lembut) | Deskripsi, subjudul, label tabel |
| **Aksen Brand / Primary (`--primary`)** | `#EA8409` / `#F59E0B` (Warm Amber Kanal Tiga) | Tombol aksi utama (`Masuk`, `+ Buat`, `Simpan`), focus ring, highlight aktif |
| **Hover Primary** | `#D97706` (Amber gelap hangat) | State hover tombol utama |
| **Border & Divider (`--border`)** | `#E9EDF4` (Sangat tipis & lembut) | Garis tepi kartu, input, pemisah tabel |
| **Pastel Semantik** | Amber `#FFF7ED` • Mint `#ECFDF5` • Sky `#EFF6FF` • Lavender `#F5F3FF` • Rose `#FFF1F2` | KPI tint, status badge, kolom Kanban, agenda kalender, kotak notifikasi |

### DNA Bentuk, Tipografi, & Micro-Ornamen
- **Radius lembut:** `--radius: 0.75rem` (`rounded-2xl` pada Card/Dialog utama, `rounded-xl` pada tombol/input/item sidebar, `rounded-full` pada badge/pill status).
- **Shadow halus & *airy*:** `shadow-[0_2px_10px_-2px_rgba(31,41,55,0.05),0_1px_3px_0_rgba(31,41,55,0.03)]` (bukan border tebal).
- **Tipografi ekspresif & rapi:**
  - Heading utama menggunakan `Plus Jakarta Sans` *bold* dengan `tracking-tight`, disandingkan subjudul ramah.
  - Seluruh angka finansial & statistik memakai `tabular-nums` agar rata dan mudah dipindai.
  - Kode nota & angka teknis memakai `JetBrains Mono`.

---

## 2. Ruang Lingkup File yang Diubah

### A. Token Global & Utility (`src/app/globals.css`)
1. Perbarui variabel `:root` sesuai palet **Warm Soft-Pastel Kanal Tiga** di atas.
2. Tambahkan utility class halus bila diperlukan:
   - `.kt-card-hover`: transisi elevation sangat halus untuk kartu interaktif.
   - `.kt-pastel-wash-*`: gradasi radial/diagonal pastel super tipis untuk latar sudut KPI card (terinspirasi referensi Fluento).
   - Pastikan `.no-scrollbar` tetap tersedia untuk tab horizontal mobile.

### B. Komponen UI Primitif Global (`src/components/ui/*`)
Karena semua halaman memakai komponen ini, menyelaraskan komponen pusat otomatis menyamakan **DNA seluruh aplikasi**:
1. **`src/components/ui/button.tsx`:**
   - Default/Primary button memakai warna brand Warm Amber (`bg-primary text-primary-foreground shadow-xs hover:bg-primary/90`) dengan sudut `rounded-xl`.
   - Outline/Secondary button memakai border lembut `border-border/90 bg-card hover:bg-muted/60 rounded-xl`.
   - Destructive button tetap merah yang jelas namun modern (`rounded-xl`).
2. **`src/components/ui/card.tsx`:**
   - `rounded-2xl border border-border/80 bg-card shadow-[0_2px_10px_-3px_rgba(31,41,55,0.05)]`.
   - Padding lega (`[--card-spacing:--spacing(4)] sm:[--card-spacing:--spacing(5)]`).
3. **`src/components/ui/badge.tsx`:**
   - Bentuk `rounded-full` dengan padding nyaman (`px-2.5 py-0.5 text-[11px] font-medium`), tanpa border kasar.
   - Tambahkan/haluskan varian pastel agar semua badge di seluruh halaman tampak lembut & seragam.
4. **`src/components/ui/input.tsx`, `textarea.tsx`, `select.tsx`:**
   - Sudut `rounded-xl`, latar lembut `bg-muted/30 focus:bg-card` (seperti input empuk pada referensi Scholarly), border tipis `border-border/90`, focus ring amber lembut `focus-visible:ring-primary/25`.
   - **Wajib pertahankan** proteksi `onWheel` pada `Input` bertipe `number` dari Tahap 01.
5. **`src/components/ui/tabs.tsx`:**
   - Pill bar lembut (`rounded-xl bg-muted/70 p-1 border border-border/60`), tab aktif putih bersih (`bg-card text-foreground shadow-xs rounded-lg`), tetap `max-w-full overflow-x-auto no-scrollbar` agar 100% aman di mobile.
6. **`src/components/ui/table.tsx`:**
   - Header tabel halus (`bg-muted/35 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground`), garis baris sangat tipis (`border-border/60`), hover baris lembut (`hover:bg-amber-50/35`).
7. **`src/components/ui/dialog.tsx` & `src/components/ui/confirm-dialog.tsx`:**
   - `DialogContent` menggunakan `rounded-2xl border-border/80 shadow-xl`, backdrop lembut (`bg-slate-900/35 backdrop-blur-[2px]`), dan z-index yang rapi agar `ConfirmDialog` yang dibuka dari atas modal tidak pernah tertimpa atau tumpang tindih.
   - **Wajib pertahankan** fitur `preventOutsideClose` dari Tahap 01.

### C. Shell Aplikasi (Sidebar & Topbar)
1. **`src/components/layout/app-sidebar.tsx`:**
   - Ubah gaya menu aktif dari blok hitam pekat menjadi **pill pastel amber lembut** (`bg-amber-50 text-amber-900 font-semibold`) dengan ikon amber (`text-amber-600`) dan indikator aksen lembut — ringan dan *airy* seperti referensi Flowio & Design Boards.
   - Lockup logo Kanal Tiga di atas dibuat lebih bersih dengan spacing lega.
   - Label grup navigasi lebih halus (`text-[10.5px] font-semibold uppercase tracking-widest text-muted-foreground/75`).
2. **`src/components/layout/topbar.tsx` & `src/components/layout/branch-switcher.tsx`:**
   - Topbar terang melayang halus (`bg-card/85 backdrop-blur-md border-b border-border/70`), tombol profil & switcher cabang bergaya `rounded-xl` yang rapi.
   - Pastikan dropdown profil tetap menggunakan `<DropdownMenuGroup>` untuk `<DropdownMenuLabel>` (tidak mengulang bug Base UI).

### D. Halaman Login (`src/app/login/page.tsx`)
Terinspirasi langsung dari referensi **Scholarly**:
- Kanvas terang cerah (`#F8F9FC`) dengan **elemen dekoratif geometris/blur pastel tipis** (lingkaran/cahaya lembut amber `#F8981C/10` & sky/slate tipis di latar — subtil, elegan, tidak norak).
- Kartu login putih melayang (`rounded-3xl shadow-xl border border-border/60`) dengan logo Kanal Tiga + sapaan tipografi hangat (*"Masuk ke Inner KT"*, *"Kelola operasional & keuangan Kanal Tiga dalam satu ruang."*).
- Input empuk (`rounded-xl`), tombol `Masuk` berwarna Warm Amber Kanal Tiga dengan shadow lembut, dan footer bersih.
- **Logic auth Supabase, redirect, error handling, dan validasi form TIDAK diubah sama sekali.**

---

## 3. Kriteria Selesai (Acceptance Criteria)
- [ ] Seluruh warna, radius, shadow, dan tombol di seluruh aplikasi otomatis mewarisi DNA *Warm Soft-Pastel Kanal Tiga*.
- [ ] Sidebar terasa ringan (tidak ada blok hitam solid), menu aktif tampil sebagai pill pastel amber lembut.
- [ ] Halaman `/login` tampil segar, ramah, dan berkarakter dengan elemen geometris tipis (bukan kotak hitam-putih polos).
- [ ] `ConfirmDialog` dan `Dialog` tampil seragam, tidak tumpang tindih, dan `preventOutsideClose` + `onWheel` tetap berfungsi.
- [ ] Lolos `npx tsc --noEmit`, `eslint`, dan isolated `next build`.
