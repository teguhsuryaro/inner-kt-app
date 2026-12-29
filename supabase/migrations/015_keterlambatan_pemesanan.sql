-- ============================================================================
-- Inner KT - Denda Keterlambatan Pengembalian per Hari
-- Migration: 015_keterlambatan_pemesanan.sql
-- ============================================================================

BEGIN;

ALTER TABLE public.pemesanan
  ADD COLUMN IF NOT EXISTS hari_terlambat INTEGER NOT NULL DEFAULT 0 CHECK (hari_terlambat >= 0),
  ADD COLUMN IF NOT EXISTS biaya_keterlambatan NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (biaya_keterlambatan >= 0),
  ADD COLUMN IF NOT EXISTS catatan_keterlambatan TEXT;

COMMENT ON COLUMN public.pemesanan.hari_terlambat IS 'Jumlah hari keterlambatan pengembalian unit (fix per hari).';
COMMENT ON COLUMN public.pemesanan.biaya_keterlambatan IS 'Total biaya denda keterlambatan (hari_terlambat * tarif harian pesanan), sudah termasuk di total_biaya.';
COMMENT ON COLUMN public.pemesanan.catatan_keterlambatan IS 'Catatan opsional terkait keterlambatan pengembalian.';

COMMIT;
