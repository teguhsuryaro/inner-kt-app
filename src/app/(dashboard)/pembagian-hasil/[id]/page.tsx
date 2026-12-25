"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FileDown,
  Fuel,
  ImageDown,
  Loader2,
  Lock,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
import {
  formatPersentase,
  formatRupiah,
  formatTanggal,
} from "@/lib/formatters";
import {
  computePembagianStatus,
  computePoolAllocations,
  fetchBensinByPemesananIds,
  summarizeDistribusiPembagian,
  updatePembagianHasilPoolSchema,
  type BensinDistribusiItem,
} from "@/lib/finance-utils";
import { downloadElementAsJpg, downloadElementAsPdf } from "@/lib/document-export";
import { logActivity } from "@/lib/audit-log";
import type {
  PembagianDividenDetail,
  PembagianGajiDetail,
  PembagianHasil,
} from "@/types/database";
import { LaporanTransaksiDocument } from "@/components/documents/laporan-transaksi-document";
import { Button } from "@/components/ui/button";
import { CopyCodeButton } from "@/components/ui/copy-code-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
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

interface GajiDetailJoin extends PembagianGajiDetail {
  karyawan?: {
    nama_karyawan: string;
    jabatan: string | null;
    profile_id: string | null;
  } | null;
}

interface DividenDetailJoin extends PembagianDividenDetail {
  produk?: { nama_produk: string } | null;
  pemilik?: {
    nama_pemilik: string;
    profile_id: string | null;
    total_modal_kembali: number;
  } | null;
}

interface PembagianHasilDetail extends PembagianHasil {
  cabang?: {
    nama_cabang: string;
    persen_gaji?: number | null;
    persen_dividen?: number | null;
    persen_kas?: number | null;
  } | null;
  pemesanan?: {
    kode_pemesanan: string;
    total_biaya: number;
    nama_event: string | null;
    customer?: { nama: string } | null;
  } | null;
  pembagian_gaji_detail?: GajiDetailJoin[];
  pembagian_dividen_detail?: DividenDetailJoin[];
  bensin_items?: BensinDistribusiItem[];
}

