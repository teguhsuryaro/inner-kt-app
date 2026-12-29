-- ============================================================================
-- Inner KT - Surat Keterangan Kepemilikan Aset & Kerja Sama Investasi (Khusus Owner)
-- Migration: 017_surat_kepemilikan_aset.sql
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.surat_kepemilikan_aset (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nomor_surat TEXT NOT NULL UNIQUE,
  pemilik_id UUID REFERENCES public.pemilik(id) ON DELETE SET NULL,
  cabang_id UUID REFERENCES public.cabang(id) ON DELETE SET NULL,
  status_surat TEXT NOT NULL DEFAULT 'aktif'
    CHECK (status_surat IN ('aktif', 'diperpanjang', 'dialihkan', 'berakhir')),
  tanggal_surat DATE NOT NULL DEFAULT CURRENT_DATE,
  kota_surat TEXT NOT NULL DEFAULT 'Purwokerto',
  pihak_pertama_nama TEXT NOT NULL,
  pihak_pertama_jabatan TEXT NOT NULL DEFAULT 'Owner Kanal Tiga',
  pihak_pertama_alamat TEXT,
  pihak_kedua_nama TEXT NOT NULL,
  pihak_kedua_nik TEXT,
  pihak_kedua_kontak TEXT,
  pihak_kedua_alamat TEXT,
  pihak_kedua_rekening TEXT,
  bentuk_investasi TEXT NOT NULL DEFAULT 'uang'
    CHECK (bentuk_investasi IN ('uang', 'barang', 'kombinasi')),
  nominal_uang NUMERIC(15, 2) NOT NULL DEFAULT 0,
  rincian_barang TEXT,
  estimasi_nilai_barang NUMERIC(15, 2) NOT NULL DEFAULT 0,
  rincian_porsi_text TEXT NOT NULL,
  jenis_jangka_waktu TEXT NOT NULL DEFAULT 'berjangka'
    CHECK (jenis_jangka_waktu IN ('berjangka', 'tanpa_jangka')),
  tanggal_mulai DATE NOT NULL DEFAULT CURRENT_DATE,
  tanggal_berakhir DATE,
  batas_konfirmasi_hari INTEGER NOT NULL DEFAULT 30,
  mekanisme_penyelesaian TEXT NOT NULL DEFAULT 'pengembalian_unit'
    CHECK (
      mekanisme_penyelesaian IN (
        'pengembalian_unit',
        'buyback_nilai_wajar',
        'pengembalian_dana_khusus',
        'pengalihan_pihak_lain'
      )
    ),
  keterangan_penyelesaian TEXT,
  ketentuan_tambahan TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_surat_kepemilikan_tanggal
  ON public.surat_kepemilikan_aset (tanggal_surat DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_surat_kepemilikan_pemilik
  ON public.surat_kepemilikan_aset (pemilik_id);

CREATE INDEX IF NOT EXISTS idx_surat_kepemilikan_cabang
  ON public.surat_kepemilikan_aset (cabang_id);

-- Trigger otomatis perbarui updated_at
CREATE OR REPLACE FUNCTION public.set_surat_kepemilikan_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_surat_kepemilikan_updated_at ON public.surat_kepemilikan_aset;
CREATE TRIGGER trg_surat_kepemilikan_updated_at
  BEFORE UPDATE ON public.surat_kepemilikan_aset
  FOR EACH ROW
  EXECUTE FUNCTION public.set_surat_kepemilikan_updated_at();

-- RLS STRICTLY OWNER-ONLY
ALTER TABLE public.surat_kepemilikan_aset ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "surat_kepemilikan_owner_select" ON public.surat_kepemilikan_aset;
CREATE POLICY "surat_kepemilikan_owner_select" ON public.surat_kepemilikan_aset
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'owner'
    )
  );

DROP POLICY IF EXISTS "surat_kepemilikan_owner_insert" ON public.surat_kepemilikan_aset;
CREATE POLICY "surat_kepemilikan_owner_insert" ON public.surat_kepemilikan_aset
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'owner'
    )
  );

DROP POLICY IF EXISTS "surat_kepemilikan_owner_update" ON public.surat_kepemilikan_aset;
CREATE POLICY "surat_kepemilikan_owner_update" ON public.surat_kepemilikan_aset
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

DROP POLICY IF EXISTS "surat_kepemilikan_owner_delete" ON public.surat_kepemilikan_aset;
CREATE POLICY "surat_kepemilikan_owner_delete" ON public.surat_kepemilikan_aset
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'owner'
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.surat_kepemilikan_aset TO authenticated;

COMMIT;
