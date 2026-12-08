-- ============================================================================
-- Inner KT - Skema Pembagian Hasil Dinamis per Cabang & Snapshot per Transaksi
-- Migration: 010_skema_pembagian_hasil_dinamis.sql
-- ============================================================================

BEGIN;

-- 1. Skema default pembagian hasil per cabang (default tetap 45 / 50 / 5)
ALTER TABLE public.cabang
  ADD COLUMN IF NOT EXISTS persen_gaji NUMERIC(5, 2) NOT NULL DEFAULT 45,
  ADD COLUMN IF NOT EXISTS persen_dividen NUMERIC(5, 2) NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS persen_kas NUMERIC(5, 2) NOT NULL DEFAULT 5;

ALTER TABLE public.cabang
  DROP CONSTRAINT IF EXISTS cabang_persen_pembagian_check;
ALTER TABLE public.cabang
  ADD CONSTRAINT cabang_persen_pembagian_check
  CHECK (
    persen_gaji >= 0
    AND persen_dividen >= 0
    AND persen_kas >= 0
    AND (persen_gaji + persen_dividen + persen_kas) = 100
  );

-- 2. Snapshot rasio aktual per transaksi pada pembagian_hasil
ALTER TABLE public.pembagian_hasil
  ADD COLUMN IF NOT EXISTS persen_gaji NUMERIC(5, 2) NOT NULL DEFAULT 45,
  ADD COLUMN IF NOT EXISTS persen_dividen NUMERIC(5, 2) NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS persen_kas NUMERIC(5, 2) NOT NULL DEFAULT 5;

ALTER TABLE public.pembagian_hasil
  DROP CONSTRAINT IF EXISTS pembagian_hasil_persen_check;
ALTER TABLE public.pembagian_hasil
  ADD CONSTRAINT pembagian_hasil_persen_check
  CHECK (
    persen_gaji >= 0
    AND persen_dividen >= 0
    AND persen_kas >= 0
    AND (persen_gaji + persen_dividen + persen_kas) = 100
  );

COMMIT;
