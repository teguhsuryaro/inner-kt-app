"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";
import {
  Boxes,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Package,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import {
  STATUS_PEMESANAN_LABEL,
  type StatusPemesanan,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import {
  computeProductUsageOnDate,
  formatBookingTimeRange,
  getAvailabilityTone,
  type StockBookingUsageItem,
} from "@/lib/stock-calendar";
import type { Produk, StokCabang } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const WEEKDAY_HEADERS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export function StockAvailabilityCalendar() {
  const { selectedBranchId } = useBranch();
  const detailRef = useRef<HTMLDivElement>(null);

  const [currentMonth, setCurrentMonth] = useState<Date>(() =>
    startOfMonth(new Date())
  );
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [selectedProdukId, setSelectedProdukId] = useState<string>("");

  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [stokList, setStokList] = useState<StokCabang[]>([]);
  const [activeItems, setActiveItems] = useState<StockBookingUsageItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchStockCalendarData = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    let stokQuery = supabase.from("stok_cabang").select("*");
    let bookingQuery = supabase
      .from("pemesanan_item")
      .select(
        "id, produk_id, jumlah_unit, pemesanan!inner(id, kode_pemesanan, cabang_id, nama_event, status, tanggal_mulai, tanggal_selesai, customer(nama), cabang(nama_cabang))"
      )
      .in("pemesanan.status", ["sudah_dp", "berlangsung"]);

    if (selectedBranchId !== "all") {
      stokQuery = stokQuery.eq("cabang_id", selectedBranchId);
      bookingQuery = bookingQuery.eq("pemesanan.cabang_id", selectedBranchId);
    }

    const [{ data: pData, error: pErr }, { data: sData }, { data: bData }] =
      await Promise.all([
        supabase
          .from("produk")
          .select("*")
          .eq("is_active", true)
          .order("nama_produk", { ascending: true }),
        stokQuery,
        bookingQuery,
      ]);

    if (pErr) {
      toast.error("Gagal memuat data ketersediaan stok: " + pErr.message);
    }

    const products = (pData ?? []) as Produk[];
    setProdukList(products);
    setStokList((sData ?? []) as StokCabang[]);
    setActiveItems((bData ?? []) as unknown as StockBookingUsageItem[]);

    setSelectedProdukId((prev) => {
      if (prev && products.some((p) => p.id === prev)) return prev;
      return products[0]?.id ?? "";
    });
    setLoading(false);
  }, [selectedBranchId]);

  useEffect(() => {
    fetchStockCalendarData();
  }, [fetchStockCalendarData]);

  // Agregasi stok fisik per produk sesuai selectedBranchId
  const physicalByProduk = useMemo(() => {
    const map = new Map<
      string,
      { totalFisik: number; rusak: number; layakSewa: number }
    >();
    for (const s of stokList) {
      const cur = map.get(s.produk_id) ?? {
        totalFisik: 0,
        rusak: 0,
        layakSewa: 0,
      };
      const total = Number(s.total_stok || 0);
      const rusak = Number(s.stok_rusak_maintenance || 0);
      cur.totalFisik += total;
      cur.rusak += rusak;
      cur.layakSewa += Math.max(0, total - rusak);
      map.set(s.produk_id, cur);
    }
    return map;
  }, [stokList]);

  const selectedPhysical = useMemo(
    () =>
      physicalByProduk.get(selectedProdukId) ?? {
        totalFisik: 0,
        rusak: 0,
        layakSewa: 0,
      },
    [physicalByProduk, selectedProdukId]
  );

  const selectedProduk = useMemo(
    () => produkList.find((p) => p.id === selectedProdukId) ?? null,
    [produkList, selectedProdukId]
  );

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    return eachDayOfInterval({ start: gridStart, end: gridEnd });
  }, [currentMonth]);

  const selectedDayUsage = useMemo(() => {
    if (!selectedProdukId) {
      return { terpakai: 0, sisaTersedia: 0, bookingCount: 0, bookings: [] };
    }
    return computeProductUsageOnDate(
      selectedProdukId,
      selectedPhysical.layakSewa,
      selectedDate,
      activeItems,
      selectedBranchId
    );
  }, [
    selectedProdukId,
    selectedPhysical.layakSewa,
    selectedDate,
    activeItems,
    selectedBranchId,
  ]);

  const otherProductsSummary = useMemo(() => {
    return produkList
      .filter((p) => p.id !== selectedProdukId)
      .map((p) => {
        const phys = physicalByProduk.get(p.id) ?? {
          totalFisik: 0,
          rusak: 0,
          layakSewa: 0,
        };
        const usage = computeProductUsageOnDate(
          p.id,
          phys.layakSewa,
          selectedDate,
          activeItems,
          selectedBranchId
        );
        return {
          id: p.id,
          nama: p.nama_produk,
          layakSewa: phys.layakSewa,
          terpakai: usage.terpakai,
          sisaTersedia: usage.sisaTersedia,
        };
      });
  }, [
    produkList,
    selectedProdukId,
    physicalByProduk,
    selectedDate,
    activeItems,
    selectedBranchId,
  ]);

  return (
    <div className="space-y-4">
      {/* Kontrol Produk & Ringkasan Fisik */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
            <span className="text-xs font-semibold text-muted-foreground">
              Pilih Produk:
            </span>
            <div className="w-full sm:w-64">
              <Select
                value={selectedProdukId}
                items={produkList.map((p) => ({
                  value: p.id,
                  label: `${p.nama_produk} (${p.kode_produk})`,
                }))}
                onValueChange={(v) => v && setSelectedProdukId(v)}
                disabled={loading || produkList.length === 0}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Pilih produk..." />
                </SelectTrigger>
                <SelectContent>
                  {produkList.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nama_produk} ({p.kode_produk})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="rounded-md border bg-muted/30 px-2.5 py-1.5">
              Total Fisik:{" "}
              <strong className="tabular-nums">
                {selectedPhysical.totalFisik}
              </strong>
            </div>
            <div className="rounded-md border bg-muted/30 px-2.5 py-1.5">
              Rusak:{" "}
              <strong className="tabular-nums text-destructive">
                {selectedPhysical.rusak}
              </strong>
            </div>
            <div className="rounded-md border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5 text-emerald-800">
              Layak Sewa:{" "}
              <strong className="tabular-nums">
                {selectedPhysical.layakSewa} unit
              </strong>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Grid Kalender Stok + Panel Detail */}
      <div className="grid items-start gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7 xl:col-span-8 min-w-0">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base capitalize">
                {format(currentMonth, "MMMM yyyy", { locale: idLocale })}
              </CardTitle>
              <CardDescription className="text-xs">
                Sisa ketersediaan{" "}
                <strong>{selectedProduk?.nama_produk ?? "produk"}</strong> per
                tanggal.
              </CardDescription>
            </div>
            <div className="flex items-center gap-1.5">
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
                size="sm"
                className="h-8 px-2.5 text-xs"
                onClick={() => {
                  const now = new Date();
                  setCurrentMonth(startOfMonth(now));
                  setSelectedDate(now);
                }}
              >
                Bulan Ini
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

          <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0">
            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div>
                {/* Legenda 3 Warna */}
                <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    Stok Lega (&gt;30%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                    Sebagian Terpakai / Menipis
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                    Penuh / Habis (0)
                  </span>
                </div>

                {/* Header Hari */}
                <div className="mb-1 grid grid-cols-7 gap-1">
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
                    const isCurrentMonth = isSameMonth(day, currentMonth);
                    const isToday = isSameDay(day, new Date());
                    const isSelected = isSameDay(day, selectedDate);
                    const usage = computeProductUsageOnDate(
                      selectedProdukId,
                      selectedPhysical.layakSewa,
                      day,
                      activeItems,
                      selectedBranchId
                    );
                    const tone = getAvailabilityTone(
                      selectedPhysical.layakSewa,
                      usage.sisaTersedia
                    );
                    const hasBooking = usage.terpakai > 0;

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
                              detailRef.current?.scrollIntoView({
                                behavior: "smooth",
                                block: "nearest",
                              });
                            }, 60);
                          }
                        }}
                        className={cn(
                          "flex min-h-[50px] sm:min-h-[74px] flex-col justify-between rounded-lg border p-1 sm:p-1.5 text-left transition-colors",
                          !isCurrentMonth && "opacity-45",
                          tone === "full"
                            ? "bg-rose-100/45 border-rose-300/70 hover:bg-rose-100/60"
                            : hasBooking && tone === "low"
                              ? "bg-amber-100/45 border-amber-300/70 hover:bg-amber-100/60"
                              : hasBooking
                                ? "bg-amber-50/45 border-amber-200/80 hover:bg-amber-100/45"
                                : "bg-card border-border/80 hover:bg-muted/40",
                          isSelected && "border-amber-500/80 ring-1 ring-amber-500/60",
                          !isSelected && isToday && "border-sky-500/70"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={cn(
                              "inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
                              isToday && "bg-primary text-primary-foreground"
                            )}
                          >
                            {format(day, "d")}
                          </span>
                          {hasBooking && (
                            <span className="hidden text-[9px] font-medium text-muted-foreground sm:inline">
                              {usage.bookingCount} acara
                            </span>
                          )}
                        </div>

                        <div className="mt-1">
                          <div
                            className={cn(
                              "text-[11px] sm:text-xs font-bold tabular-nums leading-tight",
                              tone === "full"
                                ? "text-rose-700"
                                : hasBooking
                                  ? "text-amber-800"
                                  : "text-emerald-700"
                            )}
                          >
                            <span className="sm:hidden">
                              {usage.sisaTersedia}
                            </span>
                            <span className="hidden sm:inline">
                              Sisa {usage.sisaTersedia}
                            </span>
                          </div>
                          {hasBooking && (
                            <div className="hidden text-[10px] text-muted-foreground sm:block tabular-nums">
                              Pakai {usage.terpakai}
                            </div>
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

        {/* Panel Detail Ketersediaan Tanggal Terpilih */}
        <Card
          ref={detailRef}
          className="lg:col-span-5 xl:col-span-4 min-w-0 lg:sticky lg:top-6"
        >
          <CardHeader className="pb-3">
            <CardTitle className="text-base capitalize">
              {format(selectedDate, "EEEE, dd MMMM yyyy", { locale: idLocale })}
            </CardTitle>
            <CardDescription className="text-xs">
              Rincian ketersediaan{" "}
              <strong>{selectedProduk?.nama_produk ?? "produk"}</strong> pada
              tanggal ini.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* 3 Kotak Metrik Mini */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border bg-muted/30 p-2">
                <div className="text-[10px] text-muted-foreground">
                  Layak Sewa
                </div>
                <div className="mt-0.5 text-base font-bold tabular-nums">
                  {selectedPhysical.layakSewa}
                </div>
              </div>
              <div className="rounded-lg border bg-amber-50/50 p-2">
                <div className="text-[10px] text-amber-700">Terpakai</div>
                <div className="mt-0.5 text-base font-bold tabular-nums text-amber-800">
                  {selectedDayUsage.terpakai}
                </div>
              </div>
              <div
                className={cn(
                  "rounded-lg border p-2",
                  selectedDayUsage.sisaTersedia === 0
                    ? "border-rose-200 bg-rose-50/60"
                    : "border-emerald-200 bg-emerald-50/60"
                )}
              >
                <div
                  className={cn(
                    "text-[10px]",
                    selectedDayUsage.sisaTersedia === 0
                      ? "text-rose-700"
                      : "text-emerald-700"
                  )}
                >
                  Sisa
                </div>
                <div
                  className={cn(
                    "mt-0.5 text-base font-bold tabular-nums",
                    selectedDayUsage.sisaTersedia === 0
                      ? "text-rose-700"
                      : "text-emerald-700"
                  )}
                >
                  {selectedDayUsage.sisaTersedia}
                </div>
              </div>
            </div>

            {/* Daftar Acara yang Memakai Produk di Tanggal Ini */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <Boxes className="h-3.5 w-3.5" />
                Acara yang Memakai Unit ({selectedDayUsage.bookings.length})
              </div>
              {selectedDayUsage.bookings.length === 0 ? (
                <div className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">
                  Belum ada booking pada tanggal ini — seluruh{" "}
                  <strong>{selectedPhysical.layakSewa} unit</strong> tersedia.
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedDayUsage.bookings.map((it, idx) => {
                    const p = it.pemesanan;
                    if (!p) return null;
                    return (
                      <div
                        key={it.id ?? `${p.kode_pemesanan}-${idx}`}
                        className="rounded-xl border border-border/80 border-l-4 border-l-amber-400 bg-card p-3 text-xs space-y-1 shadow-[0_1px_2px_rgba(31,41,55,0.03)]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold leading-snug">
                            {p.nama_event || p.customer?.nama || p.kode_pemesanan}
                          </div>
                          <Badge variant="secondary" className="shrink-0 text-[10px] tabular-nums">
                            {it.jumlah_unit} unit
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                          <span className="font-mono">{p.kode_pemesanan}</span>
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="h-3 w-3" />
                            {formatBookingTimeRange(
                              p.tanggal_mulai,
                              p.tanggal_selesai
                            )}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="h-3 w-3" />
                            {p.cabang?.nama_cabang ?? "-"}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {STATUS_PEMESANAN_LABEL[
                              p.status as StatusPemesanan
                            ] ?? p.status}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Ringkasan Produk Lain di Tanggal yang Sama */}
            {otherProductsSummary.length > 0 && (
              <div className="space-y-1.5 border-t pt-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Package className="h-3.5 w-3.5" />
                  Produk Lain pada Tanggal Ini
                </div>
                <div className="space-y-1">
                  {otherProductsSummary.map((op) => (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => setSelectedProdukId(op.id)}
                      className="flex w-full items-center justify-between rounded-md border bg-muted/20 px-2.5 py-1.5 text-xs hover:bg-muted/50"
                    >
                      <span className="truncate font-medium">{op.nama}</span>
                      <span
                        className={cn(
                          "shrink-0 font-semibold tabular-nums",
                          op.sisaTersedia === 0 && op.layakSewa > 0
                            ? "text-rose-600"
                            : op.terpakai > 0
                              ? "text-amber-700"
                              : "text-emerald-700"
                        )}
                      >
                        Sisa {op.sisaTersedia} / {op.layakSewa}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
