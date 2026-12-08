-- ============================================================================
-- Inner KT - Tautan Akun Pengguna pada Pemilik & Karyawan + Pembersihan Data Awal
-- Migration: 005_akun_pengguna_dan_tautan_profil.sql
-- ============================================================================

BEGIN;

-- 1. Bersihkan transaksi uji coba (bila masih ada) agar tidak memblokir FK RESTRICT
DELETE FROM public.mutasi_kas
WHERE pembagian_hasil_id IS NOT NULL;

DELETE FROM public.pembagian_hasil;

DELETE FROM public.pemesanan;

DELETE FROM public.customer c
WHERE NOT EXISTS (
  SELECT 1 FROM public.pemesanan p WHERE p.customer_id = c.id
);

-- 2. Bersihkan pengeluaran bensin uji coba (jika ada) yg merujuk ke karyawan tanpa akun
--    karena tabel pengeluaran memiliki CHECK (kategori <> 'bensin' OR penerima_karyawan_id IS NOT NULL)
DELETE FROM public.pengeluaran
WHERE kategori = 'bensin'
  AND penerima_karyawan_id IN (
    SELECT id FROM public.karyawan WHERE profile_id IS NULL
  );

-- 3. Hapus data pemilik dan karyawan lama yang belum terhubung ke akun
--    (otomatis membersihkan riwayat_modal & kepemilikan_aset terkait via ON DELETE CASCADE)
DELETE FROM public.pemilik
WHERE profile_id IS NULL;

DELETE FROM public.karyawan
WHERE profile_id IS NULL;

-- 4. Pastikan setiap akun (profile_id) maksimal memiliki 1 profil Pemilik
CREATE UNIQUE INDEX IF NOT EXISTS uq_pemilik_profile_id
  ON public.pemilik (profile_id)
  WHERE profile_id IS NOT NULL;

-- 5. Index bantu untuk pencarian karyawan berdasarkan profile_id
CREATE INDEX IF NOT EXISTS idx_karyawan_profile_id
  ON public.karyawan (profile_id)
  WHERE profile_id IS NOT NULL;

-- 6. Pastikan owner & admin_cabang dapat melihat daftar akun (profiles) untuk dropdown pemilihan akun
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.is_owner()
    OR public.get_my_role() = 'admin_cabang'
  );

COMMIT;
