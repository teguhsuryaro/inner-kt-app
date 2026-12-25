import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DURASI_HARGA_KHUSUS_MIN_HARI,
  type KategoriTarif,
} from "@/lib/constants";
import type { Produk } from "@/types/database";

export function calculateDurationDays(startStr: string, endStr: string): number {
  if (!startStr || !endStr) return 0;
  const start = new Date(startStr);
  const end = new Date(endStr);
  const diffMs = end.getTime() - start.getTime();
  if (Number.isNaN(diffMs) || diffMs <= 0) return 0;
  return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function getUnitPriceForDuration(
  produk: Pick<
    Produk,
    | "harga_normal_per_hari"
    | "harga_khusus_per_hari"
    | "harga_unsoed_normal_per_hari"
    | "harga_unsoed_khusus_per_hari"
  >,
  durasiHari: number,
  kategoriTarif: KategoriTarif = "umum"
): { harga: number; isHargaKhusus: boolean } {
  const isDurasiKhusus = durasiHari >= DURASI_HARGA_KHUSUS_MIN_HARI;
  const umumNormal = Number(produk.harga_normal_per_hari || 0);
  const umumKhususRaw = Number(produk.harga_khusus_per_hari || 0);
  const umumKhusus = umumKhususRaw > 0 ? umumKhususRaw : umumNormal;

  if (kategoriTarif === "mahasiswa_unsoed") {
    const unsoedNormal = Number(produk.harga_unsoed_normal_per_hari || 0);
    const unsoedKhusus = Number(produk.harga_unsoed_khusus_per_hari || 0);

    if (isDurasiKhusus) {
      const harga =
        unsoedKhusus > 0
          ? unsoedKhusus
          : unsoedNormal > 0
            ? unsoedNormal
            : umumKhusus;
      const baseOneDay = unsoedNormal > 0 ? unsoedNormal : umumNormal;
      return { harga, isHargaKhusus: harga !== baseOneDay };
    }

    const harga = unsoedNormal > 0 ? unsoedNormal : umumNormal;
    return { harga, isHargaKhusus: false };
  }

  if (isDurasiKhusus) {
    return {
      harga: umumKhusus,
      isHargaKhusus: umumKhusus !== umumNormal,
    };
  }

  return {
    harga: umumNormal,
    isHargaKhusus: false,
  };
}

/**
 * Menghitung persentase diskon default otomatis dari Harga Asli (pasaran) vs Harga Jual berlaku.
 * Mengembalikan 0 jika hargaAsli kosong, <= 0, atau <= hargaJual.
 */
export function calcDefaultDiscountPercent(
  hargaAsli: number | null | undefined,
  hargaJual: number
): number {
  const asli = Number(hargaAsli || 0);
  const jual = Number(hargaJual || 0);
  if (asli <= 0 || asli <= jual) return 0;
  return Math.round(((asli - jual) / asli) * 100);
}

export function generateKodePemesanan(): string {
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}${String(now.getDate()).padStart(2, "0")}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `KT-${ymd}-${rand}`;
}

export async function checkStockAvailability(
  supabase: SupabaseClient,
  cabangId: string,
  produkId: string,
  mulaiIso: string,
  selesaiIso: string,
  excludePemesananId?: string | null
): Promise<number> {
  const { data, error } = await supabase.rpc("cek_ketersediaan_stok", {
    p_cabang_id: cabangId,
    p_produk_id: produkId,
    p_mulai: mulaiIso,
    p_selesai: selesaiIso,
    p_exclude_pemesanan_id: excludePemesananId ?? null,
  });

  if (error) {
    throw new Error(error.message);
  }

  return Number(data ?? 0);
}
