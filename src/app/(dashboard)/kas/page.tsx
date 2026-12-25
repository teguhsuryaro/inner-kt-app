"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
import { formatRupiah, formatTanggal } from "@/lib/formatters";
import {
  buildMonthOptions,
  matchesMonth,
  paginateItems,
} from "@/lib/table-utils";
import { TableToolbar } from "@/components/ui/table-toolbar";
import { TablePagination } from "@/components/ui/table-pagination";
import { logActivity } from "@/lib/audit-log";
import type { JenisMutasiKas, MutasiKas } from "@/types/database";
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

interface MutasiKasRow extends MutasiKas {
  cabang?: { nama_cabang: string } | null;
  pembagian_hasil?: {
    pemesanan?: { kode_pemesanan: string } | null;
  } | null;
}

export default function KasPage() {
  const { selectedBranchId, branches, userProfile } = useBranch();
  const isOwner = userProfile?.role === USER_ROLES.OWNER;
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;

  const [rows, setRows] = useState<MutasiKasRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter & Pagination
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [jenisFilter, setJenisFilter] = useState("ALL");
  const [sumberFilter, setSumberFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<JenisMutasiKas>("keluar");
  const [cabangId, setCabangId] = useState("");
  const [nominalStr, setNominalStr] = useState<string>("");
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [keterangan, setKeterangan] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Dialog Edit Mutasi Kas Manual (Owner Only)
  const [editTarget, setEditTarget] = useState<MutasiKasRow | null>(null);
  const [editCabangId, setEditCabangId] = useState("");
  const [editJenis, setEditJenis] = useState<JenisMutasiKas>("keluar");
  const [editNominalStr, setEditNominalStr] = useState("");
  const [editTanggal, setEditTanggal] = useState("");
  const [editKeterangan, setEditKeterangan] = useState("");
  const [editReason, setEditReason] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Dialog Hapus Mutasi Kas Manual (Owner Only)
  const [deleteTarget, setDeleteTarget] = useState<MutasiKasRow | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState(false);

  const fetchKas = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    let query = supabase
      .from("mutasi_kas")
      .select(
        "*, cabang(nama_cabang), pembagian_hasil(pemesanan(kode_pemesanan))"
      )
      .order("tanggal", { ascending: false })
      .order("created_at", { ascending: false });

    if (selectedBranchId !== "all") {
      query = query.eq("cabang_id", selectedBranchId);
    }

    const { data, error } = await query;
    if (error) {
      toast.error("Gagal memuat mutasi kas: " + error.message);
    } else {
      setRows((data ?? []) as MutasiKasRow[]);
    }
    setLoading(false);
  }, [selectedBranchId]);

  useEffect(() => {
    fetchKas();
  }, [fetchKas]);

  const summary = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    for (const r of rows) {
      if (r.jenis === "masuk") masuk += Number(r.nominal || 0);
      else keluar += Number(r.nominal || 0);
    }
    return { masuk, keluar, saldo: masuk - keluar };
  }, [rows]);

  const monthOptions = useMemo(
    () => buildMonthOptions(rows.map((r) => r.tanggal)),
    [rows]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (!matchesMonth(r.tanggal, monthFilter)) return false;
      if (jenisFilter !== "ALL" && r.jenis !== jenisFilter) return false;
      if (sumberFilter === "manual" && (r.pembagian_hasil_id || r.pengeluaran_id)) {
        return false;
      }
      if (sumberFilter === "bagi_hasil" && !r.pembagian_hasil_id) return false;
      if (sumberFilter === "pengeluaran" && !r.pengeluaran_id) return false;
      if (q) {
        const hay = [
          r.keterangan ?? "",
          r.pembagian_hasil?.pemesanan?.kode_pemesanan ?? "",
          r.cabang?.nama_cabang ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, search, monthFilter, jenisFilter, sumberFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, monthFilter, jenisFilter, sumberFilter]);

  const paginatedRows = useMemo(
    () => paginateItems(filteredRows, page, pageSize),
    [filteredRows, page, pageSize]
  );

  const filteredNet = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    for (const r of filteredRows) {
      if (r.jenis === "masuk") masuk += Number(r.nominal || 0);
      else keluar += Number(r.nominal || 0);
    }
    return { masuk, keluar, net: masuk - keluar };
  }, [filteredRows]);

  const hasActiveFilter =
    search.trim() !== "" ||
    monthFilter !== "ALL" ||
    jenisFilter !== "ALL" ||
    sumberFilter !== "ALL";

  function openCreateDialog(mode: JenisMutasiKas) {
    const defCab =
      selectedBranchId !== "all" ? selectedBranchId : branches[0]?.id ?? "";
    setDialogMode(mode);
    setCabangId(defCab);
    setNominalStr("");
    setTanggal(new Date().toISOString().slice(0, 10));
    setKeterangan("");
    setDialogOpen(true);
  }

  async function handleSubmitMutasi(e: React.FormEvent) {
    e.preventDefault();
    const nominalNum = Number(nominalStr) || 0;
    const ket = keterangan.trim();
    if (!cabangId || nominalNum <= 0 || ket.length < 3) {
      toast.error(
        dialogMode === "masuk"
          ? "Lengkapi cabang, nominal (> 0), dan keterangan sumber kas masuk (min. 3 karakter)."
          : "Lengkapi cabang, nominal (> 0), dan keterangan penggunaan kas (min. 3 karakter)."
      );
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { data: kasRow, error } = await supabase
      .from("mutasi_kas")
      .insert({
        cabang_id: cabangId,
        jenis: dialogMode,
        nominal: nominalNum,
        tanggal,
        keterangan: ket,
        created_by: userProfile?.id ?? null,
      })
      .select("id")
      .single();

    setSubmitting(false);

    if (error) {
      toast.error(
        `Gagal mencatat mutasi ${dialogMode === "masuk" ? "kas masuk" : "keluar kas"}: ` +
          error.message
      );
      return;
    }

    const isMasuk = dialogMode === "masuk";
    await logActivity(supabase, {
      userProfile,
      cabangId,
      module: "kas",
      action: "create",
      entityId: kasRow?.id ?? null,
      entityLabel: `${isMasuk ? "Kas Masuk" : "Kas Keluar"} (${formatTanggal(tanggal)})`,
      summary: isMasuk
        ? `Mencatat kas masuk manual sebesar ${formatRupiah(nominalNum)}`
        : `Mencatat penggunaan kas manual sebesar ${formatRupiah(nominalNum)}`,
      afterData: {
        jenis: dialogMode,
        nominal: nominalNum,
        tanggal,
        keterangan: ket,
      },
    });

    toast.success(
      isMasuk
        ? "Kas masuk manual berhasil ditambahkan."
        : "Penggunaan kas bisnis berhasil dicatat."
    );
    setDialogOpen(false);
    await fetchKas();
  }

  function openEditDialog(r: MutasiKasRow) {
    if (!isOwner || r.pembagian_hasil_id || r.pengeluaran_id) return;
    setEditTarget(r);
    setEditCabangId(r.cabang_id);
    setEditJenis(r.jenis);
    setEditNominalStr(String(Number(r.nominal || 0)));
    setEditTanggal(r.tanggal);
    setEditKeterangan(r.keterangan ?? "");
    setEditReason("");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget || !isOwner) return;

    const reason = editReason.trim();
    if (reason.length < 5) {
      toast.error("Alasan perubahan wajib diisi (minimal 5 karakter).");
      return;
    }
    const nextNominal = Number(editNominalStr) || 0;
    if (!editCabangId || nextNominal <= 0 || !editKeterangan.trim()) {
      toast.error("Lengkapi cabang, nominal (> 0), dan keterangan.");
      return;
    }

    setSavingEdit(true);
    const supabase = createClient();

    const { error } = await supabase
      .from("mutasi_kas")
      .update({
        cabang_id: editCabangId,
        jenis: editJenis,
        nominal: nextNominal,
        tanggal: editTanggal,
        keterangan: editKeterangan.trim(),
      })
      .eq("id", editTarget.id);

    setSavingEdit(false);

    if (error) {
      toast.error("Gagal memperbarui mutasi kas: " + error.message);
      return;
    }

    await logActivity(supabase, {
      userProfile,
      cabangId: editCabangId,
      module: "kas",
      action: "edit",
      entityId: editTarget.id,
      entityLabel: `Mutasi Kas (${formatTanggal(editTanggal)})`,
      summary: `Mengedit mutasi kas manual (${formatRupiah(editTarget.nominal)} → ${formatRupiah(nextNominal)})`,
      reason,
      beforeData: {
        jenis: editTarget.jenis,
        nominal: Number(editTarget.nominal),
        tanggal: editTarget.tanggal,
        keterangan: editTarget.keterangan ?? "-",
      },
      afterData: {
        jenis: editJenis,
        nominal: nextNominal,
        tanggal: editTanggal,
        keterangan: editKeterangan.trim(),
      },
    });

    toast.success("Mutasi kas manual berhasil diperbarui.");
    setEditTarget(null);
    setEditReason("");
    await fetchKas();
  }

  function openDeleteDialog(r: MutasiKasRow) {
    if (!isOwner || r.pembagian_hasil_id || r.pengeluaran_id) return;
    setDeleteTarget(r);
    setDeleteReason("");
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !isOwner) return;
    const reason = deleteReason.trim();
    if (reason.length < 5) {
      toast.error("Alasan penghapusan wajib diisi (minimal 5 karakter).");
      return;
    }

    setDeleting(true);
    const supabase = createClient();

    const { error } = await supabase
      .from("mutasi_kas")
      .delete()
      .eq("id", deleteTarget.id);

    setDeleting(false);

    if (error) {
      toast.error("Gagal menghapus mutasi kas: " + error.message);
      return;
    }

    await logActivity(supabase, {
      userProfile,
      cabangId: deleteTarget.cabang_id,
      module: "kas",
      action: "delete",
      entityId: deleteTarget.id,
      entityLabel: `Mutasi Kas (${formatTanggal(deleteTarget.tanggal)})`,
      summary: `Menghapus mutasi kas manual (${deleteTarget.jenis}) sebesar ${formatRupiah(deleteTarget.nominal)}`,
      reason,
      beforeData: {
        jenis: deleteTarget.jenis,
        nominal: Number(deleteTarget.nominal),
        tanggal: deleteTarget.tanggal,
        keterangan: deleteTarget.keterangan ?? "-",
        cabang: deleteTarget.cabang?.nama_cabang ?? "-",
      },
      afterData: null,
    });

    toast.success("Mutasi kas manual berhasil dihapus.");
    setDeleteTarget(null);
    setDeleteReason("");
    await fetchKas();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Kas Bisnis
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Buku besar saldo kas perusahaan dari alokasi bagi hasil, kas masuk
            manual, dan mutasi penggunaannya.
          </p>
        </div>
        {canManage && (
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <Button
              variant="outline"
              className="w-full sm:w-auto border-emerald-300/80 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100/75 hover:text-emerald-900"
              onClick={() => openCreateDialog("masuk")}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Tambah Kas
            </Button>
            <Button
              variant="outline"
              className="w-full sm:w-auto border-rose-300/80 bg-rose-50/70 text-rose-800 hover:bg-rose-100/75 hover:text-rose-900"
              onClick={() => openCreateDialog("keluar")}
            >
              <Minus className="mr-1.5 h-4 w-4" />
              Pakai Kas
            </Button>
          </div>
        )}
      </div>

      <div className="grid gap-2.5 sm:gap-3 sm:grid-cols-3">
        <Card size="sm" className="kt-card-hover kt-wash-amber">
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-[11px] font-medium text-muted-foreground">
              Saldo Kas Bisnis
            </CardTitle>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/12 text-amber-800">
              <Wallet className="h-3.5 w-3.5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-lg sm:text-xl font-bold tabular-nums">
              {formatRupiah(summary.saldo)}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Saldo bersih sesuai filter cabang
            </p>
          </CardContent>
        </Card>

        <Card size="sm" className="kt-card-hover kt-wash-mint">
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-[11px] font-medium text-muted-foreground">
              Total Kas Masuk
            </CardTitle>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700">
              <ArrowDownCircle className="h-3.5 w-3.5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-lg sm:text-xl font-bold tabular-nums text-emerald-700">
              {formatRupiah(summary.masuk)}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Akumulasi bagi hasil &amp; kas masuk manual
            </p>
          </CardContent>
        </Card>

        <Card size="sm" className="kt-card-hover kt-wash-rose">
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-[11px] font-medium text-muted-foreground">
              Total Kas Keluar
            </CardTitle>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/10 text-rose-700">
              <ArrowUpCircle className="h-3.5 w-3.5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-lg sm:text-xl font-bold tabular-nums text-rose-700">
              {formatRupiah(summary.keluar)}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Penggunaan dana kas bisnis
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Riwayat Mutasi Kas ({filteredRows.length})
          </CardTitle>
          <CardDescription>
            Setiap transaksi selesai otomatis menambah mutasi masuk ke kas
            cabang terkait. Kartu saldo di atas selalu menampilkan saldo kas
            riil cabang aktif.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TableToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari keterangan, kode nota, cabang..."
            monthValue={monthFilter}
            onMonthChange={setMonthFilter}
            monthOptions={monthOptions}
            totalFiltered={filteredRows.length}
            totalAll={rows.length}
            hasActiveFilter={hasActiveFilter}
            onReset={() => {
              setSearch("");
              setMonthFilter("ALL");
              setJenisFilter("ALL");
              setSumberFilter("ALL");
            }}
            summaryExtra={
              hasActiveFilter ? (
                <span>
                  • Sesuai filter: Masuk{" "}
                  <strong className="text-emerald-600">
                    {formatRupiah(filteredNet.masuk)}
                  </strong>{" "}
                  / Keluar{" "}
                  <strong className="text-destructive">
                    {formatRupiah(filteredNet.keluar)}
                  </strong>
                </span>
              ) : null
            }
            extraFilters={
              <>
                <div className="w-full sm:w-36">
                  <Select
                    value={jenisFilter}
                    items={[
                      { value: "ALL", label: "Semua Jenis" },
                      { value: "masuk", label: "Masuk" },
                      { value: "keluar", label: "Keluar" },
                    ]}
                    onValueChange={(v) => setJenisFilter(v ?? "ALL")}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Semua Jenis" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Semua Jenis</SelectItem>
                      <SelectItem value="masuk">Masuk</SelectItem>
                      <SelectItem value="keluar">Keluar</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-full sm:w-44">
                  <Select
                    value={sumberFilter}
                    items={[
                      { value: "ALL", label: "Semua Sumber" },
                      { value: "manual", label: "Manual" },
                      { value: "bagi_hasil", label: "Auto: Bagi Hasil" },
                      { value: "pengeluaran", label: "Auto: Pengeluaran" },
                    ]}
                    onValueChange={(v) => setSumberFilter(v ?? "ALL")}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Semua Sumber" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Semua Sumber</SelectItem>
                      <SelectItem value="manual">Manual</SelectItem>
                      <SelectItem value="bagi_hasil">
                        Auto: Bagi Hasil
                      </SelectItem>
                      <SelectItem value="pengeluaran">
                        Auto: Pengeluaran
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            }
          />
          {/* Mobile Card View */}
          <div className="space-y-3 md:hidden">
            {loading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Memuat mutasi kas...
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                {rows.length === 0
                  ? "Belum ada mutasi kas."
                  : "Tidak ada mutasi kas yang cocok dengan filter."}
              </div>
            ) : (
              paginatedRows.map((r) => {
                const isAutoBagiHasil = Boolean(r.pembagian_hasil_id);
                const isAutoPengeluaran = Boolean(r.pengeluaran_id);
                const isManual = !isAutoBagiHasil && !isAutoPengeluaran;

                return (
                  <div
                    key={`m-${r.id}`}
                    className="rounded-xl border bg-card p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            r.jenis === "masuk" ? "default" : "destructive"
                          }
                          className="text-[10px]"
                        >
                          {r.jenis === "masuk" ? "Masuk" : "Keluar"}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {isAutoBagiHasil
                            ? "Auto: Bagi Hasil"
                            : isAutoPengeluaran
                              ? "Auto: Pengeluaran"
                              : "Manual"}
                        </Badge>
                      </div>
                      <div
                        className={`text-sm font-bold tabular-nums shrink-0 ${
                          r.jenis === "masuk"
                            ? "text-emerald-600"
                            : "text-destructive"
                        }`}
                      >
                        {r.jenis === "masuk" ? "+" : "−"}
                        {formatRupiah(r.nominal)}
                      </div>
                    </div>

                    <div className="text-muted-foreground space-y-0.5">
                      <div>
                        {formatTanggal(r.tanggal)} •{" "}
                        {r.cabang?.nama_cabang ?? "-"}
                        {r.pembagian_hasil?.pemesanan?.kode_pemesanan
                          ? ` • ${r.pembagian_hasil.pemesanan.kode_pemesanan}`
                          : ""}
                      </div>
                      <div className="text-foreground break-words">
                        {r.keterangan || "-"}
                      </div>
                    </div>

                    {isOwner && isManual && (
                      <div className="flex items-center gap-2 border-t pt-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-xs"
                          onClick={() => openEditDialog(r)}
                        >
                          <Pencil className="mr-1 h-3 w-3" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-xs border-red-200 text-red-600"
                          onClick={() => openDeleteDialog(r)}
                        >
                          <Trash2 className="mr-1 h-3 w-3" />
                          Hapus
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
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Cabang</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Sumber / Referensi</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                  <TableHead>Keterangan</TableHead>
                  {isOwner && (
                    <TableHead className="text-right">Aksi</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={isOwner ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Memuat mutasi kas...
                    </TableCell>
                  </TableRow>
                ) : filteredRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={isOwner ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      {rows.length === 0
                        ? "Belum ada mutasi kas."
                        : "Tidak ada mutasi kas yang cocok dengan filter."}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedRows.map((r) => {
                    const isAutoBagiHasil = Boolean(r.pembagian_hasil_id);
                    const isAutoPengeluaran = Boolean(r.pengeluaran_id);
                    const isManual = !isAutoBagiHasil && !isAutoPengeluaran;

                    return (
                      <TableRow key={r.id}>
                        <TableCell className="text-xs">
                          {formatTanggal(r.tanggal)}
                        </TableCell>
                        <TableCell>{r.cabang?.nama_cabang ?? "-"}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              r.jenis === "masuk" ? "default" : "destructive"
                            }
                          >
                            {r.jenis === "masuk" ? "Masuk" : "Keluar"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            {isAutoBagiHasil ? (
                              <Badge variant="outline" className="text-[10px]">
                                Auto: Bagi Hasil
                              </Badge>
                            ) : isAutoPengeluaran ? (
                              <Badge variant="outline" className="text-[10px]">
                                Auto: Pengeluaran
                              </Badge>
                            ) : (
                              <Badge
                                variant="secondary"
                                className="text-[10px]"
                              >
                                Manual
                              </Badge>
                            )}
                            {r.pembagian_hasil?.pemesanan?.kode_pemesanan && (
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {r.pembagian_hasil.pemesanan.kode_pemesanan}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatRupiah(r.nominal)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {r.keterangan || "-"}
                        </TableCell>
                        {isOwner && (
                          <TableCell className="text-right">
                            {isManual ? (
                              <div className="inline-flex items-center justify-end gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs"
                                  onClick={() => openEditDialog(r)}
                                >
                                  <Pencil className="mr-1 h-3 w-3" />
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                                  onClick={() => openDeleteDialog(r)}
                                >
                                  <Trash2 className="mr-1 h-3 w-3" />
                                  Hapus
                                </Button>
                              </div>
                            ) : (
                              <span
                                className="text-xs text-muted-foreground"
                                title={
                                  isAutoBagiHasil
                                    ? "Dikelola melalui Pembagian Hasil / Transaksi."
                                    : "Dikelola melalui halaman Pengeluaran."
                                }
                              >
                                Terkunci
                              </span>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
          <TablePagination
            currentPage={page}
            totalItems={filteredRows.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent preventOutsideClose className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {dialogMode === "masuk" ? (
                <>
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700">
                    <Plus className="h-3.5 w-3.5" />
                  </span>
                  <span>Catat Kas Masuk Manual</span>
                </>
              ) : (
                <>
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-rose-500/15 text-rose-700">
                    <Minus className="h-3.5 w-3.5" />
                  </span>
                  <span>Catat Penggunaan Kas</span>
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {dialogMode === "masuk"
                ? "Tambahkan dana ke saldo kas cabang dengan mencantumkan keterangan sumber dana yang jelas."
                : "Kurangi saldo kas cabang untuk kebutuhan darurat / operasional perusahaan."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitMutasi} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Cabang</Label>
              <Select
                value={cabangId}
                items={branches.map((b) => ({
                  value: b.id,
                  label: b.nama_cabang,
                }))}
                onValueChange={(val) => val && setCabangId(val)}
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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="nominal_kas">Nominal (Rp)</Label>
                <Input
                  id="nominal_kas"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  placeholder="0"
                  value={nominalStr}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setNominalStr(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tgl_kas">Tanggal</Label>
                <Input
                  id="tgl_kas"
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ket_kas">
                {dialogMode === "masuk"
                  ? "Sumber & Keterangan Kas Masuk (Wajib)"
                  : "Keterangan Penggunaan Kas (Wajib)"}
              </Label>
              <Textarea
                id="ket_kas"
                rows={3}
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder={
                  dialogMode === "masuk"
                    ? "Contoh: Suntikan dana kas awal dari Owner / Pengembalian sisa dana operasional"
                    : "Contoh: Pembelian baterai cadangan HT"
                }
                required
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
              <Button
                type="submit"
                disabled={submitting}
                className={
                  dialogMode === "masuk"
                    ? "bg-emerald-700 text-white hover:bg-emerald-800"
                    : "bg-rose-700 text-white hover:bg-rose-800"
                }
              >
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {dialogMode === "masuk"
                  ? "Simpan Kas Masuk"
                  : "Simpan Kas Keluar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Edit Mutasi Kas Manual (Khusus Owner) */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open && !savingEdit) {
            setEditTarget(null);
            setEditReason("");
          }
        }}
      >
        <DialogContent preventOutsideClose className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Mutasi Kas Manual</DialogTitle>
            <DialogDescription>
              Saldo kas akan otomatis dihitung ulang dan perubahan dicatat di
              Riwayat Aktivitas.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Cabang</Label>
                <Select
                  value={editCabangId}
                  items={branches.map((b) => ({
                    value: b.id,
                    label: b.nama_cabang,
                  }))}
                  onValueChange={(v) => v && setEditCabangId(v)}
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
              <div className="space-y-1">
                <Label>Jenis Mutasi</Label>
                <Select
                  value={editJenis}
                  items={[
                    { value: "masuk", label: "Masuk" },
                    { value: "keluar", label: "Keluar" },
                  ]}
                  onValueChange={(v) => v && setEditJenis(v as JenisMutasiKas)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="masuk">Masuk</SelectItem>
                    <SelectItem value="keluar">Keluar</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Nominal (Rp) *</Label>
                <Input
                  type="number"
                  min={1}
                  value={editNominalStr}
                  onChange={(e) => setEditNominalStr(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Tanggal *</Label>
                <Input
                  type="date"
                  value={editTanggal}
                  onChange={(e) => setEditTanggal(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Keterangan *</Label>
              <Textarea
                rows={2}
                value={editKeterangan}
                onChange={(e) => setEditKeterangan(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="edit-kas-reason">Alasan Perubahan *</Label>
              <Textarea
                id="edit-kas-reason"
                rows={2}
                placeholder="Minimal 5 karakter, misal: Koreksi nominal pembelian baterai..."
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                required
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={savingEdit}
                onClick={() => {
                  setEditTarget(null);
                  setEditReason("");
                }}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={savingEdit || editReason.trim().length < 5}
              >
                {savingEdit && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Simpan Perubahan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Hapus Mutasi Kas Manual (Khusus Owner) */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setDeleteTarget(null);
            setDeleteReason("");
          }
        }}
      >
        <DialogContent preventOutsideClose className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive">
              Hapus Mutasi Kas Manual?
            </DialogTitle>
            <DialogDescription>
              Mutasi kas ({deleteTarget?.jenis}) sebesar{" "}
              <strong>{formatRupiah(deleteTarget?.nominal ?? 0)}</strong> akan
              dihapus permanen dan saldo Kas langsung dihitung ulang.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="delete-kas-reason">Alasan Penghapusan *</Label>
            <Textarea
              id="delete-kas-reason"
              rows={3}
              placeholder="Minimal 5 karakter, misal: Salah catat mutasi kas ganda..."
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              disabled={deleting}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => {
                setDeleteTarget(null);
                setDeleteReason("");
              }}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting || deleteReason.trim().length < 5}
              onClick={handleConfirmDelete}
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Ya, Hapus Mutasi Kas
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
