"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  ShieldAlert,
  UserCog,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLE_LABEL, USER_ROLES, type UserRole } from "@/lib/constants";
import type { Profile } from "@/types/database";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface ProfileRow extends Profile {
  cabang?: { nama_cabang: string } | null;
}

interface LinkedPemilik {
  id: string;
  profile_id: string | null;
}

interface LinkedKaryawan {
  id: string;
  profile_id: string | null;
  jabatan: string | null;
  is_active: boolean;
  cabang?: { nama_cabang: string } | null;
}

export default function AkunPenggunaPage() {
  const { branches, userProfile } = useBranch();
  const isOwner = userProfile?.role === USER_ROLES.OWNER;

  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [pemilikLinks, setPemilikLinks] = useState<LinkedPemilik[]>([]);
  const [karyawanLinks, setKaryawanLinks] = useState<LinkedKaryawan[]>([]);
  const [serviceRoleConfigured, setServiceRoleConfigured] = useState(true);
  const [loading, setLoading] = useState(true);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProfileRow | null>(null);
  const [namaLengkap, setNamaLengkap] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>(USER_ROLES.KARYAWAN);
  const [cabangId, setCabangId] = useState<string>("none");
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchAccounts = useCallback(async () => {
    if (!isOwner) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const supabase = createClient();

    const [
      { data: profData, error: profErr },
      { data: pmData },
      { data: karData },
      apiCheck,
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select("*, cabang(nama_cabang)")
        .order("nama_lengkap", { ascending: true }),
      supabase.from("pemilik").select("id, profile_id"),
      supabase
        .from("karyawan")
        .select("id, profile_id, jabatan, is_active, cabang(nama_cabang)"),
      fetch("/api/admin/users")
        .then((r) => r.json())
        .catch(() => ({ serviceRoleConfigured: true })),
    ]);

    if (profErr) {
      toast.error("Gagal memuat daftar akun: " + profErr.message);
    } else {
      setProfiles((profData ?? []) as unknown as ProfileRow[]);
    }

    setPemilikLinks((pmData ?? []) as LinkedPemilik[]);
    setKaryawanLinks((karData ?? []) as unknown as LinkedKaryawan[]);
    if (typeof apiCheck?.serviceRoleConfigured === "boolean") {
      setServiceRoleConfigured(apiCheck.serviceRoleConfigured);
    }
    setLoading(false);
  }, [isOwner]);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const roleMap = useMemo(() => {
    const pemilikSet = new Set<string>();
    for (const pm of pemilikLinks) {
      if (pm.profile_id) pemilikSet.add(pm.profile_id);
    }

    const karyawanByProfile = new Map<string, LinkedKaryawan[]>();
    for (const k of karyawanLinks) {
      if (!k.profile_id) continue;
      const list = karyawanByProfile.get(k.profile_id) ?? [];
      list.push(k);
      karyawanByProfile.set(k.profile_id, list);
    }

    return { pemilikSet, karyawanByProfile };
  }, [pemilikLinks, karyawanLinks]);

  function openCreate() {
    setEditing(null);
    setNamaLengkap("");
    setEmail("");
    setPassword("");
    setRole(USER_ROLES.KARYAWAN);
    setCabangId("none");
    setIsActive(true);
    setDialogOpen(true);
  }

  function openEdit(p: ProfileRow) {
    setEditing(p);
    setNamaLengkap(p.nama_lengkap);
    setEmail(p.email);
    setPassword("");
    setRole(p.role);
    setCabangId(p.cabang_id ?? "none");
    setIsActive(p.is_active);
    setDialogOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!namaLengkap.trim() || namaLengkap.trim().length < 2) {
      toast.error("Nama lengkap minimal 2 karakter.");
      return;
    }

    if (!editing) {
      if (!email.trim()) {
        toast.error("Email wajib diisi.");
        return;
      }
      if (password.length < 6) {
        toast.error("Password minimal 6 karakter.");
        return;
      }
    } else if (password.trim().length > 0 && password.trim().length < 6) {
      toast.error("Password baru minimal 6 karakter.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/admin/users", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editing
            ? {
                id: editing.id,
                nama_lengkap: namaLengkap.trim(),
                role,
                cabang_id: cabangId === "none" ? null : cabangId,
                is_active: isActive,
                ...(password.trim() ? { password: password.trim() } : {}),
              }
            : {
                nama_lengkap: namaLengkap.trim(),
                email: email.trim(),
                password,
                role,
                cabang_id: cabangId === "none" ? null : cabangId,
                is_active: isActive,
              }
        ),
      });

      const result = await response.json();
      if (!response.ok) {
        toast.error(result.error || "Gagal menyimpan data akun.");
        setSubmitting(false);
        return;
      }

      toast.success(
        editing
          ? "Data akun berhasil diperbarui dan disinkronkan."
          : "Akun pengguna baru berhasil dibuat."
      );
      setDialogOpen(false);
      await fetchAccounts();
    } catch {
      toast.error("Terjadi kesalahan jaringan saat menghubungi server.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!isOwner) {
    return (
      <Alert variant="destructive">
        <ShieldAlert className="h-4 w-4" />
        <AlertTitle>Akses Ditolak</AlertTitle>
        <AlertDescription>
          Halaman Manajemen Akun Pengguna hanya dapat diakses oleh Owner.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Akun Pengguna</h1>
          <p className="text-sm text-muted-foreground">
            Daftarkan akun orang terlebih dahulu agar Pemilik &amp; Karyawan
            selalu terhubung ke satu identitas yang sama.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Buat Akun Baru
        </Button>
      </div>

      {!serviceRoleConfigured && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>SUPABASE_SERVICE_ROLE_KEY Belum Diatur</AlertTitle>
          <AlertDescription>
            Tambahkan <code>SUPABASE_SERVICE_ROLE_KEY</code> di file{" "}
            <code>.env.local</code> lalu restart server agar Owner dapat membuat
            akun pengguna langsung dari menu ini.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserCog className="h-4 w-4 text-primary" />
            Daftar Akun Terdaftar
          </CardTitle>
          <CardDescription>
            Setiap akun di sini otomatis tersedia untuk dipilih di menu{" "}
            <strong>Pemilik</strong> dan <strong>Karyawan</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Mobile Card View */}
          <div className="space-y-3 md:hidden">
            {loading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Memuat daftar akun...
              </div>
            ) : profiles.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                Belum ada akun terdaftar.
              </div>
            ) : (
              profiles.map((p) => {
                const isPemilik = roleMap.pemilikSet.has(p.id);
                const karList = roleMap.karyawanByProfile.get(p.id) ?? [];
                return (
                  <div
                    key={`m-${p.id}`}
                    className="rounded-xl border bg-card p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">
                          {p.nama_lengkap}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {p.email}
                        </div>
                      </div>
                      <Badge
                        variant={p.is_active ? "default" : "secondary"}
                        className="shrink-0 text-[10px]"
                      >
                        {p.is_active ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <Badge variant="outline" className="text-[10px]">
                        {USER_ROLE_LABEL[p.role] ?? p.role}
                      </Badge>
                      {isPemilik && (
                        <Badge variant="secondary" className="text-[10px]">
                          Pemilik Modal
                        </Badge>
                      )}
                      {karList.map((k, idx) => (
                        <Badge
                          key={idx}
                          variant="secondary"
                          className="text-[10px]"
                        >
                          Karyawan: {k.jabatan || "Staff"}
                        </Badge>
                      ))}
                    </div>
                    <div className="border-t pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => openEdit(p)}
                      >
                        <Pencil className="mr-1 h-3 w-3" />
                        Edit Akun
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden overflow-x-auto rounded-md border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama &amp; Email</TableHead>
                  <TableHead>Role Login</TableHead>
                  <TableHead>Cabang Default</TableHead>
                  <TableHead>Peran Terdaftar (Pemilik / Karyawan)</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Memuat daftar akun...
                    </TableCell>
                  </TableRow>
                ) : profiles.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Belum ada akun terdaftar.
                    </TableCell>
                  </TableRow>
                ) : (
                  profiles.map((p) => {
                    const isPemilik = roleMap.pemilikSet.has(p.id);
                    const karList = roleMap.karyawanByProfile.get(p.id) ?? [];

                    return (
                      <TableRow key={p.id}>
                        <TableCell>
                          <div className="font-medium">{p.nama_lengkap}</div>
                          <div className="text-xs text-muted-foreground">
                            {p.email}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              p.role === USER_ROLES.OWNER
                                ? "default"
                                : "secondary"
                            }
                          >
                            {USER_ROLE_LABEL[p.role] ?? p.role}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm">
                          {p.cabang?.nama_cabang ?? (
                            <span className="text-muted-foreground">
                              Semua / Tidak dikunci
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {isPemilik && (
                              <Badge variant="outline" className="text-xs">
                                Pemilik Dividen
                              </Badge>
                            )}
                            {karList.map((k) => (
                              <Badge
                                key={k.id}
                                variant={k.is_active ? "secondary" : "outline"}
                                className="text-xs"
                              >
                                {k.jabatan || "Karyawan"}
                                {k.cabang?.nama_cabang
                                  ? ` (${k.cabang.nama_cabang})`
                                  : ""}
                              </Badge>
                            ))}
                            {!isPemilik && karList.length === 0 && (
                              <span className="text-xs text-muted-foreground">
                                Belum ditautkan
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={p.is_active ? "default" : "secondary"}>
                            {p.is_active ? "Aktif" : "Nonaktif"}
                          </Badge>
                        </TableCell>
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
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Dialog Tambah / Edit Akun */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4" />
              {editing ? "Edit Akun Pengguna" : "Buat Akun Pengguna Baru"}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "Perubahan nama otomatis disinkronkan ke data Pemilik dan Karyawan yang terhubung."
                : "Daftarkan akun baru agar dapat dipilih sebagai Pemilik maupun Karyawan."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="nama_lengkap_akun">Nama Lengkap</Label>
              <Input
                id="nama_lengkap_akun"
                placeholder="Contoh: Mufadhol"
                value={namaLengkap}
                onChange={(e) => setNamaLengkap(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email_akun">Email Login</Label>
              <Input
                id="email_akun"
                type="email"
                placeholder="nama@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={Boolean(editing)}
                required={!editing}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password_akun">
                {editing ? "Password Baru (Opsional)" : "Password Awal"}
              </Label>
              <Input
                id="password_akun"
                type="password"
                placeholder={
                  editing
                    ? "Kosongkan jika tidak ingin mengganti password"
                    : "Minimal 6 karakter"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required={!editing}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Role Akses</Label>
                <Select
                  value={role}
                  items={[
                    { value: USER_ROLES.KARYAWAN, label: "Karyawan" },
                    { value: USER_ROLES.ADMIN_CABANG, label: "Admin Cabang" },
                    { value: USER_ROLES.OWNER, label: "Owner" },
                  ]}
                  onValueChange={(val) => {
                    if (val) setRole(val as UserRole);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={USER_ROLES.KARYAWAN}>Karyawan</SelectItem>
                    <SelectItem value={USER_ROLES.ADMIN_CABANG}>
                      Admin Cabang
                    </SelectItem>
                    <SelectItem value={USER_ROLES.OWNER}>Owner</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Status Akun</Label>
                <Select
                  value={isActive ? "aktif" : "nonaktif"}
                  items={[
                    { value: "aktif", label: "Aktif" },
                    { value: "nonaktif", label: "Nonaktif" },
                  ]}
                  onValueChange={(val) => setIsActive(val === "aktif")}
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
              <Label>Cabang Default (Opsional)</Label>
              <Select
                value={cabangId}
                items={[
                  { value: "none", label: "Tidak dikunci ke 1 cabang" },
                  ...branches.map((b) => ({
                    value: b.id,
                    label: b.nama_cabang,
                  })),
                ]}
                onValueChange={(val) => {
                  if (val) setCabangId(val);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">
                    Tidak dikunci ke 1 cabang
                  </SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.nama_cabang}
                    </SelectItem>
                  ))}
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
              <Button
                type="submit"
                disabled={submitting || (!editing && !serviceRoleConfigured)}
              >
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? "Simpan Perubahan" : "Buat Akun"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
