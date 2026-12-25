import { endOfDay, format, parseISO, startOfDay } from "date-fns";

export interface StockBookingUsageItem {
  id?: string;
  produk_id: string;
  jumlah_unit: number;
  pemesanan: {
    id?: string;
    kode_pemesanan?: string;
    cabang_id: string;
    nama_event?: string | null;
    status: string;
    tanggal_mulai: string;
    tanggal_selesai: string;
    customer?: { nama: string } | null;
    cabang?: { nama_cabang: string } | null;
  } | null;
}

/**
 * Mengecek apakah rentang sewa [tanggal_mulai, tanggal_selesai] beririsan dengan tanggal `targetDate`.
 */
export function isBookingOnDate(
  tanggalMulaiIso: string | null | undefined,
  tanggalSelesaiIso: string | null | undefined,
  targetDate: Date
): boolean {
  if (!tanggalMulaiIso || !tanggalSelesaiIso) return false;
  const mulai = parseISO(tanggalMulaiIso);
  const selesai = parseISO(tanggalSelesaiIso);
  if (Number.isNaN(mulai.getTime()) || Number.isNaN(selesai.getTime())) {
    return false;
  }
  const dayStart = startOfDay(targetDate);
  const dayEnd = endOfDay(targetDate);
  return mulai <= dayEnd && selesai >= dayStart;
}

export function formatBookingTimeRange(
  mulaiIso: string,
  selesaiIso: string
): string {
  const m = parseISO(mulaiIso);
  const s = parseISO(selesaiIso);
  if (Number.isNaN(m.getTime()) || Number.isNaN(s.getTime())) return "-";
  const sameDay = format(m, "yyyy-MM-dd") === format(s, "yyyy-MM-dd");
  if (sameDay) {
    return `${format(m, "HH:mm")} – ${format(s, "HH:mm")} WIB`;
  }
  return `${format(m, "dd/MM HH:mm")} – ${format(s, "dd/MM HH:mm")}`;
}

export type AvailabilityTone = "none" | "full" | "low" | "ok";

export function getAvailabilityTone(
  layakSewa: number,
  sisaTersedia: number
): AvailabilityTone {
  if (layakSewa <= 0) return "none";
  if (sisaTersedia <= 0) return "full";
  const ratio = sisaTersedia / layakSewa;
  if (ratio <= 0.3 || sisaTersedia < layakSewa) {
    return ratio <= 0.3 ? "low" : "ok";
  }
  return "ok";
}

export interface ProductDateUsageResult {
  terpakai: number;
  sisaTersedia: number;
  bookingCount: number;
  bookings: StockBookingUsageItem[];
}

export function computeProductUsageOnDate(
  produkId: string,
  layakSewa: number,
  targetDate: Date,
  activeItems: StockBookingUsageItem[],
  branchId?: string
): ProductDateUsageResult {
  const matched: StockBookingUsageItem[] = [];
  let terpakai = 0;

  for (const item of activeItems) {
    if (item.produk_id !== produkId) continue;
    const p = item.pemesanan;
    if (!p) continue;
    if (branchId && branchId !== "all" && p.cabang_id !== branchId) continue;
    if (!isBookingOnDate(p.tanggal_mulai, p.tanggal_selesai, targetDate)) {
      continue;
    }
    terpakai += Number(item.jumlah_unit || 0);
    matched.push(item);
  }

  return {
    terpakai,
    sisaTersedia: Math.max(0, layakSewa - terpakai),
    bookingCount: matched.length,
    bookings: matched,
  };
}
