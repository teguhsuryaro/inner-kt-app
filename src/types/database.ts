import type {
  AsalPemesanan,
  JenisDiskon,
  KategoriTarif,
  StatusPemesanan,
  TipePembayaran,
  UserRole,
} from "@/lib/constants";

export type StatusProspek =
  | "baru"
  | "follow_up"
  | "negosiasi"
  | "konversi_customer"
  | "batal";

export type StatusHubunganCustomer = "aktif" | "langganan" | "blacklist";
export type MetodePembayaran = "transfer" | "tunai" | "qris";
export type KategoriPengeluaran = "bensin" | "parkir" | "operasional_lain";
export type StatusPembayaranHasil =
  | "belum_dibayar"
  | "sebagian_dibayar"
  | "lunas";
export type JenisMutasiKas = "masuk" | "keluar";

export interface Cabang {
  id: string;
  kode_cabang: string;
  nama_cabang: string;
  alamat: string | null;
  no_telepon: string | null;
  persen_gaji: number;
  persen_dividen: number;
  persen_kas: number;
  is_active: boolean;
  created_at: string;
}

export interface Profile {
  id: string;
  nama_lengkap: string;
  email: string;
  role: UserRole;
  cabang_id: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Pemilik {
  id: string;
  profile_id: string | null;
  nama_pemilik: string;
  kontak: string | null;
  total_modal_disetor: number;
  total_modal_kembali: number;
  created_at: string;
}

export interface RiwayatModal {
  id: string;
  pemilik_id: string;
  cabang_id: string | null;
  nominal: number;
  tanggal: string;
  keterangan: string | null;
  created_at: string;
}

export interface Karyawan {
  id: string;
  profile_id: string | null;
  cabang_id: string;
  nama_karyawan: string;
  jabatan: string | null;
  no_hp: string | null;
  persentase_gaji: number;
  is_active: boolean;
  created_at: string;
}

export interface Produk {
  id: string;
  kode_produk: string;
  nama_produk: string;
  kategori: string | null;
  harga_asli_per_hari?: number | null;
  harga_normal_per_hari: number;
  harga_khusus_per_hari: number;
  harga_unsoed_normal_per_hari: number;
  harga_unsoed_khusus_per_hari: number;
  nilai_aset_per_unit: number;
  deskripsi: string | null;
  is_active: boolean;
  created_at: string;
}

export interface StokCabang {
  id: string;
  cabang_id: string;
  produk_id: string;
  total_stok: number;
  stok_rusak_maintenance: number;
  updated_at: string;
}

export interface KepemilikanAset {
  id: string;
  cabang_id: string;
  produk_id: string;
  pemilik_id: string;
  persentase: number;
  updated_at: string;
}

export interface Prospek {
  id: string;
  cabang_id: string;
  nama: string;
  kontak: string | null;
  instansi: string | null;
  posisi_pemesan: string | null;
  nama_event: string | null;
  lokasi_event: string | null;
  sumber_prospek: string | null;
  kategori_customer: KategoriTarif;
  kebutuhan_produk: string | null;
  estimasi_tanggal_sewa: string | null;
  status_prospek: StatusProspek;
  catatan: string | null;
  created_at: string;
}

export interface Customer {
  id: string;
  nama: string;
  kontak: string | null;
  email: string | null;
  alamat: string | null;
  instansi: string | null;
  posisi_pemesan: string | null;
  kategori_customer: KategoriTarif;
  status_hubungan: StatusHubunganCustomer;
  catatan: string | null;
  created_at: string;
}

export interface Pemesanan {
  id: string;
  kode_pemesanan: string;
  cabang_id: string;
  customer_id: string;
  prospek_id: string | null;
  asal_pemesanan: AsalPemesanan;
  nama_event: string | null;
  lokasi_event: string | null;
  posisi_pemesan: string | null;
  jaminan: string | null;
  tanggal_mulai: string;
  tanggal_selesai: string;
  durasi_hari: number;
  kategori_tarif: KategoriTarif;
  subtotal_sebelum_diskon: number;
  jenis_diskon: JenisDiskon | null;
  nominal_diskon: number;
  link_mou: string | null;
  total_biaya: number;
  total_dibayar: number;
  hari_terlambat?: number;
  biaya_keterlambatan?: number;
  catatan_keterlambatan?: string | null;
  status: StatusPemesanan;
  waktu_dp: string | null;
  alasan_gagal_atau_batal: string | null;
  catatan: string | null;
  created_by: string | null;
  created_at: string;
}

export interface PemesananItem {
  id: string;
  pemesanan_id: string;
  produk_id: string;
  jumlah_unit: number;
  harga_asli_per_hari?: number | null;
  harga_satuan_dipakai: number;
  is_harga_khusus: boolean;
  diskon_item?: number;
  subtotal: number;
}

export interface Pembayaran {
  id: string;
  pemesanan_id: string;
  cabang_id: string;
  jenis_pembayaran: TipePembayaran;
  nominal: number;
  metode_pembayaran: MetodePembayaran;
  tanggal_bayar: string;
  is_hangus: boolean;
  keterangan: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Pengeluaran {
  id: string;
  cabang_id: string;
  pemesanan_id: string | null;
  kategori: KategoriPengeluaran;
  nominal: number;
  tanggal: string;
  penerima_karyawan_id: string | null;
  keterangan: string | null;
  sudah_dibayar: boolean;
  tanggal_bayar: string | null;
  created_by: string | null;
  created_at: string;
}

export interface AlokasiBensinProduk {
  id: string;
  pengeluaran_id: string;
  produk_id: string;
  pendapatan_produk_acuan: number;
  proporsi_persen: number;
  nominal_alokasi: number;
}

export interface PembagianHasil {
  id: string;
  pemesanan_id: string;
  cabang_id: string;
  tanggal_transaksi: string;
  persen_gaji: number;
  persen_dividen: number;
  persen_kas: number;
  pendapatan_kotor: number;
  pengurang_biaya: number;
  dasar_pembagian: number;
  alokasi_gaji_45: number;
  alokasi_dividen_50: number;
  alokasi_kas_5: number;
  status_pembayaran: StatusPembayaranHasil;
  created_at: string;
}

export interface PembagianGajiDetail {
  id: string;
  pembagian_hasil_id: string;
  karyawan_id: string;
  persentase_awal: number;
  persentase: number;
  nominal: number;
  alasan_perubahan: string | null;
  sudah_dibayar: boolean;
  tanggal_bayar: string | null;
}

export interface PembagianDividenDetail {
  id: string;
  pembagian_hasil_id: string;
  produk_id: string;
  pemilik_id: string;
  persentase_awal: number;
  persentase_final: number;
  nominal: number;
  alasan_perubahan: string | null;
  sudah_dibayar: boolean;
  tanggal_bayar: string | null;
}

export interface MutasiKas {
  id: string;
  cabang_id: string;
  pembagian_hasil_id: string | null;
  pengeluaran_id: string | null;
  jenis: JenisMutasiKas;
  nominal: number;
  tanggal: string;
  keterangan: string | null;
  created_by: string | null;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  created_at: string;
  actor_id: string | null;
  actor_name: string;
  actor_role: string;
  cabang_id: string | null;
  module: string;
  action: string;
  entity_id: string | null;
  entity_label: string;
  summary: string;
  reason: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
}

export type KontenPlatform =
  | "ig_reels"
  | "tiktok"
  | "ig_feed_story"
  | "youtube_shorts"
  | "lainnya";

export type KontenStatus =
  | "ide"
  | "proses"
  | "siap_upload"
  | "sudah_upload";

export interface KontenTodo {
  id: string;
  judul: string;
  platform: KontenPlatform;
  status: KontenStatus;
  target_tanggal: string | null;
  catatan: string | null;
  link_referensi: string | null;
  created_by: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface MouDokumen {
  id: string;
  nomor_mou: string;
  pemesanan_id: string | null;
  cabang_id: string | null;
  tanggal_mou: string;
  kota_mou: string;
  pihak_pertama_nama: string;
  pihak_pertama_jabatan: string;
  pihak_pertama_alamat: string | null;
  pihak_kedua_nama: string;
  pihak_kedua_jabatan: string;
  pihak_kedua_instansi: string;
  pihak_kedua_kontak: string | null;
  pihak_kedua_alamat: string | null;
  nama_acara: string;
  lokasi_acara: string | null;
  tanggal_mulai: string;
  tanggal_selesai: string;
  daftar_unit_text: string;
  nilai_kontraprestasi: number;
  nominal_dibayar: number;
  benefit_sponsor: string;
  ketentuan_tambahan: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type BentukInvestasiAset = "uang" | "barang" | "kombinasi";
export type JenisJangkaWaktuAset = "berjangka" | "tanpa_jangka";
export type StatusSuratKepemilikan =
  | "aktif"
  | "diperpanjang"
  | "dialihkan"
  | "berakhir";
export type MekanismePenyelesaianAset =
  | "pengembalian_unit"
  | "buyback_nilai_wajar"
  | "pengembalian_dana_khusus"
  | "pengalihan_pihak_lain";

export interface SuratKepemilikanAset {
  id: string;
  nomor_surat: string;
  pemilik_id: string | null;
  cabang_id: string | null;
  status_surat: StatusSuratKepemilikan;
  tanggal_surat: string;
  kota_surat: string;
  pihak_pertama_nama: string;
  pihak_pertama_jabatan: string;
  pihak_pertama_alamat: string | null;
  pihak_kedua_nama: string;
  pihak_kedua_nik: string | null;
  pihak_kedua_kontak: string | null;
  pihak_kedua_alamat: string | null;
  pihak_kedua_rekening: string | null;
  bentuk_investasi: BentukInvestasiAset;
  nominal_uang: number;
  rincian_barang: string | null;
  estimasi_nilai_barang: number;
  rincian_porsi_text: string;
  jenis_jangka_waktu: JenisJangkaWaktuAset;
  tanggal_mulai: string;
  tanggal_berakhir: string | null;
  batas_konfirmasi_hari: number;
  mekanisme_penyelesaian: MekanismePenyelesaianAset;
  keterangan_penyelesaian: string | null;
  ketentuan_tambahan: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}
