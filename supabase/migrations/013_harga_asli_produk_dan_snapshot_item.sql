-- ============================================================================
-- Inner KT - Harga Asli Produk (Harga Coret / Diskon Default) & Snapshot Item
-- Migration: 013_harga_asli_produk_dan_snapshot_item.sql
-- ============================================================================

BEGIN;

ALTER TABLE public.produk
  ADD COLUMN IF NOT EXISTS harga_asli_per_hari INTEGER DEFAULT NULL
    CHECK (harga_asli_per_hari IS NULL OR harga_asli_per_hari >= 0);

ALTER TABLE public.pemesanan_item
  ADD COLUMN IF NOT EXISTS harga_asli_per_hari INTEGER DEFAULT NULL
    CHECK (harga_asli_per_hari IS NULL OR harga_asli_per_hari >= 0);

COMMENT ON COLUMN public.produk.harga_asli_per_hari IS
  'Harga asli/pasaran per unit per hari (opsional) untuk menghitung diskon promo default (harga coret) secara otomatis terhadap tarif berlaku.';

COMMENT ON COLUMN public.pemesanan_item.harga_asli_per_hari IS
  'Snapshot harga_asli_per_hari saat pemesanan dibuat agar perubahan master produk tidak mengubah nota/transaksi historis.';

COMMIT;
