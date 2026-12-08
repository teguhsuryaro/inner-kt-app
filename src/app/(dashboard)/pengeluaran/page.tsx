"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Fuel, Loader2, Plus, Receipt } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
import { formatPersentase, formatRupiah, formatTanggal } from "@/lib/formatters";
import {
  hitungProporsiBensin,
  type ProdukRevenueInput,
} from "@/lib/finance-utils";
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
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;

  const [items, setItems] = useState<PengeluaranRow[]>([]);
  const [karyawanList, setKaryawanList] = useState<Karyawan[]>([]);
  const [loading, setLoading] = useState(true);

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

    setSubmitting(false);
    setDialogOpen(false);
    await fetchData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Pengeluaran Operasional
          </h1>
          <p className="text-sm text-muted-foreground">
            Catat biaya bensin (wajib penerima karyawan + alokasi proporsional
            produk), parkir, dan operasional lain.
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Tambah Pengeluaran
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Receipt className="h-4 w-4" />
            Riwayat Pengeluaran ({items.length})
          </CardTitle>
          <CardDescription>
            Pengeluaran bensin otomatis dialokasikan proporsional berdasarkan
            pendapatan produk cabang (Aturan 14).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Cabang</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead>Penerima (Bensin)</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                  <TableHead>Alokasi Produk / Keterangan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Memuat data pengeluaran...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Belum ada catatan pengeluaran.
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item) => (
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
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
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
    </div>
  );
}
