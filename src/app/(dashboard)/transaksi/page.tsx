"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  Fuel,
  Loader2,
  Percent,
  Play,
  RotateCcw,
  Tag,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import {
  ASAL_PEMESANAN,
  ASAL_PEMESANAN_LABEL,
  JENIS_DISKON_LABEL,
  PEMBAGIAN_HASIL,
  STATUS_PEMESANAN_LABEL,
  USER_ROLES,
  type StatusPemesanan,
} from "@/lib/constants";
import { formatRupiah, formatTanggalLengkap } from "@/lib/formatters";
import {
  buildMonthOptions,
  matchesMonth,
  paginateItems,
} from "@/lib/table-utils";
import { TableToolbar } from "@/components/ui/table-toolbar";
import { TablePagination } from "@/components/ui/table-pagination";
import {
  computePoolAllocations,
  generatePembagianHasil,
  hitungProporsiBensin,
  type ProdukRevenueInput,
} from "@/lib/finance-utils";
import type { Karyawan, MetodePembayaran, Pemesanan } from "@/types/database";
import { NotaModal } from "@/components/modals/nota-modal";
import { Button } from "@/components/ui/button";
import { CopyCodeButton } from "@/components/ui/copy-code-button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { logActivity } from "@/lib/audit-log";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DiskonModal,
  type DiskonTargetPemesanan,
} from "@/components/modals/diskon-modal";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface TransaksiRow extends Pemesanan {
  customer?: { nama: string; kontak: string | null } | null;
  cabang?: {
    nama_cabang: string;
    persen_gaji?: number | null;
    persen_dividen?: number | null;
    persen_kas?: number | null;
  } | null;
  pemesanan_item?: Array<{
    produk_id: string;
    jumlah_unit: number;
    harga_satuan_dipakai: number;
    subtotal: number;
    produk?: { nama_produk: string } | null;
  }>;
  pembagian_hasil?: Array<{ id: string }>;
}

