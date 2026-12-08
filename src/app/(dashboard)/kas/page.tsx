"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Loader2,
  Minus,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
import { formatRupiah, formatTanggal } from "@/lib/formatters";
import type { MutasiKas } from "@/types/database";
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
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;

  const [rows, setRows] = useState<MutasiKasRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [cabangId, setCabangId] = useState("");
  const [nominalStr, setNominalStr] = useState<string>("");
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [keterangan, setKeterangan] = useState("");
  const [submitting, setSubmitting] = useState(false);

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

  function openOutDialog() {
    const defCab =
      selectedBranchId !== "all" ? selectedBranchId : branches[0]?.id ?? "";
    setCabangId(defCab);
    setNominalStr("");
    setTanggal(new Date().toISOString().slice(0, 10));
    setKeterangan("");
    setDialogOpen(true);
  }

  async function handleSubmitOut(e: React.FormEvent) {
    e.preventDefault();
    const nominalNum = Number(nominalStr) || 0;
    if (!cabangId || nominalNum <= 0 || !keterangan.trim()) {
      toast.error("Lengkapi cabang, nominal, dan keterangan pengeluaran kas.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { error } = await supabase.from("mutasi_kas").insert({
      cabang_id: cabangId,
      jenis: "keluar",
      nominal: nominalNum,
      tanggal,
      keterangan: keterangan.trim(),
      created_by: userProfile?.id ?? null,
    });

    setSubmitting(false);

    if (error) {
      toast.error("Gagal mencatat mutasi keluar kas: " + error.message);
      return;
    }

    toast.success("Penggunaan kas bisnis berhasil dicatat.");
    setDialogOpen(false);
    await fetchKas();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Kas Bisnis (5%)</h1>
          <p className="text-sm text-muted-foreground">
            Buku besar saldo kas perusahaan dari alokasi 5% transaksi selesai
            dan mutasi penggunaannya.
          </p>
        </div>
        {canManage && (
          <Button variant="outline" onClick={openOutDialog}>
            <Minus className="mr-2 h-4 w-4" />
            Catat Penggunaan Kas
          </Button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Saldo Kas Bisnis
            </CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatRupiah(summary.saldo)}
            </div>
            <p className="text-xs text-muted-foreground">
              Saldo bersih sesuai filter cabang
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Total Kas Masuk (5%)
            </CardTitle>
            <ArrowDownCircle className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">
              {formatRupiah(summary.masuk)}
            </div>
            <p className="text-xs text-muted-foreground">
              Akumulasi dari pembagian hasil
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Total Kas Keluar
            </CardTitle>
            <ArrowUpCircle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              {formatRupiah(summary.keluar)}
            </div>
            <p className="text-xs text-muted-foreground">
              Penggunaan dana kas bisnis
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Riwayat Mutasi Kas ({rows.length})
          </CardTitle>
          <CardDescription>
            Setiap transaksi selesai otomatis menambah mutasi masuk 5% ke kas
            cabang terkait.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Cabang</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Referensi Transaksi</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                  <TableHead>Keterangan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Memuat mutasi kas...
                    </TableCell>
                  </TableRow>
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Belum ada mutasi kas.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((r) => (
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
                      <TableCell className="font-mono text-xs">
                        {r.pembagian_hasil?.pemesanan?.kode_pemesanan ?? "-"}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatRupiah(r.nominal)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Catat Penggunaan Kas Bisnis</DialogTitle>
            <DialogDescription>
              Kurangi saldo kas cabang untuk kebutuhan darurat / investasi
              perusahaan.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitOut} className="space-y-4">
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
              <Label htmlFor="ket_kas">Keterangan (Wajib)</Label>
              <Textarea
                id="ket_kas"
                rows={2}
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Contoh: Pembelian baterai cadangan HT"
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
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan Mutasi Keluar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
