-- ============================================================================
-- Inner KT - Tracking Pembayaran Bensin, Audit Gaji Fleksibel, & Backdate
-- Migration: 008_bensin_tracking_dan_fleksibel_gaji.sql
-- ============================================================================

BEGIN;

-- 1. Tracking status pembayaran pada pengeluaran (untuk reimburse bensin karyawan)
ALTER TABLE public.pengeluaran
  ADD COLUMN IF NOT EXISTS sudah_dibayar BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tanggal_bayar TIMESTAMPTZ;

-- 2. Jejak audit penyesuaian komposisi gaji per transaksi
ALTER TABLE public.pembagian_gaji_detail
  ADD COLUMN IF NOT EXISTS persentase_awal NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS alasan_perubahan TEXT;

UPDATE public.pembagian_gaji_detail
SET persentase_awal = persentase
WHERE persentase_awal IS NULL;

ALTER TABLE public.pembagian_gaji_detail
  ALTER COLUMN persentase_awal SET DEFAULT 0,
  ALTER COLUMN persentase_awal SET NOT NULL;

-- 3. Tanggal transaksi resmi pada pembagian_hasil (mendukung transaksi masa lampau / backdate)
ALTER TABLE public.pembagian_hasil
  ADD COLUMN IF NOT EXISTS tanggal_transaksi DATE NOT NULL DEFAULT CURRENT_DATE;

UPDATE public.pembagian_hasil ph
SET tanggal_transaksi = COALESCE(p.tanggal_selesai::date, ph.created_at::date)
FROM public.pemesanan p
WHERE ph.pemesanan_id = p.id;

CREATE INDEX IF NOT EXISTS idx_pembagian_hasil_tanggal_transaksi
  ON public.pembagian_hasil (tanggal_transaksi DESC);

COMMIT;
