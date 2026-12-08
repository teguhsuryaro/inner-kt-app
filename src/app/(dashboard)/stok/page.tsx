"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Boxes, Info, Loader2, Pencil, Plus, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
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

interface ActiveBookingItem {
  jumlah_unit: number;
  produk_id: string;
  pemesanan: {
    cabang_id: string;
    status: string;
    tanggal_selesai: string;
  } | null;
}

export default function StokPage() {
  const { selectedBranchId, branches, userProfile } = useBranch();
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;

  const [stokList, setStokList] = useState<StokRow[]>([]);
  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [activeItems, setActiveItems] = useState<ActiveBookingItem[]>([]);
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
          "jumlah_unit, produk_id, pemesanan!inner(cabang_id, status, tanggal_selesai)"
        )
        .in("pemesanan.status", ["sudah_dp", "berlangsung"]),
    ]);

    if (sErr) toast.error("Gagal memuat stok cabang: " + sErr.message);
    if (pErr) toast.error("Gagal memuat daftar produk: " + pErr.message);

    setStokList((sData ?? []) as StokRow[]);
    setProdukList((pData ?? []) as Produk[]);
    setActiveItems((bData ?? []) as unknown as ActiveBookingItem[]);
    setLoading(false);
  }, [selectedBranchId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const enrichedRows = useMemo(() => {
    const nowIso = new Date().toISOString();
    const q = search.trim().toLowerCase();

    return stokList
      .map((row) => {
        let terkunciDp = 0;
        let sedangDisewa = 0;

        for (const item of activeItems) {
          if (
            item.produk_id === row.produk_id &&
            item.pemesanan?.cabang_id === row.cabang_id
          ) {
            if (
              item.pemesanan.status === "sudah_dp" &&
              item.pemesanan.tanggal_selesai >= nowIso
            ) {
              terkunciDp += Number(item.jumlah_unit || 0);
            } else if (item.pemesanan.status === "berlangsung") {
              sedangDisewa += Number(item.jumlah_unit || 0);
            }
          }
        }

        const tersedia = Math.max(
          0,
          Number(row.total_stok) -
            Number(row.stok_rusak_maintenance) -
            terkunciDp -
            sedangDisewa
        );

        return {
          ...row,
          terkunciDp,
          sedangDisewa,
          tersedia,
        };
      })
      .filter((row) => {
        if (!q) return true;
        const nama = row.produk?.nama_produk?.toLowerCase() ?? "";
        const kode = row.produk?.kode_produk?.toLowerCase() ?? "";
        const cab = row.cabang?.nama_cabang?.toLowerCase() ?? "";
        return nama.includes(q) || kode.includes(q) || cab.includes(q);
      });
  }, [stokList, activeItems, search]);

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
          <h1 className="text-2xl font-bold tracking-tight">
            Stok Per Cabang
          </h1>
          <p className="text-sm text-muted-foreground">
            Pantau stok fisik, unit rusak/maintenance, terkunci DP, dan siap sewa.
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Penyesuaian / Tambah Stok
          </Button>
        )}
      </div>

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
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Boxes className="h-4 w-4" />
              Status Stok Riil ({enrichedRows.length})
            </CardTitle>
            <CardDescription>
              Stok terkunci hanya berasal dari pemesanan berstatus Sudah DP atau
              Berlangsung.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Cari produk atau cabang..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cabang</TableHead>
                  <TableHead>Produk</TableHead>
                  <TableHead className="text-right">Stok Fisik</TableHead>
                  <TableHead className="text-right">
                    Rusak / Maintenance
                  </TableHead>
                  <TableHead className="text-right">Terkunci DP</TableHead>
                  <TableHead className="text-right">Sedang Disewa</TableHead>
                  <TableHead className="text-right">Siap Sewa</TableHead>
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
                      <TableCell className="text-right font-medium">
                        {row.total_stok}
                      </TableCell>
                      <TableCell className="text-right text-amber-600">
                        {row.stok_rusak_maintenance}
                      </TableCell>
                      <TableCell className="text-right text-blue-600">
                        {row.terkunciDp}
                      </TableCell>
                      <TableCell className="text-right text-purple-600">
                        {row.sedangDisewa}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge
                          variant={row.tersedia > 0 ? "default" : "destructive"}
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
        <DialogContent className="sm:max-w-md">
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
