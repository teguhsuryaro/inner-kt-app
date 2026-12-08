-- ============================================================================
-- Inner KT (Kanal Tiga Internal System) - Initial Database Schema & RLS
-- Migration: 001_initial_schema.sql
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABEL UTAMA
-- ============================================================================

-- 1. cabang
CREATE TABLE IF NOT EXISTS public.cabang (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode_cabang TEXT NOT NULL UNIQUE,
  nama_cabang TEXT NOT NULL,
  alamat TEXT,
  no_telepon TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. profiles (terhubung ke auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nama_lengkap TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'karyawan' CHECK (role IN ('owner', 'admin_cabang', 'karyawan')),
  cabang_id UUID REFERENCES public.cabang(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. pemilik
CREATE TABLE IF NOT EXISTS public.pemilik (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  nama_pemilik TEXT NOT NULL,
  kontak TEXT,
  total_modal_disetor NUMERIC(15, 2) NOT NULL DEFAULT 0,
  total_modal_kembali NUMERIC(15, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. riwayat_modal
CREATE TABLE IF NOT EXISTS public.riwayat_modal (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pemilik_id UUID NOT NULL REFERENCES public.pemilik(id) ON DELETE CASCADE,
  cabang_id UUID REFERENCES public.cabang(id) ON DELETE SET NULL,
  nominal NUMERIC(15, 2) NOT NULL CHECK (nominal >= 0),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  keterangan TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. karyawan
CREATE TABLE IF NOT EXISTS public.karyawan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  cabang_id UUID NOT NULL REFERENCES public.cabang(id) ON DELETE CASCADE,
  nama_karyawan TEXT NOT NULL,
  jabatan TEXT,
  no_hp TEXT,
  persentase_gaji NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (persentase_gaji >= 0 AND persentase_gaji <= 100),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. produk
CREATE TABLE IF NOT EXISTS public.produk (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode_produk TEXT NOT NULL UNIQUE,
  nama_produk TEXT NOT NULL,
  kategori TEXT,
  harga_normal_per_hari NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (harga_normal_per_hari >= 0),
  harga_khusus_per_hari NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (harga_khusus_per_hari >= 0),
  nilai_aset_per_unit NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (nilai_aset_per_unit >= 0),
  deskripsi TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. stok_cabang
CREATE TABLE IF NOT EXISTS public.stok_cabang (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cabang_id UUID NOT NULL REFERENCES public.cabang(id) ON DELETE CASCADE,
  produk_id UUID NOT NULL REFERENCES public.produk(id) ON DELETE CASCADE,
  total_stok INT NOT NULL DEFAULT 0 CHECK (total_stok >= 0),
  stok_rusak_maintenance INT NOT NULL DEFAULT 0 CHECK (stok_rusak_maintenance >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cabang_id, produk_id)
);

-- 8. kepemilikan_aset
CREATE TABLE IF NOT EXISTS public.kepemilikan_aset (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  produk_id UUID NOT NULL REFERENCES public.produk(id) ON DELETE CASCADE,
  pemilik_id UUID NOT NULL REFERENCES public.pemilik(id) ON DELETE CASCADE,
  persentase NUMERIC(5, 2) NOT NULL CHECK (persentase >= 0 AND persentase <= 100),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (produk_id, pemilik_id)
);

-- 9. prospek
CREATE TABLE IF NOT EXISTS public.prospek (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cabang_id UUID NOT NULL REFERENCES public.cabang(id) ON DELETE CASCADE,
  nama TEXT NOT NULL,
  kontak TEXT,
  kebutuhan_produk TEXT,
  estimasi_tanggal_sewa DATE,
  status_prospek TEXT NOT NULL DEFAULT 'baru' CHECK (
    status_prospek IN ('baru', 'follow_up', 'negosiasi', 'konversi_customer', 'batal')
  ),
  catatan TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. customer
CREATE TABLE IF NOT EXISTS public.customer (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama TEXT NOT NULL,
  kontak TEXT,
  email TEXT,
  alamat TEXT,
  status_hubungan TEXT NOT NULL DEFAULT 'aktif' CHECK (
    status_hubungan IN ('aktif', 'langganan', 'blacklist')
  ),
  catatan TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. pemesanan
CREATE TABLE IF NOT EXISTS public.pemesanan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode_pemesanan TEXT NOT NULL UNIQUE,
  cabang_id UUID NOT NULL REFERENCES public.cabang(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES public.customer(id) ON DELETE RESTRICT,
  tanggal_mulai TIMESTAMPTZ NOT NULL,
  tanggal_selesai TIMESTAMPTZ NOT NULL,
  durasi_hari INT NOT NULL CHECK (durasi_hari >= 1),
  total_biaya NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (total_biaya >= 0),
  total_dibayar NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (total_dibayar >= 0),
  status TEXT NOT NULL DEFAULT 'menunggu_dp' CHECK (
    status IN ('menunggu_dp', 'sudah_dp', 'gagal', 'batal_customer', 'berlangsung', 'selesai')
  ),
  waktu_dp TIMESTAMPTZ,
  alasan_gagal_atau_batal TEXT,
  catatan TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (tanggal_selesai > tanggal_mulai)
);

-- 12. pemesanan_item
CREATE TABLE IF NOT EXISTS public.pemesanan_item (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pemesanan_id UUID NOT NULL REFERENCES public.pemesanan(id) ON DELETE CASCADE,
  produk_id UUID NOT NULL REFERENCES public.produk(id) ON DELETE RESTRICT,
  jumlah_unit INT NOT NULL CHECK (jumlah_unit >= 1),
  harga_satuan_dipakai NUMERIC(15, 2) NOT NULL CHECK (harga_satuan_dipakai >= 0),
  is_harga_khusus BOOLEAN NOT NULL DEFAULT false,
  subtotal NUMERIC(15, 2) NOT NULL CHECK (subtotal >= 0)
);

-- 13. pembayaran
CREATE TABLE IF NOT EXISTS public.pembayaran (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pemesanan_id UUID NOT NULL REFERENCES public.pemesanan(id) ON DELETE CASCADE,
  cabang_id UUID NOT NULL REFERENCES public.cabang(id) ON DELETE RESTRICT,
  jenis_pembayaran TEXT NOT NULL CHECK (jenis_pembayaran IN ('dp', 'cicilan', 'pelunasan')),
  nominal NUMERIC(15, 2) NOT NULL CHECK (nominal > 0),
  metode_pembayaran TEXT NOT NULL CHECK (metode_pembayaran IN ('transfer', 'tunai', 'qris')),
  tanggal_bayar TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_hangus BOOLEAN NOT NULL DEFAULT false,
  keterangan TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 14. pengeluaran
CREATE TABLE IF NOT EXISTS public.pengeluaran (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cabang_id UUID NOT NULL REFERENCES public.cabang(id) ON DELETE RESTRICT,
  kategori TEXT NOT NULL CHECK (kategori IN ('bensin', 'parkir', 'operasional_lain')),
  nominal NUMERIC(15, 2) NOT NULL CHECK (nominal > 0),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  penerima_karyawan_id UUID REFERENCES public.karyawan(id) ON DELETE SET NULL,
  keterangan TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (kategori <> 'bensin' OR penerima_karyawan_id IS NOT NULL)
);

-- 15. alokasi_bensin_produk
CREATE TABLE IF NOT EXISTS public.alokasi_bensin_produk (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pengeluaran_id UUID NOT NULL REFERENCES public.pengeluaran(id) ON DELETE CASCADE,
  produk_id UUID NOT NULL REFERENCES public.produk(id) ON DELETE RESTRICT,
  pendapatan_produk_acuan NUMERIC(15, 2) NOT NULL DEFAULT 0,
  proporsi_persen NUMERIC(5, 2) NOT NULL DEFAULT 0,
  nominal_alokasi NUMERIC(15, 2) NOT NULL DEFAULT 0
);

-- 16. pembagian_hasil
CREATE TABLE IF NOT EXISTS public.pembagian_hasil (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pemesanan_id UUID NOT NULL UNIQUE REFERENCES public.pemesanan(id) ON DELETE RESTRICT,
  cabang_id UUID NOT NULL REFERENCES public.cabang(id) ON DELETE RESTRICT,
  pendapatan_kotor NUMERIC(15, 2) NOT NULL DEFAULT 0,
  pengurang_biaya NUMERIC(15, 2) NOT NULL DEFAULT 0,
  dasar_pembagian NUMERIC(15, 2) NOT NULL DEFAULT 0,
  alokasi_gaji_45 NUMERIC(15, 2) NOT NULL DEFAULT 0,
  alokasi_dividen_50 NUMERIC(15, 2) NOT NULL DEFAULT 0,
  alokasi_kas_5 NUMERIC(15, 2) NOT NULL DEFAULT 0,
  status_pembayaran TEXT NOT NULL DEFAULT 'belum_dibayar' CHECK (
    status_pembayaran IN ('belum_dibayar', 'sebagian_dibayar', 'lunas')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 17. pembagian_gaji_detail
CREATE TABLE IF NOT EXISTS public.pembagian_gaji_detail (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pembagian_hasil_id UUID NOT NULL REFERENCES public.pembagian_hasil(id) ON DELETE CASCADE,
  karyawan_id UUID NOT NULL REFERENCES public.karyawan(id) ON DELETE RESTRICT,
  persentase NUMERIC(5, 2) NOT NULL,
  nominal NUMERIC(15, 2) NOT NULL,
  sudah_dibayar BOOLEAN NOT NULL DEFAULT false,
  tanggal_bayar TIMESTAMPTZ
);

-- 18. pembagian_dividen_detail
CREATE TABLE IF NOT EXISTS public.pembagian_dividen_detail (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pembagian_hasil_id UUID NOT NULL REFERENCES public.pembagian_hasil(id) ON DELETE CASCADE,
  produk_id UUID NOT NULL REFERENCES public.produk(id) ON DELETE RESTRICT,
  pemilik_id UUID NOT NULL REFERENCES public.pemilik(id) ON DELETE RESTRICT,
  persentase_awal NUMERIC(5, 2) NOT NULL,
  persentase_final NUMERIC(5, 2) NOT NULL,
  nominal NUMERIC(15, 2) NOT NULL,
  alasan_perubahan TEXT,
  sudah_dibayar BOOLEAN NOT NULL DEFAULT false,
  tanggal_bayar TIMESTAMPTZ
);

-- 19. mutasi_kas
CREATE TABLE IF NOT EXISTS public.mutasi_kas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cabang_id UUID NOT NULL REFERENCES public.cabang(id) ON DELETE RESTRICT,
  pembagian_hasil_id UUID REFERENCES public.pembagian_hasil(id) ON DELETE SET NULL,
  jenis TEXT NOT NULL CHECK (jenis IN ('masuk', 'keluar')),
  nominal NUMERIC(15, 2) NOT NULL CHECK (nominal > 0),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  keterangan TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. INDEX PERFORMA
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_cabang ON public.profiles(cabang_id);
CREATE INDEX IF NOT EXISTS idx_karyawan_cabang ON public.karyawan(cabang_id);
CREATE INDEX IF NOT EXISTS idx_stok_cabang_lookup ON public.stok_cabang(cabang_id, produk_id);
CREATE INDEX IF NOT EXISTS idx_pemesanan_cabang_status ON public.pemesanan(cabang_id, status);
CREATE INDEX IF NOT EXISTS idx_pemesanan_jadwal ON public.pemesanan(tanggal_mulai, tanggal_selesai);
CREATE INDEX IF NOT EXISTS idx_pemesanan_item_pemesanan ON public.pemesanan_item(pemesanan_id);
CREATE INDEX IF NOT EXISTS idx_pembayaran_pemesanan ON public.pembayaran(pemesanan_id);
CREATE INDEX IF NOT EXISTS idx_pengeluaran_cabang_tgl ON public.pengeluaran(cabang_id, tanggal);
CREATE INDEX IF NOT EXISTS idx_mutasi_kas_cabang_tgl ON public.mutasi_kas(cabang_id, tanggal);

-- ============================================================================
-- 3. DATABASE FUNCTIONS & TRIGGERS
-- ============================================================================

-- Function: Cek ketersediaan stok pada rentang tanggal (Aturan 3 & 4)
CREATE OR REPLACE FUNCTION public.cek_ketersediaan_stok(
  p_cabang_id UUID,
  p_produk_id UUID,
  p_mulai TIMESTAMPTZ,
  p_selesai TIMESTAMPTZ,
  p_exclude_pemesanan_id UUID DEFAULT NULL
)
RETURNS INT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_stok INT := 0;
  v_stok_rusak INT := 0;
  v_stok_terkunci INT := 0;
BEGIN
  SELECT
    COALESCE(sc.total_stok, 0),
    COALESCE(sc.stok_rusak_maintenance, 0)
  INTO v_total_stok, v_stok_rusak
  FROM public.stok_cabang sc
  WHERE sc.cabang_id = p_cabang_id
    AND sc.produk_id = p_produk_id;

  SELECT COALESCE(SUM(pi.jumlah_unit), 0)::INT
  INTO v_stok_terkunci
  FROM public.pemesanan_item pi
  INNER JOIN public.pemesanan p ON p.id = pi.pemesanan_id
  WHERE p.cabang_id = p_cabang_id
    AND pi.produk_id = p_produk_id
    AND p.status IN ('sudah_dp', 'berlangsung')
    AND p.tanggal_mulai < p_selesai
    AND p.tanggal_selesai > p_mulai
    AND (p_exclude_pemesanan_id IS NULL OR p.id <> p_exclude_pemesanan_id);

  RETURN GREATEST(v_total_stok - v_stok_rusak - v_stok_terkunci, 0);
END;
$$;

-- Trigger Function: Auto-create profile saat user baru dibuat di auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nama TEXT;
  v_role TEXT;
BEGIN
  v_nama := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'nama_lengkap'), ''),
    split_part(COALESCE(NEW.email, 'user'), '@', 1)
  );

  v_role := COALESCE(NEW.raw_user_meta_data->>'role', 'karyawan');
  IF v_role NOT IN ('owner', 'admin_cabang', 'karyawan') THEN
    v_role := 'karyawan';
  END IF;

  INSERT INTO public.profiles (id, nama_lengkap, email, role)
  VALUES (NEW.id, v_nama, COALESCE(NEW.email, ''), v_role)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Helper Functions untuk RLS (mencegah rekursi pada tabel profiles)
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_my_cabang_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT cabang_id FROM public.profiles WHERE id = auth.uid() AND is_active = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.get_my_role() = 'owner', false);
$$;

CREATE OR REPLACE FUNCTION public.can_access_cabang(p_cabang_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_owner() OR (p_cabang_id IS NOT NULL AND p_cabang_id = public.get_my_cabang_id());
$$;

CREATE OR REPLACE FUNCTION public.can_manage_cabang(p_cabang_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_owner() OR (
    public.get_my_role() = 'admin_cabang'
    AND p_cabang_id IS NOT NULL
    AND p_cabang_id = public.get_my_cabang_id()
  );
$$;

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.cabang ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pemilik ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.riwayat_modal ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.karyawan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produk ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stok_cabang ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kepemilikan_aset ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prospek ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pemesanan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pemesanan_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pembayaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pengeluaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alokasi_bensin_produk ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pembagian_hasil ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pembagian_gaji_detail ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pembagian_dividen_detail ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mutasi_kas ENABLE ROW LEVEL SECURITY;

-- Policy: cabang
CREATE POLICY "cabang_select" ON public.cabang
  FOR SELECT TO authenticated
  USING (public.is_owner() OR id = public.get_my_cabang_id());
CREATE POLICY "cabang_insert" ON public.cabang
  FOR INSERT TO authenticated
  WITH CHECK (public.is_owner());
CREATE POLICY "cabang_update" ON public.cabang
  FOR UPDATE TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());
CREATE POLICY "cabang_delete" ON public.cabang
  FOR DELETE TO authenticated
  USING (public.is_owner());

-- Policy: profiles
CREATE POLICY "profiles_select" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_owner() OR (public.get_my_role() = 'admin_cabang' AND cabang_id = public.get_my_cabang_id()));
CREATE POLICY "profiles_update" ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.is_owner() OR id = auth.uid())
  WITH CHECK (public.is_owner() OR id = auth.uid());

-- Policy: pemilik
CREATE POLICY "pemilik_select" ON public.pemilik
  FOR SELECT TO authenticated
  USING (true);
CREATE POLICY "pemilik_write" ON public.pemilik
  FOR ALL TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- Policy: riwayat_modal
CREATE POLICY "riwayat_modal_select" ON public.riwayat_modal
  FOR SELECT TO authenticated
  USING (public.is_owner() OR cabang_id IS NULL OR public.can_access_cabang(cabang_id));
CREATE POLICY "riwayat_modal_write" ON public.riwayat_modal
  FOR ALL TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- Policy: karyawan
CREATE POLICY "karyawan_select" ON public.karyawan
  FOR SELECT TO authenticated
  USING (public.can_access_cabang(cabang_id));
CREATE POLICY "karyawan_write" ON public.karyawan
  FOR ALL TO authenticated
  USING (public.can_manage_cabang(cabang_id))
  WITH CHECK (public.can_manage_cabang(cabang_id));

-- Policy: produk
CREATE POLICY "produk_select" ON public.produk
  FOR SELECT TO authenticated
  USING (true);
CREATE POLICY "produk_write" ON public.produk
  FOR ALL TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- Policy: stok_cabang
CREATE POLICY "stok_cabang_select" ON public.stok_cabang
  FOR SELECT TO authenticated
  USING (public.can_access_cabang(cabang_id));
CREATE POLICY "stok_cabang_write" ON public.stok_cabang
  FOR ALL TO authenticated
  USING (public.can_manage_cabang(cabang_id))
  WITH CHECK (public.can_manage_cabang(cabang_id));

-- Policy: kepemilikan_aset
CREATE POLICY "kepemilikan_aset_select" ON public.kepemilikan_aset
  FOR SELECT TO authenticated
  USING (true);
CREATE POLICY "kepemilikan_aset_write" ON public.kepemilikan_aset
  FOR ALL TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- Policy: prospek
CREATE POLICY "prospek_select" ON public.prospek
  FOR SELECT TO authenticated
  USING (public.can_access_cabang(cabang_id));
CREATE POLICY "prospek_write" ON public.prospek
  FOR ALL TO authenticated
  USING (public.can_manage_cabang(cabang_id))
  WITH CHECK (public.can_manage_cabang(cabang_id));

-- Policy: customer
CREATE POLICY "customer_select" ON public.customer
  FOR SELECT TO authenticated
  USING (true);
CREATE POLICY "customer_insert" ON public.customer
  FOR INSERT TO authenticated
  WITH CHECK (public.get_my_role() IN ('owner', 'admin_cabang'));
CREATE POLICY "customer_update" ON public.customer
  FOR UPDATE TO authenticated
  USING (public.get_my_role() IN ('owner', 'admin_cabang'))
  WITH CHECK (public.get_my_role() IN ('owner', 'admin_cabang'));
CREATE POLICY "customer_delete" ON public.customer
  FOR DELETE TO authenticated
  USING (public.is_owner());

-- Policy: pemesanan
CREATE POLICY "pemesanan_select" ON public.pemesanan
  FOR SELECT TO authenticated
  USING (public.can_access_cabang(cabang_id));
CREATE POLICY "pemesanan_write" ON public.pemesanan
  FOR ALL TO authenticated
  USING (public.can_manage_cabang(cabang_id))
  WITH CHECK (public.can_manage_cabang(cabang_id));

-- Policy: pemesanan_item
CREATE POLICY "pemesanan_item_select" ON public.pemesanan_item
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pemesanan p
      WHERE p.id = pemesanan_id AND public.can_access_cabang(p.cabang_id)
    )
  );
CREATE POLICY "pemesanan_item_write" ON public.pemesanan_item
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pemesanan p
      WHERE p.id = pemesanan_id AND public.can_manage_cabang(p.cabang_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.pemesanan p
      WHERE p.id = pemesanan_id AND public.can_manage_cabang(p.cabang_id)
    )
  );

-- Policy: pembayaran
CREATE POLICY "pembayaran_select" ON public.pembayaran
  FOR SELECT TO authenticated
  USING (public.can_access_cabang(cabang_id));
CREATE POLICY "pembayaran_write" ON public.pembayaran
  FOR ALL TO authenticated
  USING (public.can_manage_cabang(cabang_id))
  WITH CHECK (public.can_manage_cabang(cabang_id));

-- Policy: pengeluaran
CREATE POLICY "pengeluaran_select" ON public.pengeluaran
  FOR SELECT TO authenticated
  USING (public.can_access_cabang(cabang_id));
CREATE POLICY "pengeluaran_write" ON public.pengeluaran
  FOR ALL TO authenticated
  USING (public.can_manage_cabang(cabang_id))
  WITH CHECK (public.can_manage_cabang(cabang_id));

-- Policy: alokasi_bensin_produk
CREATE POLICY "alokasi_bensin_select" ON public.alokasi_bensin_produk
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pengeluaran pg
      WHERE pg.id = pengeluaran_id AND public.can_access_cabang(pg.cabang_id)
    )
  );
CREATE POLICY "alokasi_bensin_write" ON public.alokasi_bensin_produk
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pengeluaran pg
      WHERE pg.id = pengeluaran_id AND public.can_manage_cabang(pg.cabang_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.pengeluaran pg
      WHERE pg.id = pengeluaran_id AND public.can_manage_cabang(pg.cabang_id)
    )
  );

-- Policy: pembagian_hasil
CREATE POLICY "pembagian_hasil_select" ON public.pembagian_hasil
  FOR SELECT TO authenticated
  USING (public.can_access_cabang(cabang_id));
CREATE POLICY "pembagian_hasil_write" ON public.pembagian_hasil
  FOR ALL TO authenticated
  USING (public.can_manage_cabang(cabang_id))
  WITH CHECK (public.can_manage_cabang(cabang_id));

-- Policy: pembagian_gaji_detail
CREATE POLICY "pembagian_gaji_select" ON public.pembagian_gaji_detail
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pembagian_hasil ph
      WHERE ph.id = pembagian_hasil_id AND public.can_manage_cabang(ph.cabang_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.karyawan k
      WHERE k.id = karyawan_id AND k.profile_id = auth.uid()
    )
  );
