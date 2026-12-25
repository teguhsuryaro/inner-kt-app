"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Building2, Loader2, Pencil, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
import { logActivity } from "@/lib/audit-log";
import type { Cabang } from "@/types/database";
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

const cabangSchema = z
  .object({
    kode_cabang: z
      .string()
      .trim()
      .min(2, "Kode cabang minimal 2 karakter")
      .max(20, "Kode cabang maksimal 20 karakter"),
    nama_cabang: z.string().trim().min(2, "Nama cabang wajib diisi"),
    alamat: z.string().trim().optional(),
    no_telepon: z.string().trim().optional(),
    persen_gaji: z.coerce.number().min(0, "Min 0%").max(100, "Max 100%"),
    persen_dividen: z.coerce.number().min(0, "Min 0%").max(100, "Max 100%"),
    persen_kas: z.coerce.number().min(0, "Min 0%").max(100, "Max 100%"),
    is_active: z.boolean(),
  })
  .refine(
    (v) =>
      Math.abs(v.persen_gaji + v.persen_dividen + v.persen_kas - 100) < 0.01,
    {
      message: "Total persentase Gaji + Dividen + Kas harus tepat 100%",
      path: ["persen_kas"],
    }
  );

type CabangFormValues = z.infer<typeof cabangSchema>;

