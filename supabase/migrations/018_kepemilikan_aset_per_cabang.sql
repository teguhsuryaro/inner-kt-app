-- ============================================================================
-- Inner KT - Upgrade Kepemilikan Aset Per Cabang (Otoritas Dividen per Cabang)
-- Migration: 018_kepemilikan_aset_per_cabang.sql
-- ============================================================================

BEGIN;

-- 1. Tambahkan kolom cabang_id pada public.kepemilikan_aset
ALTER TABLE public.kepemilikan_aset
  ADD COLUMN IF NOT EXISTS cabang_id UUID REFERENCES public.cabang(id) ON DELETE CASCADE;

-- 2. Backfill data kepemilikan lama ke cabang pertama yang terdaftar (mis. Purwokerto)
UPDATE public.kepemilikan_aset
SET cabang_id = (
  SELECT id FROM public.cabang
  ORDER BY created_at ASC
  LIMIT 1
)
WHERE cabang_id IS NULL;

-- 3. Jadikan cabang_id wajib (NOT NULL)
ALTER TABLE public.kepemilikan_aset
  ALTER COLUMN cabang_id SET NOT NULL;

-- 4. Ganti constraint unik lama (produk_id, pemilik_id) -> (cabang_id, produk_id, pemilik_id)
ALTER TABLE public.kepemilikan_aset
  DROP CONSTRAINT IF EXISTS kepemilikan_aset_produk_id_pemilik_id_key;

ALTER TABLE public.kepemilikan_aset
  DROP CONSTRAINT IF EXISTS kepemilikan_aset_cabang_produk_pemilik_key;

ALTER TABLE public.kepemilikan_aset
  ADD CONSTRAINT kepemilikan_aset_cabang_produk_pemilik_key
  UNIQUE (cabang_id, produk_id, pemilik_id);

-- 5. Index performa lookup per cabang & produk
CREATE INDEX IF NOT EXISTS idx_kepemilikan_aset_cabang_produk
  ON public.kepemilikan_aset (cabang_id, produk_id);

-- 6. Perbarui RLS agar tiap cabang terisolasi (Owner tetap bisa akses & kelola semua cabang)
DROP POLICY IF EXISTS "kepemilikan_aset_select" ON public.kepemilikan_aset;
CREATE POLICY "kepemilikan_aset_select" ON public.kepemilikan_aset
  FOR SELECT TO authenticated
  USING (public.can_access_cabang(cabang_id));

DROP POLICY IF EXISTS "kepemilikan_aset_write" ON public.kepemilikan_aset;
CREATE POLICY "kepemilikan_aset_write" ON public.kepemilikan_aset
  FOR ALL TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

COMMIT;
