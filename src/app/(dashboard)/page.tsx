"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Building2,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Coins,
  Percent,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import {
  ASAL_PEMESANAN,
  STATUS_PEMESANAN_LABEL,
  type AsalPemesanan,
  type StatusPemesanan,
} from "@/lib/constants";
import {
  formatPersentase,
  formatRupiah,
  formatTanggalLengkap,
} from "@/lib/formatters";
import { getDateRangeForPreset, type PeriodPreset } from "@/lib/export-utils";
import {
  fetchBensinByPemesananIds,
  summarizeDistribusiPembagian,
  type BensinDistribusiItem,
} from "@/lib/finance-utils";
import type { Pemilik } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface BookingDash {
  id: string;
  kode_pemesanan: string;
  cabang_id: string;
  asal_pemesanan?: AsalPemesanan;
  total_biaya: number;
  status: StatusPemesanan;
  tanggal_mulai: string;
  tanggal_selesai: string;
  created_at: string;
  customer?: { nama: string } | null;
  cabang?: { nama_cabang: string } | null;
}

interface PhDash {
  pemesanan_id: string;
  tanggal_transaksi: string;
  pendapatan_kotor: number;
  alokasi_gaji_45: number;
  alokasi_dividen_50: number;
  alokasi_kas_5: number;
  created_at: string;
  pembagian_gaji_detail?: Array<{
    karyawan_id: string;
    nominal: number;
    sudah_dibayar: boolean;
    karyawan?: {
      nama_karyawan: string;
      jabatan: string | null;
      profile_id: string | null;
    } | null;
  }>;
  pembagian_dividen_detail?: Array<{
    pemilik_id: string;
    nominal: number;
    sudah_dibayar: boolean;
    pemilik?: { nama_pemilik: string; profile_id: string | null } | null;
  }>;
  bensin_items?: BensinDistribusiItem[];
}

interface KasDash {
  jenis: "masuk" | "keluar";
  nominal: number;
}

interface ExpDash {
  nominal: number;
  kategori: string;
  tanggal: string;
}

interface HangusDash {
  nominal: number;
  tanggal_bayar: string;
}

interface StokDash {
  total_stok: number;
  stok_rusak_maintenance: number;
  produk?: { nilai_aset_per_unit: number } | null;
}

interface LockedItemDash {
  jumlah_unit: number;
  pemesanan?: { status: string; tanggal_selesai: string } | null;
}

