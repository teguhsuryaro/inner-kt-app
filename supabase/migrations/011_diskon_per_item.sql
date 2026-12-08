-- ============================================================================
-- Inner KT - Dukungan Diskon Per Item pada Pemesanan Item
-- Migration: 011_diskon_per_item.sql
-- ============================================================================

BEGIN;

ALTER TABLE public.pemesanan_item
  ADD COLUMN IF NOT EXISTS diskon_item NUMERIC(14, 2) NOT NULL DEFAULT 0;

COMMIT;
