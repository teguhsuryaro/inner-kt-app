"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  ArrowRightCircle,
  Loader2,
  Pencil,
  Plus,
  Target,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import {
  KATEGORI_TARIF_LABEL,
  USER_ROLES,
  type KategoriTarif,
} from "@/lib/constants";
import { formatTanggal } from "@/lib/formatters";
import type { Prospek, StatusProspek } from "@/types/database";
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

const STATUS_PROSPEK_LABEL: Record<StatusProspek, string> = {
  baru: "Baru",
  follow_up: "Follow Up",
  negosiasi: "Negosiasi",
  konversi_customer: "Jadi Customer",
  batal: "Batal",
};

const MANUAL_STATUS_OPTIONS: Array<{ value: Exclude<StatusProspek, "konversi_customer">; label: string }> = [
  { value: "baru", label: "Baru" },
  { value: "follow_up", label: "Follow Up" },
  { value: "negosiasi", label: "Negosiasi" },
  { value: "batal", label: "Batal" },
];

const prospekSchema = z.object({
  cabang_id: z.string().min(1, "Cabang wajib dipilih"),
  nama: z.string().trim().min(2, "Nama pemesan/PIC wajib diisi"),
  kontak: z.string().trim().optional(),
  instansi: z.string().trim().optional(),
  posisi_pemesan: z.string().trim().optional(),
  nama_event: z.string().trim().optional(),
  lokasi_event: z.string().trim().optional(),
  sumber_prospek: z.string().trim().optional(),
  kategori_customer: z.enum(["umum", "mahasiswa_unsoed"]),
  kebutuhan_produk: z.string().trim().optional(),
  estimasi_tanggal_sewa: z.string().optional(),
  status_prospek: z.enum([
    "baru",
    "follow_up",
    "negosiasi",
    "konversi_customer",
    "batal",
  ]),
  catatan: z.string().trim().optional(),
});

type ProspekFormValues = z.infer<typeof prospekSchema>;

interface ProspekRow extends Prospek {
  cabang?: { nama_cabang: string } | null;
}

