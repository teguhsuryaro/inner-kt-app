"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Coins,
  Loader2,
  Pencil,
  Plus,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLE_LABEL, USER_ROLES } from "@/lib/constants";
import { formatPersentase, formatRupiah, formatTanggal } from "@/lib/formatters";
import type { Pemilik, Profile, RiwayatModal } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const pemilikSchema = z.object({
  profile_id: z.string().min(1, "Pilih akun pengguna terlebih dahulu"),
  kontak: z.string().trim().optional(),
});

const modalSchema = z.object({
  pemilik_id: z.string().min(1, "Pilih pemilik"),
  cabang_id: z.string().optional(),
  nominal: z.coerce.number().positive("Nominal harus lebih dari 0"),
  tanggal: z.string().min(1, "Tanggal wajib diisi"),
  keterangan: z.string().trim().optional(),
});

type PemilikFormValues = z.infer<typeof pemilikSchema>;
type ModalFormValues = z.infer<typeof modalSchema>;

interface PemilikRow extends Pemilik {
  profiles?: { nama_lengkap: string; email: string } | null;
}

interface RiwayatModalRow extends RiwayatModal {
  pemilik?: { nama_pemilik: string } | null;
  cabang?: { nama_cabang: string } | null;
}

export default function PemilikPage() {
  const { branches, userProfile } = useBranch();
  const isOwner = userProfile?.role === USER_ROLES.OWNER;

  const [pemilikList, setPemilikList] = useState<PemilikRow[]>([]);
  const [profilesList, setProfilesList] = useState<Profile[]>([]);
  const [riwayatList, setRiwayatList] = useState<RiwayatModalRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [pemilikDialogOpen, setPemilikDialogOpen] = useState(false);
  const [editingPemilik, setEditingPemilik] = useState<PemilikRow | null>(null);
  const [modalDialogOpen, setModalDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const pemilikForm = useForm<PemilikFormValues>({
    resolver: zodResolver(pemilikSchema),
    defaultValues: { profile_id: "", kontak: "" },
  });

  const modalForm = useForm<ModalFormValues>({
    resolver: zodResolver(modalSchema),
    defaultValues: {
      pemilik_id: "",
      cabang_id: "none",
      nominal: 0,
      tanggal: new Date().toISOString().slice(0, 10),
      keterangan: "",
    },
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    const [
      { data: pData, error: pErr },
      { data: rData, error: rErr },
      { data: profData },
    ] = await Promise.all([
      supabase
        .from("pemilik")
        .select("*, profiles(nama_lengkap, email)")
        .order("nama_pemilik", { ascending: true }),
      supabase
        .from("riwayat_modal")
        .select("*, pemilik(nama_pemilik), cabang(nama_cabang)")
        .order("tanggal", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("profiles")
        .select("*")
        .eq("is_active", true)
        .order("nama_lengkap", { ascending: true }),
    ]);

    if (pErr) toast.error("Gagal memuat data pemilik: " + pErr.message);
    if (rErr) toast.error("Gagal memuat riwayat modal: " + rErr.message);

    setPemilikList((pData ?? []) as unknown as PemilikRow[]);
    setRiwayatList((rData ?? []) as RiwayatModalRow[]);
    setProfilesList((profData ?? []) as Profile[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const availableProfilesForModal = useMemo(() => {
    const usedIds = new Set(
      pemilikList
        .filter((pm) => pm.id !== editingPemilik?.id)
        .map((pm) => pm.profile_id)
        .filter((id): id is string => Boolean(id))
    );
    return profilesList.filter((prof) => !usedIds.has(prof.id));
  }, [profilesList, pemilikList, editingPemilik]);

  const summary = useMemo(() => {
    const totalDisetor = pemilikList.reduce(
      (acc, p) => acc + Number(p.total_modal_disetor || 0),
      0
    );
    const totalKembali = pemilikList.reduce(
      (acc, p) => acc + Number(p.total_modal_kembali || 0),
      0
    );
    const sisaTarget = Math.max(0, totalDisetor - totalKembali);
    return { totalDisetor, totalKembali, sisaTarget };
  }, [pemilikList]);

  function openCreatePemilik() {
    setEditingPemilik(null);
    const usedIds = new Set(
      pemilikList
        .map((pm) => pm.profile_id)
        .filter((id): id is string => Boolean(id))
    );
    const firstAvail = profilesList.find((p) => !usedIds.has(p.id));
    pemilikForm.reset({ profile_id: firstAvail?.id ?? "", kontak: "" });
    setPemilikDialogOpen(true);
  }

  function openEditPemilik(p: PemilikRow) {
    setEditingPemilik(p);
    pemilikForm.reset({
      profile_id: p.profile_id ?? "",
      kontak: p.kontak ?? "",
    });
    setPemilikDialogOpen(true);
  }

  function openTambahModal(defaultPemilikId?: string) {
    modalForm.reset({
      pemilik_id: defaultPemilikId || pemilikList[0]?.id || "",
      cabang_id: "none",
      nominal: 0,
      tanggal: new Date().toISOString().slice(0, 10),
      keterangan: "",
    });
    setModalDialogOpen(true);
  }

  async function onSubmitPemilik(values: PemilikFormValues) {
    const selectedProfile = profilesList.find((p) => p.id === values.profile_id);
    if (!selectedProfile) {
      toast.error("Akun pengguna yang dipilih tidak ditemukan.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const payload = {
      profile_id: selectedProfile.id,
      nama_pemilik: selectedProfile.nama_lengkap,
      kontak: values.kontak || null,
    };

    const { error } = editingPemilik
      ? await supabase
          .from("pemilik")
          .update(payload)
          .eq("id", editingPemilik.id)
      : await supabase.from("pemilik").insert(payload);

    setSubmitting(false);

    if (error) {
      toast.error("Gagal menyimpan pemilik: " + error.message);
      return;
    }

    toast.success(
      editingPemilik
        ? "Data pemilik berhasil diperbarui."
        : "Pemilik baru berhasil ditambahkan."
    );
    setPemilikDialogOpen(false);
    await fetchData();
  }

  async function onSubmitModal(values: ModalFormValues) {
    const targetPemilik = pemilikList.find((p) => p.id === values.pemilik_id);
    if (!targetPemilik) {
      toast.error("Pemilik tidak ditemukan.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();

    const { error: insertErr } = await supabase.from("riwayat_modal").insert({
      pemilik_id: values.pemilik_id,
      cabang_id:
        values.cabang_id && values.cabang_id !== "none"
          ? values.cabang_id
          : null,
      nominal: values.nominal,
      tanggal: values.tanggal,
      keterangan: values.keterangan || null,
    });

    if (insertErr) {
      setSubmitting(false);
      toast.error("Gagal mencatat setoran modal: " + insertErr.message);
      return;
    }

    const updatedDisetor =
      Number(targetPemilik.total_modal_disetor || 0) + Number(values.nominal);

    const { error: updateErr } = await supabase
      .from("pemilik")
      .update({ total_modal_disetor: updatedDisetor })
      .eq("id", targetPemilik.id);

    setSubmitting(false);

    if (updateErr) {
      toast.error("Setoran tercatat, namun gagal update total modal: " + updateErr.message);
      return;
    }

    toast.success("Setoran modal berhasil ditambahkan.");
    setModalDialogOpen(false);
    await fetchData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Pemilik &amp; Modal</h1>
          <p className="text-sm text-muted-foreground">
            Pantau modal disetor, target pengembalian modal (ROI), dan riwayat setoran.
          </p>
        </div>
        {isOwner && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => openTambahModal()}>
              <Coins className="mr-2 h-4 w-4" />
              Tambah Setoran Modal
            </Button>
            <Button onClick={openCreatePemilik}>
              <Plus className="mr-2 h-4 w-4" />
              Tambah Pemilik
            </Button>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Total Modal Bisnis
            </CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatRupiah(summary.totalDisetor)}
            </div>
            <p className="text-xs text-muted-foreground">
              Akumulasi modal seluruh pemilik
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Total Modal Sudah Kembali
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">
              {formatRupiah(summary.totalKembali)}
            </div>
            <p className="text-xs text-muted-foreground">
              Dividen yang telah diterima pemilik
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Sisa Target Pengembalian
            </CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatRupiah(summary.sisaTarget)}
            </div>
            <p className="text-xs text-muted-foreground">
              Menuju balik modal (BEP)
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="pemilik">
        <TabsList>
          <TabsTrigger value="pemilik">Daftar Pemilik</TabsTrigger>
          <TabsTrigger value="riwayat">Riwayat Setoran Modal</TabsTrigger>
        </TabsList>

        <TabsContent value="pemilik" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Daftar Pemilik &amp; Progress Pengembalian Modal
              </CardTitle>
              <CardDescription>
                Penambahan setoran modal tidak mengubah persentase kepemilikan aset per produk.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Mobile Card View */}
              <div className="space-y-3 md:hidden">
                {loading ? (
                  <div className="py-10 text-center text-xs text-muted-foreground">
                    Memuat data pemilik...
                  </div>
                ) : pemilikList.length === 0 ? (
                  <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                    Belum ada data pemilik.
                  </div>
                ) : (
                  pemilikList.map((p) => {
                    const disetor = Number(p.total_modal_disetor || 0);
                    const kembali = Number(p.total_modal_kembali || 0);
                    const pct =
                      disetor > 0
                        ? Math.min(100, (kembali / disetor) * 100)
                        : 0;
                    return (
                      <div
                        key={`m-${p.id}`}
                        className="rounded-xl border bg-card p-3.5 space-y-2.5 text-xs"
                      >
                        <div>
                          <div className="text-sm font-semibold">
                            {p.nama_pemilik}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {p.profiles?.email ?? "Belum terhubung ke akun"}
                            {p.kontak ? ` • ${p.kontak}` : ""}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-2">
                          <div>
                            <div className="text-[10px] text-muted-foreground">
                              Modal Disetor
                            </div>
                            <div className="font-semibold tabular-nums">
                              {formatRupiah(disetor)}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] text-muted-foreground">
                              Modal Kembali
                            </div>
                            <div className="font-semibold text-emerald-600 tabular-nums">
                              {formatRupiah(kembali)}
                            </div>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-muted-foreground">
                              Progress ROI
                            </span>
                            <span className="font-semibold">
                              {formatPersentase(pct)}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full bg-primary transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                        {isOwner && (
                          <div className="flex items-center gap-2 border-t pt-2">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2.5 text-xs"
                              onClick={() => openTambahModal(p.id)}
                            >
                              <Coins className="mr-1 h-3 w-3" />
                              Modal
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2.5 text-xs"
                              onClick={() => openEditPemilik(p)}
                            >
                              <Pencil className="mr-1 h-3 w-3" />
                              Edit
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama Pemilik</TableHead>
                      <TableHead>Kontak</TableHead>
                      <TableHead className="text-right">Modal Disetor</TableHead>
                      <TableHead className="text-right">Modal Kembali</TableHead>
                      <TableHead className="w-[220px]">Progress ROI</TableHead>
                      {isOwner && <TableHead className="text-right">Aksi</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell
                          colSpan={isOwner ? 6 : 5}
                          className="h-24 text-center text-muted-foreground"
                        >
                          Memuat data pemilik...
                        </TableCell>
                      </TableRow>
                    ) : pemilikList.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={isOwner ? 6 : 5}
                          className="h-24 text-center text-muted-foreground"
                        >
                          Belum ada data pemilik.
                        </TableCell>
                      </TableRow>
                    ) : (
                      pemilikList.map((p) => {
                        const disetor = Number(p.total_modal_disetor || 0);
                        const kembali = Number(p.total_modal_kembali || 0);
                        const pct =
                          disetor > 0 ? Math.min(100, (kembali / disetor) * 100) : 0;

                        return (
                          <TableRow key={p.id}>
                            <TableCell>
                              <div className="font-medium">
                                {p.nama_pemilik}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {p.profiles?.email ?? "Belum terhubung ke akun"}
                              </div>
                            </TableCell>
                            <TableCell>{p.kontak || "-"}</TableCell>
                            <TableCell className="text-right font-medium">
                              {formatRupiah(disetor)}
                            </TableCell>
                            <TableCell className="text-right text-emerald-600">
                              {formatRupiah(kembali)}
                            </TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <div className="flex justify-between text-xs">
                                  <span className="text-muted-foreground">
                                    {formatPersentase(pct)}
                                  </span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                  <div
                                    className="h-full bg-primary transition-all"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            </TableCell>
                            {isOwner && (
                              <TableCell className="text-right">
                                <div className="flex justify-end gap-1">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => openTambahModal(p.id)}
                                  >
                                    <Coins className="mr-1 h-3.5 w-3.5" />
                                    Modal
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => openEditPemilik(p)}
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
        </TabsContent>

        <TabsContent value="riwayat" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Riwayat Setoran Modal</CardTitle>
              <CardDescription>
                Catatan penambahan modal dari seluruh pemilik.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Mobile Card View — Riwayat Setoran Modal */}
              <div className="space-y-3 md:hidden">
                {riwayatList.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    Belum ada riwayat setoran modal.
                  </p>
                ) : (
                  riwayatList.map((r) => (
                    <div
                      key={`mr-${r.id}`}
                      className="rounded-xl border border-border/80 bg-muted/20 p-3.5 text-xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold break-words">
                            {r.pemilik?.nama_pemilik ?? "-"}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {formatTanggal(r.tanggal)} •{" "}
                            {r.cabang?.nama_cabang ?? "Global / Semua Cabang"}
                          </div>
                        </div>
                        <span className="shrink-0 font-bold tabular-nums text-emerald-700">
                          {formatRupiah(r.nominal)}
                        </span>
                      </div>
                      {r.keterangan && (
                        <p className="border-t border-border/60 pt-2 text-[11px] text-muted-foreground break-words">
                          {r.keterangan}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Pemilik</TableHead>
                      <TableHead>Cabang</TableHead>
                      <TableHead className="text-right">Nominal</TableHead>
                      <TableHead>Keterangan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {riwayatList.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="h-24 text-center text-muted-foreground"
                        >
                          Belum ada riwayat setoran modal.
                        </TableCell>
                      </TableRow>
                    ) : (
                      riwayatList.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell>{formatTanggal(r.tanggal)}</TableCell>
                          <TableCell className="font-medium">
                            {r.pemilik?.nama_pemilik ?? "-"}
                          </TableCell>
                          <TableCell>
                            {r.cabang?.nama_cabang ?? "Global / Semua Cabang"}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            {formatRupiah(r.nominal)}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {r.keterangan || "-"}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog Tambah/Edit Pemilik */}
      <Dialog open={pemilikDialogOpen} onOpenChange={setPemilikDialogOpen}>
        <DialogContent preventOutsideClose className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingPemilik ? "Edit Pemilik" : "Tambah Pemilik Baru"}
            </DialogTitle>
            <DialogDescription>
              Pilih akun pengguna yang sudah didaftarkan di menu Akun Pengguna
              untuk dijadikan Pemilik / Pemegang Dividen.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={pemilikForm.handleSubmit(onSubmitPemilik)}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Akun Pengguna</Label>
              {availableProfilesForModal.length === 0 ? (
                <div className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                  Semua akun yang tersedia sudah terdaftar sebagai Pemilik, atau
                  belum ada akun. Silakan buat akun baru terlebih dahulu di{" "}
                  <Link
                    href="/akun"
                    className="font-medium text-primary underline"
                  >
                    menu Akun Pengguna
                  </Link>
                  .
                </div>
              ) : (
                <Select
                  value={pemilikForm.watch("profile_id")}
                  items={availableProfilesForModal.map((prof) => ({
                    value: prof.id,
                    label: `${prof.nama_lengkap} (${prof.email})`,
                  }))}
                  onValueChange={(val) => {
                    if (val) pemilikForm.setValue("profile_id", val);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih akun pemilik" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableProfilesForModal.map((prof) => (
                      <SelectItem key={prof.id} value={prof.id}>
                        {prof.nama_lengkap} &mdash; {prof.email} (
                        {USER_ROLE_LABEL[prof.role] ?? prof.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {pemilikForm.formState.errors.profile_id && (
                <p className="text-xs text-destructive">
                  {pemilikForm.formState.errors.profile_id.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kontak_pemilik">Kontak (HP / Opsional)</Label>
              <Input
                id="kontak_pemilik"
                placeholder="0812xxxxxxxx"
                {...pemilikForm.register("kontak")}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPemilikDialogOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={submitting || availableProfilesForModal.length === 0}
              >
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Tambah Setoran Modal */}
      <Dialog open={modalDialogOpen} onOpenChange={setModalDialogOpen}>
        <DialogContent preventOutsideClose className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Setoran Modal</DialogTitle>
            <DialogDescription>
              Setoran ini menambah total modal disetor tanpa mengubah persentase kepemilikan produk.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={modalForm.handleSubmit(onSubmitModal)}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Pemilik</Label>
              <Select
                value={modalForm.watch("pemilik_id")}
                items={pemilikList.map((p) => ({
                  value: p.id,
                  label: p.nama_pemilik,
                }))}
                onValueChange={(val) => {
                  if (val) modalForm.setValue("pemilik_id", val);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih pemilik" />
                </SelectTrigger>
                <SelectContent>
                  {pemilikList.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nama_pemilik}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {modalForm.formState.errors.pemilik_id && (
                <p className="text-xs text-destructive">
                  {modalForm.formState.errors.pemilik_id.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Cabang (Opsional)</Label>
              <Select
                value={modalForm.watch("cabang_id") || "none"}
                items={[
                  { value: "none", label: "Global / Semua Cabang" },
                  ...branches.map((c) => ({
                    value: c.id,
                    label: c.nama_cabang,
                  })),
                ]}
                onValueChange={(val) => {
                  if (val) modalForm.setValue("cabang_id", val);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih cabang" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Global / Semua Cabang</SelectItem>
                  {branches.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nama_cabang}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="nominal_modal">Nominal (Rp)</Label>
                <Input
                  id="nominal_modal"
                  type="number"
                  min={1}
                  {...modalForm.register("nominal")}
                />
                {modalForm.formState.errors.nominal && (
                  <p className="text-xs text-destructive">
                    {modalForm.formState.errors.nominal.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tanggal_modal">Tanggal</Label>
                <Input
                  id="tanggal_modal"
                  type="date"
                  {...modalForm.register("tanggal")}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ket_modal">Keterangan</Label>
              <Textarea
                id="ket_modal"
                rows={2}
                placeholder="Contoh: Tambahan modal pembelian unit HT"
                {...modalForm.register("keterangan")}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan Setoran
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