export default function DashboardPage() {
  const { selectedBranch, selectedBranchId, userProfile } = useBranch();

  const [preset, setPreset] = useState<PeriodPreset>("semua");
  const [customStart, setCustomStart] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      .toISOString()
      .slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState(
    new Date().toISOString().slice(0, 10)
  );

  const [bookings, setBookings] = useState<BookingDash[]>([]);
  const [pembagianList, setPembagianList] = useState<PhDash[]>([]);
  const [expenses, setExpenses] = useState<ExpDash[]>([]);
  const [hangusList, setHangusList] = useState<HangusDash[]>([]);
  const [stokList, setStokList] = useState<StokDash[]>([]);
  const [lockedItems, setLockedItems] = useState<LockedItemDash[]>([]);
  const [pemilikList, setPemilikList] = useState<Pemilik[]>([]);
  const [kasList, setKasList] = useState<KasDash[]>([]);
  const [attentionStats, setAttentionStats] = useState({
    jadwalHariIni: 0,
    menungguDp: 0,
    bagiHasilBelumLunas: 0,
  });
  const [loading, setLoading] = useState(true);

  const range = useMemo(
    () => getDateRangeForPreset(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    let bQuery = supabase
      .from("pemesanan")
      .select(
        "id, kode_pemesanan, cabang_id, asal_pemesanan, total_biaya, status, tanggal_mulai, tanggal_selesai, created_at, customer(nama), cabang(nama_cabang)"
      )
      .order("created_at", { ascending: false });

    let phQuery = supabase
      .from("pembagian_hasil")
      .select(
        "pemesanan_id, tanggal_transaksi, pendapatan_kotor, alokasi_gaji_45, alokasi_dividen_50, alokasi_kas_5, created_at, cabang(nama_cabang), pembagian_gaji_detail(karyawan_id, nominal, sudah_dibayar, karyawan(nama_karyawan, jabatan, profile_id)), pembagian_dividen_detail(pemilik_id, nominal, sudah_dibayar, pemilik(nama_pemilik, profile_id))"
      );

    let expQuery = supabase
      .from("pengeluaran")
      .select("nominal, kategori, tanggal");

    let hangusQuery = supabase
      .from("pembayaran")
      .select("nominal, tanggal_bayar")
      .eq("is_hangus", true);

    let kasQuery = supabase
      .from("mutasi_kas")
      .select("jenis, nominal");

    if (!range.isAllTime) {
      bQuery = bQuery
        .gte("tanggal_mulai", range.startIso)
        .lte("tanggal_mulai", range.endIso);
      phQuery = phQuery
        .gte("tanggal_transaksi", range.startDate)
        .lte("tanggal_transaksi", range.endDate);
      expQuery = expQuery
        .gte("tanggal", range.startDate)
        .lte("tanggal", range.endDate);
      hangusQuery = hangusQuery
        .gte("tanggal_bayar", range.startIso)
        .lte("tanggal_bayar", range.endIso);
      kasQuery = kasQuery
        .gte("tanggal", range.startDate)
        .lte("tanggal", range.endDate);
    }

    let stokQuery = supabase
      .from("stok_cabang")
      .select("total_stok, stok_rusak_maintenance, produk(nilai_aset_per_unit)");

    let lockQuery = supabase
      .from("pemesanan_item")
      .select("jumlah_unit, pemesanan!inner(cabang_id, status, tanggal_selesai)")
      .in("pemesanan.status", ["sudah_dp", "berlangsung"]);

    let attActiveQuery = supabase
      .from("pemesanan")
      .select("tanggal_mulai, tanggal_selesai")
      .in("status", ["sudah_dp", "berlangsung"]);

    let attWaitDpQuery = supabase
      .from("pemesanan")
      .select("id", { count: "exact", head: true })
      .eq("status", "menunggu_dp");

    let attUnpaidPhQuery = supabase
      .from("pembagian_hasil")
      .select("id", { count: "exact", head: true })
      .neq("status_pembayaran", "lunas");

    if (selectedBranchId !== "all") {
      bQuery = bQuery.eq("cabang_id", selectedBranchId);
      phQuery = phQuery.eq("cabang_id", selectedBranchId);
      expQuery = expQuery.eq("cabang_id", selectedBranchId);
      hangusQuery = hangusQuery.eq("cabang_id", selectedBranchId);
      kasQuery = kasQuery.eq("cabang_id", selectedBranchId);
      stokQuery = stokQuery.eq("cabang_id", selectedBranchId);
      lockQuery = lockQuery.eq("pemesanan.cabang_id", selectedBranchId);
      attActiveQuery = attActiveQuery.eq("cabang_id", selectedBranchId);
      attWaitDpQuery = attWaitDpQuery.eq("cabang_id", selectedBranchId);
      attUnpaidPhQuery = attUnpaidPhQuery.eq("cabang_id", selectedBranchId);
    }

    const [
      { data: bData, error: bErr },
      { data: phData },
      { data: expData },
      { data: hData },
      { data: kData },
      { data: sData },
      { data: lData },
      { data: pmData },
      { data: attActiveData },
      { count: attWaitDpCount },
      { count: attUnpaidPhCount },
    ] = await Promise.all([
      bQuery,
      phQuery,
      expQuery,
      hangusQuery,
      kasQuery,
      stokQuery,
      lockQuery,
      supabase
        .from("pemilik")
        .select("*")
        .order("nama_pemilik", { ascending: true }),
      attActiveQuery,
      attWaitDpQuery,
      attUnpaidPhQuery,
    ]);

    const todayLocal = new Date();
    const todayStr = `${todayLocal.getFullYear()}-${String(
      todayLocal.getMonth() + 1
    ).padStart(2, "0")}-${String(todayLocal.getDate()).padStart(2, "0")}`;
    let jadwalHariIni = 0;
    for (const row of (attActiveData ?? []) as Array<{
      tanggal_mulai: string;
      tanggal_selesai: string;
    }>) {
      const m = new Date(row.tanggal_mulai);
      const s = new Date(row.tanggal_selesai);
      const mStr = !Number.isNaN(m.getTime())
        ? `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-${String(m.getDate()).padStart(2, "0")}`
        : "";
      const sStr = !Number.isNaN(s.getTime())
        ? `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, "0")}-${String(s.getDate()).padStart(2, "0")}`
        : "";
      if (mStr === todayStr) jadwalHariIni += 1;
      if (sStr === todayStr) jadwalHariIni += 1;
    }
    setAttentionStats({
      jadwalHariIni,
      menungguDp: attWaitDpCount ?? 0,
      bagiHasilBelumLunas: attUnpaidPhCount ?? 0,
    });

    if (bErr) {
      toast.error("Gagal memuat data dashboard: " + bErr.message);
    }

    const phRaw = (phData ?? []) as unknown as PhDash[];
    const bensinMap = await fetchBensinByPemesananIds(
      supabase,
      phRaw.map((p) => p.pemesanan_id)
    );

    setBookings((bData ?? []) as unknown as BookingDash[]);
    setPembagianList(
      phRaw.map((p) => ({
        ...p,
        bensin_items: bensinMap.get(p.pemesanan_id) ?? [],
      }))
    );
    setExpenses((expData ?? []) as ExpDash[]);
    setHangusList((hData ?? []) as HangusDash[]);
    setKasList((kData ?? []) as KasDash[]);
    setStokList((sData ?? []) as unknown as StokDash[]);
    setLockedItems((lData ?? []) as unknown as LockedItemDash[]);
    setPemilikList((pmData ?? []) as Pemilik[]);
    setLoading(false);
  }, [selectedBranchId, range]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  // Bagian 1: KPI Keuangan
  const financeKpi = useMemo(() => {
    const pendapatanSewa = pembagianList.reduce(
      (s, x) => s + Number(x.pendapatan_kotor || 0),
      0
    );
    const pendapatanHangus = hangusList.reduce(
      (s, x) => s + Number(x.nominal || 0),
      0
    );
    const totalPendapatan = pendapatanSewa + pendapatanHangus;
    const totalPengeluaran = expenses.reduce(
      (s, x) => s + Number(x.nominal || 0),
      0
    );
    const totalGaji = pembagianList.reduce(
      (s, x) => s + Number(x.alokasi_gaji_45 || 0),
      0
    );
    const totalDividen = pembagianList.reduce(
      (s, x) => s + Number(x.alokasi_dividen_50 || 0),
      0
    );
    const totalKas = pembagianList.reduce(
      (s, x) => s + Number(x.alokasi_kas_5 || 0),
      0
    );

    return {
      totalPendapatan,
      pendapatanSewa,
      pendapatanHangus,
      totalPengeluaran,
      totalGaji,
      totalDividen,
      totalKas,
    };
  }, [pembagianList, hangusList, expenses]);

  // Penyebaran Uang & Kewajiban per Pihak
  const distributionSummary = useMemo(() => {
    const summary = summarizeDistribusiPembagian(pembagianList);

    let bensin = 0;
    let parkir = 0;
    let lain = 0;
    for (const e of expenses) {
      const nom = Number(e.nominal || 0);
      if (e.kategori === "bensin") bensin += nom;
      else if (e.kategori === "parkir") parkir += nom;
      else lain += nom;
    }

    let kasMasuk = 0;
    let kasKeluar = 0;
    for (const k of kasList) {
      if (k.jenis === "masuk") kasMasuk += Number(k.nominal || 0);
      else kasKeluar += Number(k.nominal || 0);
    }

    return {
      karyawan: summary.karyawan,
      pemilik: summary.pemilik,
      perAkun: summary.perAkun,
      gajiDibayar: summary.gajiDibayar,
      gajiSisa: summary.totalGajiSisa,
      bensinSisa: summary.totalBensinSisa,
      dividenDibayar: summary.dividenDibayar,
      dividenSisa: summary.totalDividenSisa,
      bensin,
      parkir,
      lain,
      kasMasuk,
      kasKeluar,
      kasSaldo: kasMasuk - kasKeluar,
    };
  }, [pembagianList, expenses, kasList]);

  const trendChartData = useMemo(() => {
    const byMonth = range.isAllTime || preset === "3_bulan" || preset === "tahun_ini";
    const bucketMap = new Map<
      string,
      { key: string; label: string; Pendapatan: number; Pengeluaran: number }
    >();

    const MONTH_SHORT = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Agu",
      "Sep",
      "Okt",
      "Nov",
      "Des",
    ];

    const getBucket = (rawDate: string | null | undefined) => {
      if (!rawDate) return null;
      const d = new Date(rawDate);
      if (Number.isNaN(d.getTime())) return null;
      const y = d.getFullYear();
      const m = d.getMonth();
      const day = d.getDate();
      if (byMonth) {
        const key = `${y}-${String(m + 1).padStart(2, "0")}`;
        return { key, label: `${MONTH_SHORT[m]} ${y}` };
      }
      const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      return { key, label: `${day} ${MONTH_SHORT[m]}` };
    };

    const ensure = (b: { key: string; label: string }) => {
      const existing = bucketMap.get(b.key);
      if (existing) return existing;
      const next = { key: b.key, label: b.label, Pendapatan: 0, Pengeluaran: 0 };
      bucketMap.set(b.key, next);
      return next;
    };

    for (const p of pembagianList) {
      const b = getBucket(p.tanggal_transaksi || p.created_at);
      if (!b) continue;
      ensure(b).Pendapatan += Number(p.pendapatan_kotor || 0);
    }
    for (const h of hangusList) {
      const b = getBucket(h.tanggal_bayar);
      if (!b) continue;
      ensure(b).Pendapatan += Number(h.nominal || 0);
    }
    for (const e of expenses) {
      const b = getBucket(e.tanggal);
      if (!b) continue;
      ensure(b).Pengeluaran += Number(e.nominal || 0);
    }

    return Array.from(bucketMap.values()).sort((a, b) =>
      a.key.localeCompare(b.key)
    );
  }, [pembagianList, hangusList, expenses, range.isAllTime, preset]);

  const allocationDonutData = useMemo(() => {
    const items = [
      { name: "Dana Gaji", value: financeKpi.totalGaji, color: "#3b82f6" },
      { name: "Dividen Pemilik", value: financeKpi.totalDividen, color: "#10b981" },
      { name: "Kas Bisnis", value: financeKpi.totalKas, color: "#f59e0b" },
    ];
    const total = items.reduce((s, x) => s + x.value, 0);
    return { items, total };
  }, [financeKpi]);

  // Bagian 2: Ringkasan Operasional
  const opsSummary = useMemo(() => {
    const counts = {
      total: bookings.length,
      menunggu_dp: 0,
      sudah_dp: 0,
      gagal: 0,
      berlangsung: 0,
      selesai: 0,
      dari_prospek: 0,
      datang_langsung: 0,
    };

    for (const b of bookings) {
      if (b.status in counts) {
        counts[b.status as keyof typeof counts] += 1;
      }
      if (b.asal_pemesanan === ASAL_PEMESANAN.PROSPEK) {
        counts.dari_prospek += 1;
      } else {
        counts.datang_langsung += 1;
      }
    }
    return counts;
  }, [bookings]);

  const attentionBookings = useMemo(
    () =>
      bookings
        .filter((b) => b.status === "berlangsung" || b.status === "menunggu_dp")
        .slice(0, 8),
    [bookings]
  );

  // Bagian 3: Ringkasan Aset & Stok
  const assetSummary = useMemo(() => {
    const nowIso = new Date().toISOString();
    let totalFisik = 0;
    let totalRusak = 0;
    let totalNilaiAset = 0;

    for (const s of stokList) {
      const fisik = Number(s.total_stok || 0);
      totalFisik += fisik;
      totalRusak += Number(s.stok_rusak_maintenance || 0);
      totalNilaiAset += fisik * Number(s.produk?.nilai_aset_per_unit || 0);
    }

    let terkunciDp = 0;
    let sedangDisewa = 0;
    for (const item of lockedItems) {
      if (
        item.pemesanan?.status === "sudah_dp" &&
        item.pemesanan.tanggal_selesai >= nowIso
      ) {
        terkunciDp += Number(item.jumlah_unit || 0);
      } else if (item.pemesanan?.status === "berlangsung") {
        sedangDisewa += Number(item.jumlah_unit || 0);
      }
    }

    const tersedia = Math.max(
      0,
      totalFisik - totalRusak - terkunciDp - sedangDisewa
    );

    return {
      totalNilaiAset,
      totalFisik,
      totalRusak,
      terkunciDp,
      sedangDisewa,
      tersedia,
    };
  }, [stokList, lockedItems]);

  const branchLabel =
    selectedBranchId === "all"
      ? "Semua Cabang"
      : selectedBranch?.nama_cabang ?? "Cabang Terpilih";

  const greetingName = userProfile?.nama_lengkap?.split(" ")[0] || "Tim";
  const todayLabel = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header dengan Sentuhan Tipografi Hangat & Filter Periode */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>Halo, {greetingName}</span>
            <span aria-hidden="true">•</span>
            <span className="capitalize">{todayLabel}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            Ringkasan Kanal Tiga
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Gambaran keuangan, operasional sewa, dan aset &mdash;{" "}
            <span className="font-semibold text-foreground">{branchLabel}</span>
          </p>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <Select
            value={preset}
            items={[
              { value: "semua", label: "Semua Waktu (Sejak Awal)" },
              { value: "bulan_ini", label: "Bulan Ini" },
              { value: "3_bulan", label: "3 Bulan Terakhir" },
              { value: "tahun_ini", label: "Tahun Ini" },
              { value: "custom", label: "Custom Range" },
            ]}
            onValueChange={(v) => v && setPreset(v as PeriodPreset)}
          >
            <SelectTrigger className="w-full sm:w-[220px] bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="semua">Semua Waktu (Sejak Awal)</SelectItem>
              <SelectItem value="bulan_ini">Bulan Ini</SelectItem>
              <SelectItem value="3_bulan">3 Bulan Terakhir</SelectItem>
              <SelectItem value="tahun_ini">Tahun Ini</SelectItem>
              <SelectItem value="custom">Custom Range</SelectItem>
            </SelectContent>
          </Select>

          {preset === "custom" && (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex">
              <Input
                type="date"
                className="w-full sm:w-auto bg-card"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
              <span className="text-xs text-muted-foreground">s/d</span>
              <Input
                type="date"
                className="w-full sm:w-auto bg-card"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>

      {/* Blok Perlu Perhatian Hari Ini */}
      {!loading &&
        (attentionStats.jadwalHariIni > 0 ||
        attentionStats.menungguDp > 0 ||
        attentionStats.bagiHasilBelumLunas > 0 ? (
          <div className="grid gap-2.5 sm:grid-cols-3">
            <Link
              href="/kalender"
              className="kt-card-hover group flex items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-sky-700">
                  <CalendarDays className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[11px] font-medium text-muted-foreground">
                    Jadwal Hari Ini
                  </div>
                  <div className="text-sm sm:text-base font-bold tabular-nums text-foreground">
                    {attentionStats.jadwalHariIni} agenda
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
            </Link>

            <Link
              href="/pembayaran"
              className="kt-card-hover group flex items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800">
                  <CalendarCheck className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[11px] font-medium text-muted-foreground">
                    Pesanan Menunggu DP
                  </div>
                  <div className="text-sm sm:text-base font-bold tabular-nums text-foreground">
                    {attentionStats.menungguDp} pesanan
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
            </Link>

            <Link
              href="/pembagian-hasil"
              className="kt-card-hover group flex items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-700">
                  <Coins className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[11px] font-medium text-muted-foreground">
                    Bagi Hasil Belum Lunas
                  </div>
                  <div className="text-sm sm:text-base font-bold tabular-nums text-foreground">
                    {attentionStats.bagiHasilBelumLunas} transaksi
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/40 px-3.5 py-2 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              Semua operasional hari ini aman dan terkendali (tidak ada jadwal
              mendesak, antrean DP, maupun bagi hasil tertunda).
            </span>
          </div>
        ))}

      {/* Bagian 1: Ringkasan Keuangan (KPI Cards Kompak & Nyaman di Mata) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
        <Card size="sm" className="kt-card-hover kt-wash-mint">
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-[11px] font-medium text-muted-foreground">
              Total Pendapatan
            </CardTitle>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700">
              <TrendingUp className="h-3.5 w-3.5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-base sm:text-lg xl:text-xl font-bold tracking-tight tabular-nums break-words">
              {formatRupiah(financeKpi.totalPendapatan)}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              DP hangus {formatRupiah(financeKpi.pendapatanHangus)}
            </p>
          </CardContent>
        </Card>

        <Card size="sm" className="kt-card-hover kt-wash-rose">
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-[11px] font-medium text-muted-foreground">
              Total Pengeluaran
            </CardTitle>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/10 text-rose-700">
              <Receipt className="h-3.5 w-3.5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-base sm:text-lg xl:text-xl font-bold tracking-tight tabular-nums break-words text-rose-700">
              {formatRupiah(financeKpi.totalPengeluaran)}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Bensin, parkir &amp; ops
            </p>
          </CardContent>
        </Card>

        <Card size="sm" className="kt-card-hover kt-wash-sky">
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-[11px] font-medium text-muted-foreground">
              Dana Gaji
            </CardTitle>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/10 text-sky-700">
              <Users className="h-3.5 w-3.5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-base sm:text-lg xl:text-xl font-bold tracking-tight tabular-nums break-words text-sky-800">
              {formatRupiah(financeKpi.totalGaji)}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Pool gaji karyawan
            </p>
          </CardContent>
        </Card>

        <Card size="sm" className="kt-card-hover kt-wash-lavender">
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-[11px] font-medium text-muted-foreground">
              Dividen Pemilik
            </CardTitle>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/10 text-violet-700">
              <Percent className="h-3.5 w-3.5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-base sm:text-lg xl:text-xl font-bold tracking-tight tabular-nums break-words text-emerald-700">
              {formatRupiah(financeKpi.totalDividen)}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Porsi pemilik produk
            </p>
          </CardContent>
        </Card>

        <Card size="sm" className="kt-card-hover kt-wash-amber col-span-2 lg:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-[11px] font-medium text-muted-foreground">
              Kas Bisnis
            </CardTitle>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/12 text-amber-800">
              <Wallet className="h-3.5 w-3.5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-base sm:text-lg xl:text-xl font-bold tracking-tight tabular-nums break-words text-amber-800">
              {formatRupiah(financeKpi.totalKas)}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Cadangan kas bisnis
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Grafik Perbandingan Keuangan: Tren AreaChart + Donut Komposisi Alokasi */}
      <div className="grid gap-3.5 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader className="pb-1">
            <CardTitle className="text-sm sm:text-base">
              Tren Pendapatan vs Pengeluaran
            </CardTitle>
            <CardDescription className="text-xs">
              {range.isAllTime
                ? `Arus keuangan sepanjang waktu (${branchLabel})`
                : `Periode ${range.startDate} s/d ${range.endDate} (${branchLabel})`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {trendChartData.length === 0 ? (
              <div className="flex h-[220px] items-center justify-center rounded-xl border border-dashed text-xs text-muted-foreground">
                Belum ada data transaksi pada periode terpilih.
              </div>
            ) : (
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={trendChartData}
                    margin={{ top: 8, right: 10, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="ktGradPendapatan" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#059669" stopOpacity={0.16} />
                        <stop offset="95%" stopColor="#059669" stopOpacity={0.01} />
                      </linearGradient>
                      <linearGradient id="ktGradPengeluaran" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#e11d48" stopOpacity={0.14} />
                        <stop offset="95%" stopColor="#e11d48" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#dde3ec"
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) =>
                        v >= 1000000
                          ? `Rp${(v / 1000000).toFixed(1)}jt`
                          : `Rp${Math.round(v / 1000)}rb`
                      }
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "10px",
                        border: "1px solid #dde3ec",
                        boxShadow: "0 8px 20px -6px rgba(31,41,55,0.12)",
                        fontSize: "12px",
                      }}
                      formatter={(value: number) => formatRupiah(value)}
                    />
                    <Legend
                      iconType="circle"
                      wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }}
                    />
                    <Area
                      type="monotone"
                      dataKey="Pendapatan"
                      stroke="#059669"
                      strokeWidth={2}
                      fill="url(#ktGradPendapatan)"
                      dot={{ r: 3, fill: "#059669", strokeWidth: 0 }}
                      activeDot={{ r: 4.5 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="Pengeluaran"
                      stroke="#e11d48"
                      strokeWidth={1.75}
                      strokeDasharray="5 4"
                      fill="url(#ktGradPengeluaran)"
                      dot={{ r: 2.5, fill: "#e11d48", strokeWidth: 0 }}
                      activeDot={{ r: 4.5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4 flex flex-col">
          <CardHeader className="pb-1">
            <CardTitle className="text-sm sm:text-base">Komposisi Alokasi Hasil</CardTitle>
            <CardDescription className="text-xs">
              Proporsi Dana Gaji, Dividen, &amp; Kas
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-2.5">
            {allocationDonutData.total === 0 ? (
              <div className="flex h-[170px] items-center justify-center rounded-xl border border-dashed text-xs text-muted-foreground">
                Belum ada alokasi hasil pada periode ini.
              </div>
            ) : (
              <>
                <div className="relative h-[160px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={allocationDonutData.items}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={70}
                        paddingAngle={3}
                        strokeWidth={0}
                      >
                        {allocationDonutData.items.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          borderRadius: "10px",
                          border: "1px solid #dde3ec",
                          boxShadow: "0 8px 20px -6px rgba(31,41,55,0.12)",
                          fontSize: "12px",
                        }}
                        formatter={(value: number) => formatRupiah(value)}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[9.5px] font-medium uppercase tracking-wider text-muted-foreground">
                      Total Alokasi
                    </span>
                    <span className="text-xs font-bold tabular-nums text-foreground">
                      {formatRupiah(allocationDonutData.total)}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {allocationDonutData.items.map((item) => {
                    const pct =
                      allocationDonutData.total > 0
                        ? Math.round((item.value / allocationDonutData.total) * 100)
                        : 0;
                    return (
                      <div
                        key={item.name}
                        className="flex items-center justify-between rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-medium text-foreground">
                            {item.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 tabular-nums">
                          <span className="text-[11px] text-muted-foreground">
                            {pct}%
                          </span>
                          <span className="font-semibold">
                            {formatRupiah(item.value)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Penyebaran Aliran Uang & Kewajiban Bagi Hasil */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">
              Penyebaran Aliran Uang &amp; Kewajiban Bagi Hasil
            </CardTitle>
            <CardDescription>
              Rincian kemana uang mengalir serta sisa nominal yang harus
              dibagikan kepada masing-masing pihak.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/pembagian-hasil" />}
            nativeButton={false}
          >
            Kelola Pembagian Hasil
          </Button>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border p-3 text-xs space-y-1">
              <p className="font-semibold text-blue-600">
                1. Gaji Karyawan
              </p>
              <p className="text-base font-bold">
                {formatRupiah(financeKpi.totalGaji)}
              </p>
              <div className="flex justify-between text-muted-foreground">
                <span>Sudah dibayar:</span>
                <span className="text-emerald-600">
                  {formatRupiah(distributionSummary.gajiDibayar)}
                </span>
              </div>
              <div className="flex justify-between font-medium">
                <span>Harus dibayar:</span>
                <span className="text-amber-600">
                  {formatRupiah(distributionSummary.gajiSisa)}
                </span>
              </div>
              {distributionSummary.bensinSisa > 0 && (
                <div className="flex justify-between text-[11px] text-amber-700">
                  <span>Sisa reimburse bensin:</span>
                  <span>{formatRupiah(distributionSummary.bensinSisa)}</span>
                </div>
              )}
            </div>

            <div className="rounded-lg border p-3 text-xs space-y-1">
              <p className="font-semibold text-emerald-600">
                2. Dividen Pemilik
              </p>
              <p className="text-base font-bold">
                {formatRupiah(financeKpi.totalDividen)}
              </p>
              <div className="flex justify-between text-muted-foreground">
                <span>Sudah dibayar:</span>
                <span className="text-emerald-600">
                  {formatRupiah(distributionSummary.dividenDibayar)}
                </span>
              </div>
              <div className="flex justify-between font-medium">
                <span>Harus dibayar:</span>
                <span className="text-amber-600">
                  {formatRupiah(distributionSummary.dividenSisa)}
                </span>
              </div>
            </div>

            <div className="rounded-lg border p-3 text-xs space-y-1">
              <p className="font-semibold text-amber-600">3. Kas Bisnis</p>
              <p className="text-base font-bold">
                {formatRupiah(distributionSummary.kasSaldo)}
              </p>
              <div className="flex justify-between text-muted-foreground">
                <span>Masuk:</span>
                <span>{formatRupiah(distributionSummary.kasMasuk)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Terpakai (Keluar):</span>
                <span className="text-destructive">
                  {formatRupiah(distributionSummary.kasKeluar)}
                </span>
              </div>
            </div>

            <div className="rounded-lg border p-3 text-xs space-y-1">
              <p className="font-semibold text-destructive">
                4. Pengeluaran Operasional
              </p>
              <p className="text-base font-bold text-destructive">
                {formatRupiah(financeKpi.totalPengeluaran)}
              </p>
              <div className="flex justify-between text-muted-foreground">
                <span>Bensin / Parkir:</span>
                <span>
                  {formatRupiah(distributionSummary.bensin)} /{" "}
                  {formatRupiah(distributionSummary.parkir)}
                </span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Operasional Lain:</span>
                <span>{formatRupiah(distributionSummary.lain)}</span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="min-w-0 rounded-lg border bg-card">
              <div className="border-b bg-muted/40 px-3 py-2 text-xs font-semibold">
                Kewajiban Gaji per Karyawan
              </div>
              {/* Mobile Card View */}
              <div className="space-y-2 p-2.5 md:hidden">
                {distributionSummary.karyawan.length === 0 ? (
                  <p className="py-3 text-center text-xs text-muted-foreground">
                    Belum ada data pembagian gaji pada periode ini.
                  </p>
                ) : (
                  distributionSummary.karyawan.map((k) => (
                    <div
                      key={`dk-${k.id}`}
                      className="rounded-md border bg-muted/20 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold break-words">{k.nama}</div>
                          {(k.jabatan || (k.hasDuplicateName && k.cabang)) && (
                            <div className="text-[11px] text-muted-foreground">
                              {[k.jabatan, k.hasDuplicateName ? k.cabang : ""]
                                .filter(Boolean)
                                .join(" • ")}
                            </div>
                          )}
                        </div>
                        {k.sisa > 0 ? (
                          <span className="shrink-0 font-bold text-amber-600 tabular-nums">
                            {formatRupiah(k.sisa)}
                          </span>
                        ) : (
                          <Badge variant="secondary" className="shrink-0 text-[10px]">
                            Lunas
                          </Badge>
                        )}
                      </div>
                      <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                        <span>Hak: {formatRupiah(k.total)}</span>
                        <span className="text-emerald-600">
                          Dibayar: {formatRupiah(k.dibayar)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Karyawan</TableHead>
                    <TableHead className="text-right">Total Hak</TableHead>
                    <TableHead className="text-right">Dibayar</TableHead>
                    <TableHead className="text-right">Harus Dibagikan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {distributionSummary.karyawan.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="text-center text-xs text-muted-foreground"
                      >
                        Belum ada data pembagian gaji pada periode ini.
                      </TableCell>
                    </TableRow>
                  ) : (
                    distributionSummary.karyawan.map((k) => (
                      <TableRow key={k.id}>
                        <TableCell className="text-xs font-medium">
                          <div>{k.nama}</div>
                          {(k.jabatan || (k.hasDuplicateName && k.cabang)) && (
                            <div className="text-[11px] font-normal text-muted-foreground">
                              {[
                                k.jabatan,
                                k.hasDuplicateName ? k.cabang : "",
                              ]
                                .filter(Boolean)
                                .join(" • ")}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {formatRupiah(k.total)}
                        </TableCell>
                        <TableCell className="text-right text-xs text-emerald-600">
                          {formatRupiah(k.dibayar)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-bold">
                          {k.sisa > 0 ? (
                            <span className="text-amber-600">
                              {formatRupiah(k.sisa)}
                            </span>
                          ) : (
                            <Badge variant="secondary" className="text-[10px]">
                              Lunas
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              </div>
            </div>

            <div className="min-w-0 rounded-lg border bg-card">
              <div className="border-b bg-muted/40 px-3 py-2 text-xs font-semibold">
                Kewajiban Dividen per Pemilik
              </div>
              {/* Mobile Card View */}
              <div className="space-y-2 p-2.5 md:hidden">
                {distributionSummary.pemilik.length === 0 ? (
                  <p className="py-3 text-center text-xs text-muted-foreground">
                    Belum ada data pembagian dividen pada periode ini.
                  </p>
                ) : (
                  distributionSummary.pemilik.map((pm) => (
                    <div
                      key={`dp-${pm.id}`}
                      className="rounded-md border bg-muted/20 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold break-words">{pm.nama}</span>
                        {pm.sisa > 0 ? (
                          <span className="shrink-0 font-bold text-amber-600 tabular-nums">
                            {formatRupiah(pm.sisa)}
                          </span>
                        ) : (
                          <Badge variant="secondary" className="shrink-0 text-[10px]">
                            Lunas
                          </Badge>
                        )}
                      </div>
                      <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                        <span>Hak: {formatRupiah(pm.total)}</span>
                        <span className="text-emerald-600">
                          Dibayar: {formatRupiah(pm.dibayar)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pemilik</TableHead>
                    <TableHead className="text-right">Total Hak</TableHead>
                    <TableHead className="text-right">Dibayar</TableHead>
                    <TableHead className="text-right">Harus Dibagikan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {distributionSummary.pemilik.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="text-center text-xs text-muted-foreground"
                      >
                        Belum ada data pembagian dividen pada periode ini.
                      </TableCell>
                    </TableRow>
                  ) : (
                    distributionSummary.pemilik.map((pm) => (
                      <TableRow key={pm.id}>
                        <TableCell className="text-xs font-medium">
                          {pm.nama}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {formatRupiah(pm.total)}
                        </TableCell>
                        <TableCell className="text-right text-xs text-emerald-600">
                          {formatRupiah(pm.dibayar)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-bold">
                          {pm.sisa > 0 ? (
                            <span className="text-amber-600">
                              {formatRupiah(pm.sisa)}
                            </span>
                          ) : (
                            <Badge variant="secondary" className="text-[10px]">
                              Lunas
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              </div>
            </div>
          </div>

          <div className="rounded-lg border bg-card">
            <div className="border-b bg-muted/40 px-3 py-2 text-xs font-semibold">
              Total Hak per Orang / Akun (Gaji + Bensin + Dividen)
            </div>
            {/* Mobile Card View */}
            <div className="space-y-2 p-2.5 md:hidden">
              {distributionSummary.perAkun.length === 0 ? (
                <p className="py-3 text-center text-xs text-muted-foreground">
                  Belum ada data pembagian hasil pada periode ini.
                </p>
              ) : (
                distributionSummary.perAkun.map((ak) => (
                  <div
                    key={`da-${ak.key}`}
                    className="rounded-md border bg-muted/20 p-2.5 text-xs space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold break-words">{ak.nama}</div>
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {ak.peranList.map((pr) => (
                            <Badge key={pr} variant="outline" className="text-[10px]">
                              {pr}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      {ak.sisa > 0 ? (
                        <span className="shrink-0 font-bold text-amber-600 tabular-nums">
                          {formatRupiah(ak.sisa)}
                        </span>
                      ) : (
                        <Badge variant="secondary" className="shrink-0 text-[10px]">
                          Lunas
                        </Badge>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 rounded-lg bg-background/80 p-2 text-[11px] tabular-nums sm:grid-cols-3">
                      <div className="flex items-center justify-between sm:block">
                        <div className="text-[10.5px] text-muted-foreground">Gaji</div>
                        <div className="font-medium">{formatRupiah(ak.gajiTotal)}</div>
                      </div>
                      <div className="flex items-center justify-between sm:block">
                        <div className="text-[10.5px] text-muted-foreground">Bensin</div>
                        <div className="font-medium text-amber-700">
                          {ak.bensinTotal > 0 ? formatRupiah(ak.bensinTotal) : "-"}
                        </div>
                      </div>
                      <div className="flex items-center justify-between sm:block">
                        <div className="text-[10.5px] text-muted-foreground">Dividen</div>
                        <div className="font-medium">{formatRupiah(ak.dividenTotal)}</div>
                      </div>
                    </div>
                    <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                      <span>Total Hak</span>
                      <span className="font-semibold text-foreground">
                        {formatRupiah(ak.totalHak)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama / Akun</TableHead>
                  <TableHead>Peran</TableHead>
                  <TableHead className="text-right">Gaji</TableHead>
                  <TableHead className="text-right">Bensin</TableHead>
                  <TableHead className="text-right">Dividen</TableHead>
                  <TableHead className="text-right">Total Hak</TableHead>
                  <TableHead className="text-right">Harus Dibagikan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {distributionSummary.perAkun.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center text-xs text-muted-foreground"
                    >
                      Belum ada data pembagian hasil pada periode ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  distributionSummary.perAkun.map((ak) => (
                    <TableRow key={ak.key}>
                      <TableCell className="text-xs font-medium">
                        {ak.nama}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {ak.peranList.map((pr) => (
                            <Badge
                              key={pr}
                              variant="outline"
                              className="text-[10px]"
                            >
                              {pr}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        {formatRupiah(ak.gajiTotal)}
                      </TableCell>
                      <TableCell className="text-right text-xs text-amber-700">
                        {ak.bensinTotal > 0 ? formatRupiah(ak.bensinTotal) : "-"}
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        {formatRupiah(ak.dividenTotal)}
                      </TableCell>
                      <TableCell className="text-right text-xs font-medium">
                        {formatRupiah(ak.totalHak)}
                      </TableCell>
                      <TableCell className="text-right text-xs font-bold">
                        {ak.sisa > 0 ? (
                          <span className="text-amber-600">
                            {formatRupiah(ak.sisa)}
                          </span>
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">
                            Lunas
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bagian 2: Ringkasan Operasional */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <Card size="sm">
          <CardContent className="pt-1">
            <p className="text-[11px] text-muted-foreground">Total Pemesanan</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums">{opsSummary.total}</p>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardContent className="pt-1">
            <p className="text-[11px] text-muted-foreground">Menunggu DP</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-700">
              {opsSummary.menunggu_dp}
            </p>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardContent className="pt-1">
            <p className="text-[11px] text-muted-foreground">Sudah DP</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-sky-700">
              {opsSummary.sudah_dp}
            </p>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardContent className="pt-1">
            <p className="text-[11px] text-muted-foreground">Gagal (Kalah DP)</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-rose-700">
              {opsSummary.gagal}
            </p>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardContent className="pt-1">
            <p className="text-[11px] text-muted-foreground">Berlangsung</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-violet-700">
              {opsSummary.berlangsung}
            </p>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardContent className="pt-1">
            <p className="text-[11px] text-muted-foreground">Selesai</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-700">
              {opsSummary.selesai}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Asal Order: Datang Langsung vs Hasil Prospek */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="flex items-center justify-between pt-4">
            <div>
              <p className="text-xs text-muted-foreground">
                Customer Datang Langsung (Inbound)
              </p>
              <p className="text-2xl font-bold text-emerald-600">
                {opsSummary.datang_langsung}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Sewa langsung tanpa ditawari lewat prospek
              </p>
            </div>
            <Badge variant="outline">
              {opsSummary.total > 0
                ? `${Math.round(
                    (opsSummary.datang_langsung / opsSummary.total) * 100
                  )}%`
                : "0%"}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between pt-4">
            <div>
              <p className="text-xs text-muted-foreground">
                Hasil Penawaran Prospek (Outbound)
              </p>
              <p className="text-2xl font-bold text-blue-600">
                {opsSummary.dari_prospek}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Konversi dari prospek yang kita tawari lebih dulu
              </p>
            </div>
            <Badge variant="secondary">
              {opsSummary.total > 0
                ? `${Math.round(
                    (opsSummary.dari_prospek / opsSummary.total) * 100
                  )}%`
                : "0%"}
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Pemesanan Aktif & Butuh Perhatian */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarCheck className="h-4 w-4" />
              Pemesanan Aktif &amp; Butuh Perhatian
            </CardTitle>
            <CardDescription>
              Penyewaan yang sedang berlangsung atau masih menunggu pembayaran DP.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            render={<Link href="/pemesanan" />}
            nativeButton={false}
          >
            Kelola Pemesanan
          </Button>
        </CardHeader>
        <CardContent>
          {/* Mobile Card View — Pemesanan Aktif */}
          <div className="space-y-2.5 md:hidden">
            {loading ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Memuat data...
              </p>
            ) : attentionBookings.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Tidak ada pemesanan yang membutuhkan perhatian saat ini.
              </p>
            ) : (
              attentionBookings.map((b) => (
                <div
                  key={`mb-${b.id}`}
                  className="rounded-lg border bg-muted/20 p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold break-words">
                        {b.customer?.nama ?? "-"}
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {b.kode_pemesanan}
                      </div>
                    </div>
                    <Badge
                      variant={
                        b.status === "menunggu_dp" ? "secondary" : "default"
                      }
                      className="shrink-0 gap-1 text-[10px]"
                    >
                      {b.status === "menunggu_dp" && (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {STATUS_PEMESANAN_LABEL[b.status] ?? b.status}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 border-t pt-1.5 text-[11px] text-muted-foreground">
                    <span>{b.cabang?.nama_cabang ?? "-"}</span>
                    <span>{formatTanggalLengkap(b.tanggal_mulai)}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Cabang</TableHead>
                  <TableHead>Jadwal</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="h-20 text-center text-muted-foreground"
                    >
                      Memuat data...
                    </TableCell>
                  </TableRow>
                ) : attentionBookings.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="h-20 text-center text-muted-foreground"
                    >
                      Tidak ada pemesanan yang membutuhkan perhatian saat ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  attentionBookings.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {b.kode_pemesanan}
                      </TableCell>
                      <TableCell className="font-medium">
                        {b.customer?.nama ?? "-"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {b.cabang?.nama_cabang ?? "-"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {formatTanggalLengkap(b.tanggal_mulai)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            b.status === "menunggu_dp" ? "secondary" : "default"
                          }
                          className="gap-1"
                        >
                          {b.status === "menunggu_dp" && (
                            <AlertTriangle className="h-3 w-3" />
                          )}
                          {STATUS_PEMESANAN_LABEL[b.status] ?? b.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Bagian 3: Ringkasan Aset & Modal */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4" />
              Nilai Aset &amp; Stok Global
            </CardTitle>
            <CardDescription>
              Ringkasan stok fisik dan utilisasi unit saat ini.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between border-b pb-2">
              <span className="text-muted-foreground">Total Nilai Aset:</span>
              <span className="font-bold">
                {formatRupiah(assetSummary.totalNilaiAset)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Stok Fisik:</span>
              <span className="font-semibold">{assetSummary.totalFisik} unit</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Siap Sewa:</span>
              <Badge variant="default">{assetSummary.tersedia} unit</Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Terkunci DP:</span>
              <Badge variant="secondary">{assetSummary.terkunciDp} unit</Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sedang Disewa:</span>
              <Badge variant="outline">{assetSummary.sedangDisewa} unit</Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Rusak / Maintenance:</span>
              <span className="text-amber-600">
                {assetSummary.totalRusak} unit
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Coins className="h-4 w-4" />
                Progress Pengembalian Modal (ROI) Pemilik
              </CardTitle>
              <CardDescription>
                Perbandingan modal disetor vs dividen yang sudah diterima.
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              render={<Link href="/laporan" />}
              nativeButton={false}
            >
              <Boxes className="mr-1.5 h-3.5 w-3.5" />
              Laporan Lengkap
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {pemilikList.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Belum ada data pemilik terdaftar.
              </p>
            ) : (
              pemilikList.map((pm) => {
                const disetor = Number(pm.total_modal_disetor || 0);
                const kembali = Number(pm.total_modal_kembali || 0);
                const pct =
                  disetor > 0 ? Math.min(100, (kembali / disetor) * 100) : 0;

                return (
                  <div key={pm.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{pm.nama_pemilik}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatRupiah(kembali)} / {formatRupiah(disetor)} (
                        {formatPersentase(pct)})
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full bg-emerald-600 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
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
