-- ============================================================================
-- Inner KT - Generator Template MoU Sponsor Profesional (Khusus Owner)
-- Migration: 016_mou_dokumen.sql
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.mou_dokumen (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nomor_mou TEXT NOT NULL UNIQUE,
  pemesanan_id UUID REFERENCES public.pemesanan(id) ON DELETE SET NULL,
  cabang_id UUID REFERENCES public.cabang(id) ON DELETE SET NULL,
  tanggal_mou DATE NOT NULL DEFAULT CURRENT_DATE,
  kota_mou TEXT NOT NULL DEFAULT 'Purwokerto',
  pihak_pertama_nama TEXT NOT NULL,
  pihak_pertama_jabatan TEXT NOT NULL DEFAULT 'Owner Kanal Tiga',
  pihak_pertama_alamat TEXT,
  pihak_kedua_nama TEXT NOT NULL,
  pihak_kedua_jabatan TEXT NOT NULL,
  pihak_kedua_instansi TEXT NOT NULL,
  pihak_kedua_kontak TEXT,
  pihak_kedua_alamat TEXT,
  nama_acara TEXT NOT NULL,
  lokasi_acara TEXT,
  tanggal_mulai DATE NOT NULL,
  tanggal_selesai DATE NOT NULL,
  daftar_unit_text TEXT NOT NULL,
  nilai_kontraprestasi NUMERIC(15, 2) NOT NULL DEFAULT 0,
  nominal_dibayar NUMERIC(15, 2) NOT NULL DEFAULT 0,
  benefit_sponsor TEXT NOT NULL,
  ketentuan_tambahan TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mou_dokumen_tanggal
  ON public.mou_dokumen (tanggal_mou DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mou_dokumen_pemesanan
  ON public.mou_dokumen (pemesanan_id);

-- Trigger otomatis perbarui updated_at
CREATE OR REPLACE FUNCTION public.set_mou_dokumen_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mou_dokumen_updated_at ON public.mou_dokumen;
CREATE TRIGGER trg_mou_dokumen_updated_at
  BEFORE UPDATE ON public.mou_dokumen
  FOR EACH ROW
  EXECUTE FUNCTION public.set_mou_dokumen_updated_at();

-- RLS STRICTLY OWNER-ONLY
ALTER TABLE public.mou_dokumen ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mou_dokumen_owner_select" ON public.mou_dokumen;
CREATE POLICY "mou_dokumen_owner_select" ON public.mou_dokumen
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'owner'
    )
  );

DROP POLICY IF EXISTS "mou_dokumen_owner_insert" ON public.mou_dokumen;
CREATE POLICY "mou_dokumen_owner_insert" ON public.mou_dokumen
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'owner'
    )
  );

DROP POLICY IF EXISTS "mou_dokumen_owner_update" ON public.mou_dokumen;
CREATE POLICY "mou_dokumen_owner_update" ON public.mou_dokumen
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'owner'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'owner'
    )
  );

DROP POLICY IF EXISTS "mou_dokumen_owner_delete" ON public.mou_dokumen;
CREATE POLICY "mou_dokumen_owner_delete" ON public.mou_dokumen
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'owner'
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.mou_dokumen TO authenticated;

COMMIT;
