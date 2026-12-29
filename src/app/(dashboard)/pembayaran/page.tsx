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
  Pencil,
  Plus,
  Trash2,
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
import {
  buildMonthOptions,
  matchesMonth,
  paginateItems,
} from "@/lib/table-utils";
import { TableToolbar } from "@/components/ui/table-toolbar";
import { TablePagination } from "@/components/ui/table-pagination";
import { checkStockAvailability } from "@/lib/rental-utils";
import { logActivity } from "@/lib/audit-log";
import type { MetodePembayaran, Pembayaran, Pemesanan } from "@/types/database";
import { NotaModal } from "@/components/modals/nota-modal";
import { Button } from "@/components/ui/button";
import { CopyCodeButton } from "@/components/ui/copy-code-button";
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
  pemesanan?: {
    kode_pemesanan: string;
    status: string;
    total_biaya: number;
    total_dibayar: number;
    nama_event: string | null;
  } | null;
  cabang?: { nama_cabang: string } | null;
}

function isoToDateTimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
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
  const isOwner = userProfile?.role === USER_ROLES.OWNER;
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;

  const [bookings, setBookings] = useState<PemesananWithItems[]>([]);
  const [payments, setPayments] = useState<PembayaranRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter & Pagination — Tabel Atas (Pemesanan)
  const [bookingSearch, setBookingSearch] = useState("");
  const [showLunasBookings, setShowLunasBookings] = useState(false);
  const [bookingPage, setBookingPage] = useState(1);
  const [bookingPageSize, setBookingPageSize] = useState(20);

  // Filter & Pagination — Tabel Riwayat Pembayaran
  const [paySearch, setPaySearch] = useState("");
  const [payMonth, setPayMonth] = useState("ALL");
  const [payJenisFilter, setPayJenisFilter] = useState("ALL");
  const [payStatusFilter, setPayStatusFilter] = useState("ALL");
  const [payPage, setPayPage] = useState(1);
  const [payPageSize, setPayPageSize] = useState(20);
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

  // Dialog Edit Pembayaran (Owner Only)
  const [editPayTarget, setEditPayTarget] = useState<PembayaranRow | null>(
    null
  );
  const [editTanggalBayar, setEditTanggalBayar] = useState("");
  const [editJenis, setEditJenis] = useState<TipePembayaran>("dp");
  const [editMetode, setEditMetode] = useState<MetodePembayaran>("transfer");
  const [editNominalStr, setEditNominalStr] = useState("");
  const [editKeterangan, setEditKeterangan] = useState("");
  const [editPayReason, setEditPayReason] = useState("");
  const [savingEditPay, setSavingEditPay] = useState(false);

  // Dialog Hapus Pembayaran (Owner Only)
  const [deletePayTarget, setDeletePayTarget] = useState<PembayaranRow | null>(
    null
  );
  const [deletePayReason, setDeletePayReason] = useState("");
  const [deletingPay, setDeletingPay] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    let bQuery = supabase
      .from("pemesanan")
      .select(
        "*, customer(nama), cabang(nama_cabang), pemesanan_item(produk_id, jumlah_unit, produk(nama_produk))"
      )
      .in("status", ["menunggu_dp", "sudah_dp", "berlangsung", "selesai"])
      .gt("total_biaya", 0)
      .order("created_at", { ascending: false });

    let pQuery = supabase
      .from("pembayaran")
      .select(
        "*, pemesanan(kode_pemesanan, status, total_biaya, total_dibayar, nama_event), cabang(nama_cabang)"
      )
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
          b.status !== "selesai" &&
          Math.max(0, Number(b.total_biaya) - Number(b.total_dibayar)) > 0
      ),
    [bookings]
  );

  const visibleBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return bookings.filter((b) => {
      const sisa = Math.max(0, Number(b.total_biaya) - Number(b.total_dibayar));
      const isLunas = sisa === 0 || b.status === "selesai";
      if (!showLunasBookings && isLunas) return false;
      if (q) {
        const hay = [
          b.kode_pemesanan,
          b.customer?.nama ?? "",
          b.nama_event ?? "",
          b.cabang?.nama_cabang ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, bookingSearch, showLunasBookings]);

  useEffect(() => {
    setBookingPage(1);
  }, [bookingSearch, showLunasBookings]);

  const paginatedBookings = useMemo(
    () => paginateItems(visibleBookings, bookingPage, bookingPageSize),
    [visibleBookings, bookingPage, bookingPageSize]
  );

  const payMonthOptions = useMemo(
    () => buildMonthOptions(payments.map((p) => p.tanggal_bayar)),
    [payments]
  );

  const filteredPayments = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (!matchesMonth(p.tanggal_bayar, payMonth)) return false;
      if (payJenisFilter !== "ALL" && p.jenis_pembayaran !== payJenisFilter) {
        return false;
      }
      if (payStatusFilter === "valid" && p.is_hangus) return false;
      if (payStatusFilter === "hangus" && !p.is_hangus) return false;
      if (q) {
        const hay = [
          p.pemesanan?.kode_pemesanan ?? "",
          p.pemesanan?.nama_event ?? "",
          p.metode_pembayaran,
          p.keterangan ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [payments, paySearch, payMonth, payJenisFilter, payStatusFilter]);

  useEffect(() => {
    setPayPage(1);
  }, [paySearch, payMonth, payJenisFilter, payStatusFilter]);

  const paginatedPayments = useMemo(
    () => paginateItems(filteredPayments, payPage, payPageSize),
    [filteredPayments, payPage, payPageSize]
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

  function openEditPayDialog(p: PembayaranRow) {
    if (!isOwner) return;
    setEditPayTarget(p);
    setEditTanggalBayar(isoToDateTimeLocal(p.tanggal_bayar));
    setEditJenis(p.jenis_pembayaran);
    setEditMetode(p.metode_pembayaran);
    setEditNominalStr(String(Number(p.nominal || 0)));
    setEditKeterangan(p.keterangan ?? "");
    setEditPayReason("");
  }

  async function handleSaveEditPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!editPayTarget || !isOwner) return;

    const reason = editPayReason.trim();
    if (reason.length < 3) {
      toast.error("Alasan perubahan wajib diisi (minimal 3 karakter).");
      return;
    }

    const nominalBaru = Number(editNominalStr) || 0;
    if (nominalBaru <= 0) {
      toast.error("Nominal pembayaran harus lebih dari 0.");
      return;
    }

    const parsedDate = new Date(editTanggalBayar);
    if (!editTanggalBayar || Number.isNaN(parsedDate.getTime())) {
      toast.error("Tanggal & jam bayar tidak valid.");
      return;
    }

    setSavingEditPay(true);
    const supabase = createClient();

    try {
      // Ambil seluruh pembayaran valid lain untuk pemesanan ini langsung dari DB
      const { data: siblingRows, error: sibErr } = await supabase
        .from("pembayaran")
        .select("id, nominal, tanggal_bayar")
        .eq("pemesanan_id", editPayTarget.pemesanan_id)
        .eq("is_hangus", false);

      if (sibErr) throw new Error(sibErr.message);

      const otherRows = (siblingRows ?? []).filter(
        (r) => r.id !== editPayTarget.id
      );
      const otherPaid = otherRows.reduce(
        (acc, r) => acc + Number(r.nominal || 0),
        0
      );

      const { data: pemRow, error: pemErr } = await supabase
        .from("pemesanan")
        .select("total_biaya, kode_pemesanan")
        .eq("id", editPayTarget.pemesanan_id)
        .single();
      if (pemErr || !pemRow) {
        throw new Error("Gagal membaca data pemesanan terkait.");
      }

      const totalBiaya = Number(pemRow.total_biaya || 0);
      if (otherPaid + nominalBaru > totalBiaya) {
        throw new Error(
          `Total terbayar baru (${formatRupiah(otherPaid + nominalBaru)}) melebihi total biaya pemesanan (${formatRupiah(totalBiaya)}).`
        );
      }

      const nextTanggalIso = parsedDate.toISOString();

      const { error: updPayErr } = await supabase
        .from("pembayaran")
        .update({
          tanggal_bayar: nextTanggalIso,
          jenis_pembayaran: editJenis,
          metode_pembayaran: editMetode,
          nominal: nominalBaru,
          keterangan: editKeterangan.trim() || null,
        })
        .eq("id", editPayTarget.id);
      if (updPayErr) throw new Error(updPayErr.message);

      const allDates = [
        ...otherRows.map((r) => r.tanggal_bayar),
        nextTanggalIso,
      ].sort();
      const minWaktuDp = allDates[0] ?? nextTanggalIso;
      const nextTotalDibayar = otherPaid + nominalBaru;

      const { error: updPemErr } = await supabase
        .from("pemesanan")
        .update({
          total_dibayar: nextTotalDibayar,
          waktu_dp: minWaktuDp,
        })
        .eq("id", editPayTarget.pemesanan_id);
      if (updPemErr) throw new Error(updPemErr.message);

      await logActivity(supabase, {
        userProfile,
        cabangId: editPayTarget.cabang_id,
        module: "pembayaran",
        action: "edit",
        entityId: editPayTarget.id,
        entityLabel: pemRow.kode_pemesanan,
        summary: `Mengedit pembayaran ${pemRow.kode_pemesanan} (${formatRupiah(editPayTarget.nominal)} → ${formatRupiah(nominalBaru)})`,
        reason,
        beforeData: {
          tanggal_bayar: editPayTarget.tanggal_bayar,
          jenis_pembayaran: editPayTarget.jenis_pembayaran,
          metode_pembayaran: editPayTarget.metode_pembayaran,
          nominal: Number(editPayTarget.nominal),
          keterangan: editPayTarget.keterangan ?? "-",
        },
        afterData: {
          tanggal_bayar: nextTanggalIso,
          jenis_pembayaran: editJenis,
          metode_pembayaran: editMetode,
          nominal: nominalBaru,
          keterangan: editKeterangan.trim() || "-",
          total_dibayar_pemesanan: nextTotalDibayar,
        },
      });

      toast.success(
        `Pembayaran ${pemRow.kode_pemesanan} berhasil diperbarui.`
      );
      setEditPayTarget(null);
      setEditPayReason("");
      await fetchData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memperbarui pembayaran."
      );
    } finally {
      setSavingEditPay(false);
    }
  }

  function openDeletePayDialog(p: PembayaranRow) {
    if (!isOwner) return;
    setDeletePayTarget(p);
    setDeletePayReason("");
  }

  async function handleConfirmDeletePayment() {
    if (!deletePayTarget || !isOwner) return;
    const reason = deletePayReason.trim();
    if (reason.length < 3) {
      toast.error("Alasan penghapusan wajib diisi (minimal 3 karakter).");
      return;
    }

    setDeletingPay(true);
    const supabase = createClient();

    try {
      const { data: pemRow, error: pemErr } = await supabase
        .from("pemesanan")
        .select("id, kode_pemesanan, status, total_biaya, total_dibayar")
        .eq("id", deletePayTarget.pemesanan_id)
        .single();
      if (pemErr || !pemRow) {
        throw new Error("Gagal membaca pemesanan terkait.");
      }
      if (pemRow.status === "selesai") {
        throw new Error(
          "Tidak dapat menghapus pembayaran pada transaksi yang sudah Selesai. Batalkan Selesai terlebih dahulu di menu Transaksi."
        );
      }

      const { error: delErr } = await supabase
        .from("pembayaran")
        .delete()
        .eq("id", deletePayTarget.id);
      if (delErr) throw new Error(delErr.message);

      const { data: remainingRows, error: remErr } = await supabase
        .from("pembayaran")
        .select("nominal, tanggal_bayar")
        .eq("pemesanan_id", deletePayTarget.pemesanan_id)
        .eq("is_hangus", false);
      if (remErr) throw new Error(remErr.message);

      const remainingPaid = (remainingRows ?? []).reduce(
        (acc, r) => acc + Number(r.nominal || 0),
        0
      );
      const sortedDates = (remainingRows ?? [])
        .map((r) => r.tanggal_bayar)
        .sort();
      const totalBiaya = Number(pemRow.total_biaya || 0);

      let nextStatus = pemRow.status;
      let nextWaktuDp: string | null = sortedDates[0] ?? null;

      if (
        remainingPaid === 0 &&
        totalBiaya > 0 &&
        (pemRow.status === "sudah_dp" || pemRow.status === "berlangsung")
      ) {
        nextStatus = "menunggu_dp";
        nextWaktuDp = null;
      }

      const { error: updPemErr } = await supabase
        .from("pemesanan")
        .update({
          total_dibayar: remainingPaid,
          status: nextStatus,
          waktu_dp: nextWaktuDp,
        })
        .eq("id", pemRow.id);
      if (updPemErr) throw new Error(updPemErr.message);

      await logActivity(supabase, {
        userProfile,
        cabangId: deletePayTarget.cabang_id,
        module: "pembayaran",
        action: "delete",
        entityId: deletePayTarget.id,
        entityLabel: pemRow.kode_pemesanan,
        summary: `Menghapus pembayaran ${pemRow.kode_pemesanan} sebesar ${formatRupiah(deletePayTarget.nominal)}`,
        reason,
        beforeData: {
          tanggal_bayar: deletePayTarget.tanggal_bayar,
          jenis_pembayaran: deletePayTarget.jenis_pembayaran,
          metode_pembayaran: deletePayTarget.metode_pembayaran,
          nominal: Number(deletePayTarget.nominal),
          is_hangus: deletePayTarget.is_hangus,
          status_pemesanan: pemRow.status,
          total_dibayar_pemesanan: Number(pemRow.total_dibayar),
        },
        afterData: {
          status_pemesanan: nextStatus,
          total_dibayar_pemesanan: remainingPaid,
          waktu_dp: nextWaktuDp,
        },
      });

      toast.success(
        nextStatus !== pemRow.status
          ? `Pembayaran dihapus & status ${pemRow.kode_pemesanan} kembali ke Menunggu DP.`
          : `Pembayaran ${pemRow.kode_pemesanan} berhasil dihapus.`
      );
      setDeletePayTarget(null);
      setDeletePayReason("");
      await fetchData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menghapus pembayaran."
      );
    } finally {
      setDeletingPay(false);
    }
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

    await logActivity(supabase, {
      userProfile,
      cabangId: selectedBooking.cabang_id,
      module: "pembayaran",
      action: "create",
      entityId: selectedBooking.id,
      entityLabel: selectedBooking.kode_pemesanan,
      summary: `Mencatat pembayaran ${JENIS_LABEL[jenis]} ${selectedBooking.kode_pemesanan} sebesar ${formatRupiah(nominalNum)}`,
      afterData: {
        jenis_pembayaran: jenis,
        metode_pembayaran: metode,
        nominal: nominalNum,
        tanggal_bayar: effectivePayIso,
        total_dibayar_pemesanan: newTotalDibayar,
      },
    });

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

    await logActivity(supabase, {
      userProfile,
      cabangId: cancelTarget.cabang_id,
      module: "pemesanan",
      action: "status_change",
      entityId: cancelTarget.id,
      entityLabel: cancelTarget.kode_pemesanan,
      summary: `Membatalkan pemesanan ${cancelTarget.kode_pemesanan} (DP hangus)`,
      reason: cancelReason.trim(),
      beforeData: {
        status: cancelTarget.status,
        total_dibayar: Number(cancelTarget.total_dibayar || 0),
      },
      afterData: { status: "batal_customer", dp_hangus: true },
    });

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
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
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
            Pemesanan Menunggu Pembayaran / Pelunasan ({visibleBookings.length})
          </CardTitle>
          <CardDescription>
            Pembayaran DP akan memvalidasi ulang stok secara atomik sebelum
            mengunci unit. Centang &quot;Tampilkan yang sudah Lunas&quot; bila
            ingin mencetak ulang Nota.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TableToolbar
            searchValue={bookingSearch}
            onSearchChange={setBookingSearch}
            searchPlaceholder="Cari kode nota, customer, nama acara..."
            totalFiltered={visibleBookings.length}
            totalAll={bookings.length}
            hasActiveFilter={bookingSearch.trim() !== "" || showLunasBookings}
            onReset={() => {
              setBookingSearch("");
              setShowLunasBookings(false);
            }}
            extraFilters={
              <label className="inline-flex items-center gap-2 rounded-md border px-2.5 h-8 text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-primary"
                  checked={showLunasBookings}
                  onChange={(e) => setShowLunasBookings(e.target.checked)}
                />
                <span>Tampilkan yang sudah Lunas</span>
              </label>
            }
          />
          {/* Mobile Card View — Pemesanan Menunggu Pembayaran / Lunas */}
          <div className="space-y-3 md:hidden">
            {loading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Memuat data...
              </div>
            ) : visibleBookings.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                Tidak ada pemesanan yang cocok pada filter ini.
              </div>
            ) : (
              paginatedBookings.map((b) => {
                const sisa = Math.max(
                  0,
                  Number(b.total_biaya) - Number(b.total_dibayar)
                );
                const isLunas = Number(b.total_biaya) > 0 && sisa === 0;
                const statusLabel =
                  b.status === "sudah_dp" && isLunas
                    ? "Siap Diambil (Lunas)"
                    : (STATUS_PEMESANAN_LABEL[b.status as StatusPemesanan] ??
                      b.status);
                return (
                  <div
                    key={`mb-${b.id}`}
                    className="rounded-xl border border-border bg-card p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold break-words">
                          {b.nama_event || b.customer?.nama || "-"}
                        </div>
                        <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                          <span>{b.kode_pemesanan}</span>
                          <CopyCodeButton code={b.kode_pemesanan} />
                        </div>
                        <div className="text-muted-foreground">
                          PIC: {b.customer?.nama ?? "-"} •{" "}
                          {b.cabang?.nama_cabang ?? "-"}
                        </div>
                      </div>
                      <Badge
                        variant={
                          b.status === "sudah_dp" ? "default" : "secondary"
                        }
                        className="shrink-0 text-[10px]"
                      >
                        {statusLabel}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 rounded-xl bg-muted/40 p-2.5 sm:grid-cols-3 sm:gap-2 sm:text-center">
                      <div className="flex items-center justify-between sm:block">
                        <div className="text-[11px] text-muted-foreground">
                          Total
                        </div>
                        <div className="font-semibold tabular-nums">
                          {formatRupiah(b.total_biaya)}
                        </div>
                      </div>
                      <div className="flex items-center justify-between sm:block">
                        <div className="text-[11px] text-muted-foreground">
                          Terbayar
                        </div>
                        <div className="font-semibold tabular-nums text-emerald-600">
                          {formatRupiah(b.total_dibayar)}
                        </div>
                      </div>
                      <div className="flex items-center justify-between sm:block">
                        <div className="text-[11px] text-muted-foreground">
                          Sisa
                        </div>
                        <div className="font-semibold tabular-nums">
                          {isLunas ? (
                            <span className="text-emerald-600">Lunas</span>
                          ) : (
                            formatRupiah(sisa)
                          )}
                        </div>
                      </div>
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t pt-2.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() => setNotaPemesananId(b.id)}
                        >
                          <FileText className="mr-1 h-3.5 w-3.5" />
                          Nota
                        </Button>
                        {sisa > 0 && (
                          <Button
                            size="sm"
                            className="h-8 text-xs"
                            onClick={() => openPayDialog(b)}
                          >
                            Bayar
                          </Button>
                        )}
                        {b.status === "sudah_dp" && (
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-8 text-xs"
                            onClick={() => openCancelDialog(b)}
                          >
                            <Ban className="mr-1 h-3.5 w-3.5" />
                            Batal (Hangus)
                          </Button>
                        )}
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
                ) : visibleBookings.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Tidak ada pemesanan yang cocok pada filter ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedBookings.map((b) => {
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
                          <div className="inline-flex items-center gap-1">
                            <span>{b.kode_pemesanan}</span>
                            <CopyCodeButton code={b.kode_pemesanan} />
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold">
                            {b.nama_event || b.customer?.nama || "-"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            PIC: {b.customer?.nama ?? "-"} &bull;{" "}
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
                          <div>{formatRupiah(b.total_biaya)}</div>
                          {Number(b.hari_terlambat || 0) > 0 && (
                            <div className="text-[10px] font-medium text-amber-800">
                              Termasuk telat +{b.hari_terlambat} hr
                            </div>
                          )}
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
          <TablePagination
            currentPage={bookingPage}
            totalItems={visibleBookings.length}
            pageSize={bookingPageSize}
            onPageChange={setBookingPage}
            onPageSizeChange={setBookingPageSize}
          />
        </CardContent>
      </Card>

      {/* Riwayat Pembayaran */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Riwayat Pembayaran ({filteredPayments.length})
          </CardTitle>
          <CardDescription>
            Pembayaran bertanda DP Hangus tetap tercatat sebagai pemasukan
            perusahaan (Aturan 8).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TableToolbar
            searchValue={paySearch}
            onSearchChange={setPaySearch}
            searchPlaceholder="Cari kode nota, metode, keterangan..."
            monthValue={payMonth}
            onMonthChange={setPayMonth}
            monthOptions={payMonthOptions}
            monthPlaceholder="Semua Bulan Bayar"
            totalFiltered={filteredPayments.length}
            totalAll={payments.length}
            hasActiveFilter={
              paySearch.trim() !== "" ||
              payMonth !== "ALL" ||
              payJenisFilter !== "ALL" ||
              payStatusFilter !== "ALL"
            }
            onReset={() => {
              setPaySearch("");
              setPayMonth("ALL");
              setPayJenisFilter("ALL");
              setPayStatusFilter("ALL");
            }}
            extraFilters={
              <>
                <div className="w-full sm:w-36">
                  <Select
                    value={payJenisFilter}
                    items={[
                      { value: "ALL", label: "Semua Jenis" },
                      { value: "dp", label: "DP" },
                      { value: "cicilan", label: "Cicilan" },
                      { value: "pelunasan", label: "Pelunasan" },
                    ]}
                    onValueChange={(v) => setPayJenisFilter(v ?? "ALL")}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Semua Jenis" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Semua Jenis</SelectItem>
                      <SelectItem value="dp">DP</SelectItem>
                      <SelectItem value="cicilan">Cicilan</SelectItem>
                      <SelectItem value="pelunasan">Pelunasan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-full sm:w-36">
                  <Select
                    value={payStatusFilter}
                    items={[
                      { value: "ALL", label: "Semua Status" },
                      { value: "valid", label: "Valid" },
                      { value: "hangus", label: "DP Hangus" },
                    ]}
                    onValueChange={(v) => setPayStatusFilter(v ?? "ALL")}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Semua Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Semua Status</SelectItem>
                      <SelectItem value="valid">Valid</SelectItem>
                      <SelectItem value="hangus">DP Hangus</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            }
          />
          {/* Mobile Card View — Riwayat Pembayaran */}
          <div className="space-y-3 md:hidden">
            {filteredPayments.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                {payments.length === 0
                  ? "Belum ada riwayat pembayaran."
                  : "Tidak ada pembayaran yang cocok dengan filter."}
              </div>
            ) : (
              paginatedPayments.map((p) => {
                const bookingStatus = p.pemesanan?.status ?? "";
                const canEditPay =
                  isOwner &&
                  !p.is_hangus &&
                  !["selesai", "gagal", "batal_customer"].includes(
                    bookingStatus
                  );
                const canDeletePay = isOwner && bookingStatus !== "selesai";

                return (
                  <div
                    key={`mp-${p.id}`}
                    className="rounded-xl border bg-card p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="inline-flex items-center gap-1 font-mono font-semibold">
                          <span>{p.pemesanan?.kode_pemesanan ?? "-"}</span>
                          <CopyCodeButton code={p.pemesanan?.kode_pemesanan} />
                        </div>
                        {p.pemesanan?.nama_event && (
                          <div className="font-medium text-foreground">
                            {p.pemesanan.nama_event}
                          </div>
                        )}
                        <div className="text-[11px] text-muted-foreground">
                          {formatTanggalLengkap(p.tanggal_bayar)} •{" "}
                          <span className="uppercase">
                            {p.metode_pembayaran}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold tabular-nums">
                          {formatRupiah(p.nominal)}
                        </div>
                        <div className="mt-1 flex justify-end gap-1">
                          <Badge variant="outline" className="text-[10px]">
                            {JENIS_LABEL[p.jenis_pembayaran] ??
                              p.jenis_pembayaran}
                          </Badge>
                          {p.is_hangus ? (
                            <Badge variant="destructive" className="text-[10px]">
                              Hangus
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[10px]">
                              Valid
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    {isOwner && (canEditPay || canDeletePay) && (
                      <div className="flex items-center gap-2 border-t pt-2">
                        {canEditPay && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            onClick={() => openEditPayDialog(p)}
                          >
                            <Pencil className="mr-1 h-3 w-3" />
                            Edit
                          </Button>
                        )}
                        {canDeletePay && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs border-red-200 text-red-600"
                            onClick={() => openDeletePayDialog(p)}
                          >
                            <Trash2 className="mr-1 h-3 w-3" />
                            Hapus
                          </Button>
                        )}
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
                  <TableHead>Tanggal Bayar</TableHead>
                  <TableHead>Kode Pemesanan</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Metode</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                  <TableHead>Status</TableHead>
                  {isOwner && (
                    <TableHead className="text-right">Aksi</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPayments.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={isOwner ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      {payments.length === 0
                        ? "Belum ada riwayat pembayaran."
                        : "Tidak ada pembayaran yang cocok dengan filter."}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedPayments.map((p) => {
                    const bookingStatus = p.pemesanan?.status ?? "";
                    const canEditPay =
                      isOwner &&
                      !p.is_hangus &&
                      !["selesai", "gagal", "batal_customer"].includes(
                        bookingStatus
                      );
                    const canDeletePay =
                      isOwner && bookingStatus !== "selesai";

                    return (
                      <TableRow key={p.id}>
                        <TableCell className="text-xs">
                          {formatTanggalLengkap(p.tanggal_bayar)}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="inline-flex items-center gap-1 font-mono font-semibold">
                            <span>{p.pemesanan?.kode_pemesanan ?? "-"}</span>
                            <CopyCodeButton
                              code={p.pemesanan?.kode_pemesanan}
                            />
                          </div>
                          {p.pemesanan?.nama_event && (
                            <div className="text-[11px] text-muted-foreground">
                              {p.pemesanan.nama_event}
                            </div>
                          )}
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
                        {isOwner && (
                          <TableCell className="text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              {canEditPay && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs"
                                  onClick={() => openEditPayDialog(p)}
                                >
                                  <Pencil className="mr-1 h-3 w-3" />
                                  Edit
                                </Button>
                              )}
                              {canDeletePay && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                                  onClick={() => openDeletePayDialog(p)}
                                >
                                  <Trash2 className="mr-1 h-3 w-3" />
                                  Hapus
                                </Button>
                              )}
                              {!canEditPay && !canDeletePay && (
                                <span className="text-xs text-muted-foreground">
                                  Terkunci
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
          <TablePagination
            currentPage={payPage}
            totalItems={filteredPayments.length}
            pageSize={payPageSize}
            onPageChange={setPayPage}
            onPageSizeChange={setPayPageSize}
          />
        </CardContent>
      </Card>

      {/* Dialog Input Pembayaran */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent preventOutsideClose className="sm:max-w-md">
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
        <DialogContent preventOutsideClose className="sm:max-w-md">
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

      {/* Dialog Edit Pembayaran (Khusus Owner) */}
      <Dialog
        open={Boolean(editPayTarget)}
        onOpenChange={(open) => {
          if (!open && !savingEditPay) {
            setEditPayTarget(null);
            setEditPayReason("");
          }
        }}
      >
        <DialogContent preventOutsideClose className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Edit Pembayaran{" "}
              <span className="font-mono">
                {editPayTarget?.pemesanan?.kode_pemesanan}
              </span>
            </DialogTitle>
            <DialogDescription>
              Perbaiki tanggal bayar, metode, jenis, atau nominal. Total
              terbayar &amp; Nota akan otomatis tersinkronisasi.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEditPayment} className="space-y-3">
            <div className="space-y-1">
              <Label>Tanggal &amp; Jam Bayar *</Label>
              <Input
                type="datetime-local"
                value={editTanggalBayar}
                onChange={(e) => setEditTanggalBayar(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Jenis Pembayaran</Label>
                <Select
                  value={editJenis}
                  items={[
                    { value: "dp", label: "DP (Uang Muka)" },
                    { value: "cicilan", label: "Cicilan" },
                    { value: "pelunasan", label: "Pelunasan" },
                  ]}
                  onValueChange={(v) =>
                    setEditJenis((v as TipePembayaran) ?? "dp")
                  }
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
              <div className="space-y-1">
                <Label>Metode</Label>
                <Select
                  value={editMetode}
                  items={[
                    { value: "transfer", label: "Transfer" },
                    { value: "tunai", label: "Tunai" },
                    { value: "qris", label: "QRIS" },
                  ]}
                  onValueChange={(v) =>
                    setEditMetode((v as MetodePembayaran) ?? "transfer")
                  }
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
              <Input
                value={editKeterangan}
                onChange={(e) => setEditKeterangan(e.target.value)}
                placeholder="Opsional"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="edit-pay-reason">Alasan Perubahan *</Label>
              <Textarea
                id="edit-pay-reason"
                rows={2}
                placeholder="Contoh: Koreksi tanggal bayar dari 5 Des ke 24 Okt..."
                value={editPayReason}
                onChange={(e) => setEditPayReason(e.target.value)}
                required
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={savingEditPay}
                onClick={() => {
                  setEditPayTarget(null);
                  setEditPayReason("");
                }}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={savingEditPay || editPayReason.trim().length < 3}
              >
                {savingEditPay && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Simpan Perubahan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Hapus Pembayaran (Khusus Owner) */}
      <Dialog
        open={Boolean(deletePayTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingPay) {
            setDeletePayTarget(null);
            setDeletePayReason("");
          }
        }}
      >
        <DialogContent preventOutsideClose className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive">
              Hapus Pembayaran{" "}
              <span className="font-mono">
                {deletePayTarget?.pemesanan?.kode_pemesanan}
              </span>
              ?
            </DialogTitle>
            <DialogDescription>
              Pembayaran sebesar{" "}
              <strong>{formatRupiah(deletePayTarget?.nominal ?? 0)}</strong>{" "}
              akan dihapus permanen dan dicatat di Riwayat Aktivitas.
            </DialogDescription>
          </DialogHeader>

          {deletePayTarget && (
            <div className="space-y-3 text-sm">
              {deletePayTarget.pemesanan?.status === "berlangsung" && (
                <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-800 flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <strong>Perhatian!</strong> Transaksi ini sedang berstatus{" "}
                    <strong>Berlangsung</strong>. Jika tidak ada pembayaran
                    valid lain yang tersisa, status pesanan akan otomatis turun
                    kembali ke <strong>Menunggu DP</strong> dan stok dilepas.
                  </span>
                </div>
              )}

              {deletePayTarget.pemesanan?.status !== "berlangsung" && (
                <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
                  Jika setelah dihapus total terbayar menjadi{" "}
                  <strong>Rp 0</strong>, status pemesanan akan otomatis kembali
                  ke <strong>Menunggu DP</strong> dan stok unit dilepas.
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="delete-pay-reason">
                  Alasan Penghapusan *
                </Label>
                <Textarea
                  id="delete-pay-reason"
                  rows={3}
                  placeholder="Contoh: Salah input pembayaran ganda / nominal keliru..."
                  value={deletePayReason}
                  onChange={(e) => setDeletePayReason(e.target.value)}
                  disabled={deletingPay}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={deletingPay}
              onClick={() => {
                setDeletePayTarget(null);
                setDeletePayReason("");
              }}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deletingPay || deletePayReason.trim().length < 3}
              onClick={handleConfirmDeletePayment}
            >
              {deletingPay && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Ya, Hapus Pembayaran
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
