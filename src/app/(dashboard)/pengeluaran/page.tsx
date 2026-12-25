"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Fuel, Loader2, Pencil, Plus, Receipt, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
import { formatPersentase, formatRupiah, formatTanggal } from "@/lib/formatters";
import {
  buildMonthOptions,
  matchesMonth,
  paginateItems,
} from "@/lib/table-utils";
import { TableToolbar } from "@/components/ui/table-toolbar";
import { TablePagination } from "@/components/ui/table-pagination";
import {
  hitungProporsiBensin,
  type ProdukRevenueInput,
} from "@/lib/finance-utils";
import { logActivity } from "@/lib/audit-log";
import type {
  Karyawan,
  KategoriPengeluaran,
  Pengeluaran,
} from "@/types/database";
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

const KATEGORI_LABEL: Record<KategoriPengeluaran, string> = {
  bensin: "Bensin / Transportasi",
  parkir: "Parkir",
  operasional_lain: "Operasional Lain",
};

interface AlokasiJoin {
  id: string;
  produk_id: string;
  proporsi_persen: number;
  nominal_alokasi: number;
  produk?: { nama_produk: string } | null;
}

interface PengeluaranRow extends Pengeluaran {
  cabang?: { nama_cabang: string } | null;
  karyawan?: { nama_karyawan: string } | null;
  pemesanan?: { kode_pemesanan: string } | null;
  alokasi_bensin_produk?: AlokasiJoin[];
}

