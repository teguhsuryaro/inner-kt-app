-- ============================================================================
-- Inner KT - Fitur Diskon (Sponsor & Lainnya), Link MoU, dan Pembersihan Customer
-- Migration: 004_diskon_sponsor_dan_hapus_customer.sql
-- ============================================================================

-- 1. Tambah kolom diskon & sponsor pada tabel pemesanan
ALTER TABLE public.pemesanan
  ADD COLUMN IF NOT EXISTS subtotal_sebelum_diskon NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (subtotal_sebelum_diskon >= 0),
  ADD COLUMN IF NOT EXISTS jenis_diskon TEXT CHECK (jenis_diskon IN ('sponsor', 'lainnya')),
  ADD COLUMN IF NOT EXISTS nominal_diskon NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (nominal_diskon >= 0),
  ADD COLUMN IF NOT EXISTS link_mou TEXT;

-- 2. Backfill subtotal_sebelum_diskon untuk pemesanan yang sudah ada
UPDATE public.pemesanan
SET subtotal_sebelum_diskon = total_biaya
WHERE subtotal_sebelum_diskon = 0 AND total_biaya > 0;

-- 3. Hapus data customer yang belum pernah terhubung ke pemesanan mana pun
DELETE FROM public.customer c
WHERE NOT EXISTS (
  SELECT 1 FROM public.pemesanan p WHERE p.customer_id = c.id
);
