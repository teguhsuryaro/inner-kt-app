export const APP_NAME = "Inner KT";
export const APP_SUBTITLE = "Kanal Tiga Internal System";

export const PEMBAGIAN_HASIL = {
  GAJI_PERSEN: 45,
  DIVIDEN_PERSEN: 50,
  KAS_PERSEN: 5,
} as const;

export const DURASI_HARGA_KHUSUS_MIN_HARI = 2;

export const USER_ROLES = {
  OWNER: "owner",
  ADMIN_CABANG: "admin_cabang",
  KARYAWAN: "karyawan",
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const USER_ROLE_LABEL: Record<UserRole, string> = {
  owner: "Owner",
  admin_cabang: "Admin Cabang",
  karyawan: "Karyawan",
};

export const STATUS_PEMESANAN = {
  MENUNGGU_DP: "menunggu_dp",
  SUDAH_DP: "sudah_dp",
  GAGAL: "gagal",
  BATAL_CUSTOMER: "batal_customer",
  BERLANGSUNG: "berlangsung",
  SELESAI: "selesai",
} as const;

export type StatusPemesanan =
  (typeof STATUS_PEMESANAN)[keyof typeof STATUS_PEMESANAN];

export const STATUS_PEMESANAN_LABEL: Record<StatusPemesanan, string> = {
  menunggu_dp: "Menunggu DP",
  sudah_dp: "Sudah DP",
  gagal: "Gagal (Kalah Cepat)",
  batal_customer: "Batal Customer",
  berlangsung: "Berlangsung",
  selesai: "Selesai",
};

export const TIPE_PEMBAYARAN = {
  DP: "dp",
  CICILAN: "cicilan",
  PELUNASAN: "pelunasan",
} as const;

export type TipePembayaran =
  (typeof TIPE_PEMBAYARAN)[keyof typeof TIPE_PEMBAYARAN];

export const KATEGORI_TARIF = {
  UMUM: "umum",
  MAHASISWA_UNSOED: "mahasiswa_unsoed",
} as const;

export type KategoriTarif =
  (typeof KATEGORI_TARIF)[keyof typeof KATEGORI_TARIF];

export const KATEGORI_TARIF_LABEL: Record<KategoriTarif, string> = {
  umum: "Umum",
  mahasiswa_unsoed: "Mahasiswa Unsoed",
};

export const JENIS_DISKON = {
  SPONSOR: "sponsor",
  LAINNYA: "lainnya",
} as const;

export type JenisDiskon = (typeof JENIS_DISKON)[keyof typeof JENIS_DISKON];

export const JENIS_DISKON_LABEL: Record<JenisDiskon, string> = {
  sponsor: "Sponsor",
  lainnya: "Lainnya",
};

export const ASAL_PEMESANAN = {
  PROSPEK: "prospek",
  DATANG_LANGSUNG: "datang_langsung",
} as const;

export type AsalPemesanan =
  (typeof ASAL_PEMESANAN)[keyof typeof ASAL_PEMESANAN];

export const ASAL_PEMESANAN_LABEL: Record<AsalPemesanan, string> = {
  prospek: "Dari Prospek (Ditawari)",
  datang_langsung: "Datang Langsung",
};
