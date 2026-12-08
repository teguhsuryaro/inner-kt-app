-- ============================================================================
-- Inner KT - Pengeluaran Pengurang Transaksi (Bensin / Parkir per Pemesanan)
-- Migration: 007_pengeluaran_per_transaksi.sql
-- ============================================================================

BEGIN;

-- 1. Tambah kolom opsional pemesanan_id pada tabel pengeluaran
ALTER TABLE public.pengeluaran
  ADD COLUMN IF NOT EXISTS pemesanan_id UUID REFERENCES public.pemesanan(id) ON DELETE SET NULL;

-- 2. Index bantu untuk menghitung pengurang biaya per transaksi
CREATE INDEX IF NOT EXISTS idx_pengeluaran_pemesanan
  ON public.pengeluaran (pemesanan_id)
  WHERE pemesanan_id IS NOT NULL;

COMMIT;
