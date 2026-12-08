import { format, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";

export function formatRupiah(amount: number | null | undefined): string {
  const value = amount ?? 0;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatTanggal(
  date: string | Date | null | undefined,
  pattern = "dd MMM yyyy"
): string {
  if (!date) return "-";
  const parsed = typeof date === "string" ? parseISO(date) : date;
  if (Number.isNaN(parsed.getTime())) return "-";
  return format(parsed, pattern, { locale: idLocale });
}

export function formatTanggalLengkap(
  date: string | Date | null | undefined
): string {
  return formatTanggal(date, "dd MMMM yyyy, HH:mm");
}

export function formatPersentase(
  value: number | null | undefined,
  decimals = 1
): string {
  const num = value ?? 0;
  return `${num.toFixed(decimals)}%`;
}