export default function PengeluaranPage() {
  const { selectedBranchId, branches, userProfile } = useBranch();
  const isOwner = userProfile?.role === USER_ROLES.OWNER;
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;

  const [items, setItems] = useState<PengeluaranRow[]>([]);
  const [karyawanList, setKaryawanList] = useState<Karyawan[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter & Pagination
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [kategoriFilter, setKategoriFilter] = useState("ALL");
  const [sumberFilter, setSumberFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Dialog Tambah Pengeluaran
  const [dialogOpen, setDialogOpen] = useState(false);
  const [cabangId, setCabangId] = useState("");
  const [kategori, setKategori] = useState<KategoriPengeluaran>("bensin");
  const [nominalStr, setNominalStr] = useState<string>("");
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [penerimaId, setPenerimaId] = useState("");
  const [keterangan, setKeterangan] = useState("");
  const [produkRevenues, setProdukRevenues] = useState<ProdukRevenueInput[]>(
    []
  );
  const [submitting, setSubmitting] = useState(false);

  // Dialog Edit Pengeluaran Mandiri (Owner Only)
  const [editTarget, setEditTarget] = useState<PengeluaranRow | null>(null);
  const [editKategori, setEditKategori] =
    useState<KategoriPengeluaran>("bensin");
  const [editNominalStr, setEditNominalStr] = useState("");
  const [editTanggal, setEditTanggal] = useState("");
  const [editPenerimaId, setEditPenerimaId] = useState("");
  const [editKeterangan, setEditKeterangan] = useState("");
  const [editReason, setEditReason] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Dialog Hapus Pengeluaran Mandiri (Owner Only)
  const [deleteTarget, setDeleteTarget] = useState<PengeluaranRow | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    let pQuery = supabase
      .from("pengeluaran")
      .select(
        "*, cabang(nama_cabang), karyawan(nama_karyawan), pemesanan(kode_pemesanan), alokasi_bensin_produk(id, produk_id, proporsi_persen, nominal_alokasi, produk(nama_produk))"
      )
      .order("tanggal", { ascending: false })
      .order("created_at", { ascending: false });

    let kQuery = supabase
      .from("karyawan")
      .select("*")
      .eq("is_active", true)
      .order("nama_karyawan", { ascending: true });

    if (selectedBranchId !== "all") {
      pQuery = pQuery.eq("cabang_id", selectedBranchId);
      kQuery = kQuery.eq("cabang_id", selectedBranchId);
    }

    const [{ data: pData, error: pErr }, { data: kData }] =
      await Promise.all([pQuery, kQuery]);

    if (pErr) toast.error("Gagal memuat pengeluaran: " + pErr.message);

    setItems((pData ?? []) as unknown as PengeluaranRow[]);
    setKaryawanList((kData ?? []) as Karyawan[]);
    setLoading(false);
  }, [selectedBranchId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Ambil pendapatan acuan per produk di cabang terpilih saat modal bensin dibuka
  useEffect(() => {
    if (!dialogOpen || !cabangId || kategori !== "bensin") return;

    let cancelled = false;
    async function loadRevenues() {
      const supabase = createClient();
      const { data } = await supabase
        .from("pemesanan_item")
        .select(
          "produk_id, subtotal, produk(nama_produk), pemesanan!inner(cabang_id, status)"
        )
        .eq("pemesanan.cabang_id", cabangId)
        .in("pemesanan.status", ["sudah_dp", "berlangsung", "selesai"]);

      if (cancelled) return;

      const map = new Map<string, ProdukRevenueInput>();
      for (const row of (data ?? []) as unknown as Array<{
        produk_id: string;
        subtotal: number;
        produk: { nama_produk: string } | null;
      }>) {
        const cur = map.get(row.produk_id) ?? {
          produk_id: row.produk_id,
          nama_produk: row.produk?.nama_produk ?? "Produk",
          pendapatan: 0,
        };
        cur.pendapatan += Number(row.subtotal || 0);
        map.set(row.produk_id, cur);
      }

      setProdukRevenues(Array.from(map.values()));
    }

    loadRevenues();
    return () => {
      cancelled = true;
    };
  }, [dialogOpen, cabangId, kategori]);

  const branchEmployees = useMemo(
    () => karyawanList.filter((k) => k.cabang_id === cabangId),
    [karyawanList, cabangId]
  );

  const nominalNum = Number(nominalStr) || 0;

  const bensinPreview = useMemo(() => {
    if (kategori !== "bensin" || nominalNum <= 0) return [];
    return hitungProporsiBensin(nominalNum, produkRevenues);
  }, [kategori, nominalNum, produkRevenues]);

  function openCreate() {
    const defCab =
      selectedBranchId !== "all" ? selectedBranchId : branches[0]?.id ?? "";
    setCabangId(defCab);
    setKategori("bensin");
    setNominalStr("");
    setTanggal(new Date().toISOString().slice(0, 10));
    const firstEmp = karyawanList.find((k) => k.cabang_id === defCab)?.id ?? "";
    setPenerimaId(firstEmp);
    setKeterangan("");
    setDialogOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cabangId) {
      toast.error("Pilih cabang terlebih dahulu.");
      return;
    }
    if (nominalNum <= 0) {
      toast.error("Nominal harus lebih dari 0.");
      return;
    }
    if (kategori === "bensin" && !penerimaId) {
      toast.error(
        "Pengeluaran bensin wajib memilih penerima karyawan aktif cabang (Aturan 13)."
      );
      return;
    }

    setSubmitting(true);
    const supabase = createClient();

    const { data: expData, error: expErr } = await supabase
      .from("pengeluaran")
      .insert({
        cabang_id: cabangId,
        pemesanan_id: null,
        kategori,
        nominal: nominalNum,
        tanggal,
        penerima_karyawan_id: kategori === "bensin" ? penerimaId : null,
        keterangan: keterangan.trim() || null,
        sudah_dibayar: true,
        tanggal_bayar: new Date().toISOString(),
        created_by: userProfile?.id ?? null,
      })
      .select("id")
      .single();

    if (expErr || !expData) {
      setSubmitting(false);
      toast.error("Gagal mencatat pengeluaran: " + (expErr?.message ?? ""));
      return;
    }

    if (kategori === "bensin" && bensinPreview.length > 0) {
      const alokasiRows = bensinPreview.map((item) => ({
        pengeluaran_id: expData.id,
        produk_id: item.produk_id,
        pendapatan_produk_acuan: item.pendapatan_produk_acuan,
        proporsi_persen: item.proporsi_persen,
        nominal_alokasi: item.nominal_alokasi,
      }));
      await supabase.from("alokasi_bensin_produk").insert(alokasiRows);
    }

    // Sinkronisasi otomatis ke Kas Bisnis (mutasi keluar, saldo Kas boleh minus)
    const kategoriLabel =
      kategori === "bensin"
        ? "Bensin"
        : kategori === "parkir"
          ? "Parkir"
          : "Operasional Lain";
    const { error: kasErr } = await supabase.from("mutasi_kas").insert({
      cabang_id: cabangId,
      pembagian_hasil_id: null,
      pengeluaran_id: expData.id,
      jenis: "keluar",
      nominal: nominalNum,
      tanggal,
      keterangan: `[Pengeluaran ${kategoriLabel}] ${keterangan.trim() || "Pengeluaran operasional cabang"}`,
      created_by: userProfile?.id ?? null,
    });

    if (kasErr) {
      toast.warning(
        "Pengeluaran tercatat, namun gagal sinkron ke buku Kas: " +
          kasErr.message
      );
    } else {
      toast.success("Pengeluaran berhasil dicatat & saldo Kas diperbarui.");
    }

    await logActivity(supabase, {
      userProfile,
      cabangId,
      module: "pengeluaran",
      action: "create",
      entityId: expData.id,
      entityLabel: `${KATEGORI_LABEL[kategori]} (${formatTanggal(tanggal)})`,
      summary: `Mencatat pengeluaran mandiri ${KATEGORI_LABEL[kategori]} sebesar ${formatRupiah(nominalNum)}`,
      afterData: {
        kategori,
        nominal: nominalNum,
        tanggal,
        keterangan: keterangan.trim() || "-",
      },
    });

    setSubmitting(false);
    setDialogOpen(false);
    await fetchData();
  }

  function openEditDialog(row: PengeluaranRow) {
    if (!isOwner || row.pemesanan_id) return;
    setEditTarget(row);
    setEditKategori(row.kategori);
    setEditNominalStr(String(Number(row.nominal || 0)));
    setEditTanggal(row.tanggal);
    setEditPenerimaId(
      row.penerima_karyawan_id ??
        karyawanList.find((k) => k.cabang_id === row.cabang_id)?.id ??
        ""
    );
    setEditKeterangan(row.keterangan ?? "");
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
    if (nextNominal <= 0) {
      toast.error("Nominal pengeluaran harus lebih dari 0.");
      return;
    }
    if (editKategori === "bensin" && !editPenerimaId) {
      toast.error(
        "Pengeluaran bensin wajib memilih penerima karyawan aktif cabang."
      );
      return;
    }

    setSavingEdit(true);
    const supabase = createClient();

    try {
      const { error: updErr } = await supabase
        .from("pengeluaran")
        .update({
          kategori: editKategori,
          nominal: nextNominal,
          tanggal: editTanggal,
          penerima_karyawan_id:
            editKategori === "bensin" ? editPenerimaId : null,
          keterangan: editKeterangan.trim() || null,
        })
        .eq("id", editTarget.id);

      if (updErr) throw new Error(updErr.message);

      // Sinkronkan baris pasangan di mutasi_kas berdasarkan pengeluaran_id
      const kategoriLabel =
        editKategori === "bensin"
          ? "Bensin"
          : editKategori === "parkir"
            ? "Parkir"
            : "Operasional Lain";
      const nextKasKet = `[Pengeluaran ${kategoriLabel}] ${editKeterangan.trim() || "Pengeluaran operasional cabang"}`;

      const { data: linkedKas } = await supabase
        .from("mutasi_kas")
        .select("id")
        .eq("pengeluaran_id", editTarget.id);

      if (linkedKas && linkedKas.length > 0) {
        const { error: kasUpdErr } = await supabase
          .from("mutasi_kas")
          .update({
            nominal: nextNominal,
            tanggal: editTanggal,
            keterangan: nextKasKet,
          })
          .eq("pengeluaran_id", editTarget.id);
        if (kasUpdErr) {
          toast.warning(
            "Pengeluaran diperbarui, namun gagal menyinkronkan mutasi Kas: " +
              kasUpdErr.message
          );
        }
      } else {
        toast.warning(
          "Pengeluaran lama ini belum tertaut ke mutasi Kas. Jika perlu, sesuaikan juga baris Kas terkait di menu Kas."
        );
      }

      // Sinkronkan alokasi_bensin_produk
      await supabase
        .from("alokasi_bensin_produk")
        .delete()
        .eq("pengeluaran_id", editTarget.id);

      if (editKategori === "bensin") {
        const { data: revData } = await supabase
          .from("pemesanan_item")
          .select(
            "produk_id, subtotal, produk(nama_produk), pemesanan!inner(cabang_id, status)"
          )
          .eq("pemesanan.cabang_id", editTarget.cabang_id)
          .in("pemesanan.status", ["sudah_dp", "berlangsung", "selesai"]);

        const revMap = new Map<string, ProdukRevenueInput>();
        for (const row of (revData ?? []) as unknown as Array<{
          produk_id: string;
          subtotal: number;
          produk: { nama_produk: string } | null;
        }>) {
          const cur = revMap.get(row.produk_id) ?? {
            produk_id: row.produk_id,
            nama_produk: row.produk?.nama_produk ?? "Produk",
            pendapatan: 0,
          };
          cur.pendapatan += Number(row.subtotal || 0);
          revMap.set(row.produk_id, cur);
        }

        const nextAlokasi = hitungProporsiBensin(
          nextNominal,
          Array.from(revMap.values())
        );
        if (nextAlokasi.length > 0) {
          await supabase.from("alokasi_bensin_produk").insert(
            nextAlokasi.map((al) => ({
              pengeluaran_id: editTarget.id,
              produk_id: al.produk_id,
              pendapatan_produk_acuan: al.pendapatan_produk_acuan,
              proporsi_persen: al.proporsi_persen,
              nominal_alokasi: al.nominal_alokasi,
            }))
          );
        }
      }

      await logActivity(supabase, {
        userProfile,
        cabangId: editTarget.cabang_id,
        module: "pengeluaran",
        action: "edit",
        entityId: editTarget.id,
        entityLabel: `${KATEGORI_LABEL[editKategori]} (${formatTanggal(editTanggal)})`,
        summary: `Mengedit pengeluaran mandiri (${formatRupiah(editTarget.nominal)} → ${formatRupiah(nextNominal)})`,
        reason,
        beforeData: {
          kategori: editTarget.kategori,
          nominal: Number(editTarget.nominal),
          tanggal: editTarget.tanggal,
          keterangan: editTarget.keterangan ?? "-",
        },
        afterData: {
          kategori: editKategori,
          nominal: nextNominal,
          tanggal: editTanggal,
          keterangan: editKeterangan.trim() || "-",
        },
      });

      toast.success("Pengeluaran mandiri berhasil diperbarui & disinkronkan.");
      setEditTarget(null);
      setEditReason("");
      await fetchData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memperbarui pengeluaran."
      );
    } finally {
      setSavingEdit(false);
    }
  }

  function openDeleteDialog(row: PengeluaranRow) {
    if (!isOwner || row.pemesanan_id) return;
    setDeleteTarget(row);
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

    try {
      await supabase
        .from("alokasi_bensin_produk")
        .delete()
        .eq("pengeluaran_id", deleteTarget.id);

      const { error: delErr } = await supabase
        .from("pengeluaran")
        .delete()
        .eq("id", deleteTarget.id);

      if (delErr) throw new Error(delErr.message);

      await logActivity(supabase, {
        userProfile,
        cabangId: deleteTarget.cabang_id,
        module: "pengeluaran",
        action: "delete",
        entityId: deleteTarget.id,
        entityLabel: `${KATEGORI_LABEL[deleteTarget.kategori]} (${formatTanggal(deleteTarget.tanggal)})`,
        summary: `Menghapus pengeluaran mandiri ${KATEGORI_LABEL[deleteTarget.kategori]} sebesar ${formatRupiah(deleteTarget.nominal)}`,
        reason,
        beforeData: {
          kategori: deleteTarget.kategori,
          nominal: Number(deleteTarget.nominal),
          tanggal: deleteTarget.tanggal,
          keterangan: deleteTarget.keterangan ?? "-",
          cabang: deleteTarget.cabang?.nama_cabang ?? "-",
        },
        afterData: null,
      });

      toast.success(
        "Pengeluaran mandiri dihapus & saldo Kas terkait otomatis diperbarui."
      );
      setDeleteTarget(null);
      setDeleteReason("");
      await fetchData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menghapus pengeluaran."
      );
    } finally {
      setDeleting(false);
    }
  }

  const monthOptions = useMemo(
    () => buildMonthOptions(items.map((i) => i.tanggal)),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (!matchesMonth(item.tanggal, monthFilter)) return false;
      if (kategoriFilter !== "ALL" && item.kategori !== kategoriFilter) {
        return false;
      }
      if (sumberFilter === "mandiri" && item.pemesanan_id !== null) {
        return false;
      }
      if (sumberFilter === "transaksi" && item.pemesanan_id === null) {
        return false;
      }
      if (q) {
        const hay = [
          item.keterangan ?? "",
          KATEGORI_LABEL[item.kategori],
          item.pemesanan?.kode_pemesanan ?? "",
          item.karyawan?.nama_karyawan ?? "",
          item.cabang?.nama_cabang ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, search, monthFilter, kategoriFilter, sumberFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, monthFilter, kategoriFilter, sumberFilter]);

  const paginatedItems = useMemo(
    () => paginateItems(filteredItems, page, pageSize),
    [filteredItems, page, pageSize]
  );

  const filteredNominalTotal = useMemo(
    () => filteredItems.reduce((acc, i) => acc + Number(i.nominal || 0), 0),
    [filteredItems]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Pengeluaran Operasional
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Catat biaya bensin (wajib penerima karyawan + alokasi proporsional
            produk), parkir, dan operasional lain.
          </p>
        </div>
        {canManage && (
          <Button className="w-full sm:w-auto" onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Tambah Pengeluaran
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Receipt className="h-4 w-4" />
            Riwayat Pengeluaran ({filteredItems.length})
          </CardTitle>
          <CardDescription>
            Pengeluaran bensin otomatis dialokasikan proporsional berdasarkan
            pendapatan produk cabang (Aturan 14).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TableToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari keterangan, kategori, kode nota, penerima..."
            monthValue={monthFilter}
            onMonthChange={setMonthFilter}
            monthOptions={monthOptions}
            totalFiltered={filteredItems.length}
            totalAll={items.length}
            hasActiveFilter={
              search.trim() !== "" ||
              monthFilter !== "ALL" ||
              kategoriFilter !== "ALL" ||
              sumberFilter !== "ALL"
            }
            onReset={() => {
              setSearch("");
              setMonthFilter("ALL");
              setKategoriFilter("ALL");
              setSumberFilter("ALL");
            }}
            summaryExtra={
              filteredItems.length > 0 ? (
                <span>
                  • Total sesuai filter:{" "}
                  <strong className="text-foreground">
                    {formatRupiah(filteredNominalTotal)}
                  </strong>
                </span>
              ) : null
            }
            extraFilters={
              <>
                <div className="w-full sm:w-40">
                  <Select
                    value={kategoriFilter}
                    items={[
                      { value: "ALL", label: "Semua Kategori" },
                      { value: "bensin", label: "Bensin" },
                      { value: "parkir", label: "Parkir" },
                      { value: "operasional_lain", label: "Operasional Lain" },
                    ]}
                    onValueChange={(v) => setKategoriFilter(v ?? "ALL")}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Semua Kategori" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Semua Kategori</SelectItem>
                      <SelectItem value="bensin">Bensin</SelectItem>
                      <SelectItem value="parkir">Parkir</SelectItem>
                      <SelectItem value="operasional_lain">
                        Operasional Lain
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-full sm:w-40">
                  <Select
                    value={sumberFilter}
                    items={[
                      { value: "ALL", label: "Semua Sumber" },
                      { value: "mandiri", label: "Mandiri" },
                      { value: "transaksi", label: "Dari Transaksi" },
                    ]}
                    onValueChange={(v) => setSumberFilter(v ?? "ALL")}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Semua Sumber" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Semua Sumber</SelectItem>
                      <SelectItem value="mandiri">Mandiri</SelectItem>
                      <SelectItem value="transaksi">Dari Transaksi</SelectItem>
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
                Memuat data pengeluaran...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                {items.length === 0
                  ? "Belum ada catatan pengeluaran."
                  : "Tidak ada pengeluaran yang cocok dengan filter."}
              </div>
            ) : (
              paginatedItems.map((item) => (
                <div
                  key={`m-${item.id}`}
                  className="rounded-xl border bg-card p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={
                          item.kategori === "bensin" ? "default" : "secondary"
                        }
                        className="text-[10px]"
                      >
                        {KATEGORI_LABEL[item.kategori]}
                      </Badge>
                      {item.pemesanan_id ? (
                        <Badge variant="outline" className="text-[10px]">
                          Dari Transaksi
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">
                          Mandiri
                        </Badge>
                      )}
                    </div>
                    <div className="text-sm font-bold tabular-nums shrink-0">
                      {formatRupiah(item.nominal)}
                    </div>
                  </div>

                  <div className="text-muted-foreground space-y-0.5">
                    <div>
                      {formatTanggal(item.tanggal)} •{" "}
                      {item.cabang?.nama_cabang ?? "-"}
                      {item.karyawan?.nama_karyawan
                        ? ` • Penerima: ${item.karyawan.nama_karyawan}`
                        : ""}
                    </div>
                    {item.pemesanan?.kode_pemesanan && (
                      <div className="font-mono text-[11px]">
                        Transaksi: {item.pemesanan.kode_pemesanan}
                      </div>
                    )}
                    {item.keterangan && (
                      <div className="text-foreground break-words">
                        {item.keterangan}
                      </div>
                    )}
                  </div>

                  {isOwner && !item.pemesanan_id && (
                    <div className="flex items-center gap-2 border-t pt-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => openEditDialog(item)}
                      >
                        <Pencil className="mr-1 h-3 w-3" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-xs border-red-200 text-red-600"
                        onClick={() => openDeleteDialog(item)}
                      >
                        <Trash2 className="mr-1 h-3 w-3" />
                        Hapus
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
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Cabang</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead>Penerima (Bensin)</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                  <TableHead>Alokasi Produk / Keterangan</TableHead>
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
                      Memuat data pengeluaran...
                    </TableCell>
                  </TableRow>
                ) : filteredItems.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={isOwner ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      {items.length === 0
                        ? "Belum ada catatan pengeluaran."
                        : "Tidak ada pengeluaran yang cocok dengan filter."}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="text-xs">
                        {formatTanggal(item.tanggal)}
                      </TableCell>
                      <TableCell>{item.cabang?.nama_cabang ?? "-"}</TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <Badge
                            variant={
                              item.kategori === "bensin"
                                ? "default"
                                : "secondary"
                            }
                          >
                            {KATEGORI_LABEL[item.kategori]}
                          </Badge>
                          {item.pemesanan?.kode_pemesanan && (
                            <span className="font-mono text-[10px] text-muted-foreground">
                              Transaksi: {item.pemesanan.kode_pemesanan}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {item.karyawan?.nama_karyawan ?? "-"}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatRupiah(item.nominal)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {item.alokasi_bensin_produk &&
                        item.alokasi_bensin_produk.length > 0 ? (
                          <div className="space-y-0.5">
                            {item.alokasi_bensin_produk.map((al) => (
                              <div key={al.id}>
                                {al.produk?.nama_produk ?? "Produk"}:{" "}
                                <span className="font-medium">
                                  {formatPersentase(al.proporsi_persen, 1)} (
                                  {formatRupiah(al.nominal_alokasi)})
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">
                            {item.keterangan || "-"}
                          </span>
                        )}
                      </TableCell>
                      {isOwner && (
                        <TableCell className="text-right">
                          {item.pemesanan_id ? (
                            <Badge
                              variant="outline"
                              className="text-[10px] text-muted-foreground"
                              title="Dikelola melalui halaman Transaksi / Pembagian Hasil agar tetap sinkron."
                            >
                              Dari Transaksi
                            </Badge>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => openEditDialog(item)}
                              >
                                <Pencil className="mr-1 h-3 w-3" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                                onClick={() => openDeleteDialog(item)}
                              >
                                <Trash2 className="mr-1 h-3 w-3" />
                                Hapus
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <TablePagination
            currentPage={page}
            totalItems={filteredItems.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          preventOutsideClose
          className="max-h-[90vh] overflow-y-auto sm:max-w-lg"
        >
          <DialogHeader>
            <DialogTitle>Tambah Pengeluaran</DialogTitle>
            <DialogDescription>
              Kategori Bensin wajib memilih penerima karyawan aktif cabang.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Cabang</Label>
                <Select
                  value={cabangId}
                  items={branches.map((b) => ({
                    value: b.id,
                    label: b.nama_cabang,
                  }))}
                  onValueChange={(val) => {
                    if (!val) return;
                    setCabangId(val);
                    const first =
                      karyawanList.find((k) => k.cabang_id === val)?.id ?? "";
                    setPenerimaId(first);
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

              <div className="space-y-1.5">
                <Label>Kategori</Label>
                <Select
                  value={kategori}
                  items={[
                    { value: "bensin", label: "Bensin / Transportasi" },
                    { value: "parkir", label: "Parkir" },
                    { value: "operasional_lain", label: "Operasional Lain" },
                  ]}
                  onValueChange={(val) => {
                    if (val) setKategori(val as KategoriPengeluaran);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bensin">
                      Bensin / Transportasi
                    </SelectItem>
                    <SelectItem value="parkir">Parkir</SelectItem>
                    <SelectItem value="operasional_lain">
                      Operasional Lain
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {kategori === "bensin" && (
              <div className="space-y-1.5">
                <Label>Penerima Bensin (Karyawan Aktif Cabang)</Label>
                <Select
                  value={penerimaId}
                  items={branchEmployees.map((k) => ({
                    value: k.id,
                    label: `${k.nama_karyawan} (${k.jabatan || "Karyawan"})`,
                  }))}
                  onValueChange={(val) => val && setPenerimaId(val)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih karyawan penerima" />
                  </SelectTrigger>
                  <SelectContent>
                    {branchEmployees.map((k) => (
                      <SelectItem key={k.id} value={k.id}>
                        {k.nama_karyawan} ({k.jabatan || "Karyawan"})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="nominal_exp">Nominal (Rp)</Label>
                <Input
                  id="nominal_exp"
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
                <Label htmlFor="tgl_exp">Tanggal</Label>
                <Input
                  id="tgl_exp"
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  required
                />
              </div>
            </div>

            {kategori === "bensin" && bensinPreview.length > 0 && (
              <div className="space-y-2 rounded-md border bg-muted/30 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold">
                  <Fuel className="h-3.5 w-3.5" />
                  Preview Alokasi Proporsional per Produk:
                </div>
                {bensinPreview.map((item) => (
                  <div
                    key={item.produk_id}
                    className="flex items-center justify-between"
                  >
                    <span>
                      {item.nama_produk} (
                      {formatPersentase(item.proporsi_persen, 1)})
                    </span>
                    <span className="font-medium">
                      {formatRupiah(item.nominal_alokasi)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {kategori === "bensin" && bensinPreview.length === 0 && (
              <p className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                Belum ada pendapatan produk acuan di cabang ini. Pengeluaran
                bensin tetap dicatat tanpa pembebanan proporsional produk.
              </p>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="ket_exp">Keterangan</Label>
              <Textarea
                id="ket_exp"
                rows={2}
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Catatan pengeluaran"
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
                Simpan Pengeluaran
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Edit Pengeluaran Mandiri (Khusus Owner) */}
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
            <DialogTitle>Edit Pengeluaran Mandiri</DialogTitle>
            <DialogDescription>
              Perubahan akan otomatis memperbarui baris mutasi Kas terkait dan
              dicatat di Riwayat Aktivitas.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Kategori</Label>
                <Select
                  value={editKategori}
                  items={[
                    { value: "bensin", label: "Bensin / Transportasi" },
                    { value: "parkir", label: "Parkir" },
                    { value: "operasional_lain", label: "Operasional Lain" },
                  ]}
                  onValueChange={(v) =>
                    v && setEditKategori(v as KategoriPengeluaran)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bensin">
                      Bensin / Transportasi
                    </SelectItem>
                    <SelectItem value="parkir">Parkir</SelectItem>
                    <SelectItem value="operasional_lain">
                      Operasional Lain
                    </SelectItem>
                  </SelectContent>
                </Select>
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

            {editKategori === "bensin" && editTarget && (
              <div className="space-y-1">
                <Label>Penerima Bensin *</Label>
                <Select
                  value={editPenerimaId}
                  items={karyawanList
                    .filter((k) => k.cabang_id === editTarget.cabang_id)
                    .map((k) => ({
                      value: k.id,
                      label: `${k.nama_karyawan} (${k.jabatan || "Karyawan"})`,
                    }))}
                  onValueChange={(v) => v && setEditPenerimaId(v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih karyawan penerima" />
                  </SelectTrigger>
                  <SelectContent>
                    {karyawanList
                      .filter((k) => k.cabang_id === editTarget.cabang_id)
                      .map((k) => (
                        <SelectItem key={k.id} value={k.id}>
                          {k.nama_karyawan} ({k.jabatan || "Karyawan"})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}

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
              <Label>Keterangan</Label>
              <Textarea
                rows={2}
                value={editKeterangan}
                onChange={(e) => setEditKeterangan(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="edit-exp-reason">Alasan Perubahan *</Label>
              <Textarea
                id="edit-exp-reason"
                rows={2}
                placeholder="Minimal 5 karakter, misal: Salah ketik nominal bensin..."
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

      {/* Dialog Hapus Pengeluaran Mandiri (Khusus Owner) */}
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
              Hapus Pengeluaran Mandiri?
            </DialogTitle>
            <DialogDescription>
              Pengeluaran{" "}
              <strong>
                {deleteTarget ? KATEGORI_LABEL[deleteTarget.kategori] : ""}
              </strong>{" "}
              sebesar{" "}
              <strong>{formatRupiah(deleteTarget?.nominal ?? 0)}</strong> akan
              dihapus permanen.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm">
            <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
              Baris mutasi Kas pasangannya (yang dibuat setelah migrasi 012)
              akan <strong>otomatis ikut terhapus</strong> sehingga saldo Kas
              langsung kembali akurat. Untuk data lama sebelum migrasi 012,
              periksa juga di menu Kas bila diperlukan.
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="delete-exp-reason">Alasan Penghapusan *</Label>
              <Textarea
                id="delete-exp-reason"
                rows={3}
                placeholder="Minimal 5 karakter, misal: Salah input pengeluaran ganda..."
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                disabled={deleting}
              />
            </div>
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
              Ya, Hapus Pengeluaran
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