CREATE POLICY "pembagian_gaji_write" ON public.pembagian_gaji_detail
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pembagian_hasil ph
      WHERE ph.id = pembagian_hasil_id AND public.can_manage_cabang(ph.cabang_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.pembagian_hasil ph
      WHERE ph.id = pembagian_hasil_id AND public.can_manage_cabang(ph.cabang_id)
    )
  );

-- Policy: pembagian_dividen_detail
CREATE POLICY "pembagian_dividen_select" ON public.pembagian_dividen_detail
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pembagian_hasil ph
      WHERE ph.id = pembagian_hasil_id AND public.can_manage_cabang(ph.cabang_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.pemilik pm
      WHERE pm.id = pemilik_id AND pm.profile_id = auth.uid()
    )
  );
CREATE POLICY "pembagian_dividen_write" ON public.pembagian_dividen_detail
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pembagian_hasil ph
      WHERE ph.id = pembagian_hasil_id AND public.can_manage_cabang(ph.cabang_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.pembagian_hasil ph
      WHERE ph.id = pembagian_hasil_id AND public.can_manage_cabang(ph.cabang_id)
    )
  );

-- Policy: mutasi_kas
CREATE POLICY "mutasi_kas_select" ON public.mutasi_kas
  FOR SELECT TO authenticated
  USING (public.can_access_cabang(cabang_id));
CREATE POLICY "mutasi_kas_write" ON public.mutasi_kas
  FOR ALL TO authenticated
  USING (public.can_manage_cabang(cabang_id))
  WITH CHECK (public.can_manage_cabang(cabang_id));

-- ============================================================================
-- 5. GRANTS SCHEMA & TABEL UNTUK ROLE SUPABASE
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;