export default function TransaksiPage() {
  const router = useRouter();
  const { selectedBranchId, userProfile } = useBranch();
  const isOwner = userProfile?.role === USER_ROLES.OWNER;
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;

  const [rows, setRows] = useState<TransaksiRow[]>([]);
  const [karyawanList, setKaryawanList] = useState<Karyawan[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [asalFilter, setAsalFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [startTarget, setStartTarget] = useState<TransaksiRow | null>(null);

  // Dialog konfirmasi selesai + keterlambatan + input pengurang biaya (bensin/parkir)
  const [finishTarget, setFinishTarget] = useState<TransaksiRow | null>(null);
  const [existingExpenseTotal, setExistingExpenseTotal] = useState(0);
  const [lateDaysStr, setLateDaysStr] = useState("0");
  const [lateNotes, setLateNotes] = useState("");
  const [payLateNow, setPayLateNow] = useState(true);
  const [latePayMethod, setLatePayMethod] =
    useState<MetodePembayaran>("transfer");
  const [latePayDate, setLatePayDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [savingLateOnly, setSavingLateOnly] = useState(false);
  const [bensinStr, setBensinStr] = useState("");
  const [bensinPenerimaId, setBensinPenerimaId] = useState("");
  const [parkirStr, setParkirStr] = useState("");
  const [biayaKet, setBiayaKet] = useState("");
  const [tanggalSelesaiCatat, setTanggalSelesaiCatat] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [finishing, setFinishing] = useState(false);
  const [missingOwnershipProducts, setMissingOwnershipProducts] = useState<
    string[]
  >([]);
  const [checkingOwnership, setCheckingOwnership] = useState(false);
  const [notaPemesananId, setNotaPemesananId] = useState<string | null>(null);

  // Modal Batalkan Selesai (Khusus Owner)
  const [cancelFinishTarget, setCancelFinishTarget] =
    useState<TransaksiRow | null>(null);
  const [cancelFinishChecking, setCancelFinishChecking] = useState(false);
  const [cancelFinishBlocked, setCancelFinishBlocked] = useState<{
    phId: string;
    paidLabels: string[];
  } | null>(null);
  const [cancelFinishSummary, setCancelFinishSummary] = useState<{
    phId: string | null;
    dasarPembagian: number;
    alokasiGaji: number;
    alokasiDividen: number;
    alokasiKas: number;
    linkedExpenseCount: number;
  } | null>(null);
  const [cancelFinishReason, setCancelFinishReason] = useState("");
  const [cancelFinishDeleteExpenses, setCancelFinishDeleteExpenses] =
    useState(true);
  const [cancelingFinish, setCancelingFinish] = useState(false);

  // Modal Atur Diskon
  const [diskonTarget, setDiskonTarget] =
    useState<DiskonTargetPemesanan | null>(null);

  const fetchTransaksi = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    let query = supabase
      .from("pemesanan")
      .select(
        "*, customer(nama, kontak), cabang(nama_cabang, persen_gaji, persen_dividen, persen_kas), pemesanan_item(produk_id, jumlah_unit, harga_satuan_dipakai, subtotal, produk(nama_produk)), pembagian_hasil(id)"
      )
      .in("status", ["sudah_dp", "berlangsung", "selesai"])
      .order("tanggal_mulai", { ascending: false });

    let kQuery = supabase
      .from("karyawan")
      .select("*")
      .eq("is_active", true)
      .order("nama_karyawan", { ascending: true });

    if (selectedBranchId !== "all") {
      query = query.eq("cabang_id", selectedBranchId);
      kQuery = kQuery.eq("cabang_id", selectedBranchId);
    }

    const [{ data, error }, { data: kData }] = await Promise.all([
      query,
      kQuery,
    ]);

    if (error) {
      toast.error("Gagal memuat transaksi: " + error.message);
    } else {
      setRows((data ?? []) as unknown as TransaksiRow[]);
    }
    setKaryawanList((kData ?? []) as Karyawan[]);
    setLoading(false);
  }, [selectedBranchId]);

  useEffect(() => {
    fetchTransaksi();
  }, [fetchTransaksi]);

  const finishBranchEmployees = useMemo(() => {
    if (!finishTarget) return [];
    return karyawanList.filter((k) => k.cabang_id === finishTarget.cabang_id);
  }, [karyawanList, finishTarget]);

  const lateDaysNum = Math.max(0, Math.floor(Number(lateDaysStr) || 0));
  const prevLateFee = Number(finishTarget?.biaya_keterlambatan || 0);
  const baseTotalBiaya = finishTarget
    ? Math.max(0, Number(finishTarget.total_biaya || 0) - prevLateFee)
    : 0;

  const finishTarifPerHari = useMemo(() => {
    if (!finishTarget) return 0;
    const durasiAwal = Math.max(1, Number(finishTarget.durasi_hari || 1));
    if (baseTotalBiaya > 0) {
      return Math.round(baseTotalBiaya / durasiAwal);
    }
    // Fallback khusus transaksi Sponsor 100% (Rp 0) agar denda tetap memakai tarif sewa harian berlaku
    return (finishTarget.pemesanan_item ?? []).reduce(
      (sum, it) =>
        sum + Number(it.jumlah_unit || 0) * Number(it.harga_satuan_dipakai || 0),
      0
    );
  }, [finishTarget, baseTotalBiaya]);

  const computedLateFee = lateDaysNum * finishTarifPerHari;
  const effectiveTotalBiaya = baseTotalBiaya + computedLateFee;
  const effectiveSisaBayar = finishTarget
    ? Math.max(0, effectiveTotalBiaya - Number(finishTarget.total_dibayar || 0))
    : 0;
  const isLateChanged =
    Boolean(finishTarget) &&
    (lateDaysNum !== Number(finishTarget?.hari_terlambat || 0) ||
      computedLateFee !== prevLateFee ||
      lateNotes.trim() !== (finishTarget?.catatan_keterlambatan ?? ""));

  const bensinNum = Math.max(0, Number(bensinStr) || 0);
  const parkirNum = Math.max(0, Number(parkirStr) || 0);
  const totalPengurangBaru = bensinNum + parkirNum;
  const totalPengurangSemua = existingExpenseTotal + totalPengurangBaru;
  const finishKotor = effectiveTotalBiaya;
  const finishDasarBersih = Math.max(0, finishKotor - totalPengurangSemua);
  const finishPengurangMelebihi =
    finishKotor > 0 && totalPengurangSemua > finishKotor;

  async function openFinishDialog(row: TransaksiRow) {
    setFinishTarget(row);
    setLateDaysStr(String(Number(row.hari_terlambat || 0)));
    setLateNotes(row.catatan_keterlambatan ?? "");
    setPayLateNow(true);
    setLatePayMethod("transfer");
    setLatePayDate(new Date().toISOString().slice(0, 10));
    setBensinStr("");
    setParkirStr("");
    setBiayaKet("");
    setTanggalSelesaiCatat(
      row.tanggal_selesai
        ? row.tanggal_selesai.slice(0, 10)
        : new Date().toISOString().slice(0, 10)
    );
    const firstEmp =
      karyawanList.find((k) => k.cabang_id === row.cabang_id)?.id ?? "";
    setBensinPenerimaId(firstEmp);
    setExistingExpenseTotal(0);
    setMissingOwnershipProducts([]);

    const supabase = createClient();
    const { data } = await supabase
      .from("pengeluaran")
      .select("nominal")
      .eq("pemesanan_id", row.id);
    const totalLinked = (data ?? []).reduce(
      (sum, e) => sum + Number((e as { nominal: number }).nominal || 0),
      0
    );
    setExistingExpenseTotal(totalLinked);

    // Validasi kepemilikan aset 100% untuk produk pada pesanan ini
    const allItems = row.pemesanan_item ?? [];
    const activeItems = allItems.filter((it) => Number(it.subtotal || 0) > 0);
    const itemsToValidate = activeItems.length > 0 ? activeItems : allItems;
    if (itemsToValidate.length > 0) {
      setCheckingOwnership(true);
      const produkIds = Array.from(
        new Set(itemsToValidate.map((i) => i.produk_id))
      );
      const { data: ownData } = await supabase
        .from("kepemilikan_aset")
        .select("produk_id, persentase")
        .eq("cabang_id", row.cabang_id)
        .in("produk_id", produkIds);

      const pctByProd = new Map<string, number>();
      for (const o of (ownData ?? []) as Array<{
        produk_id: string;
        persentase: number;
      }>) {
        pctByProd.set(
          o.produk_id,
          (pctByProd.get(o.produk_id) ?? 0) + Number(o.persentase || 0)
        );
      }

      const missing: string[] = [];
      for (const pid of produkIds) {
        const totalPct = pctByProd.get(pid) ?? 0;
        if (totalPct < 99.99) {
          const nama =
            itemsToValidate.find((i) => i.produk_id === pid)?.produk
              ?.nama_produk ?? "Produk";
          missing.push(`${nama} (${totalPct.toFixed(0)}%)`);
        }
      }
      setMissingOwnershipProducts(missing);
      setCheckingOwnership(false);
    }
  }

  async function handleStartRental(row: TransaksiRow) {
    setProcessingId(row.id);
    const supabase = createClient();
    const { error } = await supabase
      .from("pemesanan")
      .update({ status: "berlangsung" })
      .eq("id", row.id);

    setProcessingId(null);
    setStartTarget(null);
    if (error) {
      toast.error("Gagal memulai penyewaan: " + error.message);
      return;
    }

    await logActivity(supabase, {
      userProfile,
      cabangId: row.cabang_id,
      module: "transaksi",
      action: "status_change",
      entityId: row.id,
      entityLabel: row.kode_pemesanan,
      summary: `Memulai penyewaan (serah terima barang) ${row.kode_pemesanan}`,
      beforeData: { status: "sudah_dp" },
      afterData: { status: "berlangsung" },
    });

    toast.success(
      `Serah terima barang ${row.kode_pemesanan} dicatat (Berlangsung).`
    );
    await fetchTransaksi();
  }

  async function handleSaveLateOnly() {
    if (!finishTarget) return;
    setSavingLateOnly(true);
    const supabase = createClient();

    const { error } = await supabase
      .from("pemesanan")
      .update({
        hari_terlambat: lateDaysNum,
        biaya_keterlambatan: computedLateFee,
        catatan_keterlambatan: lateNotes.trim() || null,
        total_biaya: effectiveTotalBiaya,
      })
      .eq("id", finishTarget.id);

    setSavingLateOnly(false);
    if (error) {
      toast.error("Gagal menyimpan keterlambatan: " + error.message);
      return;
    }

    await logActivity(supabase, {
      userProfile,
      cabangId: finishTarget.cabang_id,
      module: "transaksi",
      action: "edit",
      entityId: finishTarget.id,
      entityLabel: finishTarget.kode_pemesanan,
      summary: `Mencatat keterlambatan +${lateDaysNum} hari (${formatRupiah(computedLateFee)}) pada ${finishTarget.kode_pemesanan}`,
      beforeData: {
        hari_terlambat: Number(finishTarget.hari_terlambat || 0),
        biaya_keterlambatan: prevLateFee,
        total_biaya: Number(finishTarget.total_biaya || 0),
      },
      afterData: {
        hari_terlambat: lateDaysNum,
        biaya_keterlambatan: computedLateFee,
        total_biaya: effectiveTotalBiaya,
        catatan_keterlambatan: lateNotes.trim() || null,
      },
    });

    toast.success(
      `Keterlambatan (+${lateDaysNum} hari) tersimpan. Total tagihan diperbarui menjadi ${formatRupiah(effectiveTotalBiaya)}.`
    );
    setFinishTarget(null);
    await fetchTransaksi();
  }

  async function handleConfirmFinish() {
    if (!finishTarget) return;
    const needSettleNow = effectiveSisaBayar > 0;
    if (needSettleNow && !payLateNow) {
      toast.error(
        `Transaksi belum lunas (kurang ${formatRupiah(effectiveSisaBayar)}). Centang pelunasan langsung atau klik "Simpan Keterlambatan (Tunda Selesai)".`
      );
      return;
    }
    if (effectiveTotalBiaya > 0 && missingOwnershipProducts.length > 0) {
      toast.error(
        `Atur kepemilikan aset hingga 100% terlebih dahulu untuk: ${missingOwnershipProducts.join(", ")}`
      );
      return;
    }
    if (bensinNum > 0 && !bensinPenerimaId) {
      toast.error(
        "Pilih karyawan penerima bensin (wajib jika biaya bensin diisi)."
      );
      return;
    }
    if (finishPengurangMelebihi) {
      toast.error(
        `Total pengurang biaya (${formatRupiah(totalPengurangSemua)}) tidak boleh melebihi total transaksi (${formatRupiah(finishKotor)}).`
      );
      return;
    }

    setFinishing(true);
    const supabase = createClient();
    const effectiveFinishDate =
      tanggalSelesaiCatat || new Date().toISOString().slice(0, 10);
    const isSponsorZero = finishKotor === 0;

    // 0. Jika ada sisa tagihan (termasuk denda keterlambatan) dan dicentang lunasi langsung
    let nextTotalDibayar = Number(finishTarget.total_dibayar || 0);
    if (needSettleNow && payLateNow) {
      const payIso = latePayDate
        ? new Date(`${latePayDate}T12:00:00`).toISOString()
        : new Date().toISOString();
      const { error: payErr } = await supabase.from("pembayaran").insert({
        pemesanan_id: finishTarget.id,
        cabang_id: finishTarget.cabang_id,
        jenis_pembayaran: "pelunasan",
        nominal: effectiveSisaBayar,
        metode_pembayaran: latePayMethod,
        tanggal_bayar: payIso,
        is_hangus: false,
        keterangan:
          lateDaysNum > 0
            ? `Pelunasan denda keterlambatan (+${lateDaysNum} hari)${lateNotes.trim() ? `: ${lateNotes.trim()}` : ""}`
            : "Pelunasan sisa tagihan saat penyelesaian transaksi",
        created_by: userProfile?.id ?? null,
      });

      if (payErr) {
        setFinishing(false);
        toast.error("Gagal mencatat pelunasan keterlambatan: " + payErr.message);
        return;
      }
      nextTotalDibayar += effectiveSisaBayar;
    }

    // 1. Catat pengeluaran bensin transaksi (bila diisi) + alokasi proporsional produknya
    if (bensinNum > 0) {
      const { data: bensinExp, error: bensinErr } = await supabase
        .from("pengeluaran")
        .insert({
          cabang_id: finishTarget.cabang_id,
          pemesanan_id: finishTarget.id,
          kategori: "bensin",
          nominal: bensinNum,
          tanggal: effectiveFinishDate,
          penerima_karyawan_id: bensinPenerimaId,
          sudah_dibayar: false,
          keterangan:
            biayaKet.trim() ||
            (isSponsorZero
              ? `Bensin transaksi sponsor ${finishTarget.kode_pemesanan} (Kas)`
              : `Bensin transaksi ${finishTarget.kode_pemesanan}`),
          created_by: userProfile?.id ?? null,
        })
        .select("id")
        .single();

      if (bensinErr || !bensinExp) {
        setFinishing(false);
        toast.error(
          "Gagal mencatat pengeluaran bensin: " + (bensinErr?.message ?? "")
        );
        return;
      }

      if (isSponsorZero) {
        await supabase.from("mutasi_kas").insert({
          cabang_id: finishTarget.cabang_id,
          pembagian_hasil_id: null,
          pengeluaran_id: bensinExp.id,
          jenis: "keluar",
          nominal: bensinNum,
          tanggal: effectiveFinishDate,
          keterangan: `[Bensin Sponsor] ${biayaKet.trim() || finishTarget.kode_pemesanan}`,
          created_by: userProfile?.id ?? null,
        });
      }

      const revMap = new Map<string, ProdukRevenueInput>();
      for (const it of finishTarget.pemesanan_item ?? []) {
        const cur = revMap.get(it.produk_id) ?? {
          produk_id: it.produk_id,
          nama_produk: it.produk?.nama_produk ?? "Produk",
          pendapatan: 0,
        };
        cur.pendapatan += Number(it.subtotal || 0);
        revMap.set(it.produk_id, cur);
      }
      const alokasi = hitungProporsiBensin(
        bensinNum,
        Array.from(revMap.values())
      );
      if (alokasi.length > 0) {
        await supabase.from("alokasi_bensin_produk").insert(
          alokasi.map((item) => ({
            pengeluaran_id: bensinExp.id,
            produk_id: item.produk_id,
            pendapatan_produk_acuan: item.pendapatan_produk_acuan,
            proporsi_persen: item.proporsi_persen,
            nominal_alokasi: item.nominal_alokasi,
          }))
        );
      }
    }

    // 2. Catat pengeluaran parkir/biaya lain transaksi (bila diisi)
    if (parkirNum > 0) {
      const { data: parkirExp, error: parkirErr } = await supabase
        .from("pengeluaran")
        .insert({
          cabang_id: finishTarget.cabang_id,
          pemesanan_id: finishTarget.id,
          kategori: "parkir",
          nominal: parkirNum,
          tanggal: effectiveFinishDate,
          penerima_karyawan_id: null,
          sudah_dibayar: true,
          tanggal_bayar: new Date().toISOString(),
          keterangan:
            biayaKet.trim() ||
            (isSponsorZero
              ? `Biaya parkir transaksi sponsor ${finishTarget.kode_pemesanan} (Kas)`
              : `Biaya parkir/operasional transaksi ${finishTarget.kode_pemesanan}`),
          created_by: userProfile?.id ?? null,
        })
        .select("id")
        .single();

      if (parkirErr || !parkirExp) {
        setFinishing(false);
        toast.error(
          "Gagal mencatat biaya parkir: " + (parkirErr?.message ?? "")
        );
        return;
      }

      if (isSponsorZero) {
        await supabase.from("mutasi_kas").insert({
          cabang_id: finishTarget.cabang_id,
          pembagian_hasil_id: null,
          pengeluaran_id: parkirExp.id,
          jenis: "keluar",
          nominal: parkirNum,
          tanggal: effectiveFinishDate,
          keterangan: `[Parkir Sponsor] ${biayaKet.trim() || finishTarget.kode_pemesanan}`,
          created_by: userProfile?.id ?? null,
        });
      }
    }

    // 3. Tandai transaksi selesai & simpan info keterlambatan + total terbaru
    const { error: updErr } = await supabase
      .from("pemesanan")
      .update({
        status: "selesai",
        hari_terlambat: lateDaysNum,
        biaya_keterlambatan: computedLateFee,
        catatan_keterlambatan: lateNotes.trim() || null,
        total_biaya: effectiveTotalBiaya,
        total_dibayar: nextTotalDibayar,
      })
      .eq("id", finishTarget.id);

    if (updErr) {
      setFinishing(false);
      toast.error("Gagal menyelesaikan transaksi: " + updErr.message);
      return;
    }

    // 4. Hitung pembagian hasil (otomatis memotong seluruh pengeluaran yg tertaut pemesanan_id)
    try {
      await generatePembagianHasil(
        supabase,
        finishTarget.id,
        userProfile?.id,
        effectiveFinishDate
      );
    } catch (err) {
      setFinishing(false);
      toast.error(
        "Transaksi selesai, namun gagal membuat draf pembagian hasil: " +
          (err instanceof Error ? err.message : "Unknown")
      );
      setFinishTarget(null);
      await fetchTransaksi();
      return;
    }

    await logActivity(supabase, {
      userProfile,
      cabangId: finishTarget.cabang_id,
      module: "transaksi",
      action: "status_change",
      entityId: finishTarget.id,
      entityLabel: finishTarget.kode_pemesanan,
      summary:
        lateDaysNum > 0
          ? `Menyelesaikan transaksi ${finishTarget.kode_pemesanan} (terlambat +${lateDaysNum} hari, denda ${formatRupiah(computedLateFee)}) & menghitung pembagian hasil`
          : `Menyelesaikan transaksi ${finishTarget.kode_pemesanan} & menghitung pembagian hasil`,
      beforeData: { status: "berlangsung" },
      afterData: {
        status: "selesai",
        tanggal_selesai_catat: effectiveFinishDate,
        hari_terlambat: lateDaysNum,
        biaya_keterlambatan: computedLateFee,
        total_biaya: effectiveTotalBiaya,
        bensin: bensinNum,
        parkir: parkirNum,
      },
    });

    setFinishing(false);
    toast.success(
      `Transaksi ${finishTarget.kode_pemesanan} selesai & pembagian hasil (45/50/5) siap diproses.`
    );
    setFinishTarget(null);
    await fetchTransaksi();
  }

  async function openCancelFinishDialog(row: TransaksiRow) {
    if (!isOwner) return;
    setCancelFinishTarget(row);
    setCancelFinishChecking(true);
    setCancelFinishBlocked(null);
    setCancelFinishSummary(null);
    setCancelFinishReason("");
    setCancelFinishDeleteExpenses(true);

    const supabase = createClient();
    const [{ data: phRows, error: phErr }, { data: expRows, error: expErr }] =
      await Promise.all([
        supabase
          .from("pembagian_hasil")
          .select(
            "id, dasar_pembagian, alokasi_gaji_45, alokasi_dividen_50, alokasi_kas_5, pembagian_gaji_detail(id, nominal, sudah_dibayar, karyawan(nama_karyawan)), pembagian_dividen_detail(id, nominal, sudah_dibayar, pemilik(nama_pemilik))"
          )
          .eq("pemesanan_id", row.id),
        supabase
          .from("pengeluaran")
          .select("id, kategori, nominal, sudah_dibayar")
          .eq("pemesanan_id", row.id),
      ]);

    if (phErr || expErr) {
      toast.error(
        "Gagal memeriksa status pembagian hasil: " +
          (phErr?.message ?? expErr?.message ?? "")
      );
      setCancelFinishChecking(false);
      setCancelFinishTarget(null);
      return;
    }

    const ph = (phRows?.[0] ?? null) as unknown as {
      id: string;
      dasar_pembagian: number;
      alokasi_gaji_45: number;
      alokasi_dividen_50: number;
      alokasi_kas_5: number;
      pembagian_gaji_detail?: Array<{
        id: string;
        nominal: number;
        sudah_dibayar: boolean;
        karyawan?: { nama_karyawan: string } | null;
      }>;
      pembagian_dividen_detail?: Array<{
        id: string;
        nominal: number;
        sudah_dibayar: boolean;
        pemilik?: { nama_pemilik: string } | null;
      }>;
    } | null;

    const expenses = (expRows ?? []) as Array<{
      id: string;
      kategori: string;
      nominal: number;
      sudah_dibayar: boolean;
    }>;

    const paidLabels: string[] = [];
    if (ph) {
      for (const g of ph.pembagian_gaji_detail ?? []) {
        if (g.sudah_dibayar && Number(g.nominal) > 0) {
          paidLabels.push(
            `Gaji ${g.karyawan?.nama_karyawan ?? "Karyawan"} (${formatRupiah(g.nominal)})`
          );
        }
      }
      for (const d of ph.pembagian_dividen_detail ?? []) {
        if (d.sudah_dibayar && Number(d.nominal) > 0) {
          paidLabels.push(
            `Dividen ${d.pemilik?.nama_pemilik ?? "Pemilik"} (${formatRupiah(d.nominal)})`
          );
        }
      }
    }
    for (const e of expenses) {
      if (e.kategori === "bensin" && e.sudah_dibayar && Number(e.nominal) > 0) {
        paidLabels.push(`Reimburse Bensin (${formatRupiah(e.nominal)})`);
      }
    }

    if (paidLabels.length > 0 && ph) {
      setCancelFinishBlocked({ phId: ph.id, paidLabels });
    } else {
      setCancelFinishSummary({
        phId: ph?.id ?? null,
        dasarPembagian: Number(ph?.dasar_pembagian ?? 0),
        alokasiGaji: Number(ph?.alokasi_gaji_45 ?? 0),
        alokasiDividen: Number(ph?.alokasi_dividen_50 ?? 0),
        alokasiKas: Number(ph?.alokasi_kas_5 ?? 0),
        linkedExpenseCount: expenses.length,
      });
    }

    setCancelFinishChecking(false);
  }

  async function handleConfirmCancelFinish() {
    if (!cancelFinishTarget || !cancelFinishSummary || !isOwner) return;
    const reason = cancelFinishReason.trim();
    if (reason.length < 3) {
      toast.error("Alasan pembatalan wajib diisi (minimal 3 karakter).");
      return;
    }

    setCancelingFinish(true);
    const supabase = createClient();

    try {
      const phId = cancelFinishSummary.phId;

      if (phId) {
        const { error: kasErr } = await supabase
          .from("mutasi_kas")
          .delete()
          .eq("pembagian_hasil_id", phId);
        if (kasErr) throw new Error("Gagal menghapus mutasi kas: " + kasErr.message);

        const { error: gajiErr } = await supabase
          .from("pembagian_gaji_detail")
          .delete()
          .eq("pembagian_hasil_id", phId);
        if (gajiErr)
          throw new Error("Gagal menghapus detail gaji: " + gajiErr.message);

        const { error: divErr } = await supabase
          .from("pembagian_dividen_detail")
          .delete()
          .eq("pembagian_hasil_id", phId);
        if (divErr)
          throw new Error("Gagal menghapus detail dividen: " + divErr.message);

        const { error: phDelErr } = await supabase
          .from("pembagian_hasil")
          .delete()
          .eq("id", phId);
        if (phDelErr)
          throw new Error("Gagal menghapus pembagian hasil: " + phDelErr.message);
      }

      if (
        cancelFinishDeleteExpenses &&
        cancelFinishSummary.linkedExpenseCount > 0
      ) {
        const { data: expIds } = await supabase
          .from("pengeluaran")
          .select("id")
          .eq("pemesanan_id", cancelFinishTarget.id);

        const idList = (expIds ?? []).map((x) => x.id);
        if (idList.length > 0) {
          await supabase
            .from("alokasi_bensin_produk")
            .delete()
            .in("pengeluaran_id", idList);

          const { error: expDelErr } = await supabase
            .from("pengeluaran")
            .delete()
            .eq("pemesanan_id", cancelFinishTarget.id);
          if (expDelErr)
            throw new Error(
              "Gagal menghapus pengeluaran transaksi: " + expDelErr.message
            );
        }
      }

      const { error: updErr } = await supabase
        .from("pemesanan")
        .update({ status: "berlangsung" })
        .eq("id", cancelFinishTarget.id);
      if (updErr)
        throw new Error(
          "Gagal mengembalikan status transaksi: " + updErr.message
        );

      await logActivity(supabase, {
        userProfile,
        cabangId: cancelFinishTarget.cabang_id,
        module: "transaksi",
        action: "undo",
        entityId: cancelFinishTarget.id,
        entityLabel: cancelFinishTarget.kode_pemesanan,
        summary: `Membatalkan status Selesai transaksi ${cancelFinishTarget.kode_pemesanan} (kembali ke Berlangsung)`,
        reason,
        beforeData: {
          status: "selesai",
          dasar_pembagian: cancelFinishSummary.dasarPembagian,
          alokasi_gaji: cancelFinishSummary.alokasiGaji,
          alokasi_dividen: cancelFinishSummary.alokasiDividen,
          alokasi_kas: cancelFinishSummary.alokasiKas,
          jumlah_pengeluaran_tertaut: cancelFinishSummary.linkedExpenseCount,
        },
        afterData: {
          status: "berlangsung",
          hapus_bensin_parkir_tertaut: cancelFinishDeleteExpenses,
        },
      });

      toast.success(
        `Status Selesai ${cancelFinishTarget.kode_pemesanan} dibatalkan (kembali ke Berlangsung).`
      );
      setCancelFinishTarget(null);
      setCancelFinishSummary(null);
      setCancelFinishReason("");
      await fetchTransaksi();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Gagal membatalkan status selesai transaksi."
      );
    } finally {
      setCancelingFinish(false);
    }
  }

  const monthOptions = useMemo(
    () => buildMonthOptions(rows.map((r) => r.tanggal_mulai)),
    [rows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const matchStatus = statusFilter === "all" || r.status === statusFilter;
      const matchAsal =
        asalFilter === "all" ||
        (r.asal_pemesanan ?? ASAL_PEMESANAN.DATANG_LANGSUNG) === asalFilter;
      if (!matchStatus || !matchAsal) return false;
      if (!matchesMonth(r.tanggal_mulai, monthFilter)) return false;
      if (q) {
        const hay = [
          r.kode_pemesanan,
          r.customer?.nama ?? "",
          r.nama_event ?? "",
          r.lokasi_event ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, statusFilter, asalFilter, monthFilter, search]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, asalFilter, monthFilter, search]);

  const paginatedRows = useMemo(
    () => paginateItems(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
          Realisasi Transaksi Penyewaan
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Kelola serah terima barang hingga penyelesaian sewa untuk memicu
          pembagian hasil 45% / 50% / 5%.
        </p>
      </div>

      <div className="space-y-2.5">
        <Tabs
          value={statusFilter}
          onValueChange={setStatusFilter}
          className="min-w-0 max-w-full"
        >
          <TabsList>
            <TabsTrigger value="all">Semua</TabsTrigger>
            <TabsTrigger value="sudah_dp">Siap Diambil (Sudah DP)</TabsTrigger>
            <TabsTrigger value="berlangsung">Berlangsung</TabsTrigger>
            <TabsTrigger value="selesai">Selesai</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { value: "all", label: "Semua Asal" },
            { value: ASAL_PEMESANAN.DATANG_LANGSUNG, label: "Datang Langsung" },
            { value: ASAL_PEMESANAN.PROSPEK, label: "Dari Prospek" },
          ].map((opt) => (
            <Button
              key={opt.value}
              type="button"
              size="sm"
              variant={asalFilter === opt.value ? "default" : "outline"}
              className="h-8 text-xs"
              onClick={() => setAsalFilter(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ArrowLeftRight className="h-4 w-4" />
            Daftar Transaksi ({filtered.length})
          </CardTitle>
          <CardDescription>
            Pembagian hasil hanya dipicu setelah status transaksi menjadi
            Selesai (Aturan 15).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TableToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari kode nota, customer, nama acara, lokasi..."
            monthValue={monthFilter}
            onMonthChange={setMonthFilter}
            monthOptions={monthOptions}
            monthPlaceholder="Semua Bulan Acara"
            totalFiltered={filtered.length}
            totalAll={rows.length}
            hasActiveFilter={
              search.trim() !== "" ||
              monthFilter !== "ALL" ||
              statusFilter !== "all" ||
              asalFilter !== "all"
            }
            onReset={() => {
              setSearch("");
              setMonthFilter("ALL");
              setStatusFilter("all");
              setAsalFilter("all");
            }}
          />
          {/* Mobile Card View */}
          <div className="space-y-3 md:hidden">
            {loading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Memuat transaksi...
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                Belum ada transaksi pada filter ini.
              </div>
            ) : (
              paginatedRows.map((r) => {
                const sisa = Math.max(
                  0,
                  Number(r.total_biaya) - Number(r.total_dibayar)
                );
                const phId = r.pembagian_hasil?.[0]?.id;
                return (
                  <div
                    key={`m-${r.id}`}
                    className="rounded-xl border bg-card p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold break-words">
                          {r.nama_event || r.customer?.nama || "-"}
                        </div>
                        <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                          <span>{r.kode_pemesanan}</span>
                          <CopyCodeButton code={r.kode_pemesanan} />
                        </div>
                      </div>
                      <Badge
                        variant={
                          r.status === "selesai" ? "default" : "secondary"
                        }
                        className="shrink-0 text-[10px]"
                      >
                        {r.status === "sudah_dp" &&
                        Number(r.total_biaya) > 0 &&
                        sisa === 0
                          ? "Siap Diambil (Lunas)"
                          : (STATUS_PEMESANAN_LABEL[
                              r.status as StatusPemesanan
                            ] ?? r.status)}
                      </Badge>
                    </div>

                    <div className="space-y-1 text-muted-foreground">
                      <div>
                        PIC: {r.customer?.nama ?? "-"}
                        {r.lokasi_event ? ` • ${r.lokasi_event}` : ""}
                        {r.cabang?.nama_cabang
                          ? ` • ${r.cabang.nama_cabang}`
                          : ""}
                      </div>
                      <div>
                        {formatTanggalLengkap(r.tanggal_mulai)} s/d{" "}
                        {formatTanggalLengkap(r.tanggal_selesai)}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-2">
                      <div>
                        <div className="text-[10px] text-muted-foreground">
                          Total Biaya
                        </div>
                        <div className="font-semibold tabular-nums">
                          {formatRupiah(r.total_biaya)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-muted-foreground">
                          Terbayar
                        </div>
                        <div className="font-semibold tabular-nums text-emerald-600">
                          {formatRupiah(r.total_dibayar)}
                          {sisa > 0 && (
                            <span className="block text-[10px] text-amber-600">
                              Kurang {formatRupiah(sisa)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t pt-2.5">
                        {r.status === "sudah_dp" && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            disabled={processingId === r.id}
                            onClick={() => setStartTarget(r)}
                          >
                            <Play className="mr-1 h-3.5 w-3.5" />
                            Mulai Sewa
                          </Button>
                        )}
                        {r.status === "berlangsung" && (
                          <Button
                            size="sm"
                            className="h-8 text-xs"
                            onClick={() => void openFinishDialog(r)}
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            Selesaikan
                          </Button>
                        )}
                        {r.status === "selesai" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs"
                              onClick={() =>
                                router.push(
                                  phId
                                    ? `/pembagian-hasil/${phId}`
                                    : "/pembagian-hasil"
                                )
                              }
                            >
                              <Percent className="mr-1 h-3.5 w-3.5" />
                              Lihat Bagi Hasil
                            </Button>
                            {isOwner && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs border-amber-300 text-amber-700"
                                onClick={() => void openCancelFinishDialog(r)}
                              >
                                <RotateCcw className="mr-1 h-3.5 w-3.5" />
                                Batalkan Selesai
                              </Button>
                            )}
                          </>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() => setNotaPemesananId(r.id)}
                        >
                          <FileText className="mr-1 h-3.5 w-3.5" />
                          Nota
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
                  <TableHead>Kode</TableHead>
                  <TableHead>Acara &amp; PIC</TableHead>
                  <TableHead>Periode Sewa</TableHead>
                  <TableHead className="text-right">Total Biaya</TableHead>
                  <TableHead className="text-right">Terbayar</TableHead>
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
                      Memuat transaksi...
                    </TableCell>
                  </TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Belum ada transaksi pada filter ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedRows.map((r) => {
                    const sisa = Math.max(
                      0,
                      Number(r.total_biaya) - Number(r.total_dibayar)
                    );
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="font-mono text-xs font-semibold">
                          <div className="inline-flex items-center gap-1">
                            <span>{r.kode_pemesanan}</span>
                            <CopyCodeButton code={r.kode_pemesanan} />
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold">
                            {r.nama_event || r.customer?.nama || "-"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            PIC: {r.customer?.nama ?? "-"}
                            {r.posisi_pemesan ? ` (${r.posisi_pemesan})` : ""}
                            {r.lokasi_event ? ` • ${r.lokasi_event}` : ""}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground mt-0.5">
                            <span>{r.cabang?.nama_cabang ?? "-"}</span>
                            {r.jaminan && (
                              <span>&bull; Jaminan: {r.jaminan}</span>
                            )}
                            <Badge
                              variant={
                                r.asal_pemesanan === ASAL_PEMESANAN.PROSPEK
                                  ? "secondary"
                                  : "outline"
                              }
                              className="text-[10px]"
                            >
                              {ASAL_PEMESANAN_LABEL[
                                r.asal_pemesanan ??
                                  ASAL_PEMESANAN.DATANG_LANGSUNG
                              ]}
                            </Badge>
                            {Number(r.hari_terlambat || 0) > 0 && (
                              <Badge
                                variant="outline"
                                className="border-amber-300 bg-amber-50 text-[10px] text-amber-800"
                              >
                                Telat +{r.hari_terlambat} hr (
                                {formatRupiah(Number(r.biaya_keterlambatan || 0))}
                                )
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div>{formatTanggalLengkap(r.tanggal_mulai)}</div>
                          <div className="text-muted-foreground">
                            s/d {formatTanggalLengkap(r.tanggal_selesai)}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          <div>{formatRupiah(r.total_biaya)}</div>
                          {Number(r.nominal_diskon || 0) > 0 && (
                            <div className="text-[11px] font-normal text-blue-600">
                              Diskon{" "}
                              {r.jenis_diskon
                                ? JENIS_DISKON_LABEL[r.jenis_diskon]
                                : ""}
                              : -{formatRupiah(r.nominal_diskon)}
                            </div>
                          )}
                          {r.link_mou && (
                            <a
                              href={r.link_mou}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-normal text-primary underline"
                            >
                              MoU <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="text-emerald-600">
                            {formatRupiah(r.total_dibayar)}
                          </div>
                          {sisa > 0 && (
                            <div className="text-[11px] text-amber-600">
                              Kurang: {formatRupiah(sisa)}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <Badge
                              variant={
                                r.status === "selesai" ? "default" : "secondary"
                              }
                              className="w-fit"
                            >
                              {r.status === "sudah_dp" &&
                              Number(r.total_biaya) > 0 &&
                              sisa === 0
                                ? "Siap Diambil (Lunas)"
                                : STATUS_PEMESANAN_LABEL[
                                    r.status as StatusPemesanan
                                  ] ?? r.status}
                            </Badge>
                            {r.jenis_diskon === "sponsor" && (
                              <Badge className="w-fit bg-blue-600 text-[10px]">
                                Sponsor
                              </Badge>
                            )}
                            {r.catatan && (
                              <span className="max-w-[180px] text-[11px] text-muted-foreground">
                                {r.catatan}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        {canManage && (
                          <TableCell className="text-right">
                            <div className="flex flex-wrap justify-end gap-1">
                              {(r.status === "sudah_dp" ||
                                r.status === "berlangsung") &&
                                sisa > 0 && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setDiskonTarget({
                                      id: r.id,
                                      kode_pemesanan: r.kode_pemesanan,
                                      subtotal_sebelum_diskon:
                                        Number(
                                          r.subtotal_sebelum_diskon ||
                                            r.total_biaya
                                        ),
                                      total_biaya: Number(r.total_biaya),
                                      total_dibayar: Number(r.total_dibayar),
                                      jenis_diskon: r.jenis_diskon,
                                      nominal_diskon: Number(
                                        r.nominal_diskon || 0
                                      ),
                                      link_mou: r.link_mou,
                                      catatan: r.catatan,
                                    })
                                  }
                                >
                                  <Tag className="mr-1 h-3.5 w-3.5" />
                                  Diskon
                                </Button>
                              )}
                              {r.status === "sudah_dp" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={processingId === r.id}
                                  onClick={() => setStartTarget(r)}
                                >
                                  {processingId === r.id ? (
                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Play className="mr-1.5 h-3.5 w-3.5" />
                                  )}
                                  Mulai Penyewaan
                                </Button>
                              )}
                              {r.status === "berlangsung" && (
                                <Button
                                  size="sm"
                                  onClick={() => void openFinishDialog(r)}
                                >
                                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                                  Selesaikan Penyewaan
                                </Button>
                              )}
                              {r.status === "selesai" && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      const phId = r.pembagian_hasil?.[0]?.id;
                                      router.push(
                                        phId
                                          ? `/pembagian-hasil/${phId}`
                                          : "/pembagian-hasil"
                                      );
                                    }}
                                  >
                                    <Percent className="mr-1.5 h-3.5 w-3.5" />
                                    Lihat Bagi Hasil
                                  </Button>
                                  {isOwner && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="border-amber-300 text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                                      onClick={() =>
                                        void openCancelFinishDialog(r)
                                      }
                                    >
                                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                      Batalkan Selesai
                                    </Button>
                                  )}
                                </>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setNotaPemesananId(r.id)}
                              >
                                <FileText className="mr-1 h-3.5 w-3.5" />
                                Nota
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
          <TablePagination
            currentPage={page}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </CardContent>
      </Card>

      {/* Dialog Konfirmasi Selesaikan Penyewaan */}
      <Dialog
        open={Boolean(finishTarget)}
        onOpenChange={(open) => !open && !finishing && !savingLateOnly && setFinishTarget(null)}
      >
        <DialogContent preventOutsideClose className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Konfirmasi Penyelesaian Penyewaan</DialogTitle>
            <DialogDescription>
              Pastikan seluruh barang dari transaksi{" "}
              <strong className="font-mono">
                {finishTarget?.kode_pemesanan}
              </strong>{" "}
              telah kembali. Isi keterlambatan (bila ada) sebelum menyelesaikan.
            </DialogDescription>
          </DialogHeader>

          {finishTarget && (
            <div className="space-y-4">
              {/* Ringkasan Tagihan & Durasi */}
              <div className="space-y-1.5 rounded-xl border bg-muted/35 p-3 text-xs sm:text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Durasi Sewa:</span>
                  <span className="font-semibold tabular-nums">
                    {finishTarget.durasi_hari} hari
                    {lateDaysNum > 0 && (
                      <span className="ml-1 text-amber-700">
                        (+{lateDaysNum} hr telat ={" "}
                        {Number(finishTarget.durasi_hari || 0) + lateDaysNum} hari)
                      </span>
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Biaya Sewa Awal:</span>
                  <span className="font-medium tabular-nums">
                    {formatRupiah(baseTotalBiaya)}
                  </span>
                </div>
                {computedLateFee > 0 && (
                  <div className="flex justify-between text-amber-800">
                    <span>
                      Denda Keterlambatan (+{lateDaysNum} hr &times;{" "}
                      {formatRupiah(finishTarifPerHari)}):
                    </span>
                    <span className="font-semibold tabular-nums">
                      +{formatRupiah(computedLateFee)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-border/60 pt-1.5 font-semibold">
                  <span>Total Tagihan Aktual:</span>
                  <span className="tabular-nums">
                    {formatRupiah(effectiveTotalBiaya)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Terbayar:</span>
                  <span className="font-semibold tabular-nums text-emerald-700">
                    {formatRupiah(finishTarget.total_dibayar)}
                  </span>
                </div>
                {effectiveSisaBayar > 0 && (
                  <div className="flex justify-between text-rose-700 font-semibold">
                    <span>Sisa Belum Dibayar:</span>
                    <span className="tabular-nums">
                      {formatRupiah(effectiveSisaBayar)}
                    </span>
                  </div>
                )}
                {existingExpenseTotal > 0 && (
                  <div className="flex justify-between text-xs text-amber-700">
                    <span>Biaya Sudah Tertaut di Pengeluaran:</span>
                    <span className="font-semibold tabular-nums">
                      &minus;{formatRupiah(existingExpenseTotal)}
                    </span>
                  </div>
                )}
                {finishTarget.jaminan && (
                  <div className="flex justify-between border-t border-border/60 pt-1.5 text-xs">
                    <span className="text-muted-foreground">
                      Jaminan (untuk dikembalikan):
                    </span>
                    <span className="font-semibold">{finishTarget.jaminan}</span>
                  </div>
                )}
              </div>

              {/* Blok Keterlambatan Pengembalian (Fix per Hari) */}
              <div className="space-y-3 rounded-xl border border-amber-200/80 bg-amber-50/35 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-amber-950">
                    Keterlambatan Pengembalian (Opsional)
                  </span>
                  <span className="text-[11px] text-amber-800 tabular-nums">
                    Tarif fix: {formatRupiah(finishTarifPerHari)}/hari
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="finish_late_days" className="text-xs">
                      Tambah Hari Terlambat
                    </Label>
                    <Input
                      id="finish_late_days"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={60}
                      value={lateDaysStr}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setLateDaysStr(e.target.value)}
                      className="bg-card"
                    />
                  </div>
                  {lateDaysNum > 0 && (
                    <div className="space-y-1">
                      <Label htmlFor="finish_late_note" className="text-xs">
                        Catatan Keterlambatan (Opsional)
                      </Label>
                      <Input
                        id="finish_late_note"
                        placeholder="Misal: Kembali H+1 sore"
                        value={lateNotes}
                        onChange={(e) => setLateNotes(e.target.value)}
                        className="bg-card"
                      />
                    </div>
                  )}
                </div>

                {effectiveSisaBayar > 0 && (
                  <div className="space-y-2.5 rounded-lg border border-border bg-card p-2.5">
                    <label className="flex items-start gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 rounded border-input"
                        checked={payLateNow}
                        onChange={(e) => setPayLateNow(e.target.checked)}
                      />
                      <span>
                        <strong>
                          Catat pelunasan {formatRupiah(effectiveSisaBayar)}{" "}
                          sekarang
                        </strong>{" "}
                        agar transaksi langsung lunas &amp; selesai.
                      </span>
                    </label>

                    {payLateNow && (
                      <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                        <div className="space-y-1">
                          <Label className="text-[11px]">Metode Bayar</Label>
                          <Select
                            value={latePayMethod}
                            items={[
                              { value: "transfer", label: "Transfer" },
                              { value: "tunai", label: "Tunai" },
                              { value: "qris", label: "QRIS" },
                            ]}
                            onValueChange={(v) =>
                              v && setLatePayMethod(v as MetodePembayaran)
                            }
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="transfer">Transfer</SelectItem>
                              <SelectItem value="tunai">Tunai</SelectItem>
                              <SelectItem value="qris">QRIS</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Tanggal Bayar</Label>
                          <Input
                            type="date"
                            className="h-8 text-xs"
                            value={latePayDate}
                            onChange={(e) => setLatePayDate(e.target.value)}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {(effectiveSisaBayar === 0 || payLateNow) && (
                <div className="space-y-1.5">
                  <Label htmlFor="finish_tanggal" className="text-xs">
                    Tanggal Selesai / Pencatatan Transaksi
                  </Label>
                  <Input
                    id="finish_tanggal"
                    type="date"
                    value={tanggalSelesaiCatat}
                    onChange={(e) => setTanggalSelesaiCatat(e.target.value)}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Dipakai sebagai tanggal pembagian hasil, kas, dan biaya
                    bensin/parkir.
                  </p>
                </div>
              )}

              {effectiveTotalBiaya > 0 &&
                missingOwnershipProducts.length > 0 && (
                  <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                    <p className="font-semibold">
                      Kepemilikan Aset Belum Lengkap (Wajib 100%)
                    </p>
                    <p>
                      Produk berikut belum diatur kepemilikannya hingga 100%:{" "}
                      <strong>{missingOwnershipProducts.join(", ")}</strong>.
                      Atur dulu agar dividen pemilik tidak kosong.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => {
                        setFinishTarget(null);
                        router.push("/kepemilikan-aset");
                      }}
                    >
                      Buka Kepemilikan Aset
                    </Button>
                  </div>
                )}

              {(effectiveSisaBayar === 0 || payLateNow) && (
                <div className="space-y-3 rounded-xl border p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Fuel className="h-3.5 w-3.5 text-primary" />
                      {finishKotor > 0
                        ? "Biaya Pengurang Transaksi (Opsional — Dipotong Sebelum Bagi Hasil)"
                        : "Biaya Bensin / Parkir Transaksi Sponsor Rp 0 (Opsional — Dibebankan ke Kas)"}
                    </div>
                    {finishKotor === 0 && (
                      <p className="rounded bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                        Transaksi Full Sponsor (Rp 0): Biaya bensin/parkir yang
                        diisi akan otomatis mengurangi saldo{" "}
                        <strong>Kas Bisnis</strong> (boleh minus) dan reimburse
                        bensin tetap terlacak untuk karyawan pengantar.
                      </p>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="finish_bensin" className="text-xs">
                          Bensin / Transportasi (Rp)
                        </Label>
                        <Input
                          id="finish_bensin"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          placeholder="0"
                          value={bensinStr}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setBensinStr(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="finish_parkir" className="text-xs">
                          Parkir / Biaya Lain (Rp)
                        </Label>
                        <Input
                          id="finish_parkir"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          placeholder="0"
                          value={parkirStr}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setParkirStr(e.target.value)}
                        />
                      </div>
                    </div>

                    {bensinNum > 0 && (
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          Penerima Bensin (Karyawan Aktif Cabang) *
                        </Label>
                        <Select
                          value={bensinPenerimaId}
                          items={finishBranchEmployees.map((k) => ({
                            value: k.id,
                            label: `${k.nama_karyawan} (${k.jabatan || "Karyawan"})`,
                          }))}
                          onValueChange={(val) =>
                            val && setBensinPenerimaId(val)
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Pilih karyawan penerima bensin" />
                          </SelectTrigger>
                          <SelectContent>
                            {finishBranchEmployees.map((k) => (
                              <SelectItem key={k.id} value={k.id}>
                                {k.nama_karyawan} ({k.jabatan || "Karyawan"})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {(bensinNum > 0 || parkirNum > 0) && (
                      <div className="space-y-1.5">
                        <Label htmlFor="finish_ket_biaya" className="text-xs">
                          Keterangan Biaya (Opsional)
                        </Label>
                        <Input
                          id="finish_ket_biaya"
                          placeholder="Contoh: Bensin antar-jemput FIKES Unsoed"
                          value={biayaKet}
                          onChange={(e) => setBiayaKet(e.target.value)}
                        />
                      </div>
                    )}

                    {finishPengurangMelebihi && (
                      <p className="text-xs font-medium text-destructive">
                        Total pengurang biaya melebihi pendapatan kotor
                        transaksi ({formatRupiah(finishKotor)}).
                      </p>
                    )}

                    {(() => {
                      const pGaji = Number(
                        finishTarget.cabang?.persen_gaji ??
                          PEMBAGIAN_HASIL.GAJI_PERSEN
                      );
                      const pDiv = Number(
                        finishTarget.cabang?.persen_dividen ??
                          PEMBAGIAN_HASIL.DIVIDEN_PERSEN
                      );
                      const pKas = Number(
                        finishTarget.cabang?.persen_kas ??
                          PEMBAGIAN_HASIL.KAS_PERSEN
                      );
                      const alloc = computePoolAllocations(
                        finishDasarBersih,
                        pGaji,
                        pDiv,
                        pKas
                      );
                      return (
                        <div className="space-y-1 rounded-md bg-muted/50 p-2.5 text-xs">
                          <div className="flex justify-between font-semibold">
                            <span>Dasar Pembagian Bersih:</span>
                            <span>{formatRupiah(finishDasarBersih)}</span>
                          </div>
                          <div className="flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground">
                            <span>
                              Gaji {pGaji}%: {formatRupiah(alloc.alokasiGaji)}
                            </span>
                            <span>
                              Dividen {pDiv}%:{" "}
                              {formatRupiah(alloc.alokasiDividen)}
                            </span>
                            <span>
                              Kas {pKas}%: {formatRupiah(alloc.alokasiKas)}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
            </div>
          )}

          <DialogFooter className="flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={finishing || savingLateOnly}
              onClick={() => setFinishTarget(null)}
            >
              Batal
            </Button>
            {finishTarget && effectiveSisaBayar > 0 && isLateChanged && (
              <Button
                type="button"
                variant="outline"
                disabled={finishing || savingLateOnly}
                onClick={handleSaveLateOnly}
              >
                {savingLateOnly && (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                )}
                Simpan Keterlambatan (Tunda Selesai)
              </Button>
            )}
            {finishTarget && effectiveSisaBayar > 0 && !payLateNow ? (
              <Button
                type="button"
                onClick={() => {
                  const id = finishTarget.id;
                  setFinishTarget(null);
                  router.push(`/pembayaran?pemesanan_id=${id}`);
                }}
              >
                Lunasi di Pembayaran
              </Button>
            ) : (
              <Button
                onClick={handleConfirmFinish}
                disabled={
                  finishing ||
                  savingLateOnly ||
                  checkingOwnership ||
                  finishPengurangMelebihi ||
                  (effectiveTotalBiaya > 0 &&
                    missingOwnershipProducts.length > 0)
                }
              >
                {finishing && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {effectiveSisaBayar > 0 && payLateNow
                  ? "Lunasi & Selesaikan"
                  : "Selesaikan & Hitung Bagi Hasil"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(startTarget)}
        onOpenChange={(open) => !open && setStartTarget(null)}
        title="Mulai Penyewaan (Serah Terima Barang)?"
        description={`Pastikan barang untuk transaksi ${startTarget?.kode_pemesanan ?? ""} telah diserahkan ke customer (${startTarget?.customer?.nama ?? "-"}). Status akan berubah menjadi Berlangsung.`}
        confirmLabel="Ya, Serah Terima"
        loading={Boolean(processingId)}
        onConfirm={() => {
          if (startTarget) {
            void handleStartRental(startTarget);
          }
        }}
      />

      <DiskonModal
        open={Boolean(diskonTarget)}
        onOpenChange={(open) => !open && setDiskonTarget(null)}
        pemesanan={diskonTarget}
        onSaved={fetchTransaksi}
      />

      <NotaModal
        pemesananId={notaPemesananId}
        open={Boolean(notaPemesananId)}
        onOpenChange={(open) => !open && setNotaPemesananId(null)}
      />

      {/* Modal Batalkan Selesai (Khusus Owner) */}
      <Dialog
        open={Boolean(cancelFinishTarget)}
        onOpenChange={(open) => {
          if (!open && !cancelingFinish) {
            setCancelFinishTarget(null);
            setCancelFinishBlocked(null);
            setCancelFinishSummary(null);
            setCancelFinishReason("");
          }
        }}
      >
        <DialogContent preventOutsideClose className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700">
              <RotateCcw className="h-4 w-4" />
              Batalkan Status Selesai Transaksi
            </DialogTitle>
            <DialogDescription>
              {cancelFinishTarget
                ? `${cancelFinishTarget.kode_pemesanan} — ${cancelFinishTarget.nama_event || cancelFinishTarget.customer?.nama || "-"}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {cancelFinishChecking ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Memeriksa status pencairan pembagian hasil...</span>
            </div>
          ) : cancelFinishBlocked ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-800 space-y-2">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Tidak dapat membatalkan status Selesai karena sudah ada item
                    yang ditandai Dibayar:
                  </span>
                </div>
                <ul className="list-disc pl-6 space-y-0.5">
                  {cancelFinishBlocked.paidLabels.map((lbl, idx) => (
                    <li key={idx}>{lbl}</li>
                  ))}
                </ul>
                <p className="pt-1 text-red-700">
                  Batalkan dulu status dibayar di halaman Detail Pembagian Hasil
                  sebelum membatalkan status Selesai.
                </p>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCancelFinishTarget(null)}
                >
                  Tutup
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    const targetPhId = cancelFinishBlocked.phId;
                    setCancelFinishTarget(null);
                    router.push(`/pembagian-hasil/${targetPhId}`);
                  }}
                >
                  Buka Detail Pembagian Hasil
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-4 text-sm">
              <div className="rounded-lg border bg-muted/40 p-3 text-xs space-y-1">
                <p className="font-medium text-foreground">
                  Dampak Pembatalan Status Selesai:
                </p>
                <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                  <li>
                    Status pemesanan kembali ke <strong>Berlangsung</strong>.
                  </li>
                  <li>
                    Draf Pembagian Hasil &amp; mutasi Kas otomatis dari bagi
                    hasil ({formatRupiah(cancelFinishSummary?.alokasiKas ?? 0)})
                    akan dihapus.
                  </li>
                  <li>
                    Tindakan ini tercatat permanen di{" "}
                    <strong>Riwayat Aktivitas</strong>.
                  </li>
                </ul>
              </div>

              {(cancelFinishSummary?.linkedExpenseCount ?? 0) > 0 && (
                <label className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/50 p-3 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-amber-600"
                    checked={cancelFinishDeleteExpenses}
                    onChange={(e) =>
                      setCancelFinishDeleteExpenses(e.target.checked)
                    }
                    disabled={cancelingFinish}
                  />
                  <span>
                    <strong>
                      Sekalian hapus catatan bensin &amp; parkir yang tertaut ke
                      transaksi ini ({cancelFinishSummary?.linkedExpenseCount}{" "}
                      item)
                    </strong>
                    <span className="block text-muted-foreground mt-0.5">
                      Termasuk otomatis menghapus mutasi kas keluar terkait
                      (jika transaksi sponsor Rp 0).
                    </span>
                  </span>
                </label>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="cancel-finish-reason">
                  Alasan Pembatalan *
                </Label>
                <Textarea
                  id="cancel-finish-reason"
                  rows={3}
                  placeholder="Contoh: Salah input bensin/parkir / lupa tambah diskon item..."
                  value={cancelFinishReason}
                  onChange={(e) => setCancelFinishReason(e.target.value)}
                  disabled={cancelingFinish}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={cancelingFinish}
                  onClick={() => setCancelFinishTarget(null)}
                >
                  Tutup
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={
                    cancelingFinish || cancelFinishReason.trim().length < 3
                  }
                  onClick={handleConfirmCancelFinish}
                >
                  {cancelingFinish && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Ya, Batalkan Selesai
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
