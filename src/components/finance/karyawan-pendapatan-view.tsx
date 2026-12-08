"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  Coins,
  Fuel,
  Loader2,
  Percent,
  Users,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { formatRupiah, formatTanggal } from "@/lib/formatters";
import { cn } from "@/lib/utils";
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

type IncomeCategory = "gaji" | "bensin" | "dividen";

interface MyIncomeRow {
  key: string;
  tanggal: string;
  kodePemesanan: string;
  namaEvent: string | null;
  kategori: IncomeCategory;
  peranLabel: string;
  nominal: number;
  sudahDibayar: boolean;
  tanggalBayar: string | null;
}

export function KaryawanPendapatanView() {
  const { userProfile } = useBranch();
  const [items, setItems] = useState<MyIncomeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<
    "semua" | "belum" | "dibayar"
  >("semua");
  const [categoryFilter, setCategoryFilter] = useState<
    "semua" | IncomeCategory
  >("semua");

  const fetchMyIncome = useCallback(async () => {
    if (!userProfile?.id) return;
    setLoading(true);
    const supabase = createClient();

    const [
      { data: gajiData, error: gajiErr },
      { data: bensinData, error: bensinErr },
      { data: dividenData, error: dividenErr },
    ] = await Promise.all([
      supabase
        .from("pembagian_gaji_detail")
        .select(
          "id, nominal, sudah_dibayar, tanggal_bayar, karyawan!inner(nama_karyawan, jabatan, profile_id), pembagian_hasil(tanggal_transaksi, created_at, pemesanan(kode_pemesanan, nama_event))"
        )
        .eq("karyawan.profile_id", userProfile.id),
      supabase
        .from("pengeluaran")
        .select(
          "id, nominal, tanggal, sudah_dibayar, tanggal_bayar, keterangan, karyawan!inner(nama_karyawan, profile_id), pemesanan(kode_pemesanan, nama_event)"
        )
        .eq("kategori", "bensin")
        .not("pemesanan_id", "is", null)
        .eq("karyawan.profile_id", userProfile.id),
      supabase
        .from("pembagian_dividen_detail")
        .select(
          "id, nominal, sudah_dibayar, tanggal_bayar, produk(nama_produk), pemilik!inner(nama_pemilik, profile_id), pembagian_hasil(tanggal_transaksi, created_at, pemesanan(kode_pemesanan, nama_event))"
        )
        .eq("pemilik.profile_id", userProfile.id),
    ]);

    if (gajiErr || bensinErr || dividenErr) {
      toast.error(
        "Sebagian data pendapatan gagal dimuat: " +
          (gajiErr?.message || bensinErr?.message || dividenErr?.message)
      );
    }

    const merged: MyIncomeRow[] = [];

    for (const g of (gajiData ?? []) as unknown as Array<{
      id: string;
      nominal: number;
      sudah_dibayar: boolean;
      tanggal_bayar: string | null;
      karyawan: { nama_karyawan: string; jabatan: string | null } | null;
      pembagian_hasil: {
        tanggal_transaksi: string;
        created_at: string;
        pemesanan: { kode_pemesanan: string; nama_event: string | null } | null;
      } | null;
    }>) {
      const nom = Number(g.nominal || 0);
      if (nom <= 0) continue;
      merged.push({
        key: `gaji-${g.id}`,
        tanggal:
          g.pembagian_hasil?.tanggal_transaksi ||
          g.pembagian_hasil?.created_at ||
          "",
        kodePemesanan: g.pembagian_hasil?.pemesanan?.kode_pemesanan ?? "-",
        namaEvent: g.pembagian_hasil?.pemesanan?.nama_event ?? null,
        kategori: "gaji",
        peranLabel: g.karyawan?.jabatan
          ? `Gaji (${g.karyawan.jabatan})`
          : "Gaji Karyawan",
        nominal: nom,
        sudahDibayar: Boolean(g.sudah_dibayar),
        tanggalBayar: g.tanggal_bayar,
      });
    }

    for (const b of (bensinData ?? []) as unknown as Array<{
      id: string;
      nominal: number;
      tanggal: string;
      sudah_dibayar: boolean;
      tanggal_bayar: string | null;
      keterangan: string | null;
      pemesanan: { kode_pemesanan: string; nama_event: string | null } | null;
    }>) {
      const nom = Number(b.nominal || 0);
      if (nom <= 0) continue;
      merged.push({
        key: `bensin-${b.id}`,
        tanggal: b.tanggal || "",
        kodePemesanan: b.pemesanan?.kode_pemesanan ?? "-",
        namaEvent: b.pemesanan?.nama_event ?? null,
        kategori: "bensin",
        peranLabel: "Reimburse Bensin",
        nominal: nom,
        sudahDibayar: Boolean(b.sudah_dibayar),
        tanggalBayar: b.tanggal_bayar,
      });
    }

    for (const d of (dividenData ?? []) as unknown as Array<{
      id: string;
      nominal: number;
      sudah_dibayar: boolean;
      tanggal_bayar: string | null;
      produk: { nama_produk: string } | null;
      pembagian_hasil: {
        tanggal_transaksi: string;
        created_at: string;
        pemesanan: { kode_pemesanan: string; nama_event: string | null } | null;
      } | null;
    }>) {
      const nom = Number(d.nominal || 0);
      if (nom <= 0) continue;
      merged.push({
        key: `dividen-${d.id}`,
        tanggal:
          d.pembagian_hasil?.tanggal_transaksi ||
          d.pembagian_hasil?.created_at ||
          "",
        kodePemesanan: d.pembagian_hasil?.pemesanan?.kode_pemesanan ?? "-",
        namaEvent: d.pembagian_hasil?.pemesanan?.nama_event ?? null,
        kategori: "dividen",
        peranLabel: d.produk?.nama_produk
          ? `Dividen (${d.produk.nama_produk})`
          : "Dividen Pemilik",
        nominal: nom,
        sudahDibayar: Boolean(d.sudah_dibayar),
        tanggalBayar: d.tanggal_bayar,
      });
    }

    merged.sort((a, b) => (b.tanggal || "").localeCompare(a.tanggal || ""));
    setItems(merged);
    setLoading(false);
  }, [userProfile?.id]);

  useEffect(() => {
    fetchMyIncome();
  }, [fetchMyIncome]);

  const summary = useMemo(() => {
    let totalHak = 0;
    let sudahDibayar = 0;
    let belumDibayar = 0;
    let totalGaji = 0;
    let totalBensin = 0;
    let totalDividen = 0;

    for (const it of items) {
      totalHak += it.nominal;
      if (it.sudahDibayar) sudahDibayar += it.nominal;
      else belumDibayar += it.nominal;

      if (it.kategori === "gaji") totalGaji += it.nominal;
      else if (it.kategori === "bensin") totalBensin += it.nominal;
      else totalDividen += it.nominal;
    }

    return {
      totalHak,
      sudahDibayar,
      belumDibayar,
      totalGaji,
      totalBensin,
      totalDividen,
    };
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((it) => {
      if (statusFilter === "belum" && it.sudahDibayar) return false;
      if (statusFilter === "dibayar" && !it.sudahDibayar) return false;
      if (categoryFilter !== "semua" && it.kategori !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [items, statusFilter, categoryFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pendapatan Saya</h1>
        <p className="text-sm text-muted-foreground">
          Ringkasan hak gaji, reimburse bensin pengantaran, dan dividen pribadi
          Anda beserta status pencairannya.
        </p>
      </div>

      {/* 3 Kartu Ringkas Pribadi */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Hak Saya
            </CardTitle>
            <Wallet className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatRupiah(summary.totalHak)}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Gaji {formatRupiah(summary.totalGaji)}
              {summary.totalBensin > 0
                ? ` • Bensin ${formatRupiah(summary.totalBensin)}`
                : ""}
              {summary.totalDividen > 0
                ? ` • Dividen ${formatRupiah(summary.totalDividen)}`
                : ""}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Sudah Diterima (Dibayar)
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">
              {formatRupiah(summary.sudahDibayar)}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Akumulasi hak yang sudah dicairkan
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Belum Dibayarkan
            </CardTitle>
            <Coins className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">
              {formatRupiah(summary.belumDibayar)}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Menunggu pencairan dari pengelola
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter & Tabel Riwayat Hak Saya */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-3">
          <div>
            <CardTitle className="text-base">Riwayat Hak Saya</CardTitle>
            <CardDescription className="text-xs">
              Rincian setiap transaksi yang menghasilkan gaji, reimburse bensin,
              atau dividen untuk akun Anda.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border bg-card p-0.5">
              {(
                [
                  { value: "semua", label: "Semua" },
                  { value: "belum", label: "Belum Dibayar" },
                  { value: "dibayar", label: "Dibayar" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={cn(
                    "rounded-sm px-2.5 py-1 text-xs font-medium transition-colors",
                    statusFilter === opt.value
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-md border bg-card p-0.5">
              {(
                [
                  { value: "semua", label: "Semua Pos" },
                  { value: "gaji", label: "Gaji" },
                  { value: "bensin", label: "Bensin" },
                  { value: "dividen", label: "Dividen" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCategoryFilter(opt.value)}
                  className={cn(
                    "rounded-sm px-2 py-1 text-xs font-medium transition-colors",
                    categoryFilter === opt.value
                      ? "bg-secondary text-secondary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Belum ada riwayat pendapatan yang cocok dengan filter ini.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Kode &amp; Event</TableHead>
                  <TableHead>Peran / Pos</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => (
                  <TableRow key={row.key}>
                    <TableCell className="text-xs whitespace-nowrap">
                      {formatTanggal(row.tanggal)}
                    </TableCell>
                    <TableCell>
                      <div className="font-mono text-xs font-semibold">
                        {row.kodePemesanan}
                      </div>
                      {row.namaEvent && (
                        <div className="text-[11px] text-muted-foreground">
                          {row.namaEvent}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] gap-1 font-normal",
                          row.kategori === "bensin" &&
                            "border-amber-300 text-amber-700 dark:text-amber-400",
                          row.kategori === "gaji" &&
                            "border-blue-300 text-blue-700 dark:text-blue-400",
                          row.kategori === "dividen" &&
                            "border-emerald-300 text-emerald-700 dark:text-emerald-400"
                        )}
                      >
                        {row.kategori === "bensin" ? (
                          <Fuel className="h-3 w-3" />
                        ) : row.kategori === "gaji" ? (
                          <Users className="h-3 w-3" />
                        ) : (
                          <Percent className="h-3 w-3" />
                        )}
                        {row.peranLabel}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold">
                      {formatRupiah(row.nominal)}
                    </TableCell>
                    <TableCell className="text-right">
                      {row.sudahDibayar ? (
                        <div className="flex flex-col items-end">
                          <Badge
                            variant="secondary"
                            className="text-[10px] gap-1 text-emerald-700"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Dibayar
                          </Badge>
                          {row.tanggalBayar && (
                            <span className="mt-0.5 text-[10px] text-muted-foreground">
                              {formatTanggal(row.tanggalBayar)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-[10px] gap-1 text-amber-600 border-amber-300"
                        >
                          <Clock className="h-3 w-3" />
                          Belum Dibayar
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
