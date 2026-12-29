"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  List,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import {
  STATUS_PEMESANAN_LABEL,
  USER_ROLES,
  type StatusPemesanan,
} from "@/lib/constants";
import { cn, formatWhatsAppUrl } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StockAvailabilityCalendar } from "@/components/kalender/stock-availability-calendar";
import { NotaModal } from "@/components/modals/nota-modal";

interface KalenderBookingRow {
  id: string;
  kode_pemesanan: string;
  cabang_id: string;
  nama_event: string | null;
  lokasi_event: string | null;
  posisi_pemesan: string | null;
  jaminan: string | null;
  tanggal_mulai: string;
  tanggal_selesai: string;
  status: StatusPemesanan;
  catatan: string | null;
  cabang?: { nama_cabang: string } | null;
  customer?: {
    nama: string;
    kontak: string | null;
    instansi: string | null;
  } | null;
  pemesanan_item?: Array<{
    id: string;
    jumlah_unit: number;
    produk?: { nama_produk: string } | null;
  }>;
}

type AgendaType = "antar" | "jemput";

interface CalendarAgendaItem {
  key: string;
  type: AgendaType;
  dateTime: Date;
  dateKey: string; // YYYY-MM-DD
  timeLabel: string; // HH:mm
  booking: KalenderBookingRow;
}

const WEEKDAY_HEADERS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function formatUnitsSummary(
  items: KalenderBookingRow["pemesanan_item"]
): string {
  if (!items || items.length === 0) return "-";
  return items
    .map((pi) => `${pi.jumlah_unit}x ${pi.produk?.nama_produk ?? "Produk"}`)
    .join(", ");
}

const WA_ICON = {
  calendar: "\u{1F4C5}",
  blue: "\u{1F535}",
  orange: "\u{1F7E0}",
  check: "\u2705",
};

function buildDailyScheduleWaMessage(
  date: Date,
  agendas: CalendarAgendaItem[]
): string {
  const activeOnly = agendas.filter((a) => a.booking.status !== "selesai");
  const targetList = activeOnly.length > 0 ? activeOnly : agendas;
  const antarList = targetList.filter((a) => a.type === "antar");
  const jemputList = targetList.filter((a) => a.type === "jemput");

  const dateLabel = format(date, "EEEE, dd MMM yyyy", { locale: idLocale });
  const lines: string[] = [
    `${WA_ICON.calendar} *JADWAL LOGISTIK KANAL TIGA*`,
    `${dateLabel} (${targetList.length} Agenda)`,
  ];

  const appendGroup = (
    title: string,
    list: CalendarAgendaItem[],
    isJemput: boolean
  ) => {
    if (list.length === 0) return;
    lines.push("", title);
    list.forEach((item, idx) => {
      const b = item.booking;
      const acara = b.nama_event || b.customer?.nama || b.kode_pemesanan;
      const doneTag = b.status === "selesai" ? " (Selesai)" : "";
      lines.push(`${idx + 1}. *${item.timeLabel} WIB* - ${acara}${doneTag}`);
      if (b.lokasi_event) lines.push(`   • Lokasi: ${b.lokasi_event}`);
      lines.push(`   • Unit: ${formatUnitsSummary(b.pemesanan_item)}`);
      const picStr = [
        b.customer?.nama ?? "-",
        b.customer?.kontak ? `(${b.customer.kontak})` : "",
      ]
        .filter(Boolean)
        .join(" ");
      lines.push(`   • PIC: ${picStr}`);
      if (isJemput && b.jaminan) {
        lines.push(`   • Jaminan: ${b.jaminan}`);
      }
      if (b.catatan) {
        lines.push(`   • Catatan: ${b.catatan}`);
      }
      if (idx < list.length - 1) {
        lines.push("");
      }
    });
  };

  appendGroup(`${WA_ICON.blue} *SERAH TERIMA (MULAI)*`, antarList, false);
  appendGroup(`${WA_ICON.orange} *PENGEMBALIAN (SELESAI)*`, jemputList, true);

  return lines.join("\n");
}

