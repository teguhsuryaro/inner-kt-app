"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  Ban,
  CreditCard,
  FileText,
  Loader2,
  Plus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import {
  STATUS_PEMESANAN_LABEL,
  USER_ROLES,
  type StatusPemesanan,
  type TipePembayaran,
} from "@/lib/constants";
import { formatRupiah, formatTanggalLengkap } from "@/lib/formatters";
import { checkStockAvailability } from "@/lib/rental-utils";
import type { MetodePembayaran, Pembayaran, Pemesanan } from "@/types/database";
import { NotaModal } from "@/components/modals/nota-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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

interface PemesananItemSimple {
  produk_id: string;
  jumlah_unit: number;
  produk?: { nama_produk: string } | null;
}

interface PemesananWithItems extends Pemesanan {
  customer?: { nama: string } | null;
  cabang?: { nama_cabang: string } | null;
  pemesanan_item?: PemesananItemSimple[];
}

interface PembayaranRow extends Pembayaran {
  pemesanan?: { kode_pemesanan: string; status: string } | null;
  cabang?: { nama_cabang: string } | null;
}

const JENIS_LABEL: Record<TipePembayaran, string> = {
  dp: "DP (Uang Muka)",
  cicilan: "Cicilan",
  pelunasan: "Pelunasan",
};

