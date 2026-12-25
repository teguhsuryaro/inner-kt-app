"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { addDays, format, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  ArrowRight,
  Boxes,
  CalendarDays,
  Info,
  Loader2,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
import {
  computeProductUsageOnDate,
  getAvailabilityTone,
  type StockBookingUsageItem,
} from "@/lib/stock-calendar";
import type { Produk, StokCabang } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const stokSchema = z
  .object({
    cabang_id: z.string().min(1, "Cabang wajib dipilih"),
    produk_id: z.string().min(1, "Produk wajib dipilih"),
    total_stok: z.coerce.number().int().min(0, "Minimal 0"),
    stok_rusak_maintenance: z.coerce.number().int().min(0, "Minimal 0"),
  })
  .refine((v) => v.stok_rusak_maintenance <= v.total_stok, {
    message: "Stok rusak/maintenance tidak boleh melebihi total stok fisik",
    path: ["stok_rusak_maintenance"],
  });

type StokFormValues = z.infer<typeof stokSchema>;

interface StokRow extends StokCabang {
  cabang?: { nama_cabang: string } | null;
  produk?: { kode_produk: string; nama_produk: string; kategori: string | null } | null;
}

export default function StokPage() {
  const { selectedBranchId, branches, userProfile } = useBranch();
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;

  const [stokList, setStokList] = useState<StokRow[]>([]);
  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [activeItems, setActiveItems] = useState<StockBookingUsageItem[]>([]);
  const [checkDateStr, setCheckDateStr] = useState<string>(() =>
    format(new Date(), "yyyy-MM-dd")
  );
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<StokFormValues>({
    resolver: zodResolver(stokSchema),
    defaultValues: {
      cabang_id: "",
      produk_id: "",
      total_stok: 0,
      stok_rusak_maintenance: 0,
    },
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    let stokQuery = supabase
      .from("stok_cabang")
      .select(
        "*, cabang(nama_cabang), produk(kode_produk, nama_produk, kategori)"
      )
      .order("updated_at", { ascending: false });

    if (selectedBranchId !== "all") {
      stokQuery = stokQuery.eq("cabang_id", selectedBranchId);
    }

    const [
      { data: sData, error: sErr },
      { data: pData, error: pErr },
      { data: bData },
    ] = await Promise.all([
      stokQuery,
      supabase
        .from("produk")
        .select("*")
        .eq("is_active", true)
        .order("nama_produk", { ascending: true }),
      supabase
        .from("pemesanan_item")
        .select(
          "jumlah_unit, produk_id, pemesanan!inner(cabang_id, status, tanggal_mulai, tanggal_selesai)"
        )
        .in("pemesanan.status", ["sudah_dp", "berlangsung"]),
    ]);

    if (sErr) toast.error("Gagal memuat stok cabang: " + sErr.message);
    if (pErr) toast.error("Gagal memuat daftar produk: " + pErr.message);

    setStokList((sData ?? []) as StokRow[]);
    setProdukList((pData ?? []) as Produk[]);
    setActiveItems((bData ?? []) as unknown as StockBookingUsageItem[]);
    setLoading(false);
  }, [selectedBranchId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const checkDateObj = useMemo(() => {
    const parsed = parseISO(checkDateStr);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [checkDateStr]);

  const checkDateLabel = useMemo(
    () => format(checkDateObj, "dd MMM yyyy", { locale: idLocale }),
    [checkDateObj]
  );

  const enrichedRows = useMemo(() => {
    const q = search.trim().toLowerCase();

    return stokList
      .map((row) => {
        const layakSewa = Math.max(
          0,
          Number(row.total_stok || 0) - Number(row.stok_rusak_maintenance || 0)
        );
        const usage = computeProductUsageOnDate(
          row.produk_id,
          layakSewa,
          checkDateObj,
          activeItems,
          row.cabang_id
        );

        return {
          ...row,
          layakSewa,
          terpakai: usage.terpakai,
          bookingCount: usage.bookingCount,
          tersedia: usage.sisaTersedia,
          tone: getAvailabilityTone(layakSewa, usage.sisaTersedia),
        };
      })
      .filter((row) => {
        if (!q) return true;
        const nama = row.produk?.nama_produk?.toLowerCase() ?? "";
        const kode = row.produk?.kode_produk?.toLowerCase() ?? "";
        const cab = row.cabang?.nama_cabang?.toLowerCase() ?? "";
        return nama.includes(q) || kode.includes(q) || cab.includes(q);
      });
  }, [stokList, activeItems, search, checkDateObj]);

  function openCreate() {
    const defaultCabang =
      selectedBranchId !== "all" ? selectedBranchId : branches[0]?.id ?? "";
    form.reset({
      cabang_id: defaultCabang,
      produk_id: produkList[0]?.id ?? "",
      total_stok: 0,
      stok_rusak_maintenance: 0,
    });
    setDialogOpen(true);
  }

  function openEdit(row: StokRow) {
    form.reset({
      cabang_id: row.cabang_id,
      produk_id: row.produk_id,
      total_stok: row.total_stok,
      stok_rusak_maintenance: row.stok_rusak_maintenance,
    });
    setDialogOpen(true);
  }

  async function onSubmit(values: StokFormValues) {
    setSubmitting(true);
    const supabase = createClient();

    const { error } = await supabase.from("stok_cabang").upsert(
      {
        cabang_id: values.cabang_id,
        produk_id: values.produk_id,
        total_stok: values.total_stok,
        stok_rusak_maintenance: values.stok_rusak_maintenance,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "cabang_id,produk_id" }
    );

    setSubmitting(false);

    if (error) {
      toast.error("Gagal menyimpan stok cabang: " + error.message);
      return;
    }

    toast.success("Stok cabang berhasil diperbarui.");
    setDialogOpen(false);
    await fetchData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Stok Per Cabang
          </h1>
          <p className="text-sm text-muted-foreground">
            Kelola stok fisik dan cek ketersediaan unit secara akurat berdasarkan
            tanggal tertentu.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/kalender?tab=stok">
            <Button variant="outline" size="sm">
              <CalendarDays className="mr-1.5 h-4 w-4" />
              Buka Kalender Stok
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </Link>
          {canManage && (
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-1.5 h-4 w-4" />
              Sesuaikan Stok
            </Button>
          )}
        </div>
      </div>

      {/* Bar Cek Ketersediaan Tanggal */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              Cek Ketersediaan Tanggal:
            </span>
            <Input
              type="date"
              value={checkDateStr}
              onChange={(e) =>
                e.target.value && setCheckDateStr(e.target.value)
              }
              className="h-8 w-40 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => setCheckDateStr(format(new Date(), "yyyy-MM-dd"))}
            >
              Hari Ini
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() =>
                setCheckDateStr(format(addDays(new Date(), 1), "yyyy-MM-dd"))
              }
            >
              Besok
            </Button>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari produk atau cabang..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>
        </CardContent>
      </Card>

      <Alert>
        <Info className="h-4 w-4" />
        <AlertTitle>Catatan Aturan Bisnis 16</AlertTitle>
        <AlertDescription>
          Menambah atau mengurangi jumlah unit stok pada cabang{" "}
          <strong>tidak mengubah persentase kepemilikan aset</strong> masing-masing
          pemilik pada produk terkait.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Boxes className="h-4 w-4" />
            Ketersediaan Stok — {checkDateLabel} ({enrichedRows.length})
          </CardTitle>
          <CardDescription>
            Hanya menghitung unit dari pemesanan aktif (Sudah DP / Berlangsung)
            yang beririsan dengan tanggal <strong>{checkDateLabel}</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Mobile Card View */}
          <div className="space-y-3 md:hidden">
            {loading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Memuat data stok...
              </div>
            ) : enrichedRows.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                Belum ada data stok untuk filter ini.
              </div>
            ) : (
              enrichedRows.map((row) => (
                <div
                  key={`m-${row.id}`}
                  className="rounded-xl border bg-card p-3.5 space-y-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold">
                        {row.produk?.nama_produk ?? "-"}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {row.cabang?.nama_cabang ?? "-"} •{" "}
                        <span className="font-mono">
                          {row.produk?.kode_produk}
                        </span>
                      </div>
                    </div>
                    <Badge
                      variant={
                        row.tersedia === 0 && row.layakSewa > 0
                          ? "destructive"
                          : "outline"
                      }
                      className={
                        row.tersedia > 0 && row.tone === "ok"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : row.tersedia > 0 && row.tone === "low"
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : ""
                      }
                    >
                      Sisa {row.tersedia} unit
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl bg-muted/40 p-2.5 text-center">
                    <div>
                      <div className="text-[10px] text-muted-foreground">
                        Fisik
                      </div>
                      <div className="font-semibold tabular-nums">
                        {row.total_stok}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted-foreground">
                        Rusak
                      </div>
                      <div className="font-semibold text-destructive tabular-nums">
                        {row.stok_rusak_maintenance}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted-foreground">
                        Layak
                      </div>
                      <div className="font-semibold tabular-nums">
                        {row.layakSewa}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted-foreground">
                        Terpakai
                      </div>
                      <div className="font-semibold text-amber-700 tabular-nums">
                        {row.terpakai}
                      </div>
                    </div>
                  </div>

                  {canManage && (
                    <div className="border-t pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => openEdit(row)}
                      >
                        <Pencil className="mr-1 h-3 w-3" />
                        Sesuaikan Stok Fisik
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cabang</TableHead>
                  <TableHead>Produk</TableHead>
                  <TableHead className="text-right">Total Fisik</TableHead>
                  <TableHead className="text-right">
                    Rusak / Maintenance
                  </TableHead>
                  <TableHead className="text-right">Layak Sewa</TableHead>
                  <TableHead className="text-right">
                    Terpakai ({checkDateLabel})
                  </TableHead>
                  <TableHead className="text-right">Sisa Tersedia</TableHead>
                  {canManage && (
                    <TableHead className="text-right">Aksi</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 8 : 7}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Memuat data stok...
                    </TableCell>
                  </TableRow>
                ) : enrichedRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 8 : 7}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Belum ada data stok untuk filter ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  enrichedRows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">
                        {row.cabang?.nama_cabang ?? "-"}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium">
                            {row.produk?.nama_produk ?? "-"}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {row.produk?.kode_produk}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {row.total_stok}
                      </TableCell>
                      <TableCell className="text-right text-destructive tabular-nums">
                        {row.stok_rusak_maintenance}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {row.layakSewa}
                      </TableCell>
                      <TableCell className="text-right text-amber-700 tabular-nums">
                        <div className="font-medium">{row.terpakai} unit</div>
                        {row.bookingCount > 0 && (
                          <div className="text-[11px] text-muted-foreground">
                            {row.bookingCount} acara
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge
                          variant={
                            row.tersedia === 0 && row.layakSewa > 0
                              ? "destructive"
                              : "default"
                          }
                          className={
                            row.tersedia > 0 && row.tone === "ok"
                              ? "bg-emerald-600 text-white"
                              : row.tersedia > 0 && row.tone === "low"
                                ? "bg-amber-600 text-white"
                                : ""
                          }
                        >
                          {row.tersedia} unit
                        </Badge>
                      </TableCell>
                      {canManage && (
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEdit(row)}
                          >
                            <Pencil className="mr-1.5 h-3.5 w-3.5" />
                            Sesuaikan
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent preventOutsideClose className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Penyesuaian Stok Cabang</DialogTitle>
            <DialogDescription>
              Atur total stok fisik dan jumlah unit rusak/maintenance per cabang.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Cabang</Label>
              <Select
                value={form.watch("cabang_id")}
                items={branches.map((b) => ({
                  value: b.id,
                  label: b.nama_cabang,
                }))}
                onValueChange={(val) => {
                  if (val) form.setValue("cabang_id", val);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih cabang" />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.nama_cabang}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.cabang_id && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.cabang_id.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Produk</Label>
              <Select
                value={form.watch("produk_id")}
                items={produkList.map((p) => ({
                  value: p.id,
                  label: `${p.kode_produk} — ${p.nama_produk}`,
                }))}
                onValueChange={(val) => {
                  if (val) form.setValue("produk_id", val);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih produk" />
                </SelectTrigger>
                <SelectContent>
                  {produkList.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.kode_produk} &mdash; {p.nama_produk}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.produk_id && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.produk_id.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="total_stok">Total Stok Fisik</Label>
                <Input
                  id="total_stok"
                  type="number"
                  min={0}
                  {...form.register("total_stok")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="stok_rusak_maintenance">
                  Rusak / Maintenance
                </Label>
                <Input
                  id="stok_rusak_maintenance"
                  type="number"
                  min={0}
                  {...form.register("stok_rusak_maintenance")}
                />
                {form.formState.errors.stok_rusak_maintenance && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.stok_rusak_maintenance.message}
                  </p>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan Stok
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
