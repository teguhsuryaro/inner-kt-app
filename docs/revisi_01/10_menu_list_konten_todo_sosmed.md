# 10 — Menu List Konten (To-Do List Konten Sosmed)

**Urutan Eksekusi:** Tahap 10 dari 11 (Prasyarat: `01`–`09` sudah selesai agar langsung mewarisi fondasi UI Clean, font Plus Jakarta Sans, `DialogContent preventOutsideClose`, & pola Mobile-First).  
**Migrasi SQL:** `supabase/migrations/014_konten_todo.sql`  
**Tujuan:** Menyediakan halaman to-do list konten yang **clean, ringan, global (lintas cabang), dan mudah dipakai dari HP maupun Desktop** agar karyawan, admin, dan owner bisa mencatat serta memantau ide konten sampai tayang.

---

## 1. Skema Database (`supabase/migrations/014_konten_todo.sql`)

```sql
-- ============================================================================
-- Inner KT - Menu List Konten (To-Do List Konten Sosmed Global)
-- Migration: 014_konten_todo.sql
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.konten_todo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  judul TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'ig_reels'
    CHECK (platform IN ('ig_reels', 'tiktok', 'ig_feed_story', 'youtube_shorts', 'lainnya')),
  status TEXT NOT NULL DEFAULT 'ide'
    CHECK (status IN ('ide', 'proses', 'siap_upload', 'sudah_upload')),
  target_tanggal DATE,
  catatan TEXT,
  link_referensi TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_konten_todo_status
  ON public.konten_todo (status);
CREATE INDEX IF NOT EXISTS idx_konten_todo_target_tanggal
  ON public.konten_todo (target_tanggal ASC NULLS LAST);

ALTER TABLE public.konten_todo ENABLE ROW LEVEL SECURITY;

-- Semua role internal (owner, admin_cabang, karyawan) bisa melihat, menambah, dan mengubah status/detail
DROP POLICY IF EXISTS "konten_todo_select" ON public.konten_todo;
CREATE POLICY "konten_todo_select" ON public.konten_todo
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "konten_todo_insert" ON public.konten_todo;
CREATE POLICY "konten_todo_insert" ON public.konten_todo
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "konten_todo_update" ON public.konten_todo;
CREATE POLICY "konten_todo_update" ON public.konten_todo
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (true);

-- Hapus hanya diizinkan untuk Owner atau pembuat item tersebut
DROP POLICY IF EXISTS "konten_todo_delete" ON public.konten_todo;
CREATE POLICY "konten_todo_delete" ON public.konten_todo
  FOR DELETE TO authenticated
  USING (
    created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'owner'
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.konten_todo TO authenticated;

COMMIT;
```

> [!IMPORTANT]
> **Panduan Manual User saat Eksekusi:**  
> Jalankan `014_konten_todo.sql` di **Supabase SQL Editor** sebelum mengetes halaman `/konten`.

---

## 2. Navigasi & Hak Akses

1. **Sidebar (`src/components/layout/app-sidebar.tsx`):**
   - Tambahkan item **`List Konten`** (`/konten`, ikon `ListTodo` dari `lucide-react`) di grup **Utama** tepat di bawah `Jadwal & Kalender`, dengan `allowedRoles: ALL_ROLES`.
2. **Route Guard (`src/components/layout/karyawan-route-guard.tsx`):**
   - Tambahkan `"/konten"` ke `KARYAWAN_ALLOWED_EXACT` agar role `karyawan` dapat mengakses `/konten` (sementara menu keuangan/operasional lain tetap terblokir).
3. **Global (Semua Cabang) & Ringan (Tanpa Friction Audit Log):**
   - Halaman `/konten` menampilkan daftar konten gabungan seluruh Kanal Tiga (tidak dipisah berdasarkan `selectedBranchId`).
   - Karena sifatnya to-do list kolaboratif ringan (bukan data keuangan/transaksi), perubahan status/centang konten **tidak** perlu modal alasan wajib maupun menulis ke `activity_logs` agar tetap cepat dan nyaman dipakai harian.

---

## 3. Desain UI & Alur Interaksi (`src/app/(dashboard)/konten/page.tsx`)

Prinsip: **clean, cepat, anti-ribet, dan sangat nyaman di HP maupun Desktop**.

