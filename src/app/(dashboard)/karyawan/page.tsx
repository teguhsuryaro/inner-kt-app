"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Pencil,
  Percent,
  Plus,
  UserCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLE_LABEL, USER_ROLES } from "@/lib/constants";
import { formatPersentase } from "@/lib/formatters";
import type { Karyawan, Profile } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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

const karyawanSchema = z.object({
  profile_id: z.string().min(1, "Pilih akun pengguna terlebih dahulu"),
  cabang_id: z.string().min(1, "Cabang wajib dipilih"),
  jabatan: z.string().trim().min(1, "Jabatan wajib diisi (misal: Sales, Akuntan)"),
  no_hp: z.string().trim().optional(),
  persentase_gaji: z.coerce
    .number()
    .min(0, "Minimal 0%")
    .max(100, "Maksimal 100%"),
  is_active: z.boolean(),
});

type KaryawanFormValues = z.infer<typeof karyawanSchema>;

interface KaryawanRow extends Karyawan {
  cabang?: { nama_cabang: string } | null;
  profiles?: { nama_lengkap: string; email: string } | null;
}

interface AllKaryawanRole {
  id: string;
  profile_id: string | null;
  jabatan: string | null;
  cabang?: { nama_cabang: string } | null;
}

export default function KaryawanPage() {
  const { selectedBranchId, branches, userProfile } = useBranch();
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;
  const isOwner = userProfile?.role === USER_ROLES.OWNER;

  const [items, setItems] = useState<KaryawanRow[]>([]);
  const [allKaryawanRoles, setAllKaryawanRoles] = useState<AllKaryawanRole[]>(
    []
  );
  const [pemilikProfileIds, setPemilikProfileIds] = useState<Set<string>>(
    new Set()
  );
  const [profilesList, setProfilesList] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<KaryawanRow | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Modal Atur Komposisi Gaji Cabang
  const [komposisiOpen, setKomposisiOpen] = useState(false);
  const [komposisiCabangId, setKomposisiCabangId] = useState<string>("");
  const [komposisiMap, setKomposisiMap] = useState<Record<string, string>>({});
  const [savingKomposisi, setSavingKomposisi] = useState(false);
  const [confirmKomposisiOpen, setConfirmKomposisiOpen] = useState(false);

  const form = useForm<KaryawanFormValues>({
    resolver: zodResolver(karyawanSchema),
    defaultValues: {
      profile_id: "",
      cabang_id: "",
      jabatan: "",
      no_hp: "",
      persentase_gaji: 0,
      is_active: true,
    },
  });

  const fetchKaryawan = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    let query = supabase
      .from("karyawan")
      .select("*, cabang(nama_cabang), profiles(nama_lengkap, email)")
      .order("nama_karyawan", { ascending: true });

    if (selectedBranchId !== "all") {
      query = query.eq("cabang_id", selectedBranchId);
    }

    const [
      { data, error },
      { data: profData },
      { data: pmData },
      { data: allKarData },
    ] = await Promise.all([
      query,
      supabase
        .from("profiles")
        .select("*")
        .eq("is_active", true)
        .order("nama_lengkap", { ascending: true }),
      supabase.from("pemilik").select("profile_id"),
      supabase
        .from("karyawan")
        .select("id, profile_id, jabatan, cabang(nama_cabang)"),
    ]);

    if (error) {
      toast.error("Gagal memuat data karyawan: " + error.message);
    } else {
      setItems((data ?? []) as unknown as KaryawanRow[]);
    }

    setProfilesList((profData ?? []) as Profile[]);
    setPemilikProfileIds(
      new Set(
        (pmData ?? [])
          .map((p: { profile_id: string | null }) => p.profile_id)
          .filter((id): id is string => Boolean(id))
      )
    );
    setAllKaryawanRoles((allKarData ?? []) as unknown as AllKaryawanRole[]);
    setLoading(false);
  }, [selectedBranchId]);

  useEffect(() => {
    fetchKaryawan();
  }, [fetchKaryawan]);

  const roleHintByProfile = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const prof of profilesList) {
      const roles: string[] = [];
      if (pemilikProfileIds.has(prof.id)) {
        roles.push("Pemilik Dividen");
      }
      const karRoles = allKaryawanRoles.filter((k) => k.profile_id === prof.id);
      for (const kr of karRoles) {
        const label = kr.jabatan || "Karyawan";
        roles.push(
          kr.cabang?.nama_cabang ? `${label} (${kr.cabang.nama_cabang})` : label
        );
      }
      map.set(prof.id, roles);
    }
    return map;
  }, [profilesList, pemilikProfileIds, allKaryawanRoles]);

  // Validasi Aturan Bisnis 10: Total persentase_gaji karyawan aktif per cabang
  const branchSalaryTotals = useMemo(() => {
    const map = new Map<
      string,
      { cabangNama: string; total: number; activeCount: number }
    >();

    for (const k of items) {
      if (!k.is_active) continue;
      const existing = map.get(k.cabang_id) ?? {
        cabangNama: k.cabang?.nama_cabang ?? "Cabang",
        total: 0,
        activeCount: 0,
      };
      existing.total += Number(k.persentase_gaji || 0);
      existing.activeCount += 1;
      map.set(k.cabang_id, existing);
    }

    return Array.from(map.entries()).map(([cabangId, info]) => ({
      cabangId,
      ...info,
      isValid: Math.abs(info.total - 100) < 0.01,
    }));
  }, [items]);

  const invalidBranches = branchSalaryTotals.filter((b) => !b.isValid);

  function openCreate() {
    setEditing(null);
    const defaultCabang =
      selectedBranchId !== "all" ? selectedBranchId : branches[0]?.id ?? "";
    form.reset({
      profile_id: profilesList[0]?.id ?? "",
      cabang_id: defaultCabang,
      jabatan: "",
      no_hp: "",
      persentase_gaji: 0,
      is_active: true,
    });
    setDialogOpen(true);
  }

  function openEdit(item: KaryawanRow) {
    setEditing(item);
    form.reset({
      profile_id: item.profile_id ?? "",
      cabang_id: item.cabang_id,
      jabatan: item.jabatan ?? "",
      no_hp: item.no_hp ?? "",
      persentase_gaji: Number(item.persentase_gaji || 0),
      is_active: item.is_active,
    });
    setDialogOpen(true);
  }

  async function onSubmit(values: KaryawanFormValues) {
    const selectedProfile = profilesList.find((p) => p.id === values.profile_id);
    if (!selectedProfile) {
      toast.error("Akun pengguna yang dipilih tidak ditemukan.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const payload = {
      profile_id: selectedProfile.id,
      cabang_id: values.cabang_id,
      nama_karyawan: selectedProfile.nama_lengkap,
      jabatan: values.jabatan.trim(),
      no_hp: values.no_hp || null,
      persentase_gaji: values.persentase_gaji,
      is_active: values.is_active,
    };

    const { error } = editing
      ? await supabase.from("karyawan").update(payload).eq("id", editing.id)
      : await supabase.from("karyawan").insert(payload);

    setSubmitting(false);

    if (error) {
      toast.error("Gagal menyimpan karyawan: " + error.message);
      return;
    }

    toast.success(
      editing
        ? "Data karyawan berhasil diperbarui."
        : "Karyawan / jabatan baru berhasil ditambahkan."
    );
    setDialogOpen(false);
    await fetchKaryawan();
  }

  function openKomposisiModal(targetCabangId?: string) {
    const cid =
      targetCabangId ||
      (selectedBranchId !== "all" ? selectedBranchId : branches[0]?.id ?? "");
    if (!cid) {
      toast.error("Belum ada cabang yang tersedia.");
      return;
    }
    loadKomposisiForBranch(cid);
    setKomposisiOpen(true);
  }

  function loadKomposisiForBranch(cid: string) {
    setKomposisiCabangId(cid);
    const nextMap: Record<string, string> = {};
    items
      .filter((k) => k.cabang_id === cid && k.is_active)
      .forEach((k) => {
        nextMap[k.id] = String(Number(k.persentase_gaji || 0));
      });
    setKomposisiMap(nextMap);
  }

  const activeBranchEmployees = useMemo(
    () =>
      items.filter((k) => k.cabang_id === komposisiCabangId && k.is_active),
    [items, komposisiCabangId]
  );

  const komposisiTotal = useMemo(
    () =>
      activeBranchEmployees.reduce(
        (sum, k) => sum + (Number(komposisiMap[k.id]) || 0),
        0
      ),
    [activeBranchEmployees, komposisiMap]
  );

  const isKomposisiValid =
    activeBranchEmployees.length > 0 && Math.abs(komposisiTotal - 100) < 0.01;

  async function saveKomposisi() {
    if (!isKomposisiValid) {
      toast.error("Total persentase gaji cabang harus tepat 100%.");
      return;
    }
    setSavingKomposisi(true);
    const supabase = createClient();

    for (const emp of activeBranchEmployees) {
      const pct = Number(komposisiMap[emp.id]) || 0;
      const { error } = await supabase
        .from("karyawan")
        .update({ persentase_gaji: pct })
        .eq("id", emp.id);

      if (error) {
        setSavingKomposisi(false);
        toast.error(
          `Gagal memperbarui ${emp.nama_karyawan}: ${error.message}`
        );
        return;
      }
    }

    setSavingKomposisi(false);
    setConfirmKomposisiOpen(false);
    toast.success("Komposisi persentase gaji cabang berhasil disimpan (100%).");
    setKomposisiOpen(false);
    await fetchKaryawan();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Data Karyawan</h1>
          <p className="text-sm text-muted-foreground">
            Kelola karyawan per cabang dan pembagian pool gaji 45%.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => openKomposisiModal()}>
              <Percent className="mr-2 h-4 w-4" />
              Atur Komposisi Gaji Cabang
            </Button>
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Tambah Karyawan
            </Button>
          </div>
        )}
      </div>

      {/* Warning Banner Aturan Bisnis 10 */}
      {invalidBranches.length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>
            Peringatan Komposisi Gaji Belum 100% (Aturan Bisnis 10)
          </AlertTitle>
          <AlertDescription className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Total persentase pool gaji karyawan aktif harus tepat 100% per
              cabang:{" "}
              {invalidBranches
                .map(
                  (b) => `${b.cabangNama} (${formatPersentase(b.total, 2)})`
                )
                .join(", ")}
              .
            </span>
            {canManage && (
              <Button
                size="sm"
                variant="outline"
                className="w-fit border-destructive/40 bg-background text-foreground hover:bg-muted"
                onClick={() => openKomposisiModal(invalidBranches[0].cabangId)}
              >
                Perbaiki Sekarang
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {invalidBranches.length === 0 && branchSalaryTotals.length > 0 && (
        <Alert>
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <AlertTitle>Komposisi Pool Gaji Valid (100%)</AlertTitle>
          <AlertDescription>
            Seluruh cabang aktif telah memiliki total persentase gaji tepat
            100%.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserCheck className="h-4 w-4" />
            Daftar Karyawan ({items.length})
          </CardTitle>
          <CardDescription>
            Persentase gaji merupakan porsi dari 45% salary pool pada transaksi
            selesai di cabang terkait.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Mobile Card View */}
          <div className="space-y-3 md:hidden">
            {loading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Memuat data karyawan...
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                Belum ada data karyawan pada filter cabang ini.
              </div>
            ) : (
              items.map((k) => {
                const isPemilik = k.profile_id
                  ? pemilikProfileIds.has(k.profile_id)
                  : false;
                return (
                  <div
                    key={`m-${k.id}`}
                    className="rounded-xl border bg-card p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold">
                          {k.nama_karyawan}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {k.jabatan || "Karyawan"} •{" "}
                          {k.cabang?.nama_cabang ?? "-"}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge
                          variant={k.is_active ? "default" : "secondary"}
                          className="text-[10px]"
                        >
                          {k.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                        {isPemilik && (
                          <Badge variant="outline" className="text-[10px]">
                            Merangkap Pemilik
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-muted/40 px-2.5 py-1.5">
                      <span className="text-muted-foreground">
                        HP: {k.no_hp || "-"}
                      </span>
                      <span className="font-semibold tabular-nums">
                        Pool Gaji: {formatPersentase(k.persentase_gaji)}
                      </span>
                    </div>
                    {canManage && (
                      <div className="border-t pt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          onClick={() => openEdit(k)}
                        >
                          <Pencil className="mr-1 h-3 w-3" />
                          Edit Karyawan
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
                  <TableHead>Nama Karyawan</TableHead>
                  <TableHead>Cabang</TableHead>
                  <TableHead>Jabatan</TableHead>
                  <TableHead>No. HP</TableHead>
                  <TableHead className="text-right">Pool Gaji (%)</TableHead>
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
                      Memuat data karyawan...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Belum ada data karyawan pada filter cabang ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((k) => {
                    const isPemilik =
                      k.profile_id ? pemilikProfileIds.has(k.profile_id) : false;
                    return (
                      <TableRow key={k.id}>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5 font-medium">
                            <span>{k.nama_karyawan}</span>
                            {isPemilik && (
                              <Badge variant="outline" className="text-[10px]">
                                Pemilik Dividen
                              </Badge>
                            )}
                          </div>
                          {k.profiles?.email && (
                            <div className="text-xs text-muted-foreground">
                              {k.profiles.email}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>{k.cabang?.nama_cabang ?? "-"}</TableCell>
                        <TableCell>{k.jabatan || "-"}</TableCell>
                        <TableCell>{k.no_hp || "-"}</TableCell>
                        <TableCell className="text-right font-mono font-medium">
                          {formatPersentase(Number(k.persentase_gaji), 2)}
                        </TableCell>
                        <TableCell>
                          <Badge variant={k.is_active ? "default" : "secondary"}>
                            {k.is_active ? "Aktif" : "Nonaktif"}
                          </Badge>
                        </TableCell>
                        {canManage && (
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEdit(k)}
                            >
                              <Pencil className="mr-1.5 h-3.5 w-3.5" />
                              Edit
                            </Button>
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

      {/* Dialog Tambah/Edit Karyawan */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent preventOutsideClose className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Karyawan" : "Tambah Karyawan / Jabatan Baru"}
            </DialogTitle>
            <DialogDescription>
              Pilih akun pengguna yang sudah terdaftar (bisa memilih pemilik
              dividen atau karyawan yang sudah punya jabatan lain), lalu isi
              cabang &amp; jabatannya.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Akun Pengguna</Label>
              {profilesList.length === 0 ? (
                <div className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                  Belum ada akun aktif yang tersedia.{" "}
                  {isOwner ? (
                    <>
                      Buat akun baru dulu di{" "}
                      <Link
                        href="/akun"
                        className="font-medium text-primary underline"
                      >
                        menu Akun Pengguna
                      </Link>
                      .
                    </>
                  ) : (
                    "Minta Owner mendaftarkan akun pengguna terlebih dahulu."
                  )}
                </div>
              ) : (
                <Select
                  value={form.watch("profile_id")}
                  items={profilesList.map((prof) => {
                    const roles = roleHintByProfile.get(prof.id) ?? [];
                    const suffix =
                      roles.length > 0
                        ? `Sudah: ${roles.join(", ")}`
                        : USER_ROLE_LABEL[prof.role] ?? prof.role;
                    return {
                      value: prof.id,
                      label: `${prof.nama_lengkap} (${suffix})`,
                    };
                  })}
                  onValueChange={(val) => {
                    if (val) form.setValue("profile_id", val);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih akun orang" />
                  </SelectTrigger>
                  <SelectContent>
                    {profilesList.map((prof) => {
                      const roles = roleHintByProfile.get(prof.id) ?? [];
                      const suffix =
                        roles.length > 0
                          ? `Sudah: ${roles.join(", ")}`
                          : USER_ROLE_LABEL[prof.role] ?? prof.role;
                      return (
                        <SelectItem key={prof.id} value={prof.id}>
                          {prof.nama_lengkap} &mdash; {suffix}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              )}
              {form.formState.errors.profile_id && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.profile_id.message}
                </p>
              )}
            </div>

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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="jabatan">Jabatan / Posisi *</Label>
                <Input
                  id="jabatan"
                  placeholder="Contoh: Sales / Akuntan / Editor"
                  {...form.register("jabatan")}
                />
                {form.formState.errors.jabatan && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.jabatan.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="no_hp">No. HP</Label>
                <Input
                  id="no_hp"
                  placeholder="0812xxxxxxxx"
                  {...form.register("no_hp")}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="persentase_gaji">Pool Gaji (%)</Label>
                <Input
                  id="persentase_gaji"
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  {...form.register("persentase_gaji")}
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

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={submitting || profilesList.length === 0}
              >
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Atur Komposisi Gaji Cabang */}
      <Dialog open={komposisiOpen} onOpenChange={setKomposisiOpen}>
        <DialogContent preventOutsideClose className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Atur Komposisi Gaji Cabang</DialogTitle>
            <DialogDescription>
              Total persentase seluruh karyawan aktif dalam satu cabang wajib
              tepat 100% (karyawan boleh bernilai 0%).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Cabang</Label>
              <Select
                value={komposisiCabangId}
                items={branches.map((b) => ({
                  value: b.id,
                  label: b.nama_cabang,
                }))}
                onValueChange={(val) => {
                  if (val) loadKomposisiForBranch(val);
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
            </div>

            {activeBranchEmployees.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Tidak ada karyawan aktif di cabang ini.
              </p>
            ) : (
              <div className="max-h-[300px] space-y-2 overflow-y-auto rounded-md border p-3">
                {activeBranchEmployees.map((emp) => (
                  <div
                    key={emp.id}
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {emp.nama_karyawan}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {emp.jabatan || "Karyawan"}
                      </p>
                    </div>
                    <div className="flex w-28 items-center gap-1.5">
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min={0}
                        max={100}
                        placeholder="0"
                        value={komposisiMap[emp.id] ?? ""}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          setKomposisiMap((prev) => ({
                            ...prev,
                            [emp.id]: e.target.value,
                          }))
                        }
                      />
                      <span className="text-xs text-muted-foreground">%</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between rounded-md bg-muted px-3 py-2 text-sm">
              <span className="font-medium">Total Persentase Cabang:</span>
              <Badge variant={isKomposisiValid ? "default" : "destructive"}>
                {formatPersentase(komposisiTotal, 2)} / 100.00%
              </Badge>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setKomposisiOpen(false)}
            >
              Batal
            </Button>
            <Button
              onClick={() => setConfirmKomposisiOpen(true)}
              disabled={!isKomposisiValid || savingKomposisi}
            >
              {savingKomposisi && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Simpan Komposisi (100%)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmKomposisiOpen}
        onOpenChange={setConfirmKomposisiOpen}
        title="Simpan Komposisi Gaji Cabang?"
        description="Total persentase gaji karyawan aktif pada cabang ini telah tepat 100% dan akan digunakan pada perhitungan bagi hasil berikutnya."
        confirmLabel="Ya, Simpan"
        loading={savingKomposisi}
        onConfirm={saveKomposisi}
      />
    </div>
  );
}
