# 01 - Sistem Riwayat Aktivitas / Audit Log (`activity_logs` & `/riwayat`)

> **Urutan:** Tahap 1 dari 11 (Fondasi wajib sebelum fitur Edit/Undo/Hapus & modal baru)  
> **Migrasi SQL:** `supabase/migrations/012_revisi_01_fondasi_audit_dan_tautan_kas.sql`  
> **Tujuan:** Menyiapkan fondasi Revisi 01 sekaligus: (1) tabel `activity_logs` (*immutable*) + helper `logActivity` + halaman `/riwayat`, (2) kolom penghubung `mutasi_kas.pengeluaran_id` (`ON DELETE CASCADE`) agar Tahap 02 & 04 langsung sinkron, serta (3) pengaman komponen dasar (`Input` anti-scroll angka & `Dialog` anti-salah-tutup overlay).

---

## 1. Skema Database (`supabase/migrations/012_revisi_01_fondasi_audit_dan_tautan_kas.sql`)

```sql
-- ============================================================================
-- Inner KT - Fondasi Revisi 01: Audit Log (Append-Only) + Tautan Kas-Pengeluaran
-- Migration: 012_revisi_01_fondasi_audit_dan_tautan_kas.sql
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  cabang_id UUID REFERENCES public.cabang(id) ON DELETE SET NULL,
  module TEXT NOT NULL,       -- 'pemesanan' | 'pembayaran' | 'transaksi' | 'pembagian_hasil' | 'pengeluaran' | 'kas' | 'master'
  action TEXT NOT NULL,       -- 'create' | 'edit' | 'delete' | 'undo' | 'status_change' | 'composition_change'
  entity_id TEXT,             -- UUID baris terkait (string agar fleksibel)
  entity_label TEXT NOT NULL, -- Label mudah dibaca, mis. 'KT-20261205-7045' atau 'Earphone HT'
  summary TEXT NOT NULL,      -- Ringkasan 1 kalimat Bahasa Indonesia
  reason TEXT,                -- Alasan perubahan yang diketik user (wajib untuk edit/hapus/undo)
  before_data JSONB,          -- Snapshot field relevan sebelum diubah
  after_data JSONB            -- Snapshot field relevan sesudah diubah
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at
  ON public.activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_module
  ON public.activity_logs (module);
CREATE INDEX IF NOT EXISTS idx_activity_logs_cabang_id
  ON public.activity_logs (cabang_id);

ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- SELECT: Owner melihat semua; Admin Cabang melihat cabangnya sendiri; Karyawan TIDAK bisa melihat
DROP POLICY IF EXISTS "activity_logs_select" ON public.activity_logs;
CREATE POLICY "activity_logs_select" ON public.activity_logs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role = 'owner'
          OR (
            p.role = 'admin_cabang'
            AND (public.activity_logs.cabang_id IS NULL OR public.activity_logs.cabang_id = p.cabang_id)
          )
        )
    )
  );

-- INSERT: Hanya user terautentikasi untuk aksi dirinya sendiri
DROP POLICY IF EXISTS "activity_logs_insert" ON public.activity_logs;
CREATE POLICY "activity_logs_insert" ON public.activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (actor_id = auth.uid());

-- TIDAK ADA policy UPDATE maupun DELETE -> Log bersifat APPEND-ONLY (Immutable)!

GRANT SELECT, INSERT ON public.activity_logs TO authenticated;

-- Tautan mutasi_kas -> pengeluaran (ON DELETE CASCADE)
-- Dipasang sejak Tahap 01 agar Batalkan Selesai (Tahap 02) & Edit/Hapus Pengeluaran (Tahap 04)
-- otomatis menjaga saldo Kas tetap sinkron tanpa baris kas yatim.
ALTER TABLE public.mutasi_kas
  ADD COLUMN IF NOT EXISTS pengeluaran_id UUID REFERENCES public.pengeluaran(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_mutasi_kas_pengeluaran_id
  ON public.mutasi_kas (pengeluaran_id)
  WHERE pengeluaran_id IS NOT NULL;

COMMENT ON COLUMN public.mutasi_kas.pengeluaran_id IS
  'Referensi ke pengeluaran sumber (jika mutasi kas dibuat otomatis dari pengeluaran mandiri atau bensin sponsor Rp 0). ON DELETE CASCADE menjaga saldo kas tetap sinkron.';

COMMIT;
```

---

## 2. Tipe & Helper Terpusat (`src/types/database.ts` & `src/lib/audit-log.ts`)

