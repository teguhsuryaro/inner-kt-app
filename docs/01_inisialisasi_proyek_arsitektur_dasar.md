# 01 - Inisialisasi Proyek & Arsitektur Dasar (Inner KT)

> **Catatan untuk AI Agent:** Baca `docs/00-panduan-eksekusi-agent.md` terlebih dahulu. Pastikan seluruh inisialisasi dilakukan langsung di **root folder** (jangan buat folder baru di dalam root).

---

## 1. Tujuan Tahap Ini
Menyiapkan fondasi aplikasi web **Inner KT** menggunakan Next.js (App Router), TypeScript, Tailwind CSS, Shadcn/UI, konfigurasi koneksi Supabase, sistem autentikasi, serta tata letak (*layout*) utama dengan navigasi sidebar sesuai modul pada spesifikasi.

---

## 2. Langkah Eksekusi untuk AI Agent

### A. Inisialisasi Next.js di Root Folder
1. Periksa isi *root folder* saat ini (pastikan hanya ada folder `docs/` atau file konfigurasi editor).
2. Inisialisasi proyek Next.js langsung di direktori saat ini (`.`):
   - Gunakan TypeScript, ESLint, Tailwind CSS, `src/` directory, App Router (`@/*` import alias).
   - Jika `create-next-app` menolak karena folder `docs/` sudah ada, buat file `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, dan struktur `src/` secara langsung dan instal dependensi yang dibutuhkan:
     - `next`, `react`, `react-dom`
     - `@supabase/supabase-js`, `@supabase/ssr`
     - `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority`
     - `zod`, `react-hook-form`, `@hookform/resolvers`
     - `date-fns`, `recharts`
3. Inisialisasi **Shadcn/UI** dan tambahkan komponen dasar yang akan sering dipakai:
   - `button`, `card`, `input`, `label`, `table`, `badge`, `dialog`, `select`, `textarea`, `tabs`, `dropdown-menu`, `separator`, `sheet`, `toast` (atau `sonner`), `alert`, `calendar`, `popover`.

### B. Struktur Folder Aplikasi (`src/`)
Buat struktur folder yang rapi dan modular:
```text
src/
├── app/
│   ├── (auth)/
│   │   └── login/page.tsx
│   ├── (dashboard)/
│   │   ├── layout.tsx               # Sidebar + Topbar + Branch Filter Context
│   │   ├── page.tsx                 # Dashboard Utama
│   │   ├── cabang/page.tsx
│   │   ├── pemilik/page.tsx
│   │   ├── karyawan/page.tsx
│   │   ├── produk/page.tsx
│   │   ├── stok/page.tsx
│   │   ├── kepemilikan-aset/page.tsx
│   │   ├── prospek/page.tsx
│   │   ├── customer/page.tsx
│   │   ├── pemesanan/page.tsx
│   │   ├── pembayaran/page.tsx
│   │   ├── transaksi/page.tsx
│   │   ├── pengeluaran/page.tsx
│   │   ├── pembagian-hasil/page.tsx
│   │   ├── kas/page.tsx
│   │   └── laporan/page.tsx
│   └── layout.tsx
├── components/
│   ├── layout/
│   │   ├── app-sidebar.tsx
│   │   ├── topbar.tsx
│   │   └── branch-switcher.tsx
│   └── ui/                          # Komponen Shadcn/UI
├── lib/
│   ├── supabase/
│   │   ├── client.ts                # Browser client
│   │   ├── server.ts                # Server client
│   │   └── middleware.ts            # Session & Auth protection
│   ├── formatters.ts                # Format Rupiah (Rp), tanggal Indonesia, persentase
│   └── constants.ts                 # Konstanta 45% gaji, 50% dividen, 5% kas
├── types/
│   └── database.ts                  # TypeScript interfaces seluruh entitas
└── middleware.ts
```

### C. Konfigurasi Supabase & Autentikasi
1. Buat utilitas `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, dan `src/middleware.ts` untuk memproteksi seluruh rute di dalam `(dashboard)` agar hanya pengguna yang sudah *login* yang dapat mengaksesnya.
2. Buat halaman `/login` yang bersih, profesional, dan menggunakan identitas **Inner KT — Kanal Tiga Internal System**.
3. Buat `BranchContext` (React Context) di dalam `(dashboard)/layout.tsx` agar pengguna (`owner`) dapat memilih **"Semua Cabang"** atau memilih **cabang tertentu** sebagai filter global aplikasi, sementara `admin_cabang` otomatis terkunci pada cabangnya sendiri.
4. Buat file `.env.example` berisi:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

---

## 3. Panduan Manual yang Harus Diberikan ke Pengguna Setelah Selesai
Setelah seluruh kode di atas selesai dibuat dan bebas *error*:
1. Minta pengguna membuat proyek baru di **Supabase** (jika belum ada).
2. Minta pengguna menyalin `.env.example` menjadi `.env.local` dan mengisi `NEXT_PUBLIC_SUPABASE_URL` serta `NEXT_PUBLIC_SUPABASE_ANON_KEY` dari pengaturan API proyek Supabase mereka.
3. Konfirmasi bahwa pengguna siap lanjut ke `docs/02-skema-database-dan-rls.md`.