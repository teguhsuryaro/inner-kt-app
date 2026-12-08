export type PeriodPreset =
  | "semua"
  | "bulan_ini"
  | "3_bulan"
  | "tahun_ini"
  | "custom";

export function getDateRangeForPreset(
  preset: PeriodPreset,
  customStart?: string,
  customEnd?: string
): {
  isAllTime: boolean;
  startDate: string;
  endDate: string;
  startIso: string;
  endIso: string;
} {
  if (preset === "semua") {
    return {
      isAllTime: true,
      startDate: "",
      endDate: "",
      startIso: "",
      endIso: "",
    };
  }

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const toYmd = (d: Date) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  let start = new Date(now.getFullYear(), now.getMonth(), 1);
  let end = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  if (preset === "3_bulan") {
    start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  } else if (preset === "tahun_ini") {
    start = new Date(now.getFullYear(), 0, 1);
    end = new Date(now.getFullYear(), 11, 31);
  } else if (preset === "custom" && customStart && customEnd) {
    const s = new Date(customStart);
    const e = new Date(customEnd);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime())) {
      start = s;
      end = e;
    }
  }

  const startDate = toYmd(start);
  const endDate = toYmd(end);

  return {
    isAllTime: false,
    startDate,
    endDate,
    startIso: `${startDate}T00:00:00.000Z`,
    endIso: `${endDate}T23:59:59.999Z`,
  };
}

export function exportToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
) {
  const escapeCell = (val: string | number | null | undefined) => {
    const str = String(val ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ];

  // Tambahkan UTF-8 BOM agar Excel membaca karakter Indonesia dengan benar
  const blob = new Blob(["\uFEFF" + lines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