export default function DetailPembagianHasilPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { userProfile } = useBranch();
  const isOwner = userProfile?.role === USER_ROLES.OWNER;
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;

  const exportRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<PembagianHasilDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<"pdf" | "jpg" | null>(null);
  const [payingKey, setPayingKey] = useState<string | null>(null);
  const [payConfirm, setPayConfirm] = useState<
    | { type: "gaji"; detail: GajiDetailJoin }
    | { type: "bensin"; detail: BensinDistribusiItem }
    | { type: "dividen"; detail: DividenDetailJoin }
    | null
  >(null);

  // Modal Batalkan Dibayar (Undo — khusus Owner)
  const [undoTarget, setUndoTarget] = useState<
    | { type: "gaji"; detail: GajiDetailJoin }
    | { type: "bensin"; detail: BensinDistribusiItem }
    | { type: "dividen"; detail: DividenDetailJoin }
    | null
  >(null);
  const [undoReason, setUndoReason] = useState("");
  const [undoing, setUndoing] = useState(false);

  // Modal Ubah Komposisi Gaji (2-arah: Persen <-> Rupiah)
  const [editGajiOpen, setEditGajiOpen] = useState(false);
  const [gajiNominalMap, setGajiNominalMap] = useState<Record<string, string>>(
    {}
  );
  const [gajiPctMap, setGajiPctMap] = useState<Record<string, string>>({});
  const [gajiAlasan, setGajiAlasan] = useState("");
  const [savingGaji, setSavingGaji] = useState(false);

  // Modal Ubah Komposisi Dividen (2-arah: Persen <-> Rupiah)
  const [editDividenOpen, setEditDividenOpen] = useState(false);
  const [dividenNominalMap, setDividenNominalMap] = useState<
    Record<string, string>
  >({});
  const [dividenPctMap, setDividenPctMap] = useState<Record<string, string>>(
    {}
  );
  const [dividenAlasan, setDividenAlasan] = useState("");
  const [savingDividen, setSavingDividen] = useState(false);

  // Modal Ubah Skema Pool (Gaji % / Dividen % / Kas %) per Transaksi
  const [editPoolOpen, setEditPoolOpen] = useState(false);
  const [poolGajiStr, setPoolGajiStr] = useState("45");
  const [poolDividenStr, setPoolDividenStr] = useState("50");
  const [poolKasStr, setPoolKasStr] = useState("5");
  const [savingPool, setSavingPool] = useState(false);

  const fetchData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const supabase = createClient();

    const { data: ph, error } = await supabase
      .from("pembagian_hasil")
      .select(
        "*, cabang(nama_cabang, persen_gaji, persen_dividen, persen_kas), pemesanan(kode_pemesanan, total_biaya, nama_event, customer(nama)), pembagian_gaji_detail(*, karyawan(nama_karyawan, jabatan, profile_id)), pembagian_dividen_detail(*, produk(nama_produk), pemilik(nama_pemilik, profile_id, total_modal_kembali))"
      )
      .eq("id", id)
      .single();

    if (error || !ph) {
      toast.error("Gagal memuat detail pembagian hasil");
      setData(null);
      setLoading(false);
      return;
    }

    const row = ph as unknown as PembagianHasilDetail;

    const bensinMap = await fetchBensinByPemesananIds(supabase, [
      row.pemesanan_id,
    ]);
    const bensinItems = bensinMap.get(row.pemesanan_id) ?? [];

    setData({ ...row, bensin_items: bensinItems });
    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const gajiList = useMemo(
    () => data?.pembagian_gaji_detail ?? [],
    [data]
  );
  const bensinList = useMemo(() => data?.bensin_items ?? [], [data]);
  const dividenList = useMemo(
    () => data?.pembagian_dividen_detail ?? [],
    [data]
  );

  const isGajiLocked = gajiList.some(
    (g) => g.sudah_dibayar && Number(g.nominal) > 0
  );
  const isDividenLocked = dividenList.some(
    (d) => d.sudah_dibayar && Number(d.nominal) > 0
  );
  const isPoolLocked = isGajiLocked || isDividenLocked;

  const persenGaji = Number(data?.persen_gaji ?? 45);
  const persenDividen = Number(data?.persen_dividen ?? 50);
  const persenKas = Number(data?.persen_kas ?? 5);

  function openEditPool() {
    if (!data) return;
    setPoolGajiStr(String(Number(data.persen_gaji ?? 45)));
    setPoolDividenStr(String(Number(data.persen_dividen ?? 50)));
    setPoolKasStr(String(Number(data.persen_kas ?? 5)));
    setEditPoolOpen(true);
  }

  const poolGajiNum = Math.max(0, Number(poolGajiStr) || 0);
  const poolDividenNum = Math.max(0, Number(poolDividenStr) || 0);
  const poolKasNum = Math.max(0, Number(poolKasStr) || 0);
  const poolTotalPct = Number(
    (poolGajiNum + poolDividenNum + poolKasNum).toFixed(2)
  );
  const isPoolSchemaValid = Math.abs(poolTotalPct - 100) < 0.01;
  const poolPreviewAlloc = useMemo(
    () =>
      computePoolAllocations(
        Number(data?.dasar_pembagian || 0),
        poolGajiNum,
        poolDividenNum,
        poolKasNum
      ),
    [data?.dasar_pembagian, poolGajiNum, poolDividenNum, poolKasNum]
  );

  async function handleSavePoolSchema() {
    if (!data || !isPoolSchemaValid) return;
    setSavingPool(true);
    try {
      const supabase = createClient();
      await updatePembagianHasilPoolSchema(supabase, {
        pembagianHasilId: data.id,
        cabangId: data.cabang_id,
        kodePemesanan: data.pemesanan?.kode_pemesanan ?? "-",
        tanggalTransaksi:
          data.tanggal_transaksi || data.created_at.slice(0, 10),
        dasarPembagian: Number(data.dasar_pembagian || 0),
        persenGaji: poolGajiNum,
        persenDividen: poolDividenNum,
        persenKas: poolKasNum,
        gajiDetails: gajiList.map((g) => ({
          id: g.id,
          persentase: Number(g.persentase),
        })),
        dividenDetails: dividenList.map((d) => ({
          id: d.id,
          produk_id: d.produk_id,
          persentase_final: Number(d.persentase_final),
          nominal: Number(d.nominal),
        })),
        userId: userProfile?.id ?? null,
      });
      await logActivity(supabase, {
        userProfile,
        cabangId: data.cabang_id,
        module: "pembagian_hasil",
        action: "composition_change",
        entityId: data.id,
        entityLabel: data.pemesanan?.kode_pemesanan ?? data.id,
        summary: `Mengubah skema pool menjadi ${poolGajiNum}% / ${poolDividenNum}% / ${poolKasNum}%`,
        beforeData: {
          persen_gaji: persenGaji,
          persen_dividen: persenDividen,
          persen_kas: persenKas,
        },
        afterData: {
          persen_gaji: poolGajiNum,
          persen_dividen: poolDividenNum,
          persen_kas: poolKasNum,
        },
      });
      toast.success(
        `Skema pool transaksi diubah ke ${poolGajiNum}% / ${poolDividenNum}% / ${poolKasNum}% & buku Kas disinkronkan.`
      );
      setEditPoolOpen(false);
      await fetchData();
    } catch (err) {
      toast.error(
        "Gagal mengubah skema pool: " +
          (err instanceof Error ? err.message : "Unknown error")
      );
    } finally {
      setSavingPool(false);
    }
  }

  const txSummary = useMemo(
    () => (data ? summarizeDistribusiPembagian([data]) : null),
    [data]
  );

  async function syncStatusPembayaran(
    phId: string,
    nextGaji: GajiDetailJoin[],
    nextDividen: DividenDetailJoin[],
    nextBensin: BensinDistribusiItem[]
  ) {
    const nextStatus = computePembagianStatus(nextGaji, nextDividen, nextBensin);
    const supabase = createClient();
    await supabase
      .from("pembagian_hasil")
      .update({ status_pembayaran: nextStatus })
      .eq("id", phId);
  }

  function openUndoDialog(
    target:
      | { type: "gaji"; detail: GajiDetailJoin }
      | { type: "bensin"; detail: BensinDistribusiItem }
      | { type: "dividen"; detail: DividenDetailJoin }
  ) {
    setUndoTarget(target);
    setUndoReason("");
  }

  async function handleConfirmUndo() {
    if (!data || !undoTarget || !isOwner) return;
    const reason = undoReason.trim();
    if (reason.length < 3) {
      toast.error("Alasan pembatalan wajib diisi (minimal 3 karakter).");
      return;
    }

    setUndoing(true);
    const supabase = createClient();
    const kodePemesanan = data.pemesanan?.kode_pemesanan ?? data.id;

    try {
      if (undoTarget.type === "gaji") {
        const detail = undoTarget.detail;
        const namaPenerima = detail.karyawan?.nama_karyawan ?? "Karyawan";
        const { error } = await supabase
          .from("pembagian_gaji_detail")
          .update({ sudah_dibayar: false, tanggal_bayar: null })
          .eq("id", detail.id);
        if (error) throw new Error(error.message);

        const nextGaji = gajiList.map((g) =>
          g.id === detail.id
            ? { ...g, sudah_dibayar: false, tanggal_bayar: null }
            : g
        );
        await syncStatusPembayaran(data.id, nextGaji, dividenList, bensinList);

        await logActivity(supabase, {
          userProfile,
          cabangId: data.cabang_id,
          module: "pembagian_hasil",
          action: "undo",
          entityId: data.id,
          entityLabel: kodePemesanan,
          summary: `Membatalkan status dibayar gaji ${namaPenerima} (${formatRupiah(detail.nominal)})`,
          reason,
          beforeData: {
            tipe: "Gaji Karyawan",
            penerima: namaPenerima,
            nominal: Number(detail.nominal),
            sudah_dibayar: true,
            tanggal_bayar: detail.tanggal_bayar,
          },
          afterData: {
            tipe: "Gaji Karyawan",
            penerima: namaPenerima,
            nominal: Number(detail.nominal),
            sudah_dibayar: false,
            tanggal_bayar: null,
          },
        });
        toast.success(`Status dibayar gaji ${namaPenerima} berhasil dibatalkan.`);
      } else if (undoTarget.type === "bensin") {
        const detail = undoTarget.detail;
        const namaPenerima = detail.karyawan?.nama_karyawan ?? "Pengantar";
        const { error } = await supabase
          .from("pengeluaran")
          .update({ sudah_dibayar: false, tanggal_bayar: null })
          .eq("id", detail.id);
        if (error) throw new Error(error.message);

        const nextBensin = bensinList.map((b) =>
          b.id === detail.id ? { ...b, sudah_dibayar: false } : b
        );
        await syncStatusPembayaran(data.id, gajiList, dividenList, nextBensin);

        await logActivity(supabase, {
          userProfile,
          cabangId: data.cabang_id,
          module: "pembagian_hasil",
          action: "undo",
          entityId: data.id,
          entityLabel: kodePemesanan,
          summary: `Membatalkan status dibayar reimburse bensin ${namaPenerima} (${formatRupiah(detail.nominal)})`,
          reason,
          beforeData: {
            tipe: "Reimburse Bensin",
            penerima: namaPenerima,
            nominal: Number(detail.nominal),
            sudah_dibayar: true,
          },
          afterData: {
            tipe: "Reimburse Bensin",
            penerima: namaPenerima,
            nominal: Number(detail.nominal),
            sudah_dibayar: false,
          },
        });
        toast.success(
          `Status dibayar reimburse bensin ${namaPenerima} berhasil dibatalkan.`
        );
      } else {
        const detail = undoTarget.detail;
        const namaPemilik = detail.pemilik?.nama_pemilik ?? "Pemilik";
        const nominalDiv = Number(detail.nominal || 0);

        const { error } = await supabase
          .from("pembagian_dividen_detail")
          .update({ sudah_dibayar: false, tanggal_bayar: null })
          .eq("id", detail.id);
        if (error) throw new Error(error.message);

        // WAJIB ambil total_modal_kembali terbaru langsung dari DB untuk sinkronisasi ROI
        const { data: pemilikRow, error: pemErr } = await supabase
          .from("pemilik")
          .select("total_modal_kembali")
          .eq("id", detail.pemilik_id)
          .single();

        if (pemErr) throw new Error("Gagal membaca ROI pemilik: " + pemErr.message);

        const currentKembali = Number(pemilikRow?.total_modal_kembali || 0);
        const nextKembali = Math.max(0, currentKembali - nominalDiv);

        const { error: updPemErr } = await supabase
          .from("pemilik")
          .update({ total_modal_kembali: nextKembali })
          .eq("id", detail.pemilik_id);
        if (updPemErr) {
          throw new Error("Gagal menyinkronkan ROI pemilik: " + updPemErr.message);
        }

        const nextDividen = dividenList.map((d) =>
          d.id === detail.id
            ? { ...d, sudah_dibayar: false, tanggal_bayar: null }
            : d
        );
        await syncStatusPembayaran(data.id, gajiList, nextDividen, bensinList);

        await logActivity(supabase, {
          userProfile,
          cabangId: data.cabang_id,
          module: "pembagian_hasil",
          action: "undo",
          entityId: data.id,
          entityLabel: kodePemesanan,
          summary: `Membatalkan status dibayar dividen ${namaPemilik} (${formatRupiah(nominalDiv)}) & menyinkronkan ROI`,
          reason,
          beforeData: {
            tipe: "Dividen Pemilik",
            penerima: namaPemilik,
            produk: detail.produk?.nama_produk ?? "-",
            nominal: nominalDiv,
            sudah_dibayar: true,
            tanggal_bayar: detail.tanggal_bayar,
            total_modal_kembali_pemilik: currentKembali,
          },
          afterData: {
            tipe: "Dividen Pemilik",
            penerima: namaPemilik,
            produk: detail.produk?.nama_produk ?? "-",
            nominal: nominalDiv,
            sudah_dibayar: false,
            tanggal_bayar: null,
            total_modal_kembali_pemilik: nextKembali,
          },
        });
        toast.success(
          `Status dibayar dividen ${namaPemilik} dibatalkan & ROI pemilik disinkronkan.`
        );
      }

      setUndoTarget(null);
      setUndoReason("");
      await fetchData();
    } catch (err) {
      toast.error(
        "Gagal membatalkan status dibayar: " +
          (err instanceof Error ? err.message : "Unknown error")
      );
    } finally {
      setUndoing(false);
    }
  }

  async function handlePayConfirm() {
    if (!data || !payConfirm) return;
    const supabase = createClient();
    const nowIso = new Date().toISOString();

    if (payConfirm.type === "gaji") {
      const detail = payConfirm.detail;
      setPayingKey(`gaji-${detail.id}`);
      const { error } = await supabase
        .from("pembagian_gaji_detail")
        .update({ sudah_dibayar: true, tanggal_bayar: nowIso })
        .eq("id", detail.id);

      if (error) {
        setPayingKey(null);
        toast.error("Gagal menandai gaji dibayar: " + error.message);
        return;
      }

      const nextGaji = gajiList.map((g) =>
        g.id === detail.id ? { ...g, sudah_dibayar: true } : g
      );
      await syncStatusPembayaran(data.id, nextGaji, dividenList, bensinList);
      await logActivity(supabase, {
        userProfile,
        cabangId: data.cabang_id,
        module: "pembagian_hasil",
        action: "status_change",
        entityId: data.id,
        entityLabel: data.pemesanan?.kode_pemesanan ?? data.id,
        summary: `Menandai gaji ${detail.karyawan?.nama_karyawan ?? "karyawan"} (${formatRupiah(detail.nominal)}) dibayar`,
        afterData: {
          tipe: "Gaji Karyawan",
          penerima: detail.karyawan?.nama_karyawan ?? "Karyawan",
          nominal: Number(detail.nominal),
          sudah_dibayar: true,
        },
      });
      toast.success(
        `Gaji ${detail.karyawan?.nama_karyawan ?? "karyawan"} ditandai dibayar.`
      );
    } else if (payConfirm.type === "bensin") {
      const detail = payConfirm.detail;
      setPayingKey(`bensin-${detail.id}`);
      const { error } = await supabase
        .from("pengeluaran")
        .update({ sudah_dibayar: true, tanggal_bayar: nowIso })
        .eq("id", detail.id);

      if (error) {
        setPayingKey(null);
        toast.error("Gagal menandai bensin dibayar: " + error.message);
        return;
      }

      const nextBensin = bensinList.map((b) =>
        b.id === detail.id ? { ...b, sudah_dibayar: true } : b
      );
      await syncStatusPembayaran(data.id, gajiList, dividenList, nextBensin);
      await logActivity(supabase, {
        userProfile,
        cabangId: data.cabang_id,
        module: "pembagian_hasil",
        action: "status_change",
        entityId: data.id,
        entityLabel: data.pemesanan?.kode_pemesanan ?? data.id,
        summary: `Menandai reimburse bensin ${detail.karyawan?.nama_karyawan ?? "pengantar"} (${formatRupiah(detail.nominal)}) dibayar`,
        afterData: {
          tipe: "Reimburse Bensin",
          penerima: detail.karyawan?.nama_karyawan ?? "Pengantar",
          nominal: Number(detail.nominal),
          sudah_dibayar: true,
        },
      });
      toast.success(
        `Reimburse bensin ${detail.karyawan?.nama_karyawan ?? "pengantar"} ditandai dibayar.`
      );
    } else if (payConfirm.type === "dividen") {
      const detail = payConfirm.detail;
      setPayingKey(`div-${detail.id}`);
      const { error } = await supabase
        .from("pembagian_dividen_detail")
        .update({ sudah_dibayar: true, tanggal_bayar: nowIso })
        .eq("id", detail.id);

      if (error) {
        setPayingKey(null);
        toast.error("Gagal menandai dividen dibayar: " + error.message);
        return;
      }

      const currentKembali = Number(detail.pemilik?.total_modal_kembali || 0);
      await supabase
        .from("pemilik")
        .update({
          total_modal_kembali: currentKembali + Number(detail.nominal || 0),
        })
        .eq("id", detail.pemilik_id);

      const nextDividen = dividenList.map((d) =>
        d.id === detail.id ? { ...d, sudah_dibayar: true } : d
      );
      await syncStatusPembayaran(data.id, gajiList, nextDividen, bensinList);
      await logActivity(supabase, {
        userProfile,
        cabangId: data.cabang_id,
        module: "pembagian_hasil",
        action: "status_change",
        entityId: data.id,
        entityLabel: data.pemesanan?.kode_pemesanan ?? data.id,
        summary: `Menandai dividen ${detail.pemilik?.nama_pemilik ?? "pemilik"} (${formatRupiah(detail.nominal)}) dibayar`,
        afterData: {
          tipe: "Dividen Pemilik",
          penerima: detail.pemilik?.nama_pemilik ?? "Pemilik",
          nominal: Number(detail.nominal),
          sudah_dibayar: true,
        },
      });
      toast.success(
        `Dividen ${detail.pemilik?.nama_pemilik ?? "pemilik"} ditandai dibayar.`
      );
    }

    setPayingKey(null);
    setPayConfirm(null);
    await fetchData();
  }

  // ===== EDITOR KOMPOSISI GAJI (2-ARAH: PERSEN <-> RUPIAH) =====
  const gajiPoolTarget = useMemo(() => {
    const sumCurrent = gajiList.reduce((s, g) => s + Number(g.nominal || 0), 0);
    return sumCurrent > 0 ? sumCurrent : Number(data?.alokasi_gaji_45 || 0);
  }, [gajiList, data]);

  function openEditGaji() {
    const nomMap: Record<string, string> = {};
    const pctMap: Record<string, string> = {};
    gajiList.forEach((g) => {
      const nom = Math.round(Number(g.nominal || 0));
      nomMap[g.id] = String(nom);
      pctMap[g.id] = String(Number(g.persentase || 0));
    });
    setGajiNominalMap(nomMap);
    setGajiPctMap(pctMap);
    setGajiAlasan("");
    setEditGajiOpen(true);
  }

  function handleGajiNominalChange(rowId: string, rawVal: string) {
    setGajiNominalMap((prev) => ({ ...prev, [rowId]: rawVal }));
    const nom = Math.max(0, Math.round(Number(rawVal) || 0));
    const pct =
      gajiPoolTarget > 0
        ? Number(((nom / gajiPoolTarget) * 100).toFixed(2))
        : 0;
    setGajiPctMap((prev) => ({ ...prev, [rowId]: String(pct) }));
  }

  function handleGajiPctChange(rowId: string, rawVal: string) {
    setGajiPctMap((prev) => ({ ...prev, [rowId]: rawVal }));
    const pct = Math.max(0, Number(rawVal) || 0);
    const nom = Math.round(gajiPoolTarget * (pct / 100));
    setGajiNominalMap((prev) => ({ ...prev, [rowId]: String(nom) }));
  }

  function resetDefaultGaji() {
    const nomMap: Record<string, string> = {};
    const pctMap: Record<string, string> = {};
    let allocated = 0;
    gajiList.forEach((g, idx) => {
      const basePct = Number(g.persentase_awal || g.persentase);
      pctMap[g.id] = String(basePct);
      if (idx === gajiList.length - 1) {
        nomMap[g.id] = String(Math.max(0, gajiPoolTarget - allocated));
      } else {
        const nom = Math.round(gajiPoolTarget * (basePct / 100));
        allocated += nom;
        nomMap[g.id] = String(nom);
      }
    });
    setGajiNominalMap(nomMap);
    setGajiPctMap(pctMap);
  }

  const gajiTotalInput = useMemo(
    () =>
      gajiList.reduce(
        (sum, g) => sum + Math.max(0, Math.round(Number(gajiNominalMap[g.id]) || 0)),
        0
      ),
    [gajiList, gajiNominalMap]
  );
  const gajiSelisih = gajiPoolTarget - gajiTotalInput;
  const isEditGajiValid =
    gajiList.length > 0 && gajiSelisih === 0 && gajiAlasan.trim().length > 0;

  async function handleSaveGaji() {
    if (!data || !isEditGajiValid) return;
    setSavingGaji(true);
    const supabase = createClient();

    for (const g of gajiList) {
      const nom = Math.max(0, Math.round(Number(gajiNominalMap[g.id]) || 0));
      const pct =
        gajiPoolTarget > 0
          ? Number(((nom / gajiPoolTarget) * 100).toFixed(2))
          : 0;

      const { error } = await supabase
        .from("pembagian_gaji_detail")
        .update({
          nominal: nom,
          persentase: pct,
          alasan_perubahan: gajiAlasan.trim(),
        })
        .eq("id", g.id);

      if (error) {
        setSavingGaji(false);
        toast.error("Gagal memperbarui komposisi gaji: " + error.message);
        return;
      }
    }

    await logActivity(supabase, {
      userProfile,
      cabangId: data.cabang_id,
      module: "pembagian_hasil",
      action: "composition_change",
      entityId: data.id,
      entityLabel: data.pemesanan?.kode_pemesanan ?? data.id,
      summary: `Mengubah komposisi gaji transaksi ${data.pemesanan?.kode_pemesanan ?? ""}`,
      reason: gajiAlasan.trim(),
      beforeData: Object.fromEntries(
        gajiList.map((g) => [
          g.karyawan?.nama_karyawan ?? g.id,
          `${formatPersentase(g.persentase)} (${formatRupiah(g.nominal)})`,
        ])
      ),
      afterData: Object.fromEntries(
        gajiList.map((g) => {
          const nom = Math.max(
            0,
            Math.round(Number(gajiNominalMap[g.id]) || 0)
          );
          const pct =
            gajiPoolTarget > 0
              ? Number(((nom / gajiPoolTarget) * 100).toFixed(2))
              : 0;
          return [
            g.karyawan?.nama_karyawan ?? g.id,
            `${formatPersentase(pct)} (${formatRupiah(nom)})`,
          ];
        })
      ),
    });

    setSavingGaji(false);
    setEditGajiOpen(false);
    toast.success("Komposisi gaji transaksi berhasil diperbarui.");
    await fetchData();
  }

  // ===== EDITOR KOMPOSISI DIVIDEN (2-ARAH: PERSEN <-> RUPIAH PER PRODUK) =====
  function openEditDividen() {
    const nomMap: Record<string, string> = {};
    const pctMap: Record<string, string> = {};
    dividenList.forEach((d) => {
      nomMap[d.id] = String(Math.round(Number(d.nominal || 0)));
      pctMap[d.id] = String(Number(d.persentase_final || 0));
    });
    setDividenNominalMap(nomMap);
    setDividenPctMap(pctMap);
    setDividenAlasan("");
    setEditDividenOpen(true);
  }

  function handleDividenNominalChange(
    rowId: string,
    poolTarget: number,
    rawVal: string
  ) {
    setDividenNominalMap((prev) => ({ ...prev, [rowId]: rawVal }));
    const nom = Math.max(0, Math.round(Number(rawVal) || 0));
    const pct =
      poolTarget > 0 ? Number(((nom / poolTarget) * 100).toFixed(2)) : 0;
    setDividenPctMap((prev) => ({ ...prev, [rowId]: String(pct) }));
  }

  function handleDividenPctChange(
    rowId: string,
    poolTarget: number,
    rawVal: string
  ) {
    setDividenPctMap((prev) => ({ ...prev, [rowId]: rawVal }));
    const pct = Math.max(0, Number(rawVal) || 0);
    const nom = Math.round(poolTarget * (pct / 100));
    setDividenNominalMap((prev) => ({ ...prev, [rowId]: String(nom) }));
  }

  const dividenProductGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        produkId: string;
        namaProduk: string;
        poolTarget: number;
        items: DividenDetailJoin[];
      }
    >();

    for (const d of dividenList) {
      const g = groups.get(d.produk_id) ?? {
        produkId: d.produk_id,
        namaProduk: d.produk?.nama_produk ?? "Produk",
        poolTarget: 0,
        items: [],
      };
      g.poolTarget += Math.round(Number(d.nominal || 0));
      g.items.push(d);
      groups.set(d.produk_id, g);
    }

    return Array.from(groups.values()).map((g) => {
      const totalInput = g.items.reduce(
        (sum, it) =>
          sum + Math.max(0, Math.round(Number(dividenNominalMap[it.id]) || 0)),
        0
      );
      const selisih = g.poolTarget - totalInput;
      return {
        ...g,
        totalInput,
        selisih,
        isValid: selisih === 0,
      };
    });
  }, [dividenList, dividenNominalMap]);

  const isEditDividenValid =
    dividenProductGroups.length > 0 &&
    dividenProductGroups.every((g) => g.isValid) &&
    dividenAlasan.trim().length > 0;

  async function handleSaveDividen() {
    if (!data || !isEditDividenValid) return;
    setSavingDividen(true);
    const supabase = createClient();

    for (const group of dividenProductGroups) {
      for (const d of group.items) {
        const nom = Math.max(
          0,
          Math.round(Number(dividenNominalMap[d.id]) || 0)
        );
        const pct =
          group.poolTarget > 0
            ? Number(((nom / group.poolTarget) * 100).toFixed(2))
            : 0;

        const { error } = await supabase
          .from("pembagian_dividen_detail")
          .update({
            nominal: nom,
            persentase_final: pct,
            alasan_perubahan: dividenAlasan.trim(),
          })
          .eq("id", d.id);

        if (error) {
          setSavingDividen(false);
          toast.error("Gagal memperbarui komposisi dividen: " + error.message);
          return;
        }
      }
    }

    await logActivity(supabase, {
      userProfile,
      cabangId: data.cabang_id,
      module: "pembagian_hasil",
      action: "composition_change",
      entityId: data.id,
      entityLabel: data.pemesanan?.kode_pemesanan ?? data.id,
      summary: `Mengubah komposisi dividen transaksi ${data.pemesanan?.kode_pemesanan ?? ""}`,
      reason: dividenAlasan.trim(),
      beforeData: Object.fromEntries(
        dividenList.map((d) => [
          `${d.produk?.nama_produk ?? "Produk"} — ${d.pemilik?.nama_pemilik ?? "Pemilik"}`,
          `${formatPersentase(d.persentase_final)} (${formatRupiah(d.nominal)})`,
        ])
      ),
      afterData: Object.fromEntries(
        dividenProductGroups.flatMap((group) =>
          group.items.map((d) => {
            const nom = Math.max(
              0,
              Math.round(Number(dividenNominalMap[d.id]) || 0)
            );
            const pct =
              group.poolTarget > 0
                ? Number(((nom / group.poolTarget) * 100).toFixed(2))
                : 0;
            return [
              `${d.produk?.nama_produk ?? "Produk"} — ${d.pemilik?.nama_pemilik ?? "Pemilik"}`,
              `${formatPersentase(pct)} (${formatRupiah(nom)})`,
            ];
          })
        )
      ),
    });

    setSavingDividen(false);
    setEditDividenOpen(false);
    toast.success("Komposisi dividen transaksi berhasil diperbarui.");
    await fetchData();
  }

  // ===== EXPORT PDF / JPG =====
  async function handleExport(format: "pdf" | "jpg") {
    if (!exportRef.current || !data) return;
    setExporting(format);
    const kode = data.pemesanan?.kode_pemesanan ?? data.id;
    try {
      if (format === "pdf") {
        await downloadElementAsPdf(exportRef.current, `Laporan_Keuangan_${kode}`);
        toast.success("Laporan PDF berhasil diunduh");
      } else {
        await downloadElementAsJpg(exportRef.current, `Laporan_Keuangan_${kode}`);
        toast.success("Laporan JPG berhasil diunduh");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengekspor laporan"
      );
    } finally {
      setExporting(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <Button
          variant="outline"
          size="sm"
          onClick={() => router.push("/pembagian-hasil")}
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Kembali ke Pembagian Hasil
        </Button>
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Data pembagian hasil tidak ditemukan.
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2 h-8 px-2"
            onClick={() => router.push("/pembagian-hasil")}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Kembali ke Pembagian Hasil
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight font-mono">
              {data.pemesanan?.kode_pemesanan ?? "-"}
            </h1>
            <CopyCodeButton code={data.pemesanan?.kode_pemesanan} />
            <Badge
              variant={
                data.status_pembayaran === "lunas"
                  ? "default"
                  : data.status_pembayaran === "sebagian_dibayar"
                    ? "secondary"
                    : "outline"
              }
            >
              {data.status_pembayaran === "lunas"
                ? "Lunas"
                : data.status_pembayaran === "sebagian_dibayar"
                  ? "Sebagian Dibayar"
                  : "Belum Dibayar"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong className="text-foreground">
              {data.pemesanan?.nama_event || data.pemesanan?.customer?.nama || "-"}
            </strong>{" "}
            • PIC: {data.pemesanan?.customer?.nama ?? "-"} •{" "}
            {data.cabang?.nama_cabang ?? "-"} • Tanggal:{" "}
            {formatTanggal(data.tanggal_transaksi || data.created_at)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && Number(data.dasar_pembagian) > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={openEditPool}
              disabled={isPoolLocked}
            >
              {isPoolLocked ? (
                <Lock className="mr-1.5 h-3.5 w-3.5" />
              ) : (
                <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
              )}
              {isPoolLocked ? "Skema Terkunci" : "Ubah Skema Pool"}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleExport("jpg")}
            disabled={exporting !== null}
          >
            {exporting === "jpg" ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <ImageDown className="mr-1.5 h-4 w-4" />
            )}
            Download JPG
          </Button>
          <Button
            size="sm"
            onClick={() => handleExport("pdf")}
            disabled={exporting !== null}
          >
            {exporting === "pdf" ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="mr-1.5 h-4 w-4" />
            )}
            Download PDF
          </Button>
        </div>
      </div>

      {/* 4 Ringkasan Pool */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Dasar Pembagian
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">
              {formatRupiah(data.dasar_pembagian)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Kotor {formatRupiah(data.pendapatan_kotor)}
              {Number(data.pengurang_biaya) > 0
                ? ` − Biaya ${formatRupiah(data.pengurang_biaya)}`
                : ""}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Pool Gaji ({persenGaji}%)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">
              {formatRupiah(data.alokasi_gaji_45)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {gajiList.filter((g) => g.sudah_dibayar).length}/{gajiList.length}{" "}
              item dicairkan
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Dividen Pemilik ({persenDividen}%)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">
              {formatRupiah(data.alokasi_dividen_50)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {dividenList.filter((d) => d.sudah_dibayar).length}/
              {dividenList.length} item dicairkan
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Kas Bisnis ({persenKas}%)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-primary">
              {formatRupiah(data.alokasi_kas_5)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {Number(data.alokasi_kas_5) > 0
                ? "Otomatis tercatat di buku kas"
                : "Tanpa alokasi kas pada transaksi ini"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Section 1: Distribusi Gaji & Reimburse Bensin */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-3">
          <div>
            <CardTitle className="text-base">
              Distribusi Gaji Karyawan ({persenGaji}%) &amp; Reimburse Bensin
            </CardTitle>
            <CardDescription className="text-xs">
              Kelola pencairan gaji karyawan serta reimburse bensin pengantaran
              yang memotong omzet transaksi ini.
            </CardDescription>
          </div>
          {canManage && gajiList.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={openEditGaji}
              disabled={isGajiLocked}
            >
              {isGajiLocked ? (
                <Lock className="mr-1.5 h-3.5 w-3.5" />
              ) : (
                <Edit3 className="mr-1.5 h-3.5 w-3.5" />
              )}
              {isGajiLocked ? "Gaji Terkunci" : "Ubah Komposisi Gaji"}
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile Card View — Gaji & Bensin */}
          <div className="space-y-2.5 p-3 md:hidden">
            {gajiList.length === 0 && bensinList.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                Tidak ada distribusi gaji atau bensin pada transaksi ini.
              </div>
            ) : (
              <>
                {gajiList.map((g) => (
                  <div
                    key={`mg-${g.id}`}
                    className="rounded-lg border p-3 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold">
                          {g.karyawan?.nama_karyawan ?? "Karyawan"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Gaji{g.karyawan?.jabatan ? ` (${g.karyawan.jabatan})` : ""} •{" "}
                          {formatPersentase(g.persentase)}
                        </div>
                      </div>
                      <div className="text-right font-bold tabular-nums">
                        {formatRupiah(g.nominal)}
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-1.5 border-t pt-2">
                      {g.sudah_dibayar ? (
                        <>
                          <Badge
                            variant="secondary"
                            className="text-[10px] gap-1 text-emerald-700"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Dibayar
                          </Badge>
                          {isOwner && Number(g.nominal) > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px] text-amber-700"
                              onClick={() =>
                                openUndoDialog({ type: "gaji", detail: g })
                              }
                            >
                              <RotateCcw className="mr-1 h-3 w-3" />
                              Batalkan
                            </Button>
                          )}
                        </>
                      ) : canManage && Number(g.nominal) > 0 ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={payingKey === `gaji-${g.id}`}
                          onClick={() =>
                            setPayConfirm({ type: "gaji", detail: g })
                          }
                        >
                          Tandai Dibayar
                        </Button>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">
                          {Number(g.nominal) === 0 ? "Rp 0" : "Belum Dibayar"}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
                {bensinList.map((b) => (
                  <div
                    key={`mb-${b.id}`}
                    className="rounded-lg border border-amber-200 bg-amber-50/40 p-3 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1 font-semibold text-amber-800">
                          <Fuel className="h-3.5 w-3.5" />
                          {b.karyawan?.nama_karyawan ?? "Pengantar"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Reimburse Bensin
                          {b.keterangan ? ` • ${b.keterangan}` : ""}
                        </div>
                      </div>
                      <div className="text-right font-bold tabular-nums">
                        {formatRupiah(b.nominal)}
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-1.5 border-t pt-2">
                      {b.sudah_dibayar ? (
                        <>
                          <Badge
                            variant="secondary"
                            className="text-[10px] gap-1 text-emerald-700"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Dibayar
                          </Badge>
                          {isOwner && Number(b.nominal) > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px] text-amber-700"
                              onClick={() =>
                                openUndoDialog({ type: "bensin", detail: b })
                              }
                            >
                              <RotateCcw className="mr-1 h-3 w-3" />
                              Batalkan
                            </Button>
                          )}
                        </>
                      ) : canManage ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs border-amber-300"
                          disabled={payingKey === `bensin-${b.id}`}
                          onClick={() =>
                            setPayConfirm({ type: "bensin", detail: b })
                          }
                        >
                          Tandai Dibayar
                        </Button>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">
                          Belum Dibayar
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Penerima</TableHead>
                <TableHead>Komponen</TableHead>
                <TableHead className="text-center">Porsi</TableHead>
                <TableHead className="text-right">Nominal</TableHead>
                <TableHead className="text-right">Status / Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {gajiList.length === 0 && bensinList.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="text-center text-xs text-muted-foreground py-6"
                  >
                    Tidak ada distribusi gaji atau bensin pada transaksi ini.
                  </TableCell>
                </TableRow>
              ) : (
                <>
                  {gajiList.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell>
                        <div className="text-xs font-semibold">
                          {g.karyawan?.nama_karyawan ?? "Karyawan"}
                        </div>
                        {g.alasan_perubahan && (
                          <div className="text-[11px] text-amber-600 mt-0.5">
                            Diubah ({formatPersentase(g.persentase_awal)} →{" "}
                            {formatPersentase(g.persentase)}): {g.alasan_perubahan}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        Gaji{g.karyawan?.jabatan ? ` (${g.karyawan.jabatan})` : ""}
                      </TableCell>
                      <TableCell className="text-center text-xs">
                        {formatPersentase(g.persentase)}
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold">
                        {formatRupiah(g.nominal)}
                      </TableCell>
                      <TableCell className="text-right">
                        {g.sudah_dibayar ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Badge
                              variant="secondary"
                              className="text-[10px] gap-1 text-emerald-700"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Dibayar
                            </Badge>
                            {isOwner && Number(g.nominal) > 0 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-6 px-2 text-[11px] text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                                onClick={() =>
                                  openUndoDialog({ type: "gaji", detail: g })
                                }
                              >
                                <RotateCcw className="mr-1 h-3 w-3" />
                                Batalkan
                              </Button>
                            )}
                          </div>
                        ) : canManage && Number(g.nominal) > 0 ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            disabled={payingKey === `gaji-${g.id}`}
                            onClick={() =>
                              setPayConfirm({ type: "gaji", detail: g })
                            }
                          >
                            Tandai Dibayar
                          </Button>
                        ) : (
                          <Badge variant="outline" className="text-[10px]">
                            {Number(g.nominal) === 0 ? "Rp 0" : "Belum Dibayar"}
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}

                  {bensinList.map((b) => (
                    <TableRow
                      key={`bensin-${b.id}`}
                      className="bg-amber-50/40 dark:bg-amber-950/10"
                    >
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-400">
                          <Fuel className="h-3.5 w-3.5" />
                          {b.karyawan?.nama_karyawan ?? "Pengantar"}
                        </div>
                        {b.keterangan && (
                          <div className="text-[11px] text-muted-foreground">
                            {b.keterangan}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                        Reimburse Bensin (Potong Omzet)
                      </TableCell>
                      <TableCell className="text-center text-xs text-muted-foreground">
                        —
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold">
                        {formatRupiah(b.nominal)}
                      </TableCell>
                      <TableCell className="text-right">
                        {b.sudah_dibayar ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Badge
                              variant="secondary"
                              className="text-[10px] gap-1 text-emerald-700"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Dibayar
                            </Badge>
                            {isOwner && Number(b.nominal) > 0 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-6 px-2 text-[11px] text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                                onClick={() =>
                                  openUndoDialog({ type: "bensin", detail: b })
                                }
                              >
                                <RotateCcw className="mr-1 h-3 w-3" />
                                Batalkan
                              </Button>
                            )}
                          </div>
                        ) : canManage ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs border-amber-300 hover:bg-amber-100/60"
                            disabled={payingKey === `bensin-${b.id}`}
                            onClick={() =>
                              setPayConfirm({ type: "bensin", detail: b })
                            }
                          >
                            Tandai Dibayar
                          </Button>
                        ) : (
                          <Badge variant="outline" className="text-[10px]">
                            Belum Dibayar
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </>
              )}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Distribusi Dividen Pemilik (50%) */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-3">
          <div>
            <CardTitle className="text-base">
              Distribusi Dividen Pemilik Modal ({persenDividen}%)
            </CardTitle>
            <CardDescription className="text-xs">
              Pembagian hak pemilik berdasarkan kepemilikan produk pada
              transaksi ini.
            </CardDescription>
          </div>
          {canManage && dividenList.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={openEditDividen}
              disabled={isDividenLocked}
            >
              {isDividenLocked ? (
                <Lock className="mr-1.5 h-3.5 w-3.5" />
              ) : (
                <Edit3 className="mr-1.5 h-3.5 w-3.5" />
              )}
              {isDividenLocked ? "Dividen Terkunci" : "Ubah Komposisi Dividen"}
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile Card View — Dividen */}
          <div className="space-y-2.5 p-3 md:hidden">
            {dividenList.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                Tidak ada distribusi dividen pada transaksi ini.
              </div>
            ) : (
              dividenList.map((d) => (
                <div
                  key={`md-${d.id}`}
                  className="rounded-lg border p-3 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold">
                        {d.pemilik?.nama_pemilik ?? "Pemilik"}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {d.produk?.nama_produk ?? "Produk"} •{" "}
                        {formatPersentase(d.persentase_final)}
                      </div>
                    </div>
                    <div className="text-right font-bold tabular-nums">
                      {formatRupiah(d.nominal)}
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 border-t pt-2">
                    {d.sudah_dibayar ? (
                      <>
                        <Badge
                          variant="secondary"
                          className="text-[10px] gap-1 text-emerald-700"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Dibayar
                        </Badge>
                        {isOwner && Number(d.nominal) > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px] text-amber-700"
                            onClick={() =>
                              openUndoDialog({ type: "dividen", detail: d })
                            }
                          >
                            <RotateCcw className="mr-1 h-3 w-3" />
                            Batalkan
                          </Button>
                        )}
                      </>
                    ) : canManage && Number(d.nominal) > 0 ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        disabled={payingKey === `div-${d.id}`}
                        onClick={() =>
                          setPayConfirm({ type: "dividen", detail: d })
                        }
                      >
                        Tandai Dibayar
                      </Button>
                    ) : (
                      <Badge variant="outline" className="text-[10px]">
                        {Number(d.nominal) === 0 ? "Rp 0" : "Belum Dibayar"}
                      </Badge>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produk</TableHead>
                <TableHead>Pemilik</TableHead>
                <TableHead className="text-center">Porsi</TableHead>
                <TableHead className="text-right">Nominal</TableHead>
                <TableHead className="text-right">Status / Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dividenList.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="text-center text-xs text-muted-foreground py-6"
                  >
                    Tidak ada distribusi dividen pada transaksi ini.
                  </TableCell>
                </TableRow>
              ) : (
                dividenList.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="text-xs font-medium">
                      {d.produk?.nama_produk ?? "Produk"}
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-semibold">
                        {d.pemilik?.nama_pemilik ?? "Pemilik"}
                      </div>
                      {d.alasan_perubahan && (
                        <div className="text-[11px] text-amber-600 mt-0.5">
                          Diubah ({formatPersentase(d.persentase_awal)} →{" "}
                          {formatPersentase(d.persentase_final)}):{" "}
                          {d.alasan_perubahan}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-center text-xs">
                      {formatPersentase(d.persentase_final)}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold">
                      {formatRupiah(d.nominal)}
                    </TableCell>
                    <TableCell className="text-right">
                      {d.sudah_dibayar ? (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Badge
                            variant="secondary"
                            className="text-[10px] gap-1 text-emerald-700"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Dibayar
                          </Badge>
                          {isOwner && Number(d.nominal) > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-[11px] text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                              onClick={() =>
                                openUndoDialog({ type: "dividen", detail: d })
                              }
                            >
                              <RotateCcw className="mr-1 h-3 w-3" />
                              Batalkan
                            </Button>
                          )}
                        </div>
                      ) : canManage && Number(d.nominal) > 0 ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={payingKey === `div-${d.id}`}
                          onClick={() =>
                            setPayConfirm({ type: "dividen", detail: d })
                          }
                        >
                          Tandai Dibayar
                        </Button>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">
                          {Number(d.nominal) === 0 ? "Rp 0" : "Belum Dibayar"}
                        </Badge>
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

      {/* Section 3: Ringkasan Transfer per Orang (Transaksi Ini) */}
      {txSummary && txSummary.perAkun.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Ringkasan Total Hak per Orang / Akun (Transaksi Ini)
            </CardTitle>
            <CardDescription className="text-xs">
              Akumulasi Gaji + Reimburse Bensin + Dividen per penerima untuk
              transaksi ini.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {/* Mobile Card View — Ringkasan Total Hak per Orang */}
            <div className="space-y-2.5 p-3 md:hidden">
              {txSummary.perAkun.map((a) => (
                <div
                  key={`ms-${a.key}`}
                  className="rounded-lg border bg-muted/20 p-3 text-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold break-words">{a.nama}</span>
                    {a.sisa > 0 ? (
                      <span className="shrink-0 font-bold text-amber-600 tabular-nums">
                        Sisa {formatRupiah(a.sisa)}
                      </span>
                    ) : (
                      <Badge variant="secondary" className="shrink-0 text-[10px]">
                        Lunas
                      </Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 rounded-lg bg-background/80 p-2.5 text-[11px] tabular-nums sm:grid-cols-3">
                    <div className="flex items-center justify-between sm:block">
                      <div className="text-[10.5px] text-muted-foreground">Gaji</div>
                      <div className="font-medium">{formatRupiah(a.gajiTotal)}</div>
                    </div>
                    <div className="flex items-center justify-between sm:block">
                      <div className="text-[10.5px] text-muted-foreground">Bensin</div>
                      <div className="font-medium text-amber-700">
                        {a.bensinTotal > 0 ? formatRupiah(a.bensinTotal) : "-"}
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:block">
                      <div className="text-[10.5px] text-muted-foreground">Dividen</div>
                      <div className="font-medium">{formatRupiah(a.dividenTotal)}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t pt-1.5 text-[11px] tabular-nums">
                    <span className="text-muted-foreground">Total Hak</span>
                    <span className="font-semibold">{formatRupiah(a.totalHak)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama / Akun</TableHead>
                  <TableHead className="text-right">Gaji</TableHead>
                  <TableHead className="text-right">Bensin</TableHead>
                  <TableHead className="text-right">Dividen</TableHead>
                  <TableHead className="text-right">Total Hak</TableHead>
                  <TableHead className="text-right">Sisa</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {txSummary.perAkun.map((a) => (
                  <TableRow key={a.key}>
                    <TableCell className="text-xs font-semibold">
                      {a.nama}
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      {formatRupiah(a.gajiTotal)}
                    </TableCell>
                    <TableCell className="text-right text-xs text-amber-700">
                      {a.bensinTotal > 0 ? formatRupiah(a.bensinTotal) : "-"}
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      {formatRupiah(a.dividenTotal)}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold">
                      {formatRupiah(a.totalHak)}
                    </TableCell>
                    <TableCell className="text-right text-xs font-bold">
                      {a.sisa > 0 ? (
                        <span className="text-amber-600">
                          {formatRupiah(a.sisa)}
                        </span>
                      ) : (
                        <Badge variant="secondary" className="text-[10px]">
                          Lunas
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Modal Ubah Komposisi Gaji (2-arah: Persen <-> Rupiah) */}
      <Dialog open={editGajiOpen} onOpenChange={setEditGajiOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Ubah Komposisi Gaji ({persenGaji}%)</DialogTitle>
            <DialogDescription>
              Atur lewat <strong>persen (%)</strong> atau langsung{" "}
              <strong>nominal (Rp)</strong> — keduanya otomatis saling
              menyesuaikan (boleh 0). Total harus tepat{" "}
              <strong>{formatRupiah(gajiPoolTarget)}</strong> (100%).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2 text-xs">
              <span>
                Target Pool Gaji: <strong>{formatRupiah(gajiPoolTarget)}</strong>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={resetDefaultGaji}
              >
                <RotateCcw className="mr-1 h-3 w-3" />
                Reset Default
              </Button>
            </div>

            <div className="space-y-2.5">
              {gajiList.map((g) => {
                const val = Math.max(
                  0,
                  Math.round(Number(gajiNominalMap[g.id]) || 0)
                );
                return (
                  <div
                    key={g.id}
                    className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-md border p-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">
                        {g.karyawan?.nama_karyawan ?? "Karyawan"}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {g.karyawan?.jabatan || "Karyawan"}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="relative w-20">
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          step="0.01"
                          className="h-8 pr-6 text-right text-xs font-medium"
                          value={gajiPctMap[g.id] ?? "0"}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) =>
                            handleGajiPctChange(g.id, e.target.value)
                          }
                        />
                        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                          %
                        </span>
                      </div>
                      <div className="relative w-32">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                          Rp
                        </span>
                        <Input
                          type="number"
                          min={0}
                          className="h-8 pl-8 text-right text-xs font-medium"
                          value={gajiNominalMap[g.id] ?? "0"}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) =>
                            handleGajiNominalChange(g.id, e.target.value)
                          }
                        />
                      </div>
                      {gajiSelisih > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 px-2 text-[11px]"
                          onClick={() =>
                            handleGajiNominalChange(
                              g.id,
                              String(val + gajiSelisih)
                            )
                          }
                        >
                          Isi Sisa
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Live Allocation Status */}
            <div
              className={`rounded-md px-3 py-2 text-xs font-medium ${
                gajiSelisih === 0
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : gajiSelisih > 0
                    ? "bg-amber-50 text-amber-800 border border-amber-200"
                    : "bg-red-50 text-red-700 border border-red-200"
              }`}
            >
              {gajiSelisih === 0
                ? `Pas 100% teralokasi (${formatRupiah(gajiTotalInput)})`
                : gajiSelisih > 0
                  ? `${formatRupiah(gajiSelisih)} belum dialokasikan`
                  : `Kelebihan alokasi ${formatRupiah(Math.abs(gajiSelisih))}`}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Alasan Perubahan *</Label>
              <Textarea
                rows={2}
                placeholder="Contoh: Hanya Karyawan A & B yang bertugas penuh pada event ini"
                value={gajiAlasan}
                onChange={(e) => setGajiAlasan(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditGajiOpen(false)}
              disabled={savingGaji}
            >
              Batal
            </Button>
            <Button
              onClick={handleSaveGaji}
              disabled={!isEditGajiValid || savingGaji}
            >
              {savingGaji && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Simpan Komposisi Gaji
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Ubah Komposisi Dividen (2-arah: Persen <-> Rupiah per Produk) */}
      <Dialog open={editDividenOpen} onOpenChange={setEditDividenOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Ubah Komposisi Dividen ({persenDividen}%)</DialogTitle>
            <DialogDescription>
              Atur lewat <strong>persen (%)</strong> atau langsung{" "}
              <strong>nominal (Rp)</strong> per pemilik — keduanya otomatis
              saling menyesuaikan (boleh 0). Total tiap produk harus tepat 100%.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {dividenProductGroups.map((group) => (
              <div
                key={group.produkId}
                className="space-y-2.5 rounded-lg border p-3"
              >
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold">{group.namaProduk}</div>
                  <div className="text-xs text-muted-foreground">
                    Target: <strong>{formatRupiah(group.poolTarget)}</strong>
                  </div>
                </div>

                {group.items.map((d) => {
                  const val = Math.max(
                    0,
                    Math.round(Number(dividenNominalMap[d.id]) || 0)
                  );
                  return (
                    <div
                      key={d.id}
                      className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">
                          {d.pemilik?.nama_pemilik ?? "Pemilik"}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="relative w-20">
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            className="h-8 pr-6 text-right text-xs font-medium"
                            value={dividenPctMap[d.id] ?? "0"}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) =>
                              handleDividenPctChange(
                                d.id,
                                group.poolTarget,
                                e.target.value
                              )
                            }
                          />
                          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                            %
                          </span>
                        </div>
                        <div className="relative w-32">
                          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                            Rp
                          </span>
                          <Input
                            type="number"
                            min={0}
                            className="h-8 pl-8 text-right text-xs font-medium"
                            value={dividenNominalMap[d.id] ?? "0"}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) =>
                              handleDividenNominalChange(
                                d.id,
                                group.poolTarget,
                                e.target.value
                              )
                            }
                          />
                        </div>
                        {group.selisih > 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 px-2 text-[11px]"
                            onClick={() =>
                              handleDividenNominalChange(
                                d.id,
                                group.poolTarget,
                                String(val + group.selisih)
                              )
                            }
                          >
                            Isi Sisa
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div
                  className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium ${
                    group.selisih === 0
                      ? "bg-emerald-50 text-emerald-700"
                      : group.selisih > 0
                        ? "bg-amber-50 text-amber-800"
                        : "bg-red-50 text-red-700"
                  }`}
                >
                  {group.selisih === 0
                    ? `Pas 100% teralokasi (${formatRupiah(group.totalInput)})`
                    : group.selisih > 0
                      ? `${formatRupiah(group.selisih)} belum dialokasikan`
                      : `Kelebihan alokasi ${formatRupiah(Math.abs(group.selisih))}`}
                </div>
              </div>
            ))}

            <div className="space-y-1.5">
              <Label className="text-xs">Alasan Perubahan *</Label>
              <Textarea
                rows={2}
                placeholder="Contoh: Kesepakatan khusus pemilik untuk event ini"
                value={dividenAlasan}
                onChange={(e) => setDividenAlasan(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditDividenOpen(false)}
              disabled={savingDividen}
            >
              Batal
            </Button>
            <Button
              onClick={handleSaveDividen}
              disabled={!isEditDividenValid || savingDividen}
            >
              {savingDividen && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              )}
              Simpan Komposisi Dividen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Ubah Skema Pool Transaksi (Gaji / Dividen / Kas) */}
      <Dialog open={editPoolOpen} onOpenChange={setEditPoolOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Ubah Skema Pool Transaksi</DialogTitle>
            <DialogDescription>
              Sesuaikan rasio Gaji / Dividen / Kas khusus untuk transaksi{" "}
              <strong className="font-mono">
                {data.pemesanan?.kode_pemesanan ?? "-"}
              </strong>
              . Jika Kas diubah menjadi 0%, mutasi kas masuk untuk transaksi ini
              otomatis dihapus dari buku Kas.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => {
                  setPoolGajiStr(String(Number(data.cabang?.persen_gaji ?? 45)));
                  setPoolDividenStr(
                    String(Number(data.cabang?.persen_dividen ?? 50))
                  );
                  setPoolKasStr(String(Number(data.cabang?.persen_kas ?? 5)));
                }}
              >
                Default Cabang ({Number(data.cabang?.persen_gaji ?? 45)}/
                {Number(data.cabang?.persen_dividen ?? 50)}/
                {Number(data.cabang?.persen_kas ?? 5)})
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => {
                  setPoolGajiStr("50");
                  setPoolDividenStr("50");
                  setPoolKasStr("0");
                }}
              >
                Tanpa Kas (50/50/0)
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Gaji (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={poolGajiStr}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setPoolGajiStr(e.target.value)}
                />
                <p className="text-[11px] font-medium text-muted-foreground">
                  {formatRupiah(poolPreviewAlloc.alokasiGaji)}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Dividen (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={poolDividenStr}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setPoolDividenStr(e.target.value)}
                />
                <p className="text-[11px] font-medium text-muted-foreground">
                  {formatRupiah(poolPreviewAlloc.alokasiDividen)}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Kas (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={poolKasStr}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setPoolKasStr(e.target.value)}
                />
                <p className="text-[11px] font-medium text-muted-foreground">
                  {formatRupiah(poolPreviewAlloc.alokasiKas)}
                </p>
              </div>
            </div>

            <div
              className={`rounded-md px-3 py-2 text-xs font-medium ${
                isPoolSchemaValid
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-red-50 text-red-700 border border-red-200"
              }`}
            >
              {isPoolSchemaValid
                ? `Total rasio pas 100% dari Dasar Pembagian ${formatRupiah(data.dasar_pembagian)}`
                : `Total rasio saat ini ${poolTotalPct}% — harus tepat 100%`}
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditPoolOpen(false)}
              disabled={savingPool}
            >
              Batal
            </Button>
            <Button
              onClick={handleSavePoolSchema}
              disabled={!isPoolSchemaValid || savingPool}
            >
              {savingPool && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Simpan Skema Pool
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Dialog Pencairan */}
      <ConfirmDialog
        open={payConfirm !== null}
        onOpenChange={(open) => !open && setPayConfirm(null)}
        title="Konfirmasi Pencairan Pembayaran"
        description={
          payConfirm?.type === "gaji"
            ? `Tandai gaji untuk ${payConfirm.detail.karyawan?.nama_karyawan ?? "karyawan"} sebesar ${formatRupiah(payConfirm.detail.nominal)} sebagai sudah dibayar? Setelah ada gaji yang dibayar, komposisi gaji transaksi ini akan dikunci.`
            : payConfirm?.type === "bensin"
              ? `Tandai reimburse bensin untuk ${payConfirm.detail.karyawan?.nama_karyawan ?? "pengantar"} sebesar ${formatRupiah(payConfirm.detail.nominal)} sebagai sudah dibayar?`
              : payConfirm?.type === "dividen"
                ? `Tandai dividen untuk ${payConfirm.detail.pemilik?.nama_pemilik ?? "pemilik"} sebesar ${formatRupiah(payConfirm.detail.nominal)} sebagai sudah dibayar? Setelah ada dividen yang dibayar, komposisi dividen transaksi ini akan dikunci.`
                : ""
        }
        confirmLabel="Ya, Tandai Dibayar"
        loading={payingKey !== null}
        onConfirm={handlePayConfirm}
      />

      {/* Modal Batalkan Dibayar (Undo — Khusus Owner + Wajib Alasan) */}
      <Dialog
        open={Boolean(undoTarget)}
        onOpenChange={(open) => {
          if (!open && !undoing) {
            setUndoTarget(null);
            setUndoReason("");
          }
        }}
      >
        <DialogContent preventOutsideClose className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700">
              <RotateCcw className="h-4 w-4" />
              Batalkan Status Dibayar?
            </DialogTitle>
            <DialogDescription>
              Tindakan ini akan mengembalikan status item menjadi{" "}
              <strong>Belum Dibayar</strong> dan tercatat permanen di Riwayat
              Aktivitas.
            </DialogDescription>
          </DialogHeader>

          {undoTarget && (
            <div className="space-y-3 text-sm">
              <div className="rounded-lg border bg-muted/40 p-3 text-xs space-y-1">
                <div>
                  <span className="text-muted-foreground">Komponen: </span>
                  <span className="font-semibold">
                    {undoTarget.type === "gaji"
                      ? "Gaji Karyawan"
                      : undoTarget.type === "bensin"
                        ? "Reimburse Bensin"
                        : "Dividen Pemilik Modal"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Penerima: </span>
                  <span className="font-semibold">
                    {undoTarget.type === "gaji"
                      ? (undoTarget.detail.karyawan?.nama_karyawan ?? "Karyawan")
                      : undoTarget.type === "bensin"
                        ? (undoTarget.detail.karyawan?.nama_karyawan ??
                          "Pengantar")
                        : (undoTarget.detail.pemilik?.nama_pemilik ??
                          "Pemilik")}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Nominal: </span>
                  <span className="font-semibold">
                    {formatRupiah(undoTarget.detail.nominal)}
                  </span>
                </div>
                {undoTarget.type === "dividen" && (
                  <p className="pt-1 text-[11px] text-amber-700">
                    Total modal kembali (ROI) pemilik akan otomatis dikurangi{" "}
                    <strong>{formatRupiah(undoTarget.detail.nominal)}</strong>.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="undo-reason">Alasan Pembatalan *</Label>
                <Textarea
                  id="undo-reason"
                  rows={3}
                  placeholder="Contoh: Salah klik tandai dibayar / revisi komposisi pembagian..."
                  value={undoReason}
                  onChange={(e) => setUndoReason(e.target.value)}
                  disabled={undoing}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={undoing}
              onClick={() => {
                setUndoTarget(null);
                setUndoReason("");
              }}
            >
              Tutup
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={undoing || undoReason.trim().length < 3}
              onClick={handleConfirmUndo}
            >
              {undoing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Ya, Batalkan Dibayar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Off-screen Printable Document for PDF / JPG Export */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          left: "-99999px",
          top: 0,
          pointerEvents: "none",
          zIndex: -1,
        }}
      >
        <LaporanTransaksiDocument
          ref={exportRef}
          kodePemesanan={data.pemesanan?.kode_pemesanan ?? "-"}
          tanggalTransaksi={data.tanggal_transaksi || data.created_at}
          namaCustomer={data.pemesanan?.customer?.nama ?? "-"}
          namaCabang={data.cabang?.nama_cabang ?? "-"}
          namaAcara={data.pemesanan?.nama_event}
          pendapatanKotor={Number(data.pendapatan_kotor)}
          biayaOperasional={Number(data.pengurang_biaya)}
          totalPendapatan={Number(data.dasar_pembagian)}
          persenGaji={persenGaji}
          persenDividen={persenDividen}
          persenKas={persenKas}
          poolGaji45={Number(data.alokasi_gaji_45)}
          poolDividen50={Number(data.alokasi_dividen_50)}
          alokasiKas5={Number(data.alokasi_kas_5)}
          statusPembayaran={data.status_pembayaran}
          gajiList={gajiList.map((g) => ({
            id: g.id,
            namaKaryawan: g.karyawan?.nama_karyawan ?? "Karyawan",
            jabatan: g.karyawan?.jabatan ?? null,
            persentaseAwal: Number(g.persentase_awal ?? g.persentase),
            persentase: Number(g.persentase),
            nominal: Number(g.nominal),
            sudahDibayar: g.sudah_dibayar,
            alasanPerubahan: g.alasan_perubahan,
          }))}
          bensinList={bensinList}
          dividenList={dividenList.map((d) => ({
            id: d.id,
            namaProduk: d.produk?.nama_produk ?? "Produk",
            namaPemilik: d.pemilik?.nama_pemilik ?? "Pemilik",
            persentaseAwal: Number(d.persentase_awal),
            persentaseFinal: Number(d.persentase_final),
            nominal: Number(d.nominal),
            sudahDibayar: d.sudah_dibayar,
            alasanPerubahan: d.alasan_perubahan,
          }))}
          rekapPerAkun={txSummary?.perAkun ?? []}
        />
      </div>
    </div>
  );
}