function buildLogisticsReportWaMessage(
  item: CalendarAgendaItem,
  reporterName: string
): string {
  const b = item.booking;
  const isAntar = item.type === "antar";
  const acara = b.nama_event || b.customer?.nama || b.kode_pemesanan;
  const nowStr = format(new Date(), "dd MMM yyyy, HH:mm", { locale: idLocale });

  const lines: string[] = [
    isAntar
      ? `${WA_ICON.check} *LAPORAN LOGISTIK — SUDAH DISERAHKAN*`
      : `${WA_ICON.check} *LAPORAN LOGISTIK — SUDAH DIKEMBALIKAN*`,
    `• Acara: ${acara} (${b.kode_pemesanan})`,
  ];
  if (b.lokasi_event) lines.push(`• Lokasi: ${b.lokasi_event}`);
  lines.push(`• Unit: ${formatUnitsSummary(b.pemesanan_item)}`);
  lines.push(`• PIC: ${b.customer?.nama ?? "-"}`);
  if (!isAntar && b.jaminan) {
    lines.push(`• Jaminan: ${b.jaminan} (Dikembalikan)`);
  }
  if (!isAntar) {
    lines.push(`• Kondisi Unit: Lengkap & Aman`);
  }
  lines.push(`• Waktu Lapor: ${nowStr} WIB`);
  lines.push(`• Petugas: ${reporterName || "Tim Logistik"}`);

  return lines.join("\n");
}

