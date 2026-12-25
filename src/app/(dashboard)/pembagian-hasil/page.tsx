"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRight,
  Coins,
  Fuel,
  Loader2,
  Percent,
  SlidersHorizontal,
  Users,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
import { formatRupiah, formatTanggal } from "@/lib/formatters";
import {
  buildMonthOptions,
  matchesMonth,
  paginateItems,
} from "@/lib/table-utils";
import { TableToolbar } from "@/components/ui/table-toolbar";
import { TablePagination } from "@/components/ui/table-pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { KaryawanPendapatanView } from "@/components/finance/karyawan-pendapatan-view";
import {
  fetchBensinByPemesananIds,
  summarizeDistribusiPembagian,
  type BensinDistribusiItem,
} from "@/lib/finance-utils";
import type {
  PembagianDividenDetail,
  PembagianGajiDetail,
  PembagianHasil,
} from "@/types/database";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface GajiDetailJoin extends PembagianGajiDetail {
  karyawan?: {
    nama_karyawan: string;
    jabatan: string | null;
    profile_id: string | null;
  } | null;
}

interface DividenDetailJoin extends PembagianDividenDetail {
  produk?: { nama_produk: string } | null;
  pemilik?: {
    nama_pemilik: string;
    profile_id: string | null;
    total_modal_kembali: number;
  } | null;
}

interface PembagianHasilRow extends PembagianHasil {
  cabang?: { nama_cabang: string } | null;
  pemesanan?: {
    kode_pemesanan: string;
    total_biaya: number;
    nama_event: string | null;
    customer?: { nama: string } | null;
  } | null;
  pembagian_gaji_detail?: GajiDetailJoin[];
  pembagian_dividen_detail?: DividenDetailJoin[];
  bensin_items?: BensinDistribusiItem[];
}

