-- ============================================================================
-- Inner KT - Pelacakan Asal Pemesanan (Dari Prospek vs Datang Langsung)
-- Migration: 006_asal_pemesanan_prospek.sql
-- ============================================================================

BEGIN;

-- 1. Tambah kolom asal_pemesanan & prospek_id pada tabel pemesanan
ALTER TABLE public.pemesanan
  ADD COLUMN IF NOT EXISTS prospek_id UUID REFERENCES public.prospek(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS asal_pemesanan TEXT NOT NULL DEFAULT 'datang_langsung'
    CHECK (asal_pemesanan IN ('prospek', 'datang_langsung'));

-- 2. Backfill pemesanan yang sudah ada (jika berasal dari konversi prospek)
UPDATE public.pemesanan p
SET asal_pemesanan = 'prospek'
FROM public.customer c
WHERE p.customer_id = c.id
  AND c.catatan ILIKE 'Konversi dari prospek%';

-- 3. Index untuk filter & laporan asal pemesanan
CREATE INDEX IF NOT EXISTS idx_pemesanan_asal
  ON public.pemesanan (asal_pemesanan);

CREATE INDEX IF NOT EXISTS idx_pemesanan_prospek
  ON public.pemesanan (prospek_id)
  WHERE prospek_id IS NOT NULL;

COMMIT;