1. Tambahkan interface `ActivityLog` di `src/types/database.ts`, dan tambahkan `pengeluaran_id: string | null;` pada interface `MutasiKas`.
2. Pastikan insert `mutasi_kas` otomatis di `src/app/(dashboard)/pengeluaran/page.tsx` dan `src/app/(dashboard)/transaksi/page.tsx` (kasus bensin sponsor Rp 0) langsung mengisi `pengeluaran_id` sejak Tahap 01.
3. Buat `src/lib/audit-log.ts`:
   ```ts
   export type AuditModule =
     | "pemesanan"
     | "pembayaran"
     | "transaksi"
     | "pembagian_hasil"
     | "pengeluaran"
     | "kas"
     | "master";

   export type AuditAction =
     | "create"
     | "edit"
     | "delete"
     | "undo"
     | "status_change"
     | "composition_change";
   ```
   - Fungsi `logActivity(supabase, params)`:
     - Menerima `userProfile`, `cabangId`, `module`, `action`, `entityId`, `entityLabel`, `summary`, `reason`, `beforeData`, `afterData`.
     - Dibungkus `try/catch` agar kegagalan logging jaringan tidak membatalkan aksi utama yang sudah berhasil di DB (namun tetap log error di console bila gagal).
     - Menyediakan konstanta label Bahasa Indonesia untuk `AUDIT_MODULE_LABEL` dan `AUDIT_ACTION_LABEL` + warna badge masing-masing (`create` hijau, `edit` biru, `undo` amber, `delete` merah, `composition_change` ungu).

---

## 3. Halaman `/riwayat` & Navigasi Sidebar

1. **Sidebar (`src/components/layout/app-sidebar.tsx`):**
   - Tambahkan menu **`Riwayat Aktivitas`** (`/riwayat`, ikon `History` dari `lucide-react`) pada grup **Keuangan** (di bawah `Laporan`) dengan `allowedRoles: MANAGEMENT_ROLES` (otomatis tersembunyi dari `karyawan`, dan otomatis diblokir oleh `KaryawanRouteGuard`).
2. **Halaman `src/app/(dashboard)/riwayat/page.tsx`:**
   - **Filter Bar:**
     - Pencarian teks (`kode nota / ringkasan / pelaku / alasan`)
     - Filter **Modul** (`Semua`, `Pemesanan`, `Pembayaran`, `Transaksi`, `Pembagian Hasil`, `Pengeluaran`, `Kas`, `Master Data`)
     - Filter **Jenis Aksi** (`Semua`, `Buat`, `Edit`, `Hapus`, `Batalkan / Undo`, `Ubah Komposisi`, `Ubah Status`)
     - Filter **Rentang Tanggal** (`Semua`, `Hari Ini`, `7 Hari Terakhir`, `Bulan Ini`, `Custom`)
     - Mengikuti `BranchSwitcher` secara otomatis.
   - **Tabel Riwayat:**
     - Kolom: `Waktu`, `Pelaku & Role`, `Modul & Aksi`, `Objek & Ringkasan`, `Alasan`, `Detail`.
   - **Modal Detail Perubahan (*Before vs After*):**
     - Menampilkan ringkasan, waktu, pelaku, cabang, alasan perubahan, serta perbandingan berdampingan **Sebelum** vs **Sesudah** dalam format tabel key-value yang rapi & manusiawi (bukan raw JSON mentah yang susah dibaca, dengan format Rupiah/tanggal otomatis bila memungkinkan!).

---

## 4. Pengaman Komponen UI Dasar (Dipakai Otomatis di Tahap 02–08)

1. **Anti-Scroll Ubah Angka (`src/components/ui/input.tsx`):**
   - Tambahkan handler `onWheel` agar guliran mouse di atas input `type="number"` tidak mengubah nominal secara tidak sengaja:
     ```tsx
     onWheel={(e) => {
       if (type === "number") e.currentTarget.blur();
       onWheel?.(e);
     }}
     ```
2. **Anti Salah Tutup Modal Form (`src/components/ui/dialog.tsx`):**
   - Tambahkan prop opsional `preventOutsideClose?: boolean` pada `DialogContent`:
     ```tsx
     onInteractOutside={(e) => {
       if (preventOutsideClose) e.preventDefault();
       onInteractOutside?.(e);
     }}
     ```
   - Dengan begitu, setiap modal form yang dibangun pada Tahap `02`, `03`, `04`, dan `07` cukup memasang `<DialogContent preventOutsideClose>` sejak awal tanpa kerja ulang di akhir.

---

## 5. Checklist Verifikasi Tahap 01
- [ ] Migrasi `012_revisi_01_fondasi_audit_dan_tautan_kas.sql` ditampilkan utuh di chat dan siap dijalankan di Supabase SQL Editor.
- [ ] Kolom `mutasi_kas.pengeluaran_id` aktif dan otomatis terisi saat membuat pengeluaran mandiri atau menyelesaikan transaksi sponsor Rp 0 ber-bensin.
- [ ] Menu `Riwayat Aktivitas` tampil untuk `owner` & `admin_cabang`, tidak tampil dan terblokir untuk `karyawan`.
- [ ] Log bersifat *immutable* (tidak ada tombol edit/hapus log di UI maupun policy UPDATE/DELETE di DB).
- [ ] Halaman `/riwayat` dapat memfilter dan menampilkan modal *Before vs After* dengan rapi.
- [ ] Scroll mouse di atas `Input type="number"` tidak lagi mengubah angka secara tidak sengaja, dan prop `preventOutsideClose` tersedia di `DialogContent`.
- [ ] `npm run lint`, `npx tsc --noEmit`, dan isolated build lolos 100%.