export default function CabangPage() {
  const router = useRouter();
  const { userProfile } = useBranch();
  const isOwner = userProfile?.role === USER_ROLES.OWNER;

  const [items, setItems] = useState<Cabang[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Cabang | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<CabangFormValues>({
    resolver: zodResolver(cabangSchema),
    defaultValues: {
      kode_cabang: "",
      nama_cabang: "",
      alamat: "",
      no_telepon: "",
      persen_gaji: 45,
      persen_dividen: 50,
      persen_kas: 5,
      is_active: true,
    },
  });

  const fetchCabang = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("cabang")
      .select("*")
      .order("nama_cabang", { ascending: true });

    if (error) {
      toast.error("Gagal memuat data cabang: " + error.message);
    } else {
      setItems((data ?? []) as Cabang[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchCabang();
  }, [fetchCabang]);

  function openCreate() {
    setEditing(null);
    form.reset({
      kode_cabang: "",
      nama_cabang: "",
      alamat: "",
      no_telepon: "",
      persen_gaji: 45,
      persen_dividen: 50,
      persen_kas: 5,
      is_active: true,
    });
    setDialogOpen(true);
  }

  function openEdit(item: Cabang) {
    setEditing(item);
    form.reset({
      kode_cabang: item.kode_cabang,
      nama_cabang: item.nama_cabang,
      alamat: item.alamat ?? "",
      no_telepon: item.no_telepon ?? "",
      persen_gaji: Number(item.persen_gaji ?? 45),
      persen_dividen: Number(item.persen_dividen ?? 50),
      persen_kas: Number(item.persen_kas ?? 5),
      is_active: item.is_active,
    });
    setDialogOpen(true);
  }

  async function onSubmit(values: CabangFormValues) {
    setSubmitting(true);
    const supabase = createClient();
    const payload = {
      kode_cabang: values.kode_cabang.toUpperCase(),
      nama_cabang: values.nama_cabang,
      alamat: values.alamat || null,
      no_telepon: values.no_telepon || null,
      persen_gaji: values.persen_gaji,
      persen_dividen: values.persen_dividen,
      persen_kas: values.persen_kas,
      is_active: values.is_active,
    };

    const { error } = editing
      ? await supabase.from("cabang").update(payload).eq("id", editing.id)
      : await supabase.from("cabang").insert(payload);

    setSubmitting(false);

    if (error) {
      toast.error("Gagal menyimpan cabang: " + error.message);
      return;
    }

    const skemaChanged =
      editing &&
      (Number(editing.persen_gaji ?? 45) !== payload.persen_gaji ||
        Number(editing.persen_dividen ?? 50) !== payload.persen_dividen ||
        Number(editing.persen_kas ?? 5) !== payload.persen_kas);

    await logActivity(supabase, {
      userProfile,
      cabangId: editing?.id ?? null,
      module: "master",
      action: editing
        ? skemaChanged
          ? "composition_change"
          : "edit"
        : "create",
      entityId: editing?.id ?? null,
      entityLabel: `${payload.kode_cabang} — ${payload.nama_cabang}`,
      summary: editing
        ? skemaChanged
          ? `Mengubah skema bagi hasil default cabang ${payload.nama_cabang} (${payload.persen_gaji}% / ${payload.persen_dividen}% / ${payload.persen_kas}%)`
          : `Memperbarui data cabang ${payload.nama_cabang}`
        : `Menambahkan cabang baru ${payload.nama_cabang}`,
      beforeData: editing
        ? {
            nama_cabang: editing.nama_cabang,
            persen_gaji: Number(editing.persen_gaji ?? 45),
            persen_dividen: Number(editing.persen_dividen ?? 50),
            persen_kas: Number(editing.persen_kas ?? 5),
            is_active: editing.is_active,
          }
        : null,
      afterData: {
        nama_cabang: payload.nama_cabang,
        persen_gaji: payload.persen_gaji,
        persen_dividen: payload.persen_dividen,
        persen_kas: payload.persen_kas,
        is_active: payload.is_active,
      },
    });

    toast.success(
      editing ? "Cabang berhasil diperbarui." : "Cabang baru berhasil ditambahkan."
    );
    setDialogOpen(false);
    await fetchCabang();
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Manajemen Cabang</h1>
          <p className="text-sm text-muted-foreground">
            Kelola daftar cabang operasional Kanal Tiga.
          </p>
        </div>
        {isOwner && (
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Tambah Cabang
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="h-4 w-4" />
            Daftar Cabang ({items.length})
          </CardTitle>
          <CardDescription>
            Hanya Owner yang dapat menambah atau mengubah data cabang.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Mobile Card View */}
          <div className="space-y-3 md:hidden">
            {loading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Memuat data cabang...
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                Belum ada data cabang.
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={`m-${item.id}`}
                  className="rounded-xl border bg-card p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold">
                        {item.nama_cabang}
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {item.kode_cabang}
                      </div>
                    </div>
                    <Badge
                      variant={item.is_active ? "default" : "secondary"}
                      className="text-[10px]"
                    >
                      {item.is_active ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </div>
                  <div className="text-muted-foreground space-y-0.5">
                    <div>{item.alamat || "-"}</div>
                    <div>Telp: {item.no_telepon || "-"}</div>
                    <div>
                      Skema Bagi Hasil:{" "}
                      <span className="font-mono font-semibold text-foreground">
                        {Number(item.persen_gaji ?? 45)}% /{" "}
                        {Number(item.persen_dividen ?? 50)}% /{" "}
                        {Number(item.persen_kas ?? 5)}%
                      </span>
                    </div>
                  </div>
                  {isOwner && (
                    <div className="border-t pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => openEdit(item)}
                      >
                        <Pencil className="mr-1 h-3 w-3" />
                        Edit Cabang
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
                  <TableHead>Kode</TableHead>
                  <TableHead>Nama Cabang</TableHead>
                  <TableHead>Alamat</TableHead>
                  <TableHead>No. Telepon</TableHead>
                  <TableHead>Skema Bagi Hasil</TableHead>
                  <TableHead>Status</TableHead>
                  {isOwner && <TableHead className="text-right">Aksi</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={isOwner ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Memuat data cabang...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={isOwner ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Belum ada data cabang.
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono font-medium">
                        {item.kode_cabang}
                      </TableCell>
                      <TableCell className="font-medium">
                        {item.nama_cabang}
                      </TableCell>
                      <TableCell className="max-w-[260px] truncate text-muted-foreground">
                        {item.alamat || "-"}
                      </TableCell>
                      <TableCell>{item.no_telepon || "-"}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono text-xs">
                          {Number(item.persen_gaji ?? 45)}% /{" "}
                          {Number(item.persen_dividen ?? 50)}% /{" "}
                          {Number(item.persen_kas ?? 5)}%
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={item.is_active ? "default" : "secondary"}
                        >
                          {item.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </TableCell>
                      {isOwner && (
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEdit(item)}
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
        <DialogContent preventOutsideClose className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Cabang" : "Tambah Cabang Baru"}
            </DialogTitle>
            <DialogDescription>
              Lengkapi informasi cabang operasional di bawah ini.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="kode_cabang">Kode Cabang</Label>
              <Input
                id="kode_cabang"
                placeholder="Contoh: KT-JKT"
                {...form.register("kode_cabang")}
              />
              {form.formState.errors.kode_cabang && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.kode_cabang.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="nama_cabang">Nama Cabang</Label>
              <Input
                id="nama_cabang"
                placeholder="Contoh: Kanal Tiga Jakarta Selatan"
                {...form.register("nama_cabang")}
              />
              {form.formState.errors.nama_cabang && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.nama_cabang.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="no_telepon">No. Telepon</Label>
              <Input
                id="no_telepon"
                placeholder="0812xxxxxxxx"
                {...form.register("no_telepon")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="alamat">Alamat</Label>
              <Textarea
                id="alamat"
                rows={2}
                placeholder="Alamat lengkap cabang"
                {...form.register("alamat")}
              />
            </div>

            <div className="space-y-2 rounded-md border bg-muted/30 p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">
                  Skema Default Bagi Hasil (Total 100%)
                </Label>
                <span
                  className={`text-[11px] font-semibold ${
                    Math.abs(
                      Number(form.watch("persen_gaji") || 0) +
                        Number(form.watch("persen_dividen") || 0) +
                        Number(form.watch("persen_kas") || 0) -
                        100
                    ) < 0.01
                      ? "text-emerald-600"
                      : "text-destructive"
                  }`}
                >
                  Total:{" "}
                  {(
                    Number(form.watch("persen_gaji") || 0) +
                    Number(form.watch("persen_dividen") || 0) +
                    Number(form.watch("persen_kas") || 0)
                  ).toFixed(0)}
                  %
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="persen_gaji" className="text-[11px]">
                    Gaji (%)
                  </Label>
                  <Input
                    id="persen_gaji"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    {...form.register("persen_gaji")}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="persen_dividen" className="text-[11px]">
                    Dividen (%)
                  </Label>
                  <Input
                    id="persen_dividen"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    {...form.register("persen_dividen")}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="persen_kas" className="text-[11px]">
                    Kas (%)
                  </Label>
                  <Input
                    id="persen_kas"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    {...form.register("persen_kas")}
                  />
                </div>
              </div>
              {form.formState.errors.persen_kas && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.persen_kas.message}
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                Hanya berlaku untuk transaksi baru yang diselesaikan setelah
                perubahan. Transaksi lama tetap aman.
              </p>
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