function openWhatsAppShare(text: string) {
  const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

function KalenderPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "stok" ? "stok" : "jadwal";
  const [mainTab, setMainTab] = useState<string>(initialTab);

  useEffect(() => {
    const paramTab = searchParams.get("tab");
    if (paramTab === "stok" || paramTab === "jadwal") {
      setMainTab(paramTab);
    }
  }, [searchParams]);

  const { selectedBranchId, userProfile } = useBranch();
  const isKaryawan = userProfile?.role === USER_ROLES.KARYAWAN;

  const [currentMonth, setCurrentMonth] = useState<Date>(() =>
    startOfMonth(new Date())
  );
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [typeFilter, setTypeFilter] = useState<"semua" | AgendaType>("semua");
  const [statusFilter, setStatusFilter] = useState<
    "semua" | "aktif" | "selesai"
  >("semua");
  const [mobileView, setMobileView] = useState<"kalender" | "daftar">(
    "kalender"
  );
  const detailPanelRef = useRef<HTMLDivElement>(null);

  const [bookings, setBookings] = useState<KalenderBookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notaPemesananId, setNotaPemesananId] = useState<string | null>(null);

  const fetchSchedules = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    const activeStatuses =
      statusFilter === "aktif"
        ? ["sudah_dp", "berlangsung"]
        : statusFilter === "selesai"
          ? ["selesai"]
          : ["sudah_dp", "berlangsung", "selesai"];

    let query = supabase
      .from("pemesanan")
      .select(
        "id, kode_pemesanan, cabang_id, nama_event, lokasi_event, posisi_pemesan, jaminan, tanggal_mulai, tanggal_selesai, status, catatan, cabang(nama_cabang), customer(nama, kontak, instansi), pemesanan_item(id, jumlah_unit, produk(nama_produk))"
      )
      .in("status", activeStatuses)
      .order("tanggal_mulai", { ascending: true });

    if (selectedBranchId !== "all") {
      query = query.eq("cabang_id", selectedBranchId);
    }

    const { data, error } = await query;
    if (error) {
      toast.error("Gagal memuat jadwal kalender: " + error.message);
      setBookings([]);
    } else {
      setBookings((data ?? []) as unknown as KalenderBookingRow[]);
    }
    setLoading(false);
  }, [selectedBranchId, statusFilter]);

  useEffect(() => {
    fetchSchedules();
  }, [fetchSchedules]);

  // Ubah setiap pemesanan menjadi 2 agenda: Antar (tanggal_mulai) & Jemput (tanggal_selesai)
  const allAgendas = useMemo<CalendarAgendaItem[]>(() => {
    const list: CalendarAgendaItem[] = [];

    for (const b of bookings) {
      if (b.tanggal_mulai) {
        const dt = parseISO(b.tanggal_mulai);
        if (!Number.isNaN(dt.getTime())) {
          list.push({
            key: `${b.id}-antar`,
            type: "antar",
            dateTime: dt,
            dateKey: format(dt, "yyyy-MM-dd"),
            timeLabel: format(dt, "HH:mm"),
            booking: b,
          });
        }
      }
      if (b.tanggal_selesai) {
        const dt = parseISO(b.tanggal_selesai);
        if (!Number.isNaN(dt.getTime())) {
          list.push({
            key: `${b.id}-jemput`,
            type: "jemput",
            dateTime: dt,
            dateKey: format(dt, "yyyy-MM-dd"),
            timeLabel: format(dt, "HH:mm"),
            booking: b,
          });
        }
      }
    }

    return list
      .filter((item) => typeFilter === "semua" || item.type === typeFilter)
      .sort((a, b) => a.dateTime.getTime() - b.dateTime.getTime());
  }, [bookings, typeFilter]);

  const agendaByDate = useMemo(() => {
    const map = new Map<string, CalendarAgendaItem[]>();
    for (const item of allAgendas) {
      const arr = map.get(item.dateKey) ?? [];
      arr.push(item);
      map.set(item.dateKey, arr);
    }
    return map;
  }, [allAgendas]);

  // Grid tanggal untuk bulan aktif (Senin -> Minggu)
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    return eachDayOfInterval({ start: gridStart, end: gridEnd });
  }, [currentMonth]);

  const selectedDateKey = format(selectedDate, "yyyy-MM-dd");
  const selectedAgendas = useMemo(
    () => agendaByDate.get(selectedDateKey) ?? [],
    [agendaByDate, selectedDateKey]
  );

  const monthAgendas = useMemo(
    () => allAgendas.filter((item) => isSameMonth(item.dateTime, currentMonth)),
    [allAgendas, currentMonth]
  );

  // Statistik bulan yang sedang dilihat
  const monthStats = useMemo(() => {
    const todayKey = format(new Date(), "yyyy-MM-dd");
    let antarBulan = 0;
    let jemputBulan = 0;
    let agendaHariIni = 0;

    for (const item of allAgendas) {
      if (isSameMonth(item.dateTime, currentMonth)) {
        if (item.type === "antar") antarBulan += 1;
        else jemputBulan += 1;
      }
      if (item.dateKey === todayKey) {
        agendaHariIni += 1;
      }
    }

    return {
      totalBulan: antarBulan + jemputBulan,
      antarBulan,
      jemputBulan,
      agendaHariIni,
    };
  }, [allAgendas, currentMonth]);

  async function handleCopyText(text: string, successMsg: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(successMsg);
    } catch {
      toast.error("Gagal menyalin teks ke clipboard.");
    }
  }

  function handleJumpToday() {
    const now = new Date();
    setCurrentMonth(startOfMonth(now));
    setSelectedDate(now);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <CalendarDays className="h-6 w-6 text-primary" />
            Jadwal &amp; Kalender
          </h1>
          <p className="text-sm text-muted-foreground">
            Pantau jadwal serah terima &amp; pengembalian barang serta peta
            ketersediaan stok per tanggal.
          </p>
        </div>
      </div>

      <Tabs
        value={mainTab}
        onValueChange={(v) => setMainTab(v ?? "jadwal")}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="jadwal" className="gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" />
            Jadwal Serah Terima &amp; Kembali
          </TabsTrigger>
          <TabsTrigger value="stok" className="gap-1.5">
            <Boxes className="h-3.5 w-3.5" />
            Ketersediaan Stok
          </TabsTrigger>
        </TabsList>

        <TabsContent value="stok" className="mt-0">
          <StockAvailabilityCalendar />
        </TabsContent>

        <TabsContent value="jadwal" className="mt-0 space-y-4">
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          {/* Toggle tampilan Mobile: Kalender vs Daftar Agenda */}
          <div className="grid w-full grid-cols-2 rounded-lg border border-border/80 bg-muted/40 p-0.5 sm:w-auto sm:inline-flex lg:hidden">
            <button
              type="button"
              onClick={() => setMobileView("kalender")}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                mobileView === "kalender"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Kalender
            </button>
            <button
              type="button"
              onClick={() => setMobileView("daftar")}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                mobileView === "daftar"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <List className="h-3.5 w-3.5" />
              Daftar ({monthAgendas.length})
            </button>
          </div>

          <div className="grid w-full grid-cols-3 rounded-lg border border-border/80 bg-muted/40 p-0.5 sm:w-auto sm:inline-flex">
            {(
              [
                { value: "semua", label: "Semua Status" },
                { value: "aktif", label: "Aktif" },
                { value: "selesai", label: "Selesai" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-center text-xs font-medium transition-colors",
                  statusFilter === opt.value
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid w-full grid-cols-3 rounded-lg border border-border/80 bg-muted/40 p-0.5 sm:w-auto sm:inline-flex">
            {(
              [
                { value: "semua", label: "Semua" },
                { value: "antar", label: "Serah Terima" },
                { value: "jemput", label: "Pengembalian" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTypeFilter(opt.value)}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-center text-xs font-medium transition-colors",
                  typeFilter === opt.value
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

      {/* Ringkasan Mini Bulan Ini */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Card size="sm" className="kt-wash-amber">
          <CardContent>
            <p className="text-[11px] font-medium text-muted-foreground">
              Agenda Hari Ini
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-foreground">
              {monthStats.agendaHariIni}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="kt-wash-lavender">
          <CardContent>
            <p className="text-[11px] font-medium text-muted-foreground">
              Total Bulan {format(currentMonth, "MMM yyyy", { locale: idLocale })}
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-foreground">
              {monthStats.totalBulan}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="kt-wash-sky">
          <CardContent>
            <p className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
              Serah Terima (Mulai)
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-sky-800 dark:text-sky-400">
              {monthStats.antarBulan}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="kt-wash-amber">
          <CardContent>
            <p className="text-[11px] font-medium text-amber-800 dark:text-amber-400">
              Pengembalian (Selesai)
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-800 dark:text-amber-400">
              {monthStats.jemputBulan}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Mode Daftar Agenda Khusus Mobile */}
      {mobileView === "daftar" && (
        <Card className="lg:hidden">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base capitalize">
                Daftar Agenda {format(currentMonth, "MMMM yyyy", { locale: idLocale })}
              </CardTitle>
              <CardDescription className="text-xs">
                {monthAgendas.length} agenda bulan ini
              </CardDescription>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {monthAgendas.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                Tidak ada jadwal pada bulan ini.
              </div>
            ) : (
              monthAgendas.map((item) => {
                const b = item.booking;
                const isDone = b.status === "selesai";
                const isAntar = item.type === "antar";
                return (
                  <button
                    key={`list-${item.key}`}
                    type="button"
                    onClick={() => {
                      setSelectedDate(item.dateTime);
                      setMobileView("kalender");
                      setTimeout(() => {
                        detailPanelRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "nearest",
                        });
                      }, 80);
                    }}
                    className={cn(
                      "w-full rounded-lg border p-3 text-left transition-colors hover:bg-muted/40",
                      isDone
                        ? "border-l-4 border-l-emerald-500 bg-emerald-50/30"
                        : isAntar
                          ? "border-l-4 border-l-blue-500"
                          : "border-l-4 border-l-amber-500"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-foreground">
                        {format(item.dateTime, "dd MMM", { locale: idLocale })}{" "}
                        • {item.timeLabel} WIB
                      </span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          isDone
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : isAntar
                              ? "border-blue-200 bg-blue-50 text-blue-700"
                              : "border-amber-200 bg-amber-50 text-amber-700"
                        )}
                      >
                        {isDone
                          ? `✓ Selesai (${isAntar ? "Serah Terima" : "Pengembalian"})`
                          : isAntar
                            ? "Serah Terima"
                            : "Pengembalian"}
                      </Badge>
                    </div>
                    <div className="mt-1 text-sm font-semibold">
                      {b.nama_event || b.customer?.nama || b.kode_pemesanan}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      PIC: {b.customer?.nama ?? "-"}
                      {b.lokasi_event ? ` • ${b.lokasi_event}` : ""}
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>
      )}

      {/* Konten Utama: Grid Kalender + Panel Agenda Tanggal Terpilih */}
      <div
        className={cn(
          "grid gap-5 lg:grid-cols-12 items-start",
          mobileView === "daftar" && "hidden lg:grid"
        )}
      >
        {/* Kalender Bulanan */}
        <Card className="lg:col-span-7 xl:col-span-8 min-w-0">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base capitalize">
                {format(currentMonth, "MMMM yyyy", { locale: idLocale })}
              </CardTitle>
              <CardDescription className="text-xs">
                Klik tanggal untuk melihat detail jam serah terima &amp; pengembalian.
              </CardDescription>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2.5 text-xs"
                onClick={handleJumpToday}
              >
                Hari Ini
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0">
            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div>
                {/* Legenda 3 Warna di Atas Grid */}
                <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
                    Serah Terima (Aktif)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                    Pengembalian (Aktif)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    Selesai (✓)
                  </span>
                </div>

                {/* Header Hari */}
                <div className="grid grid-cols-7 gap-1 mb-1">
                  {WEEKDAY_HEADERS.map((day) => (
                    <div
                      key={day}
                      className="py-1.5 text-center text-[11px] font-semibold text-muted-foreground"
                    >
                      {day}
                    </div>
                  ))}
                </div>

                {/* Grid Tanggal */}
                <div className="grid grid-cols-7 gap-1">
                  {calendarDays.map((day) => {
                    const key = format(day, "yyyy-MM-dd");
                    const dayItems = agendaByDate.get(key) ?? [];
                    const isCurrentMonth = isSameMonth(day, currentMonth);
                    const isToday = isSameDay(day, new Date());
                    const isSelected = isSameDay(day, selectedDate);

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setSelectedDate(day);
                          if (!isCurrentMonth) {
                            setCurrentMonth(startOfMonth(day));
                          }
                          if (
                            typeof window !== "undefined" &&
                            window.innerWidth < 1024
                          ) {
                            setTimeout(() => {
                              detailPanelRef.current?.scrollIntoView({
                                behavior: "smooth",
                                block: "nearest",
                              });
                            }, 60);
                          }
                        }}
                        className={cn(
                          "group flex min-h-[48px] sm:min-h-[78px] flex-col items-stretch rounded-lg border p-1 sm:p-1.5 text-left transition-colors",
                          isCurrentMonth
                            ? "bg-card border-border/80 hover:bg-muted/50"
                            : "bg-muted/35 border-border/50 text-muted-foreground/60 hover:bg-muted/50",
                          isSelected &&
                            "border-amber-500/80 ring-1 ring-amber-500/50 bg-amber-100/35",
                          !isSelected && isToday && "border-amber-400/70 bg-amber-50/40"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={cn(
                              "inline-flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full text-[11px] sm:text-xs font-semibold tabular-nums",
                              isToday
                                ? "bg-primary text-primary-foreground"
                                : isSelected
                                  ? "text-primary font-bold"
                                  : ""
                            )}
                          >
                            {format(day, "d")}
                          </span>
                          {dayItems.length > 0 && (
                            <span className="text-[10px] font-semibold text-muted-foreground sm:hidden tabular-nums">
                              {dayItems.length}
                            </span>
                          )}
                        </div>

                        {/* Mobile: dot indicators (3 warna: Biru Antar, Amber Jemput, Hijau Selesai) */}
                        {dayItems.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1 sm:hidden">
                            {dayItems.slice(0, 4).map((it) => {
                              const isDone = it.booking.status === "selesai";
                              return (
                                <span
                                  key={it.key}
                                  className={cn(
                                    "h-1.5 w-1.5 rounded-full",
                                    isDone
                                      ? "bg-emerald-500"
                                      : it.type === "antar"
                                        ? "bg-blue-500"
                                        : "bg-amber-500"
                                  )}
                                />
                              );
                            })}
                          </div>
                        )}

                        {/* Desktop: event pills (3 warna + centang untuk selesai) */}
                        <div className="mt-1 hidden sm:flex flex-col gap-0.5 overflow-hidden">
                          {dayItems.slice(0, 3).map((it) => {
                            const isDone = it.booking.status === "selesai";
                            const title =
                              it.booking.nama_event ||
                              it.booking.customer?.nama ||
                              it.booking.kode_pemesanan;
                            return (
                              <div
                                key={it.key}
                                className={cn(
                                  "truncate rounded px-1 py-0.5 text-[10px] font-medium leading-tight",
                                  isDone
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-300"
                                    : it.type === "antar"
                                      ? "bg-blue-50 text-blue-800 border border-blue-200/70 dark:bg-blue-950/60 dark:text-blue-300"
                                      : "bg-amber-50 text-amber-900 border border-amber-200/70 dark:bg-amber-950/60 dark:text-amber-300"
                                )}
                                title={`${it.timeLabel} ${isDone ? "Selesai • " : ""}${it.type === "antar" ? "Serah Terima" : "Pengembalian"} • ${title}`}
                              >
                                <span className="font-mono font-bold">
                                  {isDone ? "✓ " : ""}
                                  {it.timeLabel}
                                </span>{" "}
                                {title}
                              </div>
                            );
                          })}
                          {dayItems.length > 3 && (
                            <span className="px-1 text-[10px] font-medium text-muted-foreground">
                              +{dayItems.length - 3} lainnya
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Panel Detail Agenda Tanggal Terpilih */}
        <Card
          ref={detailPanelRef}
          className="lg:col-span-5 xl:col-span-4 min-w-0 flex flex-col lg:sticky lg:top-6"
        >
          <CardHeader className="pb-3 space-y-2">
            <div>
              <CardTitle className="text-base capitalize">
                {format(selectedDate, "EEEE, dd MMMM yyyy", { locale: idLocale })}
              </CardTitle>
              <CardDescription className="text-xs">
                {selectedAgendas.length === 0
                  ? "Tidak ada jadwal serah terima atau pengembalian."
                  : `${selectedAgendas.length} agenda terjadwal (diurutkan dari jam paling awal).`}
              </CardDescription>
            </div>
            {!isKaryawan && selectedAgendas.length > 0 && (
              <div className="flex items-center gap-1.5 pt-0.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 flex-1 border-emerald-300/80 bg-emerald-50/70 text-xs text-emerald-800 hover:bg-emerald-100/75 hover:text-emerald-900"
                  onClick={() =>
                    openWhatsAppShare(
                      buildDailyScheduleWaMessage(selectedDate, selectedAgendas)
                    )
                  }
                >
                  <MessageCircle className="mr-1.5 h-3.5 w-3.5" />
                  Kirim Jadwal ke WA
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="outline"
                  className="h-8 w-8 shrink-0"
                  title="Salin teks jadwal ke clipboard"
                  onClick={() =>
                    void handleCopyText(
                      buildDailyScheduleWaMessage(selectedDate, selectedAgendas),
                      "Teks jadwal berhasil disalin. Tinggal paste di grup WA."
                    )
                  }
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent className="flex-1 space-y-3">
            {selectedAgendas.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                Belum ada jadwal serah terima atau pengembalian pada tanggal ini.
              </div>
            ) : (
              selectedAgendas.map((item) => {
                const b = item.booking;
                const isAntar = item.type === "antar";
                const isDone = b.status === "selesai";
                return (
                  <div
                    key={item.key}
                    className={cn(
                      "rounded-xl border border-border/80 bg-card p-3.5 space-y-2.5 shadow-[0_1px_3px_rgba(31,41,55,0.03)] transition-colors",
                      isDone
                        ? "border-l-4 border-l-emerald-500 bg-emerald-50/25 dark:bg-emerald-950/10"
                        : isAntar
                          ? "border-l-4 border-l-sky-500 bg-sky-50/15"
                          : "border-l-4 border-l-amber-500 bg-amber-50/15"
                    )}
                  >
                    {/* Top Row: Time + Task Type + Status */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] font-semibold gap-1",
                            isDone
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : isAntar
                                ? "border-sky-200 bg-sky-50 text-sky-700"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                          )}
                        >
                          {isDone ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : isAntar ? (
                            <ArrowUpFromLine className="h-3 w-3" />
                          ) : (
                            <ArrowDownToLine className="h-3 w-3" />
                          )}
                          {isDone
                            ? `SELESAI (${isAntar ? "SERAH TERIMA" : "PENGEMBALIAN"})`
                            : isAntar
                              ? "SERAH TERIMA"
                              : "PENGEMBALIAN"}
                        </Badge>
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums">
                          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                          {item.timeLabel} WIB
                        </span>
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        {STATUS_PEMESANAN_LABEL[b.status] ?? b.status}
                      </Badge>
                    </div>

                    {/* Event & Location */}
                    <div className="space-y-1">
                      <div className="text-sm font-semibold leading-snug">
                        {b.nama_event || b.customer?.nama || b.kode_pemesanan}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="font-mono text-[11px]">
                          {b.kode_pemesanan}
                        </span>
                        {b.cabang?.nama_cabang && (
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="h-3 w-3" />
                            {b.cabang.nama_cabang}
                          </span>
                        )}
                      </div>
                      {b.lokasi_event && (
                        <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                          <span>{b.lokasi_event}</span>
                        </div>
                      )}
                    </div>

                    {/* PIC / Customer Contact */}
                    <div className="rounded-md bg-muted/40 p-2 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-medium">
                        <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span>
                          {b.customer?.nama ?? "-"}
                          {b.customer?.instansi
                            ? ` • ${b.customer.instansi}`
                            : ""}
                          {b.posisi_pemesan ? ` (${b.posisi_pemesan})` : ""}
                        </span>
                      </div>
                      {b.customer?.kontak && (
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          <a
                            href={`tel:${b.customer.kontak}`}
                            className="hover:underline text-primary font-medium"
                          >
                            {b.customer.kontak}
                          </a>
                          {formatWhatsAppUrl(b.customer.kontak) && (
                            <a
                              href={formatWhatsAppUrl(b.customer.kontak)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                              title="Chat via WhatsApp"
                            >
                              WA
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Daftar Barang */}
                    {(b.pemesanan_item ?? []).length > 0 && (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                          <Package className="h-3.5 w-3.5" />
                          Daftar Barang:
                        </div>
                        <ul className="space-y-0.5 pl-4 text-xs list-disc">
                          {(b.pemesanan_item ?? []).map((pi) => (
                            <li key={pi.id}>
                              <strong>{pi.jumlah_unit}x</strong>{" "}
                              {pi.produk?.nama_produk ?? "Produk"}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Jaminan (saat jemput atau non-karyawan) */}
                    {b.jaminan && (!isKaryawan || !isAntar) && (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>
                          Jaminan: <strong className="text-foreground">{b.jaminan}</strong>
                        </span>
                      </div>
                    )}

                    {/* Catatan */}
                    {b.catatan && (
                      <p className="text-[11px] text-muted-foreground italic">
                        Catatan: {b.catatan}
                      </p>
                    )}

                    {/* Aksi Laporan Logistik 1-Klik ke WA, Download Nota Real-Time, & Link Transaksi */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                      {!isDone ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 border-emerald-300/80 bg-emerald-50/70 px-2.5 text-[11px] text-emerald-800 hover:bg-emerald-100/75 hover:text-emerald-900"
                            onClick={() =>
                              openWhatsAppShare(
                                buildLogisticsReportWaMessage(
                                  item,
                                  userProfile?.nama_lengkap || "Tim Logistik"
                                )
                              )
                            }
                          >
                            <MessageCircle className="mr-1 h-3 w-3" />
                            {isAntar
                              ? "Lapor Sudah Diserahkan"
                              : "Lapor Sudah Dikembalikan"}
                          </Button>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="outline"
                            className="h-7 w-7 shrink-0"
                            title="Salin teks laporan"
                            onClick={() =>
                              void handleCopyText(
                                buildLogisticsReportWaMessage(
                                  item,
                                  userProfile?.nama_lengkap || "Tim Logistik"
                                ),
                                "Teks laporan logistik disalin."
                              )
                            }
                          >
                            <Copy className="h-3 w-3" />
                          </Button>
                        </div>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2.5 text-[11px]"
                          onClick={() => setNotaPemesananId(b.id)}
                        >
                          <FileText className="mr-1 h-3 w-3" />
                          Nota
                        </Button>
                        {!isKaryawan && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => router.push("/transaksi")}
                          >
                            Transaksi
                            <ExternalLink className="ml-1 h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
        </TabsContent>
      </Tabs>

      {/* Modal Pratinjau & Unduh Nota Real-Time (Semua Role) */}
      <NotaModal
        pemesananId={notaPemesananId}
        open={Boolean(notaPemesananId)}
        onOpenChange={(open) => {
          if (!open) setNotaPemesananId(null);
        }}
      />
    </div>
  );
}

export default function KalenderPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Memuat kalender...
        </div>
      }
    >
      <KalenderPageContent />
    </Suspense>
  );
}
