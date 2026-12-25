"use client";

import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Package, Pencil, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
import { formatRupiah } from "@/lib/formatters";
import { calcDefaultDiscountPercent } from "@/lib/rental-utils";
import { logActivity } from "@/lib/audit-log";
import type { Produk } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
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

const KATEGORI_PRODUK = [
  "HT",
  "Sound System",
  "Lighting",
  "Multimedia",
  "Aksesoris",
  "Lainnya",
];

const produkSchema = z.object({
  kode_produk: z
    .string()
    .trim()
    .min(2, "Kode produk minimal 2 karakter")
    .max(30, "Kode produk maksimal 30 karakter"),
  nama_produk: z.string().trim().min(2, "Nama produk wajib diisi"),
  kategori: z.string().trim().min(1, "Kategori wajib dipilih"),
  harga_asli_per_hari: z.coerce
    .number()
    .min(0, "Harga asli tidak boleh negatif"),
  harga_normal_per_hari: z.coerce
    .number()
    .min(0, "Harga tidak boleh negatif"),
  harga_khusus_per_hari: z.coerce
    .number()
    .min(0, "Harga khusus tidak boleh negatif"),
  harga_unsoed_normal_per_hari: z.coerce
    .number()
    .min(0, "Harga Unsoed tidak boleh negatif"),
  harga_unsoed_khusus_per_hari: z.coerce
    .number()
    .min(0, "Harga khusus Unsoed tidak boleh negatif"),
  nilai_aset_per_unit: z.coerce
    .number()
    .min(0, "Nilai aset tidak boleh negatif"),
  deskripsi: z.string().trim().optional(),
  is_active: z.boolean(),
});

type ProdukFormValues = z.infer<typeof produkSchema>;