1. **Ringkasan Status Mini (4 Kartu Ringkas — `grid-cols-2 lg:grid-cols-4`):**
   - **Ide** (netral/slate)
   - **Proses** (biru)
   - **Siap Upload** (amber)
   - **Sudah Upload** (hijau emerald)
   - Klik salah satu kartu bisa langsung memfilter daftar ke status tersebut.
2. **Bar Quick-Add di Bagian Atas:**
   - Input cepat: *"Tulis ide konten baru..."* + pilihan cepat Platform (`IG Reels`, `TikTok`, `IG Feed/Story`, `YT Shorts`, `Lainnya`) + tombol **`+ Tambah`** (tekan `Enter` langsung simpan sebagai status `Ide`).
   - Tombol sekunder **`Tambah Lengkap`** untuk membuka modal form detail (Judul, Platform, Status, Target Tanggal Upload opsional, Catatan/Skrip, Link Referensi/Drive).
3. **Filter & Pencarian Ringkas:**
   - Tab/chip status: **`Belum Upload`** *(default aktif, menampilkan `Ide` + `Proses` + `Siap Upload`)* | `Semua` | `Ide` | `Proses` | `Siap Upload` | `Sudah Upload`.
   - Dropdown filter Platform + kolom Search (judul / catatan / pembuat).
4. **Daftar Konten (Clean Card List — Nyaman di Desktop & HP):**
   - Urutan pintar: item belum upload tampil di atas (diurutkan berdasarkan `target_tanggal` terdekat lalu terbaru dibuat), item `Sudah Upload` tampil redup lembut dengan centang hijau di bagian bawah.
   - Setiap baris/kartu menampilkan:
     - **Checkbox / Tombol Centang Cepat** di kiri (klik untuk langsung tandai `Sudah Upload`, klik lagi untuk kembalikan ke `Siap Upload`).
     - **Judul Konten** (jelas & mudah dibaca; dicoret halus jika `Sudah Upload`).
     - **Badge Platform** + **Badge Target Tanggal** (muncul peringatan amber lembut jika melewati target tanggal dan belum diupload) + info `oleh <created_by_name>`.
     - **Catatan singkat** & **link referensi klik-langsung** (`target="_blank"`) jika diisi.
     - **Dropdown / Tombol Ganti Status 1-Klik** (`Ide` / `Proses` / `Siap Upload` / `Sudah Upload`) + tombol **Edit** + tombol **Hapus** (khusus pembuat / `owner`, dengan konfirmasi).

---

## 4. Rencana Perubahan File Kode

1. **`supabase/migrations/014_konten_todo.sql`** (Baru)
2. **`src/types/database.ts`** (Edit — tambah interface `KontenTodo`, tipe `KontenPlatform` & `KontenStatus`)
3. **`src/components/layout/app-sidebar.tsx`** (Edit — tambah menu `List Konten` di grup `Utama`)
4. **`src/components/layout/karyawan-route-guard.tsx`** (Edit — tambahkan `"/konten"` ke whitelist karyawan)
5. **`src/app/(dashboard)/konten/page.tsx`** (Baru — halaman to-do list konten clean & responsif)

---

## 5. Checklist Verifikasi

- [ ] Migrasi `014_konten_todo.sql` berhasil dijalankan di Supabase.
- [ ] Login sebagai `karyawan`, `admin_cabang`, dan `owner`: semua bisa melihat menu `List Konten` dan mengakses `/konten`.
- [ ] Quick-Add dengan Enter langsung menambah ide konten baru dengan status `Ide` dan nama pembuat otomatis terisi.
- [ ] Perubahan status 4 tahap (`Ide` → `Proses` → `Siap Upload` → `Sudah Upload`) bekerja 1-klik dan responsif.
- [ ] Karyawan dapat mengedit/mengubah status semua ide, namun hanya bisa menghapus item buatannya sendiri (sedangkan `owner` bisa menghapus item siapa saja).
- [ ] Tampilan bersih, rapi, dan bebas horizontal overflow di HP (`375px`) maupun Desktop (`1280px`).
- [ ] Build verifikasi terisolasi (`$env:NEXT_DIST_DIR=".next-verify"; npm run build`) lulus 100%, lalu bersihkan `.next-verify` dan `tsconfig.json`.
