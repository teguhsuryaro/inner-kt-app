"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Boxes,
  Building2,
  CalendarCheck,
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
  const { selectedBranch, selectedBranchId } = useBranch();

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

    if (selectedBranchId !== "all") {
      bQuery = bQuery.eq("cabang_id", selectedBranchId);
      phQuery = phQuery.eq("cabang_id", selectedBranchId);
      expQuery = expQuery.eq("cabang_id", selectedBranchId);
      hangusQuery = hangusQuery.eq("cabang_id", selectedBranchId);
      kasQuery = kasQuery.eq("cabang_id", selectedBranchId);
      stokQuery = stokQuery.eq("cabang_id", selectedBranchId);
      lockQuery = lockQuery.eq("pemesanan.cabang_id", selectedBranchId);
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
    ]);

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

  const chartData = useMemo(
    () => [
      {
        name: "Ringkasan Periode",
        Pendapatan: financeKpi.totalPendapatan,
        Pengeluaran: financeKpi.totalPengeluaran,
        "Dana Gaji": financeKpi.totalGaji,
        "Dividen Pemilik": financeKpi.totalDividen,
        "Kas Bisnis": financeKpi.totalKas,
      },
    ],
    [financeKpi]
  );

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

  return (
    <div className="space-y-6">
      {/* Header & Filter Periode */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Dashboard Eksekutif Inner KT
          </h1>
          <p className="text-sm text-muted-foreground">
            Ringkasan keuangan, operasional sewa, dan aset &mdash;{" "}
            <span className="font-medium text-foreground">{branchLabel}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            <SelectTrigger className="w-[220px]">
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
            <>
              <Input
                type="date"
                className="w-auto"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
              <span className="text-xs text-muted-foreground">s/d</span>
              <Input
                type="date"
                className="w-auto"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
              />
            </>
          )}
        </div>
      </div>

      {/* Bagian 1: Ringkasan Keuangan (KPI Cards) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Pendapatan
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">
              {formatRupiah(financeKpi.totalPendapatan)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Termasuk DP hangus {formatRupiah(financeKpi.pendapatanHangus)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Pengeluaran
            </CardTitle>
            <Receipt className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-destructive">
              {formatRupiah(financeKpi.totalPengeluaran)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Bensin, parkir &amp; operasional
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Dana Gaji
            </CardTitle>
            <Users className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-blue-600">
              {formatRupiah(financeKpi.totalGaji)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Pool gaji karyawan cabang
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Dividen Pemilik
            </CardTitle>
            <Percent className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-emerald-600">
              {formatRupiah(financeKpi.totalDividen)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Berdasarkan kepemilikan produk
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Kas Bisnis
            </CardTitle>
            <Wallet className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-amber-600">
              {formatRupiah(financeKpi.totalKas)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Cadangan kas perusahaan
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Grafik Perbandingan Keuangan (Recharts) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Perbandingan Pendapatan, Pengeluaran &amp; Alokasi Hasil
          </CardTitle>
          <CardDescription>
            {range.isAllTime
              ? `Semua Waktu — Sejak Pendapatan Pertama (${branchLabel})`
              : `Periode ${range.startDate} s/d ${range.endDate} (${branchLabel})`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => `Rp${Math.round(v / 1000)}rb`}
                />
                <Tooltip
                  formatter={(value: number) => formatRupiah(value)}
                />
                <Legend />
                <Bar dataKey="Pendapatan" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Pengeluaran" fill="#ef4444" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Dana Gaji" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="Dividen Pemilik"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                />
                <Bar dataKey="Kas Bisnis" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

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
            <div className="min-w-0 rounded-md border">
              <div className="border-b bg-muted/40 px-3 py-2 text-xs font-semibold">
                Kewajiban Gaji per Karyawan
              </div>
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

            <div className="min-w-0 rounded-md border">
              <div className="border-b bg-muted/40 px-3 py-2 text-xs font-semibold">
                Kewajiban Dividen per Pemilik
              </div>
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

          <div className="rounded-md border">
            <div className="border-b bg-muted/40 px-3 py-2 text-xs font-semibold">
              Total Hak per Orang / Akun (Gaji + Bensin + Dividen)
            </div>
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
        </CardContent>
      </Card>

      {/* Bagian 2: Ringkasan Operasional */}
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Total Pemesanan</p>
            <p className="text-2xl font-bold">{opsSummary.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Menunggu DP</p>
            <p className="text-2xl font-bold text-amber-600">
              {opsSummary.menunggu_dp}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Sudah DP</p>
            <p className="text-2xl font-bold text-blue-600">
              {opsSummary.sudah_dp}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Gagal (Kalah DP)</p>
            <p className="text-2xl font-bold text-destructive">
              {opsSummary.gagal}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Berlangsung</p>
            <p className="text-2xl font-bold text-purple-600">
              {opsSummary.berlangsung}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Selesai</p>
            <p className="text-2xl font-bold text-emerald-600">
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
        <CardHeader className="flex flex-row items-center justify-between">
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
            render={<Link href="/pemesanan" />}
            nativeButton={false}
          >
            Kelola Pemesanan
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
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
          <CardHeader className="flex flex-row items-center justify-between">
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