function PembayaranContent() {
  const searchParams = useSearchParams();
  const initialBookingId = searchParams.get("pemesanan_id") ?? "";

  const { selectedBranchId, userProfile } = useBranch();
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;

  const [bookings, setBookings] = useState<PemesananWithItems[]>([]);
  const [payments, setPayments] = useState<PembayaranRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [affectedWaitingCodes, setAffectedWaitingCodes] = useState<string[]>(
    []
  );

  // Dialog Input Pembayaran
  const [payOpen, setPayOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState(initialBookingId);
  const [jenis, setJenis] = useState<TipePembayaran>("dp");
  const [metode, setMetode] = useState<MetodePembayaran>("transfer");
  const [nominalStr, setNominalStr] = useState<string>("");
  const [tanggalBayar, setTanggalBayar] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [keterangan, setKeterangan] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notaPemesananId, setNotaPemesananId] = useState<string | null>(null);

  // Dialog Pembatalan Customer (DP Hangus)
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<PemesananWithItems | null>(
    null
  );
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    let bQuery = supabase
      .from("pemesanan")
      .select(
        "*, customer(nama), cabang(nama_cabang), pemesanan_item(produk_id, jumlah_unit, produk(nama_produk))"
      )
      .in("status", ["menunggu_dp", "sudah_dp", "berlangsung"])
      .gt("total_biaya", 0)
      .order("created_at", { ascending: false });

    let pQuery = supabase
      .from("pembayaran")
      .select("*, pemesanan(kode_pemesanan, status), cabang(nama_cabang)")
      .order("tanggal_bayar", { ascending: false });

    if (selectedBranchId !== "all") {
      bQuery = bQuery.eq("cabang_id", selectedBranchId);
      pQuery = pQuery.eq("cabang_id", selectedBranchId);
    }

    const [{ data: bData, error: bErr }, { data: pData, error: pErr }] =
      await Promise.all([bQuery, pQuery]);

    if (bErr) toast.error("Gagal memuat pemesanan aktif: " + bErr.message);
    if (pErr) toast.error("Gagal memuat riwayat pembayaran: " + pErr.message);

    setBookings((bData ?? []) as PemesananWithItems[]);
    setPayments((pData ?? []) as PembayaranRow[]);
    setLoading(false);
  }, [selectedBranchId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Jika dibuka dari link /pemesanan?pemesanan_id=xxx
  useEffect(() => {
    if (initialBookingId && bookings.length > 0) {
      const target = bookings.find((b) => b.id === initialBookingId);
      if (target) {
        openPayDialog(target);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBookingId, bookings.length]);

  const payableBookings = useMemo(
    () =>
      bookings.filter(
        (b) =>
          Math.max(0, Number(b.total_biaya) - Number(b.total_dibayar)) > 0
      ),
    [bookings]
  );

  const selectedBooking = useMemo(
    () => bookings.find((b) => b.id === selectedBookingId) ?? null,
    [bookings, selectedBookingId]
  );

  function openPayDialog(booking?: PemesananWithItems) {
    const target = booking ?? payableBookings[0];
    if (!target) {
      toast.error("Tidak ada pemesanan yang masih memiliki sisa pembayaran.");
      return;
    }
    const sisa = Math.max(
      0,
      Number(target.total_biaya) - Number(target.total_dibayar)
    );
    if (sisa <= 0) {
      toast.info("Pemesanan ini sudah lunas.");
      return;
    }
    setSelectedBookingId(target.id);
    const defaultJenis: TipePembayaran =
      target.status === "menunggu_dp" ? "dp" : "pelunasan";
    setJenis(defaultJenis);
    setMetode("transfer");
    const defaultNominal = defaultJenis === "dp" ? Math.round(sisa * 0.5) : sisa;
    setNominalStr(defaultNominal > 0 ? String(defaultNominal) : "");
    setTanggalBayar(new Date().toISOString().slice(0, 10));
    setKeterangan("");
    setPayOpen(true);
  }

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBooking) {
      toast.error("Pilih pemesanan terlebih dahulu.");
      return;
    }
    const sisaTagihan = Math.max(
      0,
      Number(selectedBooking.total_biaya) - Number(selectedBooking.total_dibayar)
    );
    if (sisaTagihan <= 0) {
      toast.error("Pemesanan ini sudah lunas.");
      return;
    }
    const nominalNum = Number(nominalStr) || 0;
    if (nominalNum <= 0) {
      toast.error("Nominal pembayaran harus lebih dari 0.");
      return;
    }
    if (nominalNum > sisaTagihan) {
      toast.error(
        `Nominal melebihi sisa tagihan (${formatRupiah(sisaTagihan)}).`
      );
      return;
    }

    setSubmitting(true);
    const supabase = createClient();

    // Pembayaran pertama apa pun (DP, cicilan, atau langsung pelunasan) saat status menunggu_dp
    // wajib memvalidasi stok secara atomik sebelum mengunci unit (Aturan 4)
    const isFirstLockingPayment = selectedBooking.status === "menunggu_dp";
    if (isFirstLockingPayment) {
      const items = selectedBooking.pemesanan_item ?? [];
      for (const item of items) {
        try {
          const avail = await checkStockAvailability(
            supabase,
            selectedBooking.cabang_id,
            item.produk_id,
            selectedBooking.tanggal_mulai,
            selectedBooking.tanggal_selesai
          );
          if (item.jumlah_unit > avail) {
            setSubmitting(false);
            toast.error(
              `Stok ${
                item.produk?.nama_produk ?? "produk"
              } tidak mencukupi (butuh ${
                item.jumlah_unit
              }, tersedia ${avail}). Pemesanan ini kalah cepat DP.`
            );
            return;
          }
        } catch (err) {
          setSubmitting(false);
          toast.error(
            "Gagal memvalidasi ketersediaan stok: " +
              (err instanceof Error ? err.message : "Unknown error")
          );
          return;
        }
      }
    }

    // 1. Insert catatan pembayaran
    const todayDateStr = new Date().toISOString().slice(0, 10);
    const effectivePayIso =
      !tanggalBayar || tanggalBayar === todayDateStr
        ? new Date().toISOString()
        : new Date(`${tanggalBayar}T12:00:00`).toISOString();

    const { error: payErr } = await supabase.from("pembayaran").insert({
      pemesanan_id: selectedBooking.id,
      cabang_id: selectedBooking.cabang_id,
      jenis_pembayaran: jenis,
      nominal: nominalNum,
      metode_pembayaran: metode,
      tanggal_bayar: effectivePayIso,
      is_hangus: false,
      keterangan: keterangan.trim() || null,
      created_by: userProfile?.id ?? null,
    });

    if (payErr) {
      setSubmitting(false);
      toast.error("Gagal menyimpan pembayaran: " + payErr.message);
      return;
    }

    // 2. Update pemesanan (total_dibayar, dan jika menunggu_dp -> sudah_dp agar stok terkunci & masuk Transaksi)
    const newTotalDibayar =
      Number(selectedBooking.total_dibayar || 0) + nominalNum;
    const updatePayload: Record<string, unknown> = {
      total_dibayar: newTotalDibayar,
    };
    if (isFirstLockingPayment) {
      updatePayload.status = "sudah_dp";
      updatePayload.waktu_dp = effectivePayIso;
    }

    const { error: updErr } = await supabase
      .from("pemesanan")
      .update(updatePayload)
      .eq("id", selectedBooking.id);

    if (updErr) {
      setSubmitting(false);
      toast.error("Pembayaran tercatat, namun gagal update pemesanan: " + updErr.message);
      return;
    }

    // 3. Jika baru mengunci stok, cek pemesanan menunggu_dp lain di tanggal beririsan
    if (isFirstLockingPayment) {
      const otherWaiting = bookings.filter(
        (b) =>
          b.id !== selectedBooking.id &&
          b.status === "menunggu_dp" &&
          b.cabang_id === selectedBooking.cabang_id &&
          b.tanggal_mulai < selectedBooking.tanggal_selesai &&
          b.tanggal_selesai > selectedBooking.tanggal_mulai
      );

      const impacted: string[] = [];
      for (const w of otherWaiting) {
        for (const item of w.pemesanan_item ?? []) {
          try {
            const avail = await checkStockAvailability(
              supabase,
              w.cabang_id,
              item.produk_id,
              w.tanggal_mulai,
              w.tanggal_selesai
            );
            if (item.jumlah_unit > avail) {
              impacted.push(w.kode_pemesanan);
              break;
            }
          } catch {
            // abaikan
          }
        }
      }
      setAffectedWaitingCodes(impacted);
    }

    setSubmitting(false);
    toast.success("Pembayaran berhasil dicatat.");
    setPayOpen(false);
    await fetchData();
  }

  function openCancelDialog(b: PemesananWithItems) {
    setCancelTarget(b);
    setCancelReason("");
    setCancelOpen(true);
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    if (!cancelReason.trim()) {
      toast.error("Alasan pembatalan wajib diisi.");
      return;
    }

    setCancelling(true);
    const supabase = createClient();

    // Tandai semua pembayaran pemesanan ini sebagai DP Hangus (Aturan 8)
    const { error: payErr } = await supabase
      .from("pembayaran")
      .update({ is_hangus: true })
      .eq("pemesanan_id", cancelTarget.id);

    if (payErr) {
      setCancelling(false);
      toast.error("Gagal menandai DP hangus: " + payErr.message);
      return;
    }

    const { error: updErr } = await supabase
      .from("pemesanan")
      .update({
        status: "batal_customer",
        alasan_gagal_atau_batal: cancelReason.trim(),
      })
      .eq("id", cancelTarget.id);

    setCancelling(false);

    if (updErr) {
      toast.error("Gagal membatalkan pemesanan: " + updErr.message);
      return;
    }

    toast.success(
      `Pemesanan ${cancelTarget.kode_pemesanan} dibatalkan. DP ditandai hangus dan stok dilepas.`
    );
    setCancelOpen(false);
    await fetchData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Pembayaran &amp; Pembatalan DP
          </h1>
          <p className="text-sm text-muted-foreground">
            Catat DP (mengunci stok), cicilan, pelunasan, serta pembatalan
            customer (DP hangus).
          </p>
        </div>
        {canManage && (
          <Button onClick={() => openPayDialog()}>
            <Plus className="mr-2 h-4 w-4" />
            Input Pembayaran
          </Button>
        )}
      </div>

      {affectedWaitingCodes.length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Peringatan Perebutan Stok Terdeteksi</AlertTitle>
          <AlertDescription>
            Penguncian DP barusan menyebabkan pemesanan Menunggu DP berikut
            kekurangan stok:{" "}
            <strong className="font-mono">
              {affectedWaitingCodes.join(", ")}
            </strong>
            . Buka halaman Pemesanan untuk menandainya Gagal.
          </AlertDescription>
        </Alert>
      )}

      {/* Daftar Tagihan Pemesanan Aktif */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CreditCard className="h-4 w-4" />
            Pemesanan Menunggu Pembayaran / Pelunasan ({bookings.length})
          </CardTitle>
          <CardDescription>
            Pembayaran DP akan memvalidasi ulang stok secara atomik sebelum
            mengunci unit.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total Biaya</TableHead>
                  <TableHead className="text-right">Terbayar</TableHead>
                  <TableHead className="text-right">Sisa</TableHead>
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
                      Memuat data...
                    </TableCell>
                  </TableRow>
                ) : bookings.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Tidak ada pemesanan aktif saat ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  bookings.map((b) => {
                    const sisa = Math.max(
                      0,
                      Number(b.total_biaya) - Number(b.total_dibayar)
                    );
                    const isLunas = Number(b.total_biaya) > 0 && sisa === 0;
                    const statusLabel =
                      b.status === "sudah_dp" && isLunas
                        ? "Siap Diambil (Lunas)"
                        : STATUS_PEMESANAN_LABEL[
                            b.status as StatusPemesanan
                          ] ?? b.status;
                    return (
                      <TableRow key={b.id}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {b.kode_pemesanan}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">
                            {b.customer?.nama ?? "-"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {b.cabang?.nama_cabang ?? "-"}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              b.status === "sudah_dp" ? "default" : "secondary"
                            }
                          >
                            {statusLabel}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {formatRupiah(b.total_biaya)}
                        </TableCell>
                        <TableCell className="text-right text-emerald-600">
                          {formatRupiah(b.total_dibayar)}
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {isLunas ? (
                            <Badge
                              variant="secondary"
                              className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                            >
                              Lunas
                            </Badge>
                          ) : (
                            formatRupiah(sisa)
                          )}
                        </TableCell>
                        {canManage && (
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setNotaPemesananId(b.id)}
                              >
                                <FileText className="mr-1 h-3.5 w-3.5" />
                                Nota
                              </Button>
                              {sisa > 0 && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openPayDialog(b)}
                                >
                                  Bayar
                                </Button>
                              )}
                              {b.status === "sudah_dp" && (
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => openCancelDialog(b)}
                                >
                                  <Ban className="mr-1 h-3.5 w-3.5" />
                                  Batal (Hangus)
                                </Button>
                              )}
                              {sisa <= 0 && b.status !== "sudah_dp" && (
                                <span className="text-xs text-muted-foreground">
                                  &mdash;
                                </span>
                              )}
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

      {/* Riwayat Pembayaran */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Riwayat Pembayaran ({payments.length})
          </CardTitle>
          <CardDescription>
            Pembayaran bertanda DP Hangus tetap tercatat sebagai pemasukan
            perusahaan (Aturan 8).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal Bayar</TableHead>
                  <TableHead>Kode Pemesanan</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Metode</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Belum ada riwayat pembayaran.
                    </TableCell>
                  </TableRow>
                ) : (
                  payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="text-xs">
                        {formatTanggalLengkap(p.tanggal_bayar)}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-medium">
                        {p.pemesanan?.kode_pemesanan ?? "-"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {JENIS_LABEL[p.jenis_pembayaran] ??
                            p.jenis_pembayaran}
                        </Badge>
                      </TableCell>
                      <TableCell className="uppercase text-xs">
                        {p.metode_pembayaran}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatRupiah(p.nominal)}
                      </TableCell>
                      <TableCell>
                        {p.is_hangus ? (
                          <Badge variant="destructive">DP Hangus</Badge>
                        ) : (
                          <Badge variant="secondary">Valid</Badge>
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

      {/* Dialog Input Pembayaran */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Input Pembayaran</DialogTitle>
            <DialogDescription>
              Catat pembayaran DP, cicilan, atau pelunasan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitPayment} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Pemesanan</Label>
              <Select
                value={selectedBookingId}
                items={payableBookings.map((b) => ({
                  value: b.id,
                  label: `${b.kode_pemesanan} — ${b.customer?.nama ?? ""}`,
                }))}
                onValueChange={(val) => {
                  if (!val) return;
                  setSelectedBookingId(val);
                  const found = payableBookings.find((b) => b.id === val);
                  if (found) {
                    const nextJenis: TipePembayaran =
                      found.status === "menunggu_dp" ? "dp" : "pelunasan";
                    setJenis(nextJenis);
                    const sisa = Math.max(
                      0,
                      Number(found.total_biaya) - Number(found.total_dibayar)
                    );
                    const nextNom =
                      nextJenis === "dp" ? Math.round(sisa * 0.5) : sisa;
                    setNominalStr(nextNom > 0 ? String(nextNom) : "");
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih pemesanan" />
                </SelectTrigger>
                <SelectContent>
                  {payableBookings.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.kode_pemesanan} &mdash; {b.customer?.nama}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Jenis Pembayaran</Label>
                <Select
                  value={jenis}
                  items={[
                    { value: "dp", label: "DP (Uang Muka)" },
                    { value: "cicilan", label: "Cicilan" },
                    { value: "pelunasan", label: "Pelunasan" },
                  ]}
                  onValueChange={(val) => {
                    if (!val) return;
                    const nextJenis = val as TipePembayaran;
                    setJenis(nextJenis);
                    if (selectedBooking) {
                      const sisa = Math.max(
                        0,
                        Number(selectedBooking.total_biaya) -
                          Number(selectedBooking.total_dibayar)
                      );
                      if (nextJenis === "pelunasan" && sisa > 0) {
                        setNominalStr(String(sisa));
                      } else if (nextJenis === "dp" && sisa > 0) {
                        setNominalStr(String(Math.round(sisa * 0.5)));
                      }
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dp">DP (Uang Muka)</SelectItem>
                    <SelectItem value="cicilan">Cicilan</SelectItem>
                    <SelectItem value="pelunasan">Pelunasan</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Metode</Label>
                <Select
                  value={metode}
                  items={[
                    { value: "transfer", label: "Transfer" },
                    { value: "tunai", label: "Tunai" },
                    { value: "qris", label: "QRIS" },
                  ]}
                  onValueChange={(val) => {
                    if (val) setMetode(val as MetodePembayaran);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="transfer">Transfer</SelectItem>
                    <SelectItem value="tunai">Tunai</SelectItem>
                    <SelectItem value="qris">QRIS</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="nominal_bayar">Nominal (Rp)</Label>
                <Input
                  id="nominal_bayar"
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
                <Label htmlFor="tanggal_bayar">Tanggal Bayar</Label>
                <Input
                  id="tanggal_bayar"
                  type="date"
                  value={tanggalBayar}
                  onChange={(e) => setTanggalBayar(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ket_bayar">Keterangan (Opsional)</Label>
              <Textarea
                id="ket_bayar"
                rows={2}
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Nomor referensi transfer / catatan"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPayOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan Pembayaran
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Pembatalan Customer (DP Hangus) */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Batalkan Pemesanan (DP Hangus)</DialogTitle>
            <DialogDescription>
              Pemesanan{" "}
              <strong className="font-mono">
                {cancelTarget?.kode_pemesanan}
              </strong>{" "}
              akan diubah menjadi Batal Customer. Seluruh DP yang sudah masuk
              ditandai hangus (tidak dikembalikan) dan stok unit dilepas kembali.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="cancel_reason">Alasan Pembatalan (Wajib)</Label>
            <Textarea
              id="cancel_reason"
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Contoh: Acara customer dibatalkan"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCancelOpen(false)}
            >
              Tutup
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmCancel}
              disabled={cancelling}
            >
              {cancelling && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Konfirmasi Batal &amp; Hanguskan DP
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NotaModal
        pemesananId={notaPemesananId}
        open={Boolean(notaPemesananId)}
        onOpenChange={(open) => !open && setNotaPemesananId(null)}
      />
    </div>
  );
}

export default function PembayaranPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat halaman pembayaran...
        </div>
      }
    >
      <PembayaranContent />
    </Suspense>
  );
}
