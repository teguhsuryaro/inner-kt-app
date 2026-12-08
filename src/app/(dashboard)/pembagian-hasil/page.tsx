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

  const fetchData = useCallback(async () => {
    if (isKaryawan) return;
    setLoading(true);
    const supabase = createClient();
    let query = supabase
      .from("pembagian_hasil")
      .select(
        "*, cabang(nama_cabang), pemesanan(kode_pemesanan, total_biaya, customer(nama)), pembagian_gaji_detail(*, karyawan(nama_karyawan, jabatan, profile_id)), pembagian_dividen_detail(*, produk(nama_produk), pemilik(nama_pemilik, profile_id, total_modal_kembali))"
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

  if (isKaryawan) {
    return <KaryawanPendapatanView />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Pembagian Hasil
          </h1>
          <p className="text-sm text-muted-foreground">
            Rekapitulasi gaji karyawan, reimburse bensin, dividen pemilik, dan
            kas bisnis. Klik Detail pada transaksi untuk pencairan, ubah skema
            pool, ubah komposisi, atau ekspor laporan.
          </p>
        </div>
        {isOwner && (
          <Button
            variant="outline"
            size="sm"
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Total Belum Dibagikan
                </CardTitle>
                <Coins className="h-4 w-4 text-amber-600" />
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold text-amber-600">
                  {formatRupiah(partySummary.totalHarusDibagikan)}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Sisa gaji + bensin + dividen wajib bayar
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Sisa Gaji &amp; Bensin
                </CardTitle>
                <Users className="h-4 w-4 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold text-blue-600">
                  {formatRupiah(
                    partySummary.totalGajiSisa + partySummary.totalBensinSisa
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Gaji {formatRupiah(partySummary.totalGajiSisa)}
                  {partySummary.totalBensinSisa > 0
                    ? ` • Bensin ${formatRupiah(partySummary.totalBensinSisa)}`
                    : ""}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Sisa Dividen Harus Dibayar
                </CardTitle>
                <Percent className="h-4 w-4 text-emerald-600" />
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold text-emerald-600">
                  {formatRupiah(partySummary.totalDividenSisa)}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Porsi pemilik belum dicairkan
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Total Masuk Kas Bisnis
                </CardTitle>
                <Wallet className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold">
                  {formatRupiah(partySummary.totalKas)}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Otomatis masuk buku kas cabang
                </p>
              </CardContent>
            </Card>
          </div>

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
              <CardContent className="overflow-x-auto">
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
              <CardContent className="overflow-x-auto">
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
            <CardContent className="overflow-x-auto">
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
            </CardContent>
          </Card>
        </div>
      )}

      {/* Daftar Transaksi Ringkas */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Daftar Transaksi Pembagian Hasil
          </CardTitle>
          <CardDescription className="text-xs">
            Pilih transaksi untuk melihat rincian Gaji, Reimburse Bensin,
            Dividen, ubah komposisi, atau unduh laporan PDF/JPG.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Belum ada pembagian hasil. Selesaikan transaksi penyewaan terlebih
              dahulu di menu Transaksi.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode &amp; Tanggal</TableHead>
                  <TableHead>Customer &amp; Cabang</TableHead>
                  <TableHead className="text-right">Dasar Pembagian</TableHead>
                  <TableHead className="text-right">Alokasi Pool</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((ph) => {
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
                        <div className="text-xs font-medium">
                          {ph.pemesanan?.customer?.nama ?? "-"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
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
        </CardContent>
      </Card>
    </div>
  );
}
