-- ============================================================================
-- Inner KT - Penambahan Tarif Khusus Mahasiswa Unsoed
-- Migration: 002_harga_mahasiswa_unsoed.sql
-- ============================================================================

-- 1. Tambah kolom harga khusus Mahasiswa Unsoed di tabel produk
ALTER TABLE public.produk
  ADD COLUMN IF NOT EXISTS harga_unsoed_normal_per_hari NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (harga_unsoed_normal_per_hari >= 0),
  ADD COLUMN IF NOT EXISTS harga_unsoed_khusus_per_hari NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (harga_unsoed_khusus_per_hari >= 0);

-- 2. Tambah kolom kategori_customer pada tabel customer
ALTER TABLE public.customer
  ADD COLUMN IF NOT EXISTS kategori_customer TEXT NOT NULL DEFAULT 'umum'
  CHECK (kategori_customer IN ('umum', 'mahasiswa_unsoed'));

-- 3. Tambah kolom kategori_tarif pada tabel pemesanan
ALTER TABLE public.pemesanan
  ADD COLUMN IF NOT EXISTS kategori_tarif TEXT NOT NULL DEFAULT 'umum'
  CHECK (kategori_tarif IN ('umum', 'mahasiswa_unsoed'));