export default function ProdukPage() {
  const { userProfile } = useBranch();
  const isOwner = userProfile?.role === USER_ROLES.OWNER;

  const [items, setItems] = useState<Produk[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Produk | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [useUmumMultiDay, setUseUmumMultiDay] = useState(false);
  const [useUnsoedPrice, setUseUnsoedPrice] = useState(false);
  const [useUnsoedMultiDay, setUseUnsoedMultiDay] = useState(false);

  const form = useForm<ProdukFormValues>({
    resolver: zodResolver(produkSchema),
    defaultValues: {
      kode_produk: "",
      nama_produk: "",
      kategori: "HT",
      harga_asli_per_hari: 0,
      harga_normal_per_hari: 0,
      harga_khusus_per_hari: 0,
      harga_unsoed_normal_per_hari: 0,
      harga_unsoed_khusus_per_hari: 0,
      nilai_aset_per_unit: 0,
      deskripsi: "",
      is_active: true,
    },
  });

  const fetchProduk = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("produk")
      .select("*")
      .order("nama_produk", { ascending: true });

    if (error) {
      toast.error("Gagal memuat katalog produk: " + error.message);
    } else {
      setItems((data ?? []) as Produk[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchProduk();
  }, [fetchProduk]);

  function openCreate() {
    setEditing(null);
    setUseUmumMultiDay(false);
    setUseUnsoedPrice(false);
    setUseUnsoedMultiDay(false);
    form.reset({
      kode_produk: "",
      nama_produk: "",
      kategori: "HT",
      harga_asli_per_hari: 0,
      harga_normal_per_hari: 0,
      harga_khusus_per_hari: 0,
      harga_unsoed_normal_per_hari: 0,
      harga_unsoed_khusus_per_hari: 0,
      nilai_aset_per_unit: 0,
      deskripsi: "",
      is_active: true,
    });
    setDialogOpen(true);
  }

  function openEdit(item: Produk) {
    setEditing(item);
    const asli = Number(item.harga_asli_per_hari || 0);
    const norm = Number(item.harga_normal_per_hari || 0);
    const khus = Number(item.harga_khusus_per_hari || 0);
    const uNorm = Number(item.harga_unsoed_normal_per_hari || 0);
    const uKhus = Number(item.harga_unsoed_khusus_per_hari || 0);
    const hasUnsoed = uNorm > 0 || uKhus > 0;
    const hasUmumMulti = khus > 0 && khus !== norm;
    const hasUnsoedMulti = hasUnsoed && uKhus > 0 && uKhus !== uNorm;

    setUseUmumMultiDay(hasUmumMulti);
    setUseUnsoedPrice(hasUnsoed);
    setUseUnsoedMultiDay(hasUnsoedMulti);
    form.reset({
      kode_produk: item.kode_produk,
      nama_produk: item.nama_produk,
      kategori: item.kategori ?? "HT",
      harga_asli_per_hari: asli,
      harga_normal_per_hari: norm,
      harga_khusus_per_hari: khus > 0 ? khus : norm,
      harga_unsoed_normal_per_hari: uNorm,
      harga_unsoed_khusus_per_hari: uKhus > 0 ? uKhus : uNorm,
      nilai_aset_per_unit: Number(item.nilai_aset_per_unit || 0),
      deskripsi: item.deskripsi ?? "",
      is_active: item.is_active,
    });
    setDialogOpen(true);
  }

  async function onSubmit(values: ProdukFormValues) {
    setSubmitting(true);
    const supabase = createClient();
    const hargaAsliRaw = Number(values.harga_asli_per_hari || 0);
    const hargaNormal = Number(values.harga_normal_per_hari || 0);
    const hargaKhusus = useUmumMultiDay
      ? Number(values.harga_khusus_per_hari || 0)
      : hargaNormal;
    const unsoedNormal = useUnsoedPrice
      ? Number(values.harga_unsoed_normal_per_hari || 0)
      : 0;
    const unsoedKhusus = useUnsoedPrice
      ? useUnsoedMultiDay
        ? Number(values.harga_unsoed_khusus_per_hari || 0)
        : unsoedNormal
      : 0;

    const payload = {
      kode_produk: values.kode_produk.toUpperCase(),
      nama_produk: values.nama_produk,
      kategori: values.kategori,
      harga_asli_per_hari: hargaAsliRaw > 0 ? hargaAsliRaw : null,
      harga_normal_per_hari: hargaNormal,
      harga_khusus_per_hari: hargaKhusus,
      harga_unsoed_normal_per_hari: unsoedNormal,
      harga_unsoed_khusus_per_hari: unsoedKhusus,
      nilai_aset_per_unit: values.nilai_aset_per_unit,
      deskripsi: values.deskripsi || null,
      is_active: values.is_active,
    };

    const { error } = editing
      ? await supabase.from("produk").update(payload).eq("id", editing.id)
      : await supabase.from("produk").insert(payload);

    setSubmitting(false);

    if (error) {
      toast.error("Gagal menyimpan produk: " + error.message);
      return;
    }

    await logActivity(supabase, {
      userProfile,
      cabangId: null,
      module: "master",
      action: editing ? "edit" : "create",
      entityId: editing?.id ?? null,
      entityLabel: `${payload.kode_produk} — ${payload.nama_produk}`,
      summary: editing
        ? `Memperbarui produk & tarif ${payload.nama_produk}`
        : `Menambahkan produk baru ${payload.nama_produk}`,
      beforeData: editing
        ? {
            nama_produk: editing.nama_produk,
            harga_asli_per_hari: editing.harga_asli_per_hari ?? 0,
            harga_normal_per_hari: editing.harga_normal_per_hari,
            harga_khusus_per_hari: editing.harga_khusus_per_hari,
            harga_unsoed_normal_per_hari: editing.harga_unsoed_normal_per_hari,
            harga_unsoed_khusus_per_hari: editing.harga_unsoed_khusus_per_hari,
            nilai_aset_per_unit: editing.nilai_aset_per_unit,
            is_active: editing.is_active,
          }
        : null,
      afterData: {
        nama_produk: payload.nama_produk,
        harga_asli_per_hari: payload.harga_asli_per_hari ?? 0,
        harga_normal_per_hari: payload.harga_normal_per_hari,
        harga_khusus_per_hari: payload.harga_khusus_per_hari,
        harga_unsoed_normal_per_hari: payload.harga_unsoed_normal_per_hari,
        harga_unsoed_khusus_per_hari: payload.harga_unsoed_khusus_per_hari,
        nilai_aset_per_unit: payload.nilai_aset_per_unit,
        is_active: payload.is_active,
      },
    });

    toast.success(
      editing
        ? "Produk berhasil diperbarui."
        : "Produk baru berhasil ditambahkan."
    );
    setDialogOpen(false);
    await fetchProduk();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Katalog Produk</h1>
          <p className="text-sm text-muted-foreground">
            Kelola produk sewa, tarif umum (1 hari / &ge; 2 hari), dan tarif
            khusus Mahasiswa Unsoed.
          </p>
        </div>
        {isOwner && (
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Tambah Produk
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Package className="h-4 w-4" />
            Daftar Produk ({items.length})
          </CardTitle>
          <CardDescription>
            Harga khusus (&ge; 2 hari) dan tarif Mahasiswa Unsoed diterapkan
            otomatis saat membuat pemesanan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Mobile Card View */}
          <div className="space-y-3 md:hidden">
            {loading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Memuat katalog produk...
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                Belum ada produk terdaftar.
              </div>
            ) : (
              items.map((p) => {
                const umumPct = calcDefaultDiscountPercent(
                  p.harga_asli_per_hari,
                  p.harga_normal_per_hari
                );
                const unsoedPct = calcDefaultDiscountPercent(
                  p.harga_asli_per_hari,
                  p.harga_unsoed_normal_per_hari
                );
                return (
                  <div
                    key={`m-${p.id}`}
                    className="rounded-xl border bg-card p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">
                          {p.nama_produk}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-muted-foreground">
                          <span className="font-mono text-[11px]">
                            {p.kode_produk}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {p.kategori || "-"}
                          </Badge>
                        </div>
                      </div>
                      <Badge
                        variant={p.is_active ? "default" : "secondary"}
                        className="shrink-0 text-[10px]"
                      >
                        {p.is_active ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </div>

                    {Number(p.harga_asli_per_hari || 0) > 0 && (
                      <div className="text-[11px] text-muted-foreground">
                        Harga Asli:{" "}
                        <span className="line-through">
                          {formatRupiah(Number(p.harga_asli_per_hari))}/hr
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-2">
                      <div>
                        <div className="text-[10px] text-muted-foreground">
                          Tarif Umum
                        </div>
                        <div className="font-semibold tabular-nums">
                          {formatRupiah(p.harga_normal_per_hari)}
                          {umumPct > 0 && (
                            <span className="ml-1 text-[10px] text-emerald-700">
                              −{umumPct}%
                            </span>
                          )}
                        </div>
                        {Number(p.harga_khusus_per_hari) > 0 &&
                          Number(p.harga_khusus_per_hari) !==
                            Number(p.harga_normal_per_hari) && (
                            <div className="text-[10px] text-emerald-600 tabular-nums">
                              ≥2 hr: {formatRupiah(p.harga_khusus_per_hari)}
                            </div>
                          )}
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-muted-foreground">
                          Tarif Unsoed
                        </div>
                        {Number(p.harga_unsoed_normal_per_hari) > 0 ? (
                          <>
                            <div className="font-semibold text-blue-600 tabular-nums">
                              {formatRupiah(p.harga_unsoed_normal_per_hari)}
                              {unsoedPct > 0 && (
                                <span className="ml-1 text-[10px] text-emerald-700">
                                  −{unsoedPct}%
                                </span>
                              )}
                            </div>
                            {Number(p.harga_unsoed_khusus_per_hari) > 0 &&
                              Number(p.harga_unsoed_khusus_per_hari) !==
                                Number(p.harga_unsoed_normal_per_hari) && (
                                <div className="text-[10px] text-blue-500 tabular-nums">
                                  ≥2 hr:{" "}
                                  {formatRupiah(p.harga_unsoed_khusus_per_hari)}
                                </div>
                              )}
                          </>
                        ) : (
                          <div className="text-[11px] text-muted-foreground">
                            Ikut Umum
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t pt-2">
                      <span className="text-[11px] text-muted-foreground">
                        Nilai Aset: {formatRupiah(p.nilai_aset_per_unit)}/unit
                      </span>
                      {isOwner && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          onClick={() => openEdit(p)}
                        >
                          <Pencil className="mr-1 h-3 w-3" />
                          Edit
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode</TableHead>
                  <TableHead>Nama Produk</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead className="text-right">
                    Tarif Umum (1 Hr / &ge; 2 Hr)
                  </TableHead>
                  <TableHead className="text-right">
                    Tarif Unsoed (1 Hr / &ge; 2 Hr)
                  </TableHead>
                  <TableHead className="text-right">Nilai Aset / Unit</TableHead>
                  <TableHead>Status</TableHead>
                  {isOwner && <TableHead className="text-right">Aksi</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={isOwner ? 8 : 7}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Memuat katalog produk...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={isOwner ? 8 : 7}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Belum ada produk terdaftar.
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono font-medium">
                        {p.kode_produk}
                      </TableCell>
                      <TableCell className="font-medium">
                        <div>{p.nama_produk}</div>
                        {Number(p.harga_asli_per_hari || 0) > 0 && (
                          <div className="text-[11px] font-normal text-muted-foreground">
                            Harga Asli:{" "}
                            <span className="line-through">
                              {formatRupiah(Number(p.harga_asli_per_hari))}
                            </span>
                            /hr
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{p.kategori || "-"}</Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        <div className="font-medium">
                          {formatRupiah(p.harga_normal_per_hari)}
                          {calcDefaultDiscountPercent(
                            p.harga_asli_per_hari,
                            p.harga_normal_per_hari
                          ) > 0 && (
                            <span className="ml-1 rounded bg-emerald-50 px-1 py-0.5 text-[10px] font-semibold text-emerald-700">
                              −
                              {calcDefaultDiscountPercent(
                                p.harga_asli_per_hari,
                                p.harga_normal_per_hari
                              )}
                              %
                            </span>
                          )}
                        </div>
                        {Number(p.harga_khusus_per_hari) > 0 &&
                        Number(p.harga_khusus_per_hari) !==
                          Number(p.harga_normal_per_hari) ? (
                          <div className="text-emerald-600 dark:text-emerald-400">
                            &ge;2 hr: {formatRupiah(p.harga_khusus_per_hari)}
                            {calcDefaultDiscountPercent(
                              p.harga_asli_per_hari,
                              p.harga_khusus_per_hari
                            ) > 0 && (
                              <span className="ml-1 text-[10px] font-semibold">
                                (−
                                {calcDefaultDiscountPercent(
                                  p.harga_asli_per_hari,
                                  p.harga_khusus_per_hari
                                )}
                                %)
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="text-muted-foreground">
                            Harga tetap / hari
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        {Number(p.harga_unsoed_normal_per_hari) > 0 ||
                        Number(p.harga_unsoed_khusus_per_hari) > 0 ? (
                          <>
                            <div className="font-medium text-blue-600 dark:text-blue-400">
                              {formatRupiah(p.harga_unsoed_normal_per_hari)}
                              {calcDefaultDiscountPercent(
                                p.harga_asli_per_hari,
                                p.harga_unsoed_normal_per_hari
                              ) > 0 && (
                                <span className="ml-1 rounded bg-emerald-50 px-1 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  −
                                  {calcDefaultDiscountPercent(
                                    p.harga_asli_per_hari,
                                    p.harga_unsoed_normal_per_hari
                                  )}
                                  %
                                </span>
                              )}
                            </div>
                            {Number(p.harga_unsoed_khusus_per_hari) > 0 &&
                            Number(p.harga_unsoed_khusus_per_hari) !==
                              Number(p.harga_unsoed_normal_per_hari) ? (
                              <div className="text-blue-500">
                                &ge;2 hr:{" "}
                                {formatRupiah(p.harga_unsoed_khusus_per_hari)}
                                {calcDefaultDiscountPercent(
                                  p.harga_asli_per_hari,
                                  p.harga_unsoed_khusus_per_hari
                                ) > 0 && (
                                  <span className="ml-1 text-[10px] font-semibold text-emerald-700">
                                    (−
                                    {calcDefaultDiscountPercent(
                                      p.harga_asli_per_hari,
                                      p.harga_unsoed_khusus_per_hari
                                    )}
                                    %)
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="text-muted-foreground">
                                Harga tetap / hari
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-muted-foreground">
                            Ikut Tarif Umum
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">
                        {formatRupiah(p.nilai_aset_per_unit)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={p.is_active ? "default" : "secondary"}>
                          {p.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </TableCell>
                      {isOwner && (
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEdit(p)}
                          >
                            <Pencil className="mr-1.5 h-3.5 w-3.5" />
                            Edit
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
        <DialogContent
          preventOutsideClose
          className="max-h-[90vh] overflow-y-auto p-5 sm:max-w-lg sm:p-6"
        >
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Produk" : "Tambah Produk Baru"}
            </DialogTitle>
            <DialogDescription>
              Atur tarif sewa produk. Perubahan harga tidak memengaruhi
              transaksi yang sudah terjadi.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="kode_produk">Kode Produk</Label>
                <Input
                  id="kode_produk"
                  placeholder="HT-WLN"
                  {...form.register("kode_produk")}
                />
                {form.formState.errors.kode_produk && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.kode_produk.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Kategori</Label>
                <Select
                  value={form.watch("kategori")}
                  items={KATEGORI_PRODUK.map((kat) => ({
                    value: kat,
                    label: kat,
                  }))}
                  onValueChange={(val) => {
                    if (val) form.setValue("kategori", val);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KATEGORI_PRODUK.map((kat) => (
                      <SelectItem key={kat} value={kat}>
                        {kat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="nama_produk">Nama Produk</Label>
              <Input
                id="nama_produk"
                placeholder="Contoh: Handy Talky WLN KD-C1"
                {...form.register("nama_produk")}
              />
              {form.formState.errors.nama_produk && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.nama_produk.message}
                </p>
              )}
            </div>

            {/* Seksi 0: Harga Asli / Pasaran (Opsional — untuk Harga Coret & Double Diskon) */}
            <div className="space-y-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3.5">
              <div>
                <Label
                  htmlFor="harga_asli_per_hari"
                  className="text-xs font-semibold text-emerald-800 dark:text-emerald-300"
                >
                  Harga Asli / Pasaran per Hari (Opsional)
                </Label>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Isi jika ingin menampilkan harga coret &amp; persentase diskon
                  promo otomatis di Nota. Kosongkan atau isi 0 jika tanpa harga
                  coret.
                </p>
              </div>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  Rp
                </span>
                <Input
                  id="harga_asli_per_hari"
                  type="number"
                  min={0}
                  className="pl-9 bg-background"
                  placeholder="0 (tanpa harga coret)"
                  onFocus={(e) => e.currentTarget.select()}
                  {...form.register("harga_asli_per_hari")}
                />
              </div>
              {Number(form.watch("harga_asli_per_hari") || 0) > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                  {[
                    {
                      label: "Umum 1 hr",
                      price: Number(form.watch("harga_normal_per_hari") || 0),
                    },
                    ...(useUmumMultiDay
                      ? [
                          {
                            label: "Umum ≥2 hr",
                            price: Number(
                              form.watch("harga_khusus_per_hari") || 0
                            ),
                          },
                        ]
                      : []),
                    ...(useUnsoedPrice
                      ? [
                          {
                            label: "Unsoed 1 hr",
                            price: Number(
                              form.watch("harga_unsoed_normal_per_hari") || 0
                            ),
                          },
                          ...(useUnsoedMultiDay
                            ? [
                                {
                                  label: "Unsoed ≥2 hr",
                                  price: Number(
                                    form.watch("harga_unsoed_khusus_per_hari") ||
                                      0
                                  ),
                                },
                              ]
                            : []),
                        ]
                      : []),
                  ].map((entry) => {
                    const asliVal = Number(
                      form.watch("harga_asli_per_hari") || 0
                    );
                    const pct = calcDefaultDiscountPercent(
                      asliVal,
                      entry.price
                    );
                    if (pct <= 0) return null;
                    return (
                      <Badge
                        key={entry.label}
                        variant="secondary"
                        className="bg-emerald-100 text-emerald-800 text-[10px]"
                      >
                        {entry.label}: Diskon {pct}% (Hemat{" "}
                        {formatRupiah(asliVal - entry.price)}/hr)
                      </Badge>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Seksi 1: Tarif Umum */}
            <div className="space-y-3 rounded-lg border bg-card p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold">Tarif Umum</p>
                  <p className="text-[11px] text-muted-foreground">
                    {useUmumMultiDay
                      ? "Berbeda antara sewa 1 hari dan ≥ 2 hari"
                      : "Satu harga tetap per hari untuk semua durasi"}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={useUmumMultiDay}
                  onClick={() => {
                    const next = !useUmumMultiDay;
                    setUseUmumMultiDay(next);
                    if (
                      next &&
                      Number(form.getValues("harga_khusus_per_hari") || 0) === 0
                    ) {
                      form.setValue(
                        "harga_khusus_per_hari",
                        Number(form.getValues("harga_normal_per_hari") || 0)
                      );
                    }
                  }}
                  className="inline-flex shrink-0 items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <span>Tarif &ge; 2 hari</span>
                  <span
                    className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                      useUmumMultiDay ? "bg-primary" : "bg-muted-foreground/30"
                    }`}
                  >
                    <span
                      className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                        useUmumMultiDay ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </span>
                </button>
              </div>

              <div
                className={
                  useUmumMultiDay ? "grid grid-cols-2 gap-3" : "space-y-1.5"
                }
              >
                <div className="space-y-1.5">
                  <Label htmlFor="harga_normal_per_hari" className="text-xs">
                    {useUmumMultiDay
                      ? "Harga Normal (1 Hari)"
                      : "Harga Sewa / Hari"}
                  </Label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                      Rp
                    </span>
                    <Input
                      id="harga_normal_per_hari"
                      type="number"
                      min={0}
                      className="pl-9"
                      onFocus={(e) => e.currentTarget.select()}
                      {...form.register("harga_normal_per_hari")}
                    />
                  </div>
                </div>

                {useUmumMultiDay && (
                  <div className="space-y-1.5">
                    <Label htmlFor="harga_khusus_per_hari" className="text-xs">
                      Harga Khusus (&ge; 2 Hari)
                    </Label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        Rp
                      </span>
                      <Input
                        id="harga_khusus_per_hari"
                        type="number"
                        min={0}
                        className="pl-9"
                        onFocus={(e) => e.currentTarget.select()}
                        {...form.register("harga_khusus_per_hari")}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Seksi 2: Tarif Khusus Mahasiswa Unsoed */}
            <div className="space-y-3 rounded-lg border border-blue-500/30 bg-blue-500/5 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                    Tarif Khusus Mahasiswa Unsoed
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {useUnsoedPrice
                      ? useUnsoedMultiDay
                        ? "Berbeda antara sewa 1 hari dan ≥ 2 hari"
                        : "Satu harga khusus Unsoed per hari"
                      : "Nonaktif — otomatis mengikuti Tarif Umum"}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={useUnsoedPrice}
                  onClick={() => {
                    const next = !useUnsoedPrice;
                    setUseUnsoedPrice(next);
                    if (
                      next &&
                      Number(
                        form.getValues("harga_unsoed_normal_per_hari") || 0
                      ) === 0
                    ) {
                      const base = Number(
                        form.getValues("harga_normal_per_hari") || 0
                      );
                      form.setValue("harga_unsoed_normal_per_hari", base);
                      form.setValue("harga_unsoed_khusus_per_hari", base);
                    }
                  }}
                  className="inline-flex shrink-0 items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <span>{useUnsoedPrice ? "Aktif" : "Nonaktif"}</span>
                  <span
                    className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                      useUnsoedPrice ? "bg-blue-600" : "bg-muted-foreground/30"
                    }`}
                  >
                    <span
                      className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                        useUnsoedPrice ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </span>
                </button>
              </div>

              {useUnsoedPrice && (
                <div className="space-y-3 border-t border-blue-500/20 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-blue-700/80 dark:text-blue-300">
                      Beda harga untuk sewa &ge; 2 hari?
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={useUnsoedMultiDay}
                      onClick={() => {
                        const next = !useUnsoedMultiDay;
                        setUseUnsoedMultiDay(next);
                        if (
                          next &&
                          Number(
                            form.getValues("harga_unsoed_khusus_per_hari") || 0
                          ) === 0
                        ) {
                          form.setValue(
                            "harga_unsoed_khusus_per_hari",
                            Number(
                              form.getValues("harga_unsoed_normal_per_hari") ||
                                0
                            )
                          );
                        }
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      <span>{useUnsoedMultiDay ? "Ya" : "Tidak (Tetap)"}</span>
                      <span
                        className={`inline-flex h-4 w-8 items-center rounded-full p-0.5 transition-colors ${
                          useUnsoedMultiDay
                            ? "bg-blue-600"
                            : "bg-muted-foreground/30"
                        }`}
                      >
                        <span
                          className={`h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
                            useUnsoedMultiDay
                              ? "translate-x-4"
                              : "translate-x-0"
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  <div
                    className={
                      useUnsoedMultiDay
                        ? "grid grid-cols-2 gap-3"
                        : "space-y-1.5"
                    }
                  >
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="harga_unsoed_normal_per_hari"
                        className="text-xs"
                      >
                        {useUnsoedMultiDay
                          ? "Unsoed (1 Hari)"
                          : "Harga Unsoed / Hari"}
                      </Label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                          Rp
                        </span>
                        <Input
                          id="harga_unsoed_normal_per_hari"
                          type="number"
                          min={0}
                          className="pl-9 bg-background"
                          onFocus={(e) => e.currentTarget.select()}
                          {...form.register("harga_unsoed_normal_per_hari")}
                        />
                      </div>
                    </div>

                    {useUnsoedMultiDay && (
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="harga_unsoed_khusus_per_hari"
                          className="text-xs"
                        >
                          Unsoed (&ge; 2 Hari)
                        </Label>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                            Rp
                          </span>
                          <Input
                            id="harga_unsoed_khusus_per_hari"
                            type="number"
                            min={0}
                            className="pl-9 bg-background"
                            onFocus={(e) => e.currentTarget.select()}
                            {...form.register("harga_unsoed_khusus_per_hari")}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="nilai_aset_per_unit">
                  Nilai Aset per Unit (Rp)
                </Label>
                <Input
                  id="nilai_aset_per_unit"
                  type="number"
                  min={0}
                  {...form.register("nilai_aset_per_unit")}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select
                  value={form.watch("is_active") ? "aktif" : "nonaktif"}
                  items={[
                    { value: "aktif", label: "Aktif" },
                    { value: "nonaktif", label: "Nonaktif" },
                  ]}
                  onValueChange={(val) =>
                    form.setValue("is_active", val === "aktif")
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="aktif">Aktif</SelectItem>
                    <SelectItem value="nonaktif">Nonaktif</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="deskripsi">Deskripsi (Opsional)</Label>
              <Textarea
                id="deskripsi"
                rows={2}
                placeholder="Spesifikasi atau kelengkapan unit"
                {...form.register("deskripsi")}
              />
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
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
