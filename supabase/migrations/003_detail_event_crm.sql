-- ============================================================================
-- Inner KT - Penambahan Detail Event, PIC, Posisi, Lokasi, dan Jaminan
-- Migration: 003_detail_event_crm.sql
-- ============================================================================

-- 1. Detail prospek (event, instansi, posisi pemesan, lokasi, sumber, kategori tarif)
ALTER TABLE public.prospek
  ADD COLUMN IF NOT EXISTS nama_event TEXT,
  ADD COLUMN IF NOT EXISTS instansi TEXT,
  ADD COLUMN IF NOT EXISTS posisi_pemesan TEXT,
  ADD COLUMN IF NOT EXISTS lokasi_event TEXT,
  ADD COLUMN IF NOT EXISTS sumber_prospek TEXT,
  ADD COLUMN IF NOT EXISTS kategori_customer TEXT NOT NULL DEFAULT 'umum'
    CHECK (kategori_customer IN ('umum', 'mahasiswa_unsoed'));

-- 2. Detail customer (instansi & posisi/jabatan)
ALTER TABLE public.customer
  ADD COLUMN IF NOT EXISTS instansi TEXT,
  ADD COLUMN IF NOT EXISTS posisi_pemesan TEXT;

-- 3. Detail pemesanan (nama event, lokasi event, posisi pemesan, jaminan)
ALTER TABLE public.pemesanan
  ADD COLUMN IF NOT EXISTS nama_event TEXT,
  ADD COLUMN IF NOT EXISTS lokasi_event TEXT,
  ADD COLUMN IF NOT EXISTS posisi_pemesan TEXT,
  ADD COLUMN IF NOT EXISTS jaminan TEXT;