export default function PembagianHasilPage() {
  const router = useRouter();
  const { selectedBranchId, userProfile } = useBranch();
  const isKaryawan = userProfile?.role === USER_ROLES.KARYAWAN;
  const isOwner = userProfile?.role === USER_ROLES.OWNER;
  const [rows, setRows] = useState<PembagianHasilRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter & Pagination Daftar Transaksi
  const [activeTab, setActiveTab] = useState<string>("transaksi");
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const fetchData = useCallback(async () => {
    if (isKaryawan) return;
    setLoading(true);
    const supabase = createClient();
    let query = supabase
      .from("pembagian_hasil")
      .select(
        "*, cabang(nama_cabang), pemesanan(kode_pemesanan, total_biaya, nama_event, customer(nama)), pembagian_gaji_detail(*, karyawan(nama_karyawan, jabatan, profile_id)), pembagian_dividen_detail(*, produk(nama_produk), pemilik(nama_pemilik, profile_id, total_modal_kembali))"
      )
      .order("tanggal_transaksi", { ascending: false })
      .order("created_at", { ascending: false });

    if (selectedBranchId !== "all") {
      query = query.eq("cabang_id", selectedBranchId);
    }

    const { data, error } = await query;
    if (error) {
      toast.error("Gagal memuat pembagian hasil: " + error.message);
      setLoading(false);
      return;
    }

    const phRows = (data ?? []) as PembagianHasilRow[];
    const bensinMap = await fetchBensinByPemesananIds(
      supabase,
      phRows.map((r) => r.pemesanan_id)
    );

    setRows(
      phRows.map((r) => ({
        ...r,
        bensin_items: bensinMap.get(r.pemesanan_id) ?? [],
      }))
    );
    setLoading(false);
  }, [selectedBranchId, isKaryawan]);

  useEffect(() => {
    if (!isKaryawan) {
      fetchData();
    }
  }, [fetchData, isKaryawan]);

  const partySummary = useMemo(
    () => summarizeDistribusiPembagian(rows),
    [rows]
  );

  const monthOptions = useMemo(
    () =>
      buildMonthOptions(rows.map((r) => r.tanggal_transaksi || r.created_at)),
    [rows]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((ph) => {
      if (!matchesMonth(ph.tanggal_transaksi || ph.created_at, monthFilter)) {
        return false;
      }
      if (statusFilter !== "ALL" && ph.status_pembayaran !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = [
          ph.pemesanan?.kode_pemesanan ?? "",
          ph.pemesanan?.customer?.nama ?? "",
          ph.pemesanan?.nama_event ?? "",
          ph.cabang?.nama_cabang ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, search, monthFilter, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, monthFilter, statusFilter]);

  const paginatedRows = useMemo(
    () => paginateItems(filteredRows, page, pageSize),
    [filteredRows, page, pageSize]
  );

  if (isKaryawan) {
    return <KaryawanPendapatanView />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Pembagian Hasil
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Rekapitulasi gaji karyawan, reimburse bensin, dividen pemilik, dan
            kas bisnis. Klik Detail pada transaksi untuk pencairan, ubah skema
            pool, ubah komposisi, atau ekspor laporan.
          </p>
        </div>
        {isOwner && (
          <Button
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => router.push("/cabang")}
          >
            <SlidersHorizontal className="mr-1.5 h-4 w-4" />
            Atur Skema Default Cabang
          </Button>
        )}
      </div>

      {!loading && rows.length > 0 && (
        <div className="space-y-4">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            <Card size="sm" className="kt-card-hover kt-wash-amber">
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-[11px] font-medium text-muted-foreground">
                  Total Belum Dibagikan
                </CardTitle>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/12 text-amber-800">
                  <Coins className="h-3.5 w-3.5" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-base sm:text-lg font-bold tabular-nums text-amber-800">
                  {formatRupiah(partySummary.totalHarusDibagikan)}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Sisa gaji + bensin + dividen
                </p>
              </CardContent>
            </Card>
            <Card size="sm" className="kt-card-hover kt-wash-sky">
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-[11px] font-medium text-muted-foreground">
                  Sisa Gaji &amp; Bensin
                </CardTitle>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/10 text-sky-700">
                  <Users className="h-3.5 w-3.5" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-base sm:text-lg font-bold tabular-nums text-sky-800">
                  {formatRupiah(
                    partySummary.totalGajiSisa + partySummary.totalBensinSisa
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Gaji {formatRupiah(partySummary.totalGajiSisa)}
                  {partySummary.totalBensinSisa > 0
                    ? ` • Bensin ${formatRupiah(partySummary.totalBensinSisa)}`
                    : ""}
                </p>
              </CardContent>
            </Card>
            <Card size="sm" className="kt-card-hover kt-wash-mint">
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-[11px] font-medium text-muted-foreground">
                  Sisa Dividen
                </CardTitle>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700">
                  <Percent className="h-3.5 w-3.5" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-base sm:text-lg font-bold tabular-nums text-emerald-700">
                  {formatRupiah(partySummary.totalDividenSisa)}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Porsi pemilik belum cair
                </p>
              </CardContent>
            </Card>
            <Card size="sm" className="kt-card-hover kt-wash-lavender">
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-[11px] font-medium text-muted-foreground">
                  Masuk Kas Bisnis
                </CardTitle>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/10 text-violet-700">
                  <Wallet className="h-3.5 w-3.5" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-base sm:text-lg font-bold tabular-nums">
                  {formatRupiah(partySummary.totalKas)}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Otomatis masuk buku kas cabang
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="transaksi">
            Daftar Transaksi ({rows.length})
          </TabsTrigger>
          <TabsTrigger value="rekap">Rekap Pembayaran</TabsTrigger>
        </TabsList>

        <TabsContent value="rekap" className="mt-0 space-y-4">
          {!loading && rows.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                Belum ada rekap pembayaran pembagian hasil.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {/* 2 Tabel Rekap Per Jabatan & Per Pemilik */}
              <div className="grid gap-4 lg:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  Rekap Gaji per Karyawan (Semua Transaksi)
                </CardTitle>
                <CardDescription className="text-xs">
                  Akumulasi hak gaji, yang sudah dicairkan, dan sisa yang harus
                  dibagikan.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {/* Mobile Card View — Rekap Gaji */}
                <div className="space-y-2 md:hidden">
                  {partySummary.karyawan.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      Belum ada data penerima gaji.
                    </p>
                  ) : (
                    partySummary.karyawan.map((k) => (
                      <div
                        key={`mk-${k.id}`}
                        className="rounded-lg border bg-muted/20 p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold break-words">
                              {k.nama}
                            </div>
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
                              Sisa {formatRupiah(k.sisa)}
                            </span>
                          ) : (
                            <Badge variant="secondary" className="shrink-0 text-[10px]">
                              Lunas
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center justify-between border-t pt-1.5 text-[11px] tabular-nums">
                          <span className="text-muted-foreground">
                            Total: <strong className="text-foreground">{formatRupiah(k.total)}</strong>
                          </span>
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
                      <TableHead className="text-right">Sudah Dibayar</TableHead>
                      <TableHead className="text-right">
                        Harus Dibagikan
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {partySummary.karyawan.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={4}
                          className="text-center text-xs text-muted-foreground"
                        >
                          Belum ada data penerima gaji.
                        </TableCell>
                      </TableRow>
                    ) : (
                      partySummary.karyawan.map((k) => (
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
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  Rekap Dividen per Pemilik (Semua Transaksi)
                </CardTitle>
                <CardDescription className="text-xs">
                  Akumulasi hak dividen, yang sudah dicairkan, dan sisa yang
                  harus dibagikan.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {/* Mobile Card View — Rekap Dividen */}
                <div className="space-y-2 md:hidden">
                  {partySummary.pemilik.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      Belum ada data penerima dividen.
                    </p>
                  ) : (
                    partySummary.pemilik.map((pm) => (
                      <div
                        key={`mp-${pm.id}`}
                        className="rounded-lg border bg-muted/20 p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold break-words">{pm.nama}</span>
                          {pm.sisa > 0 ? (
                            <span className="shrink-0 font-bold text-amber-600 tabular-nums">
                              Sisa {formatRupiah(pm.sisa)}
                            </span>
                          ) : (
                            <Badge variant="secondary" className="shrink-0 text-[10px]">
                              Lunas
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center justify-between border-t pt-1.5 text-[11px] tabular-nums">
                          <span className="text-muted-foreground">
                            Total: <strong className="text-foreground">{formatRupiah(pm.total)}</strong>
                          </span>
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
                      <TableHead className="text-right">Sudah Dibayar</TableHead>
                      <TableHead className="text-right">
                        Harus Dibagikan
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {partySummary.pemilik.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={4}
                          className="text-center text-xs text-muted-foreground"
                        >
                          Belum ada data penerima dividen.
                        </TableCell>
                      </TableRow>
                    ) : (
                      partySummary.pemilik.map((pm) => (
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
              </CardContent>
            </Card>
          </div>

          {/* Rekap Gabungan per Orang / Akun (Gaji + Bensin + Dividen) */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">
                Rekap Total Hak per Orang / Akun (Gaji + Bensin + Dividen)
              </CardTitle>
              <CardDescription className="text-xs">
                Total gabungan gaji, reimburse bensin pengantaran, dan dividen
                untuk akun yang sama agar transfer pencairan lebih akurat.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Mobile Card View — Rekap Gabungan */}
              <div className="space-y-2.5 md:hidden">
                {partySummary.perAkun.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    Belum ada data penerima pembagian hasil.
                  </p>
                ) : (
                  partySummary.perAkun.map((a) => (
                    <div
                      key={`ma-${a.key}`}
                      className="rounded-lg border bg-muted/20 p-3 text-xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold break-words">{a.nama}</div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {a.peranList.map((p) => (
                              <Badge
                                key={p}
                                variant="outline"
                                className="text-[10px] font-normal"
                              >
                                {p}
                              </Badge>
                            ))}
                          </div>
                        </div>
                        {a.sisa > 0 ? (
                          <span className="shrink-0 font-bold text-amber-600 tabular-nums">
                            Sisa {formatRupiah(a.sisa)}
                          </span>
                        ) : (
                          <Badge variant="secondary" className="shrink-0 text-[10px]">
                            Lunas
                          </Badge>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-1.5 rounded-lg bg-background/80 p-2.5 text-[11px] tabular-nums sm:grid-cols-3">
                        <div className="flex items-center justify-between sm:block">
                          <div className="text-[10.5px] text-muted-foreground">Gaji</div>
                          <div className="font-medium">{formatRupiah(a.gajiTotal)}</div>
                        </div>
                        <div className="flex items-center justify-between sm:block">
                          <div className="text-[10.5px] text-muted-foreground">Bensin</div>
                          <div className="font-medium text-amber-700">
                            {a.bensinTotal > 0 ? formatRupiah(a.bensinTotal) : "-"}
                          </div>
                        </div>
                        <div className="flex items-center justify-between sm:block">
                          <div className="text-[10.5px] text-muted-foreground">Dividen</div>
                          <div className="font-medium">{formatRupiah(a.dividenTotal)}</div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t pt-1.5 text-[11px] tabular-nums">
                        <span className="text-muted-foreground">
                          Total Hak: <strong className="text-foreground">{formatRupiah(a.totalHak)}</strong>
                        </span>
                        <span className="text-emerald-600">
                          Dibayar: {formatRupiah(a.sudahDibayar)}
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
                    <TableHead className="text-right">Sudah Dibayar</TableHead>
                    <TableHead className="text-right">
                      Harus Dibagikan
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {partySummary.perAkun.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="text-center text-xs text-muted-foreground"
                      >
                        Belum ada data penerima pembagian hasil.
                      </TableCell>
                    </TableRow>
                  ) : (
                    partySummary.perAkun.map((a) => (
                      <TableRow key={a.key}>
                        <TableCell className="text-xs font-semibold">
                          {a.nama}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="flex flex-wrap gap-1">
                            {a.peranList.map((p) => (
                              <Badge
                                key={p}
                                variant="outline"
                                className="text-[10px] font-normal"
                              >
                                {p}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {formatRupiah(a.gajiTotal)}
                        </TableCell>
                        <TableCell className="text-right text-xs text-amber-700">
                          {a.bensinTotal > 0 ? formatRupiah(a.bensinTotal) : "-"}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {formatRupiah(a.dividenTotal)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-medium">
                          {formatRupiah(a.totalHak)}
                        </TableCell>
                        <TableCell className="text-right text-xs text-emerald-600">
                          {formatRupiah(a.sudahDibayar)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-bold">
                          {a.sisa > 0 ? (
                            <span className="text-amber-600">
                              {formatRupiah(a.sisa)}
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
            </div>
          )}
        </TabsContent>

        <TabsContent value="transaksi" className="mt-0">
          {/* Daftar Transaksi Ringkas */}
          <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Daftar Transaksi Pembagian Hasil ({filteredRows.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Pilih transaksi untuk melihat rincian Gaji, Reimburse Bensin,
            Dividen, ubah komposisi, atau unduh laporan PDF/JPG.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TableToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari kode nota, customer, nama acara..."
            monthValue={monthFilter}
            onMonthChange={setMonthFilter}
            monthOptions={monthOptions}
            totalFiltered={filteredRows.length}
            totalAll={rows.length}
            hasActiveFilter={
              search.trim() !== "" ||
              monthFilter !== "ALL" ||
              statusFilter !== "ALL"
            }
            onReset={() => {
              setSearch("");
              setMonthFilter("ALL");
              setStatusFilter("ALL");
            }}
            extraFilters={
              <div className="w-full sm:w-44">
                <Select
                  value={statusFilter}
                  items={[
                    { value: "ALL", label: "Semua Status" },
                    { value: "belum_dibayar", label: "Belum Dibayar" },
                    { value: "sebagian_dibayar", label: "Sebagian Dibayar" },
                    { value: "lunas", label: "Lunas" },
                  ]}
                  onValueChange={(v) => setStatusFilter(v ?? "ALL")}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Semua Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua Status</SelectItem>
                    <SelectItem value="belum_dibayar">Belum Dibayar</SelectItem>
                    <SelectItem value="sebagian_dibayar">
                      Sebagian Dibayar
                    </SelectItem>
                    <SelectItem value="lunas">Lunas</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            }
          />
          {/* Mobile Card View — Daftar Transaksi */}
          <div className="space-y-3 md:hidden">
            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                {rows.length === 0
                  ? "Belum ada pembagian hasil."
                  : "Tidak ada transaksi bagi hasil yang cocok dengan filter."}
              </div>
            ) : (
              paginatedRows.map((ph) => {
                const totalBensin = (ph.bensin_items ?? []).reduce(
                  (s, b) => s + Number(b.nominal || 0),
                  0
                );
                return (
                  <div
                    key={`m-${ph.id}`}
                    className="rounded-xl border bg-card p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold break-words">
                          {ph.pemesanan?.nama_event ||
                            ph.pemesanan?.customer?.nama ||
                            "-"}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {ph.pemesanan?.kode_pemesanan ?? "-"} •{" "}
                          {formatTanggal(ph.tanggal_transaksi || ph.created_at)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          PIC: {ph.pemesanan?.customer?.nama ?? "-"} •{" "}
                          {ph.cabang?.nama_cabang ?? "-"}
                        </div>
                      </div>
                      <Badge
                        variant={
                          ph.status_pembayaran === "lunas"
                            ? "default"
                            : ph.status_pembayaran === "sebagian_dibayar"
                              ? "secondary"
                              : "outline"
                        }
                        className="shrink-0 text-[10px]"
                      >
                        {ph.status_pembayaran === "lunas"
                          ? "Lunas"
                          : ph.status_pembayaran === "sebagian_dibayar"
                            ? "Sebagian"
                            : "Belum Dibayar"}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-2">
                      <div>
                        <div className="text-[10px] text-muted-foreground">
                          Dasar Pembagian
                        </div>
                        <div className="font-semibold tabular-nums">
                          {formatRupiah(ph.dasar_pembagian)}
                        </div>
                      </div>
                      <div className="text-right text-[11px] space-y-0.5 tabular-nums">
                        <div>
                          Gaji: <strong>{formatRupiah(ph.alokasi_gaji_45)}</strong>
                        </div>
                        <div>
                          Dividen:{" "}
                          <strong>{formatRupiah(ph.alokasi_dividen_50)}</strong>
                        </div>
                        <div className="text-muted-foreground">
                          Kas: {formatRupiah(ph.alokasi_kas_5)}
                          {totalBensin > 0 ? ` • Bensin ${formatRupiah(totalBensin)}` : ""}
                        </div>
                      </div>
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full h-8 text-xs"
                      onClick={() => router.push(`/pembagian-hasil/${ph.id}`)}
                    >
                      Lihat Detail &amp; Pencairan
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden overflow-x-auto md:block">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                {rows.length === 0
                  ? "Belum ada pembagian hasil. Selesaikan transaksi penyewaan terlebih dahulu di menu Transaksi."
                  : "Tidak ada transaksi bagi hasil yang cocok dengan filter."}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kode &amp; Tanggal</TableHead>
                    <TableHead>Acara &amp; PIC</TableHead>
                    <TableHead className="text-right">
                      Dasar Pembagian
                    </TableHead>
                    <TableHead className="text-right">Alokasi Pool</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedRows.map((ph) => {
                  const totalBensin = (ph.bensin_items ?? []).reduce(
                    (s, b) => s + Number(b.nominal || 0),
                    0
                  );
                  const hasUnpaidBensin = (ph.bensin_items ?? []).some(
                    (b) => b.nominal > 0 && !b.sudah_dibayar
                  );
                  return (
                    <TableRow key={ph.id}>
                      <TableCell>
                        <div className="font-mono text-xs font-semibold">
                          {ph.pemesanan?.kode_pemesanan ?? "-"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {formatTanggal(ph.tanggal_transaksi || ph.created_at)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-semibold">
                          {ph.pemesanan?.nama_event ||
                            ph.pemesanan?.customer?.nama ||
                            "-"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          PIC: {ph.pemesanan?.customer?.nama ?? "-"} •{" "}
                          {ph.cabang?.nama_cabang ?? "-"}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="text-xs font-semibold">
                          {formatRupiah(ph.dasar_pembagian)}
                        </div>
                        {Number(ph.pengurang_biaya) > 0 && (
                          <div className="text-[10px] text-muted-foreground">
                            Kotor {formatRupiah(ph.pendapatan_kotor)} − Biaya{" "}
                            {formatRupiah(ph.pengurang_biaya)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right text-[11px]">
                        <div>
                          Gaji ({Number(ph.persen_gaji ?? 45)}%):{" "}
                          <strong>{formatRupiah(ph.alokasi_gaji_45)}</strong>
                        </div>
                        <div>
                          Dividen ({Number(ph.persen_dividen ?? 50)}%):{" "}
                          <strong>{formatRupiah(ph.alokasi_dividen_50)}</strong>
                        </div>
                        <div className="text-muted-foreground">
                          Kas ({Number(ph.persen_kas ?? 5)}%):{" "}
                          {formatRupiah(ph.alokasi_kas_5)}
                          {totalBensin > 0 && (
                            <span className="ml-1.5 inline-flex items-center gap-0.5 text-amber-700 font-medium">
                              <Fuel className="h-3 w-3" />
                              {formatRupiah(totalBensin)}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1 items-start">
                          <Badge
                            variant={
                              ph.status_pembayaran === "lunas"
                                ? "default"
                                : ph.status_pembayaran === "sebagian_dibayar"
                                  ? "secondary"
                                  : "outline"
                            }
                            className="text-[10px]"
                          >
                            {ph.status_pembayaran === "lunas"
                              ? "Lunas"
                              : ph.status_pembayaran === "sebagian_dibayar"
                                ? "Sebagian Dibayar"
                                : "Belum Dibayar"}
                          </Badge>
                          {hasUnpaidBensin && (
                            <span className="text-[10px] text-amber-600 font-medium">
                              Bensin belum dibayar
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() => router.push(`/pembagian-hasil/${ph.id}`)}
                        >
                          Detail
                          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
                </TableBody>
              </Table>
            )}
          </div>
          <TablePagination
            currentPage={page}
            totalItems={filteredRows.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </CardContent>
      </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
