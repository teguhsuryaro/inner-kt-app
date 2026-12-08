"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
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
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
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
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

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

export default function KalenderPage() {
  const router = useRouter();
  const { selectedBranchId, userProfile } = useBranch();
  const isKaryawan = userProfile?.role === USER_ROLES.KARYAWAN;

  const [currentMonth, setCurrentMonth] = useState<Date>(() =>
    startOfMonth(new Date())
  );
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [typeFilter, setTypeFilter] = useState<"semua" | AgendaType>("semua");
  const [showCompleted, setShowCompleted] = useState(false);

  const [bookings, setBookings] = useState<KalenderBookingRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSchedules = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    const activeStatuses = showCompleted
      ? ["sudah_dp", "berlangsung", "selesai"]
      : ["sudah_dp", "berlangsung"];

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
  }, [selectedBranchId, showCompleted]);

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
            Jadwal pengantaran &amp; pengambilan barang otomatis dari transaksi
            aktif.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border bg-card p-0.5">
            {(
              [
                { value: "semua", label: "Semua" },
                { value: "antar", label: "Antar" },
                { value: "jemput", label: "Jemput" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTypeFilter(opt.value)}
                className={cn(
                  "rounded-sm px-2.5 py-1 text-xs font-medium transition-colors",
                  typeFilter === opt.value
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            type="button"
            size="sm"
            variant={showCompleted ? "secondary" : "outline"}
            className="h-8 text-xs"
            onClick={() => setShowCompleted((v) => !v)}
          >
            {showCompleted ? "Selesai: Ditampilkan" : "Tampilkan Selesai"}
          </Button>
        </div>
      </div>

      {/* Ringkasan Mini Bulan Ini */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-3.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              Agenda Hari Ini
            </p>
            <p className="mt-1 text-xl font-bold">{monthStats.agendaHariIni}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              Total Bulan {format(currentMonth, "MMM yyyy", { locale: idLocale })}
            </p>
            <p className="mt-1 text-xl font-bold">{monthStats.totalBulan}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
              Jadwal Antar / Mulai
            </p>
            <p className="mt-1 text-xl font-bold text-blue-600 dark:text-blue-400">
              {monthStats.antarBulan}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
              Jadwal Jemput / Selesai
            </p>
            <p className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400">
              {monthStats.jemputBulan}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Konten Utama: Grid Kalender + Panel Agenda Tanggal Terpilih */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Kalender Bulanan */}
        <Card className="lg:col-span-7 xl:col-span-8 min-w-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base capitalize">
                {format(currentMonth, "MMMM yyyy", { locale: idLocale })}
              </CardTitle>
              <CardDescription className="text-xs">
                Klik tanggal untuk melihat detail jam antar &amp; jemput.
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
                        }}
                        className={cn(
                          "group flex min-h-[72px] sm:min-h-[96px] flex-col items-stretch rounded-md border p-1 sm:p-1.5 text-left transition-all",
                          isCurrentMonth
                            ? "bg-card hover:bg-muted/40"
                            : "bg-muted/20 text-muted-foreground/60 hover:bg-muted/40",
                          isSelected &&
                            "border-primary ring-1 ring-primary bg-primary/5",
                          !isSelected && isToday && "border-blue-400"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={cn(
                              "inline-flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full text-[11px] sm:text-xs font-semibold",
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
                            <span className="text-[10px] font-semibold text-muted-foreground sm:hidden">
                              {dayItems.length}
                            </span>
                          )}
                        </div>

                        {/* Mobile: dot indicators */}
                        {dayItems.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1 sm:hidden">
                            {dayItems.slice(0, 4).map((it) => (
                              <span
                                key={it.key}
                                className={cn(
                                  "h-1.5 w-1.5 rounded-full",
                                  it.type === "antar"
                                    ? "bg-blue-500"
                                    : "bg-amber-500"
                                )}
                              />
                            ))}
                          </div>
                        )}

                        {/* Desktop: event pills */}
                        <div className="mt-1 hidden sm:flex flex-col gap-0.5 overflow-hidden">
                          {dayItems.slice(0, 3).map((it) => {
                            const title =
                              it.booking.nama_event ||
                              it.booking.customer?.nama ||
                              it.booking.kode_pemesanan;
                            return (
                              <div
                                key={it.key}
                                className={cn(
                                  "truncate rounded px-1 py-0.5 text-[10px] font-medium leading-tight",
                                  it.type === "antar"
                                    ? "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                                    : "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
                                )}
                                title={`${it.timeLabel} ${it.type === "antar" ? "Antar" : "Jemput"} • ${title}`}
                              >
                                <span className="font-bold">
                                  {it.timeLabel}
                                </span>{" "}
                                {it.type === "antar" ? "Antar" : "Jemput"} •{" "}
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

                {/* Legenda */}
                <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
                    Antar / Mulai Sewa
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
                    Jemput / Selesai Sewa
                  </span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Panel Detail Agenda Tanggal Terpilih */}
        <Card className="lg:col-span-5 xl:col-span-4 min-w-0 flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="text-base capitalize">
              {format(selectedDate, "EEEE, dd MMMM yyyy", { locale: idLocale })}
            </CardTitle>
            <CardDescription className="text-xs">
              {selectedAgendas.length === 0
                ? "Tidak ada jadwal pengantaran atau pengambilan."
                : `${selectedAgendas.length} agenda terjadwal (diurutkan dari jam paling awal).`}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-3">
            {selectedAgendas.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                Belum ada jadwal antar/jemput pada tanggal ini.
              </div>
            ) : (
              selectedAgendas.map((item) => {
                const b = item.booking;
                const isAntar = item.type === "antar";
                return (
                  <div
                    key={item.key}
                    className={cn(
                      "rounded-lg border p-3 space-y-2.5 transition-colors",
                      isAntar
                        ? "border-l-4 border-l-blue-500"
                        : "border-l-4 border-l-amber-500"
                    )}
                  >
                    {/* Top Row: Time + Task Type + Status */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <Badge
                          className={cn(
                            "text-[10px] font-bold gap-1",
                            isAntar
                              ? "bg-blue-600 hover:bg-blue-600 text-white"
                              : "bg-amber-600 hover:bg-amber-600 text-white"
                          )}
                        >
                          {isAntar ? (
                            <ArrowUpFromLine className="h-3 w-3" />
                          ) : (
                            <ArrowDownToLine className="h-3 w-3" />
                          )}
                          {isAntar ? "ANTAR BARANG" : "JEMPUT BARANG"}
                        </Badge>
                        <span className="inline-flex items-center gap-1 text-xs font-bold">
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
                        <div className="flex items-center gap-1.5 text-muted-foreground">
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          <a
                            href={`tel:${b.customer.kontak}`}
                            className="hover:underline text-primary font-medium"
                          >
                            {b.customer.kontak}
                          </a>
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

                    {/* Quick Link hanya untuk Owner & Admin Cabang */}
                    {!isKaryawan && (
                      <div className="pt-1 flex justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => router.push("/transaksi")}
                        >
                          Buka di Transaksi
                          <ExternalLink className="ml-1 h-3 w-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
