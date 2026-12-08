-- ============================================================================
-- Inner KT - Penguatan RLS Privasi Karyawan (Pengeluaran Bensin & Pembagian Hasil)
-- Migration: 009_rls_privasi_karyawan.sql
-- ============================================================================

BEGIN;

-- Helper SECURITY DEFINER untuk menghindari circular RLS recursion antara
-- public.pembagian_hasil <-> public.pembagian_gaji_detail / pembagian_dividen_detail / pengeluaran
CREATE OR REPLACE FUNCTION public.can_view_pembagian_hasil(
  p_ph_id UUID,
  p_pemesanan_id UUID,
  p_cabang_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.can_manage_cabang(p_cabang_id)
    OR EXISTS (
      SELECT 1
      FROM public.pembagian_gaji_detail gd
      JOIN public.karyawan k ON k.id = gd.karyawan_id
      WHERE gd.pembagian_hasil_id = p_ph_id
        AND k.profile_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.pembagian_dividen_detail dd
      JOIN public.pemilik pm ON pm.id = dd.pemilik_id
      WHERE dd.pembagian_hasil_id = p_ph_id
        AND pm.profile_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.pengeluaran pe
      JOIN public.karyawan k ON k.id = pe.penerima_karyawan_id
      WHERE pe.pemesanan_id = p_pemesanan_id
        AND pe.kategori = 'bensin'
        AND k.profile_id = auth.uid()
    );
$$;

GRANT EXECUTE ON FUNCTION public.can_view_pembagian_hasil(UUID, UUID, UUID) TO authenticated;

-- 1. Pengeluaran: Owner & Admin Cabang dapat melihat seluruh pengeluaran cabangnya;
--    Karyawan HANYA dapat melihat pengeluaran bensin di mana ia adalah penerimanya.
DROP POLICY IF EXISTS "pengeluaran_select" ON public.pengeluaran;
CREATE POLICY "pengeluaran_select" ON public.pengeluaran
  FOR SELECT TO authenticated
  USING (
    public.can_manage_cabang(cabang_id)
    OR (
      penerima_karyawan_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.karyawan k
        WHERE k.id = public.pengeluaran.penerima_karyawan_id
          AND k.profile_id = auth.uid()
      )
    )
  );

-- 2. Pembagian Hasil (Header): memakai helper SECURITY DEFINER agar bebas recursion
--    dan mendukung karyawan yang juga pemilik aset lintas cabang.
DROP POLICY IF EXISTS "pembagian_hasil_select" ON public.pembagian_hasil;
CREATE POLICY "pembagian_hasil_select" ON public.pembagian_hasil
  FOR SELECT TO authenticated
  USING (
    public.can_view_pembagian_hasil(id, pemesanan_id, cabang_id)
  );

COMMIT;
