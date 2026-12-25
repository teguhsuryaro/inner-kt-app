const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

/**
 * Mengambil kunci YYYY-MM dari string tanggal/ISO menggunakan waktu lokal.
 */
export function extractYearMonth(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  // Jika sudah berbentuk YYYY-MM-DD (date-only), baca langsung tanpa pergeseran timezone
  const dateOnlyMatch = /^(\d{4})-(\d{2})-\d{2}$/.exec(dateStr.trim());
  if (dateOnlyMatch) {
    return `${dateOnlyMatch[1]}-${dateOnlyMatch[2]}`;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
}

export function formatYearMonthLabel(ym: string): string {
  const [yStr, mStr] = ym.split("-");
  const mIdx = Number(mStr) - 1;
  if (!yStr || Number.isNaN(mIdx) || mIdx < 0 || mIdx > 11) return ym;
  return `${MONTH_NAMES_ID[mIdx]} ${yStr}`;
}

/**
 * Mengekstrak daftar unik bulan (YYYY-MM) dari data, diurutkan terbaru terlebih dahulu.
 */
export function buildMonthOptions(
  dates: Array<string | null | undefined>
): Array<{ value: string; label: string }> {
  const set = new Set<string>();
  for (const d of dates) {
    const ym = extractYearMonth(d);
    if (ym) set.add(ym);
  }
  return Array.from(set)
    .sort((a, b) => (a < b ? 1 : -1))
    .map((ym) => ({ value: ym, label: formatYearMonthLabel(ym) }));
}

export function matchesMonth(
  dateStr: string | null | undefined,
  selectedMonth: string
): boolean {
  if (!selectedMonth || selectedMonth === "ALL") return true;
  return extractYearMonth(dateStr) === selectedMonth;
}

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize: number
): T[] {
  if (pageSize <= 0) return items;
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * pageSize;
  return items.slice(start, start + pageSize);
}
