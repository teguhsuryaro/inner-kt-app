-- ============================================================================
-- Inner KT - Menu List Konten (To-Do List Konten Sosmed Global)
-- Migration: 014_konten_todo.sql
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.konten_todo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  judul TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'ig_reels'
    CHECK (platform IN ('ig_reels', 'tiktok', 'ig_feed_story', 'youtube_shorts', 'lainnya')),
  status TEXT NOT NULL DEFAULT 'ide'
    CHECK (status IN ('ide', 'proses', 'siap_upload', 'sudah_upload')),
  target_tanggal DATE,
  catatan TEXT,
  link_referensi TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_konten_todo_status
  ON public.konten_todo (status);
CREATE INDEX IF NOT EXISTS idx_konten_todo_target_tanggal
  ON public.konten_todo (target_tanggal ASC NULLS LAST);

ALTER TABLE public.konten_todo ENABLE ROW LEVEL SECURITY;

-- Semua role internal (owner, admin_cabang, karyawan) bisa melihat, menambah, dan mengubah status/detail
DROP POLICY IF EXISTS "konten_todo_select" ON public.konten_todo;
CREATE POLICY "konten_todo_select" ON public.konten_todo
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "konten_todo_insert" ON public.konten_todo;
CREATE POLICY "konten_todo_insert" ON public.konten_todo
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "konten_todo_update" ON public.konten_todo;
CREATE POLICY "konten_todo_update" ON public.konten_todo
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (true);

-- Hapus hanya diizinkan untuk Owner atau pembuat item tersebut
DROP POLICY IF EXISTS "konten_todo_delete" ON public.konten_todo;
CREATE POLICY "konten_todo_delete" ON public.konten_todo
  FOR DELETE TO authenticated
  USING (
    created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'owner'
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.konten_todo TO authenticated;

COMMIT;
