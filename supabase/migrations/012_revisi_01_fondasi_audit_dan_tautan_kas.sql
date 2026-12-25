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
-- Menjamin saldo Kas otomatis sinkron saat pengeluaran mandiri / bensin sponsor dihapus
ALTER TABLE public.mutasi_kas
  ADD COLUMN IF NOT EXISTS pengeluaran_id UUID REFERENCES public.pengeluaran(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_mutasi_kas_pengeluaran_id
  ON public.mutasi_kas (pengeluaran_id)
  WHERE pengeluaran_id IS NOT NULL;

COMMENT ON COLUMN public.mutasi_kas.pengeluaran_id IS
  'Referensi ke pengeluaran sumber (jika mutasi kas dibuat otomatis dari pengeluaran mandiri atau bensin/parkir sponsor Rp 0). ON DELETE CASCADE menjaga saldo kas tetap sinkron.';

COMMIT;