export default function ProspekPage() {
  const router = useRouter();
  const { selectedBranchId, branches, userProfile } = useBranch();
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;

  const [items, setItems] = useState<ProspekRow[]>([]);
  const [bookedProspekMap, setBookedProspekMap] = useState<
    Record<string, { kode_pemesanan: string; status: string }>
  >({});
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProspekRow | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<ProspekFormValues>({
    resolver: zodResolver(prospekSchema),
    defaultValues: {
      cabang_id: "",
      nama: "",
      kontak: "",
      instansi: "",
      posisi_pemesan: "",
      nama_event: "",
      lokasi_event: "",
      sumber_prospek: "",
      kategori_customer: "umum",
      kebutuhan_produk: "",
      estimasi_tanggal_sewa: "",
      status_prospek: "baru",
      catatan: "",
    },
  });

  const fetchProspek = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    let query = supabase
      .from("prospek")
      .select("*, cabang(nama_cabang)")
      .order("created_at", { ascending: false });

    let bookingQuery = supabase
      .from("pemesanan")
      .select("prospek_id, kode_pemesanan, status")
      .not("prospek_id", "is", null)
      .order("created_at", { ascending: false });

    if (selectedBranchId !== "all") {
      query = query.eq("cabang_id", selectedBranchId);
      bookingQuery = bookingQuery.eq("cabang_id", selectedBranchId);
    }

    const [{ data, error }, { data: bookedData }] = await Promise.all([
      query,
      bookingQuery,
    ]);

    if (error) {
      toast.error("Gagal memuat data prospek: " + error.message);
    } else {
      setItems((data ?? []) as ProspekRow[]);
    }

    const nextMap: Record<string, { kode_pemesanan: string; status: string }> =
      {};
    for (const row of bookedData ?? []) {
      const pid = (row as { prospek_id: string | null }).prospek_id;
      if (pid && !nextMap[pid]) {
        nextMap[pid] = {
          kode_pemesanan: (row as { kode_pemesanan: string }).kode_pemesanan,
          status: (row as { status: string }).status,
        };
      }
    }
    setBookedProspekMap(nextMap);
    setLoading(false);
  }, [selectedBranchId]);

  useEffect(() => {
    fetchProspek();
  }, [fetchProspek]);

  function openCreate() {
    setEditing(null);
    const defaultCabang =
      selectedBranchId !== "all" ? selectedBranchId : branches[0]?.id ?? "";
    form.reset({
      cabang_id: defaultCabang,
      nama: "",
      kontak: "",
      instansi: "",
      posisi_pemesan: "",
      nama_event: "",
      lokasi_event: "",
      sumber_prospek: "",
      kategori_customer: "umum",
      kebutuhan_produk: "",
      estimasi_tanggal_sewa: "",
      status_prospek: "baru",
      catatan: "",
    });
    setDialogOpen(true);
  }

  function openEdit(item: ProspekRow) {
    setEditing(item);
    const hasBooking = Boolean(bookedProspekMap[item.id]);
    const initialStatus: StatusProspek =
      item.status_prospek === "konversi_customer" && !hasBooking
        ? "negosiasi"
        : item.status_prospek;
    form.reset({
      cabang_id: item.cabang_id,
      nama: item.nama,
      kontak: item.kontak ?? "",
      instansi: item.instansi ?? "",
      posisi_pemesan: item.posisi_pemesan ?? "",
      nama_event: item.nama_event ?? "",
      lokasi_event: item.lokasi_event ?? "",
      sumber_prospek: item.sumber_prospek ?? "",
      kategori_customer: item.kategori_customer ?? "umum",
      kebutuhan_produk: item.kebutuhan_produk ?? "",
      estimasi_tanggal_sewa: item.estimasi_tanggal_sewa ?? "",
      status_prospek: initialStatus,
      catatan: item.catatan ?? "",
    });
    setDialogOpen(true);
  }

  async function onSubmit(values: ProspekFormValues) {
    setSubmitting(true);
    const supabase = createClient();
    const payload = {
      cabang_id: values.cabang_id,
      nama: values.nama,
      kontak: values.kontak || null,
      instansi: values.instansi || null,
      posisi_pemesan: values.posisi_pemesan || null,
      nama_event: values.nama_event || null,
      lokasi_event: values.lokasi_event || null,
      sumber_prospek: values.sumber_prospek || null,
      kategori_customer: values.kategori_customer,
      kebutuhan_produk: values.kebutuhan_produk || null,
      estimasi_tanggal_sewa: values.estimasi_tanggal_sewa || null,
      status_prospek: values.status_prospek,
      catatan: values.catatan || null,
    };

    const { error } = editing
      ? await supabase.from("prospek").update(payload).eq("id", editing.id)
      : await supabase.from("prospek").insert(payload);

    setSubmitting(false);

    if (error) {
      toast.error("Gagal menyimpan prospek: " + error.message);
      return;
    }

    toast.success(
      editing
        ? "Data prospek berhasil diperbarui."
        : "Prospek baru berhasil ditambahkan."
    );
    setDialogOpen(false);
    await fetchProspek();
  }

  function handleProceedToBooking(item: ProspekRow) {
    // Jangan ubah status prospek atau insert customer dulu;
    // status prospek baru berubah otomatis menjadi "Jadi Customer" setelah Pemesanan tersimpan.
    router.push(`/pemesanan?prospek_id=${encodeURIComponent(item.id)}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Prospek (CRM)</h1>
          <p className="text-sm text-muted-foreground">
            Kelola calon customer per cabang hingga konversi menjadi penyewa.
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Tambah Prospek
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Target className="h-4 w-4" />
            Daftar Prospek ({items.length})
          </CardTitle>
          <CardDescription>
            Klik &quot;Buat Pemesanan&quot; untuk langsung melanjutkan prospek
            ini ke form Pemesanan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pemesan &amp; Instansi</TableHead>
                  <TableHead>Event &amp; Lokasi</TableHead>
                  <TableHead>Cabang</TableHead>
                  <TableHead>Kontak</TableHead>
                  <TableHead>Kebutuhan &amp; Estimasi</TableHead>
                  <TableHead>Status</TableHead>
                  {canManage && (
                    <TableHead className="text-right">Aksi</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Memuat data prospek...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Belum ada data prospek.
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item) => {
                    const linkedBooking = bookedProspekMap[item.id];
                    const canCreateBooking =
                      item.status_prospek !== "batal" && !linkedBooking;
                    const isConvertedWithoutBooking =
                      item.status_prospek === "konversi_customer" &&
                      !linkedBooking;

                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <div className="font-medium">{item.nama}</div>
                          <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                            {item.posisi_pemesan && (
                              <span>{item.posisi_pemesan}</span>
                            )}
                            {item.posisi_pemesan && item.instansi && (
                              <span>&bull;</span>
                            )}
                            {item.instansi && <span>{item.instansi}</span>}
                            {item.kategori_customer === "mahasiswa_unsoed" && (
                              <Badge variant="outline" className="text-[10px]">
                                Unsoed
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium">
                            {item.nama_event || "-"}
                          </div>
                          {item.lokasi_event && (
                            <div className="text-muted-foreground">
                              {item.lokasi_event}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>{item.cabang?.nama_cabang ?? "-"}</TableCell>
                        <TableCell className="text-xs">
                          <div>{item.kontak || "-"}</div>
                          {item.sumber_prospek && (
                            <div className="text-muted-foreground">
                              via {item.sumber_prospek}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[200px] text-xs">
                          <div className="truncate">
                            {item.kebutuhan_produk || "-"}
                          </div>
                          <div className="text-muted-foreground">
                            {formatTanggal(item.estimasi_tanggal_sewa)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            <Badge
                              variant={
                                item.status_prospek === "konversi_customer"
                                  ? "default"
                                  : item.status_prospek === "batal"
                                  ? "destructive"
                                  : "secondary"
                              }
                            >
                              {STATUS_PROSPEK_LABEL[item.status_prospek]}
                            </Badge>
                            {linkedBooking && (
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {linkedBooking.kode_pemesanan}
                              </span>
                            )}
                            {isConvertedWithoutBooking && (
                              <span className="text-[10px] text-amber-600">
                                Belum ada pemesanan
                              </span>
                            )}
                          </div>
                        </TableCell>
                        {canManage && (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              {canCreateBooking && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleProceedToBooking(item)}
                                >
                                  <ArrowRightCircle className="mr-1.5 h-3.5 w-3.5" />
                                  Buat Pemesanan
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEdit(item)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Prospek" : "Tambah Prospek Baru"}
            </DialogTitle>
            <DialogDescription>
              Catat detail pemesan, posisi, event, dan kebutuhan alat (hanya
              Cabang &amp; Nama Pemesan yang wajib).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                <Label>Kategori Tarif</Label>
                <Select
                  value={form.watch("kategori_customer")}
                  items={Object.entries(KATEGORI_TARIF_LABEL).map(
                    ([k, label]) => ({ value: k, label })
                  )}
                  onValueChange={(val) => {
                    if (val)
                      form.setValue("kategori_customer", val as KategoriTarif);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="umum">Umum</SelectItem>
                    <SelectItem value="mahasiswa_unsoed">
                      Mahasiswa Unsoed
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="nama_prospek">Nama Pemesan / PIC *</Label>
                <Input
                  id="nama_prospek"
                  placeholder="Contoh: Budi Santoso"
                  {...form.register("nama")}
                />
                {form.formState.errors.nama && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.nama.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="kontak_prospek">Kontak (WA/HP)</Label>
                <Input
                  id="kontak_prospek"
                  placeholder="0812xxxxxxxx"
                  {...form.register("kontak")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="posisi_pemesan">Posisi / Jabatan</Label>
                <Input
                  id="posisi_pemesan"
                  placeholder="Contoh: Sie Perlengkapan / Ketua"
                  {...form.register("posisi_pemesan")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="instansi">Organisasi / Instansi</Label>
                <Input
                  id="instansi"
                  placeholder="Contoh: BEM FEB Unsoed / HMIF"
                  {...form.register("instansi")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="nama_event">Nama Event / Acara</Label>
                <Input
                  id="nama_event"
                  placeholder="Contoh: Makrab Teknik 2026"
                  {...form.register("nama_event")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lokasi_event">Lokasi Event</Label>
                <Input
                  id="lokasi_event"
                  placeholder="Contoh: Graha Widyatama"
                  {...form.register("lokasi_event")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="kebutuhan_produk">Kebutuhan Produk</Label>
                <Input
                  id="kebutuhan_produk"
                  placeholder="Contoh: 15 HT + 1 Sound"
                  {...form.register("kebutuhan_produk")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sumber_prospek">Sumber Prospek</Label>
                <Input
                  id="sumber_prospek"
                  placeholder="Instagram / WA / Teman"
                  {...form.register("sumber_prospek")}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="estimasi_tanggal_sewa">Estimasi Sewa</Label>
                <Input
                  id="estimasi_tanggal_sewa"
                  type="date"
                  {...form.register("estimasi_tanggal_sewa")}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status Prospek</Label>
                {editing && bookedProspekMap[editing.id] ? (
                  <div className="flex h-8 items-center rounded-lg border bg-muted/50 px-2.5 text-xs text-muted-foreground">
                    Jadi Customer (Otomatis dari{" "}
                    {bookedProspekMap[editing.id].kode_pemesanan})
                  </div>
                ) : (
                  <Select
                    value={form.watch("status_prospek")}
                    items={MANUAL_STATUS_OPTIONS}
                    onValueChange={(val) => {
                      if (val)
                        form.setValue("status_prospek", val as StatusProspek);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MANUAL_STATUS_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="catatan_prospek">Catatan</Label>
              <Textarea
                id="catatan_prospek"
                rows={2}
                placeholder="Catatan follow up"
                {...form.register("catatan")}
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
