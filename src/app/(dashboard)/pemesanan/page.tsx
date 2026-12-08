"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  CalendarCheck,
  CreditCard,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import {
  ASAL_PEMESANAN,
  ASAL_PEMESANAN_LABEL,
  JENIS_DISKON_LABEL,
  KATEGORI_TARIF_LABEL,
  STATUS_PEMESANAN_LABEL,
  USER_ROLES,
  type AsalPemesanan,
  type JenisDiskon,
  type KategoriTarif,
  type StatusPemesanan,
} from "@/lib/constants";
import { formatRupiah, formatTanggalLengkap } from "@/lib/formatters";
import {
  calculateDurationDays,
  checkStockAvailability,
  generateKodePemesanan,
  getUnitPriceForDuration,
} from "@/lib/rental-utils";
import type { Customer, Pemesanan, Produk, Prospek } from "@/types/database";
import { NotaModal } from "@/components/modals/nota-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface PemesananItemJoin {
  id: string;
  produk_id: string;
  jumlah_unit: number;
  harga_satuan_dipakai: number;
  is_harga_khusus: boolean;
  subtotal: number;
  produk?: { kode_produk: string; nama_produk: string } | null;
}

interface PemesananRow extends Pemesanan {
  cabang?: { nama_cabang: string } | null;
  customer?: {
    nama: string;
    kontak: string | null;
    instansi: string | null;
  } | null;
  pemesanan_item?: PemesananItemJoin[];
}

interface DraftItem {
  produk_id: string;
  jumlahStr: string;
}

function getDefaultDateTimeLocal(offsetHours: number): string {
  const d = new Date(Date.now() + offsetHours * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:00`;
}

function PemesananContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefilledCustomerId = searchParams.get("customer_id") ?? "";
  const prefilledProspekId = searchParams.get("prospek_id") ?? "";
  const prefilledNamaEvent = searchParams.get("nama_event") ?? "";
  const prefilledLokasiEvent = searchParams.get("lokasi_event") ?? "";
  const prefilledPosisi = searchParams.get("posisi_pemesan") ?? "";

  const { selectedBranchId, branches, userProfile } = useBranch();
  const canManage =
    userProfile?.role === USER_ROLES.OWNER ||
    userProfile?.role === USER_ROLES.ADMIN_CABANG;

  const [bookings, setBookings] = useState<PemesananRow[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [asalFilter, setAsalFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  const [conflictMap, setConflictMap] = useState<Record<string, string[]>>({});
  const [notaPemesananId, setNotaPemesananId] = useState<string | null>(null);

  // Create Booking Dialog State
  const [createOpen, setCreateOpen] = useState(false);
  const [cabangId, setCabangId] = useState("");
  const [linkedCustomerId, setLinkedCustomerId] = useState<string>("");
  const [linkedProspekId, setLinkedProspekId] = useState<string>("");
  const [asalPemesanan, setAsalPemesanan] = useState<AsalPemesanan>(
    ASAL_PEMESANAN.DATANG_LANGSUNG
  );
  const [namaPemesan, setNamaPemesan] = useState("");
  const [kontakPemesan, setKontakPemesan] = useState("");
  const [instansiPemesan, setInstansiPemesan] = useState("");
  const [posisiPemesan, setPosisiPemesan] = useState("");
  const [kategoriTarif, setKategoriTarif] = useState<KategoriTarif>("umum");
  const [namaEvent, setNamaEvent] = useState("");
  const [lokasiEvent, setLokasiEvent] = useState("");
  const [jaminan, setJaminan] = useState("");
  const [tanggalMulai, setTanggalMulai] = useState(getDefaultDateTimeLocal(1));
  const [tanggalSelesai, setTanggalSelesai] = useState(
    getDefaultDateTimeLocal(25)
  );
  const [catatan, setCatatan] = useState("");
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [stockMap, setStockMap] = useState<Record<string, number>>({});
  const [checkingStock, setCheckingStock] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Diskon inline di Create Booking
  const [useDiskon, setUseDiskon] = useState(false);
  const [diskonMode, setDiskonMode] = useState<"global" | "per_item">("global");
  const [jenisDiskon, setJenisDiskon] = useState<JenisDiskon>("sponsor");
  const [nominalDiskonStr, setNominalDiskonStr] = useState("");
  const [diskonPctStr, setDiskonPctStr] = useState("");
  const [itemDiskonMap, setItemDiskonMap] = useState<
    Record<string, { nom: string; pct: string }>
  >({});
  const [linkMou, setLinkMou] = useState("");

  // Modal Atur Diskon pada booking existing
  const [diskonTarget, setDiskonTarget] =
    useState<DiskonTargetPemesanan | null>(null);

  // Konfirmasi Kunci Stok Sponsor Rp 0
  const [sponsorLockTarget, setSponsorLockTarget] =
    useState<PemesananRow | null>(null);
  const [lockingSponsor, setLockingSponsor] = useState(false);

  // Modal Tandai Gagal
  const [failDialogOpen, setFailDialogOpen] = useState(false);
  const [failTarget, setFailTarget] = useState<PemesananRow | null>(null);
  const [failReason, setFailReason] = useState("");
  const [savingFail, setSavingFail] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    let pemesananQuery = supabase
      .from("pemesanan")
      .select(
        "*, cabang(nama_cabang), customer(nama, kontak, instansi), pemesanan_item(*, produk(kode_produk, nama_produk))"
      )
      .order("created_at", { ascending: false });

    if (selectedBranchId !== "all") {
      pemesananQuery = pemesananQuery.eq("cabang_id", selectedBranchId);
    }

    const [{ data: bData, error: bErr }, { data: cData }, { data: pData }] =
      await Promise.all([
        pemesananQuery,
        supabase.from("customer").select("*").order("nama", { ascending: true }),
        supabase
          .from("produk")
          .select("*")
          .eq("is_active", true)
          .order("nama_produk", { ascending: true }),
      ]);

    if (bErr) {
      toast.error("Gagal memuat pemesanan: " + bErr.message);
    }

    const rows = (bData ?? []) as PemesananRow[];
    setBookings(rows);
    setCustomers((cData ?? []) as Customer[]);
    setProdukList((pData ?? []) as Produk[]);

    const waitingRows = rows.filter((r) => r.status === "menunggu_dp");
    const nextConflicts: Record<string, string[]> = {};

    await Promise.all(
      waitingRows.map(async (row) => {
        const items = row.pemesanan_item ?? [];
        const lacking: string[] = [];
        for (const item of items) {
          try {
            const avail = await checkStockAvailability(
              supabase,
              row.cabang_id,
              item.produk_id,
              row.tanggal_mulai,
              row.tanggal_selesai
            );
            if (item.jumlah_unit > avail) {
              lacking.push(
                `${item.produk?.nama_produk ?? "Produk"} (butuh ${
                  item.jumlah_unit
                }, sisa ${avail})`
              );
            }
          } catch {
            // abaikan jika RPC gagal
          }
        }
        if (lacking.length > 0) {
          nextConflicts[row.id] = lacking;
        }
      })
    );

    setConflictMap(nextConflicts);
    setLoading(false);
  }, [selectedBranchId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handledPrefillRef = useRef<string>("");

  // Pre-fill otomatis jika diarahkan dari Prospek (tanpa mengubah status prospek dulu)
  useEffect(() => {
    if (produkList.length === 0) return;

    if (prefilledProspekId) {
      const prefillKey = `prospek:${prefilledProspekId}`;
      if (handledPrefillRef.current === prefillKey) return;

      let cancelled = false;
      async function loadProspekPrefill() {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("prospek")
          .select("*")
          .eq("id", prefilledProspekId)
          .maybeSingle();

        if (cancelled) return;
        if (error || !data) {
          handledPrefillRef.current = prefillKey;
          toast.error("Data prospek tidak ditemukan untuk dilanjutkan ke pemesanan.");
          return;
        }

        const pr = data as Prospek;
        const defCab =
          pr.cabang_id ||
          (selectedBranchId !== "all" ? selectedBranchId : branches[0]?.id ?? "");

        handledPrefillRef.current = prefillKey;
        setCabangId(defCab);
        setLinkedCustomerId("");
        setLinkedProspekId(pr.id);
        setAsalPemesanan(ASAL_PEMESANAN.PROSPEK);
        setNamaPemesan(pr.nama ?? "");
        setKontakPemesan(pr.kontak ?? "");
        setInstansiPemesan(pr.instansi ?? "");
        setPosisiPemesan(pr.posisi_pemesan ?? "");
        setKategoriTarif(pr.kategori_customer ?? "umum");
        setNamaEvent(pr.nama_event ?? "");
        setLokasiEvent(pr.lokasi_event ?? "");
        if (pr.estimasi_tanggal_sewa) {
          const estStart = `${pr.estimasi_tanggal_sewa}T09:00`;
          const endDate = new Date(`${pr.estimasi_tanggal_sewa}T09:00:00`);
          endDate.setDate(endDate.getDate() + 1);
          const pad = (n: number) => String(n).padStart(2, "0");
          const estEnd = `${endDate.getFullYear()}-${pad(endDate.getMonth() + 1)}-${pad(endDate.getDate())}T09:00`;
          setTanggalMulai(estStart);
          setTanggalSelesai(estEnd);
        } else {
          setTanggalMulai(getDefaultDateTimeLocal(1));
          setTanggalSelesai(getDefaultDateTimeLocal(25));
        }
        setJaminan("");
        setCatatan(
          pr.kebutuhan_produk ? `Kebutuhan: ${pr.kebutuhan_produk}` : ""
        );
        setUseDiskon(false);
        setDiskonMode("global");
        setJenisDiskon("sponsor");
        setNominalDiskonStr("");
        setDiskonPctStr("");
        setItemDiskonMap({});
        setLinkMou("");
        setDraftItems([{ produk_id: produkList[0].id, jumlahStr: "1" }]);
        setCreateOpen(true);
      }

      void loadProspekPrefill();
      return () => {
        cancelled = true;
      };
    }

    if (prefilledCustomerId && customers.length > 0) {
      if (handledPrefillRef.current === `customer:${prefilledCustomerId}`) return;
      handledPrefillRef.current = `customer:${prefilledCustomerId}`;

      const defCab =
        selectedBranchId !== "all" ? selectedBranchId : branches[0]?.id ?? "";
      const defCust = customers.find((c) => c.id === prefilledCustomerId);
      setCabangId(defCab);
      setLinkedCustomerId(prefilledCustomerId);
      setLinkedProspekId("");
      setAsalPemesanan(ASAL_PEMESANAN.PROSPEK);
      setNamaPemesan(defCust?.nama ?? "");
      setKontakPemesan(defCust?.kontak ?? "");
      setInstansiPemesan(defCust?.instansi ?? "");
      setKategoriTarif(defCust?.kategori_customer ?? "umum");
      setNamaEvent(prefilledNamaEvent);
      setLokasiEvent(prefilledLokasiEvent);
      setPosisiPemesan(prefilledPosisi || defCust?.posisi_pemesan || "");
      setJaminan("");
      setUseDiskon(false);
      setJenisDiskon("sponsor");
      setNominalDiskonStr("");
      setLinkMou("");
      setDraftItems([{ produk_id: produkList[0].id, jumlahStr: "1" }]);
      setCreateOpen(true);
    }
  }, [
    prefilledCustomerId,
    prefilledProspekId,
    prefilledNamaEvent,
    prefilledLokasiEvent,
    prefilledPosisi,
    customers,
    produkList,
    selectedBranchId,
    branches,
  ]);

  const durasiHari = useMemo(
    () => calculateDurationDays(tanggalMulai, tanggalSelesai),
    [tanggalMulai, tanggalSelesai]
  );

  useEffect(() => {
    if (!createOpen || !cabangId || durasiHari <= 0 || draftItems.length === 0) {
      return;
    }

    let cancelled = false;
    async function runCheck() {
      setCheckingStock(true);
      const supabase = createClient();
      const mulaiIso = new Date(tanggalMulai).toISOString();
      const selesaiIso = new Date(tanggalSelesai).toISOString();
      const uniqueIds = Array.from(
        new Set(draftItems.map((d) => d.produk_id).filter(Boolean))
      );

      const nextStock: Record<string, number> = {};
      await Promise.all(
        uniqueIds.map(async (pid) => {
          try {
            nextStock[pid] = await checkStockAvailability(
              supabase,
              cabangId,
              pid,
              mulaiIso,
              selesaiIso
            );
          } catch {
            nextStock[pid] = 0;
          }
        })
      );

      if (!cancelled) {
        setStockMap(nextStock);
        setCheckingStock(false);
      }
    }

    runCheck();
    return () => {
      cancelled = true;
    };
  }, [createOpen, cabangId, tanggalMulai, tanggalSelesai, durasiHari, draftItems]);

  const calculatedDraft = useMemo(() => {
    return draftItems.map((item) => {
      const jumlahUnit = Number(item.jumlahStr) || 0;
      const prod = produkList.find((p) => p.id === item.produk_id);
      if (!prod || durasiHari <= 0) {
        return {
          ...item,
          namaProduk: prod?.nama_produk ?? "Produk",
          jumlah_unit: jumlahUnit,
          hargaSatuan: 0,
          isHargaKhusus: false,
          subtotal: 0,
          diskonItem: 0,
          subtotalBersih: 0,
          stokTersedia: stockMap[item.produk_id] ?? 0,
        };
      }
      const { harga, isHargaKhusus } = getUnitPriceForDuration(
        prod,
        durasiHari,
        kategoriTarif
      );
      const subtotal = harga * jumlahUnit * durasiHari;
      const diskonItem =
        useDiskon && diskonMode === "per_item"
          ? Math.max(0, Math.round(Number(itemDiskonMap[item.produk_id]?.nom) || 0))
          : 0;
      const subtotalBersih = Math.max(0, subtotal - diskonItem);
      return {
        ...item,
        namaProduk: prod.nama_produk,
        jumlah_unit: jumlahUnit,
        hargaSatuan: harga,
        isHargaKhusus,
        subtotal,
        diskonItem,
        subtotalBersih,
        stokTersedia: stockMap[item.produk_id] ?? 0,
      };
    });
  }, [
    draftItems,
    produkList,
    durasiHari,
    kategoriTarif,
    stockMap,
    useDiskon,
    diskonMode,
    itemDiskonMap,
  ]);

  const subtotalDraft = useMemo(
    () => calculatedDraft.reduce((acc, i) => acc + i.subtotal, 0),
    [calculatedDraft]
  );

  const nominalDiskonDraft = useDiskon
    ? diskonMode === "per_item"
      ? calculatedDraft.reduce((acc, i) => acc + i.diskonItem, 0)
      : Math.max(0, Math.round(Number(nominalDiskonStr) || 0))
    : 0;
  const totalBiayaDraft = Math.max(0, subtotalDraft - nominalDiskonDraft);
  const itemDiskonExceeds =
    useDiskon &&
    diskonMode === "per_item" &&
    calculatedDraft.some((i) => i.diskonItem > i.subtotal);
  const diskonMelebihiSubtotal =
    useDiskon && (nominalDiskonDraft > subtotalDraft || itemDiskonExceeds);

  const hasStockIssueInDraft = calculatedDraft.some(
    (i) => i.jumlah_unit <= 0 || i.jumlah_unit > i.stokTersedia
  );

  function handleGlobalDiskonNomChange(raw: string) {
    setNominalDiskonStr(raw);
    const nom = Math.max(0, Math.round(Number(raw) || 0));
    const pct =
      subtotalDraft > 0 ? Number(((nom / subtotalDraft) * 100).toFixed(2)) : 0;
    setDiskonPctStr(raw === "" ? "" : String(pct));
  }

  function handleGlobalDiskonPctChange(raw: string) {
    setDiskonPctStr(raw);
    const pct = Math.max(0, Number(raw) || 0);
    const nom = Math.round(subtotalDraft * (pct / 100));
    setNominalDiskonStr(raw === "" ? "" : String(nom));
  }

  function handleItemDiskonNomChange(
    produkId: string,
    itemSubtotal: number,
    raw: string
  ) {
    const nom = Math.max(0, Math.round(Number(raw) || 0));
    const pct =
      itemSubtotal > 0 ? Number(((nom / itemSubtotal) * 100).toFixed(2)) : 0;
    setItemDiskonMap((prev) => ({
      ...prev,
      [produkId]: { nom: raw, pct: raw === "" ? "" : String(pct) },
    }));
  }

  function handleItemDiskonPctChange(
    produkId: string,
    itemSubtotal: number,
    raw: string
  ) {
    const pct = Math.max(0, Number(raw) || 0);
    const nom = Math.round(itemSubtotal * (pct / 100));
    setItemDiskonMap((prev) => ({
      ...prev,
      [produkId]: { nom: raw === "" ? "" : String(nom), pct: raw },
    }));
  }

  function handleAddDraftItem() {
    const usedIds = new Set(draftItems.map((d) => d.produk_id));
    const nextProd = produkList.find((p) => !usedIds.has(p.id));
    if (!nextProd) {
      toast.info("Semua produk aktif sudah ditambahkan ke daftar.");
      return;
    }
    setDraftItems((prev) => [
      ...prev,
      { produk_id: nextProd.id, jumlahStr: "1" },
    ]);
  }

  function openCreateDialog() {
    const defCab =
      selectedBranchId !== "all" ? selectedBranchId : branches[0]?.id ?? "";
    setCabangId(defCab);
    setLinkedCustomerId("");
    setLinkedProspekId("");
    setAsalPemesanan(ASAL_PEMESANAN.DATANG_LANGSUNG);
    setNamaPemesan("");
    setKontakPemesan("");
    setInstansiPemesan("");
    setPosisiPemesan("");
    setKategoriTarif("umum");
    setNamaEvent("");
    setLokasiEvent("");
    setJaminan("");
    setTanggalMulai(getDefaultDateTimeLocal(1));
    setTanggalSelesai(getDefaultDateTimeLocal(25));
    setCatatan("");
    setUseDiskon(false);
    setDiskonMode("global");
    setJenisDiskon("sponsor");
    setNominalDiskonStr("");
    setDiskonPctStr("");
    setItemDiskonMap({});
    setLinkMou("");
    setDraftItems(
      produkList.length > 0
        ? [{ produk_id: produkList[0].id, jumlahStr: "1" }]
        : []
    );
    setCreateOpen(true);
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cabangId) {
      toast.error("Pilih cabang terlebih dahulu.");
      return;
    }
    if (!namaPemesan.trim()) {
      toast.error("Nama pemesan / PIC wajib diisi.");
      return;
    }
    if (durasiHari <= 0) {
      toast.error("Tanggal selesai harus setelah tanggal mulai.");
      return;
    }
    if (draftItems.length === 0) {
      toast.error("Tambahkan minimal 1 produk.");
      return;
    }
    const uniqueProdukIds = new Set(draftItems.map((d) => d.produk_id));
    if (uniqueProdukIds.size !== draftItems.length) {
      toast.error(
        "Ada produk yang dipilih lebih dari satu kali. Gabungkan jumlah unitnya dalam 1 baris."
      );
      return;
    }
    if (calculatedDraft.some((i) => i.jumlah_unit <= 0)) {
      toast.error("Jumlah unit setiap produk minimal 1.");
      return;
    }
    if (hasStockIssueInDraft) {
      toast.error("Jumlah unit melebihi stok tersedia pada tanggal tersebut.");
      return;
    }
    if (useDiskon) {
      if (nominalDiskonDraft <= 0) {
        toast.error("Nominal diskon harus lebih dari Rp 0.");
        return;
      }
      if (diskonMelebihiSubtotal) {
        toast.error(
          `Maksimal diskon adalah ${formatRupiah(subtotalDraft)}.`
        );
        return;
      }
      if (jenisDiskon === "sponsor" && !linkMou.trim()) {
        toast.error("Link MoU (Google Drive) wajib diisi untuk diskon Sponsor.");
        return;
      }
      if (!catatan.trim()) {
        toast.error(
          "Catatan wajib diisi sebagai keterangan pemberian diskon."
        );
        return;
      }
    }

    setSubmitting(true);
    const supabase = createClient();

    // Buat/gunakan record customer secara senyap di balik layar
    let finalCustomerId = linkedCustomerId;
    if (!finalCustomerId) {
      const { data: newCust, error: custErr } = await supabase
        .from("customer")
        .insert({
          nama: namaPemesan.trim(),
          kontak: kontakPemesan.trim() || null,
          instansi: instansiPemesan.trim() || null,
          posisi_pemesan: posisiPemesan.trim() || null,
          kategori_customer: kategoriTarif,
          status_hubungan: "aktif",
          catatan:
            asalPemesanan === ASAL_PEMESANAN.PROSPEK
              ? "Konversi dari prospek"
              : null,
        })
        .select("id")
        .single();

      if (custErr || !newCust) {
        setSubmitting(false);
        toast.error(
          "Gagal menyimpan data pemesan: " + (custErr?.message ?? "Unknown")
        );
        return;
      }
      finalCustomerId = newCust.id;
    }

    const { data: pemesananData, error: pErr } = await supabase
      .from("pemesanan")
      .insert({
        kode_pemesanan: generateKodePemesanan(),
        cabang_id: cabangId,
        customer_id: finalCustomerId,
        prospek_id:
          asalPemesanan === ASAL_PEMESANAN.PROSPEK && linkedProspekId
            ? linkedProspekId
            : null,
        asal_pemesanan: asalPemesanan,
        nama_event: namaEvent.trim() || null,
        lokasi_event: lokasiEvent.trim() || null,
        posisi_pemesan: posisiPemesan.trim() || null,
        jaminan: jaminan.trim() || null,
        tanggal_mulai: new Date(tanggalMulai).toISOString(),
        tanggal_selesai: new Date(tanggalSelesai).toISOString(),
        durasi_hari: durasiHari,
        kategori_tarif: kategoriTarif,
        subtotal_sebelum_diskon: subtotalDraft,
        jenis_diskon: useDiskon ? jenisDiskon : null,
        nominal_diskon: useDiskon ? nominalDiskonDraft : 0,
        link_mou: useDiskon && jenisDiskon === "sponsor" ? linkMou.trim() : null,
        total_biaya: totalBiayaDraft,
        total_dibayar: 0,
        status: "menunggu_dp",
        catatan: catatan.trim() || null,
        created_by: userProfile?.id ?? null,
      })
      .select("id, kode_pemesanan")
      .single();

    if (pErr || !pemesananData) {
      setSubmitting(false);
      toast.error("Gagal membuat pemesanan: " + (pErr?.message ?? "Unknown"));
      return;
    }

    const itemsPayload = calculatedDraft.map((item) => ({
      pemesanan_id: pemesananData.id,
      produk_id: item.produk_id,
      jumlah_unit: item.jumlah_unit,
      harga_satuan_dipakai: item.hargaSatuan,
      is_harga_khusus: item.isHargaKhusus,
      diskon_item: useDiskon && diskonMode === "per_item" ? item.diskonItem : 0,
      subtotal:
        useDiskon && diskonMode === "per_item"
          ? item.subtotalBersih
          : item.subtotal,
    }));

    const { error: itemErr } = await supabase
      .from("pemesanan_item")
      .insert(itemsPayload);

    if (itemErr) {
      setSubmitting(false);
      toast.error(
        "Pemesanan dibuat, namun gagal menyimpan item: " + itemErr.message
      );
      return;
    }

    // Ubah status prospek menjadi "Jadi Customer" HANYA setelah pemesanan & item benar-benar tersimpan
    if (asalPemesanan === ASAL_PEMESANAN.PROSPEK && linkedProspekId) {
      const { error: prospekErr } = await supabase
        .from("prospek")
        .update({ status_prospek: "konversi_customer" })
        .eq("id", linkedProspekId);

      if (prospekErr) {
        toast.warning(
          "Pemesanan berhasil dibuat, namun gagal memperbarui status prospek: " +
            prospekErr.message
        );
      }
    }

    setSubmitting(false);
    toast.success(
      `Pemesanan ${pemesananData.kode_pemesanan} berhasil dibuat.`
    );
    setCreateOpen(false);
    if (prefilledProspekId || prefilledCustomerId) {
      router.replace("/pemesanan");
    }
    await fetchAll();
  }

  async function handleConfirmSponsorLock() {
    if (!sponsorLockTarget) return;
    setLockingSponsor(true);
    const supabase = createClient();

    for (const item of sponsorLockTarget.pemesanan_item ?? []) {
      try {
        const avail = await checkStockAvailability(
          supabase,
          sponsorLockTarget.cabang_id,
          item.produk_id,
          sponsorLockTarget.tanggal_mulai,
          sponsorLockTarget.tanggal_selesai
        );
        if (item.jumlah_unit > avail) {
          setLockingSponsor(false);
          toast.error(
            `Stok ${
              item.produk?.nama_produk ?? "produk"
            } tidak mencukupi (butuh ${item.jumlah_unit}, tersedia ${avail}).`
          );
          return;
        }
      } catch (err) {
        setLockingSponsor(false);
        toast.error(
          "Gagal cek stok: " +
            (err instanceof Error ? err.message : "Unknown")
        );
        return;
      }
    }

    const { error } = await supabase
      .from("pemesanan")
      .update({
        status: "sudah_dp",
        waktu_dp: new Date().toISOString(),
      })
      .eq("id", sponsorLockTarget.id);

    setLockingSponsor(false);
    setSponsorLockTarget(null);

    if (error) {
      toast.error("Gagal mengunci stok sponsor: " + error.message);
      return;
    }

    toast.success(
      `Stok untuk ${sponsorLockTarget.kode_pemesanan} (Sponsor Rp 0) berhasil dikunci dan siap diproses di menu Transaksi.`
    );
    await fetchAll();
  }

  function openFailModal(row: PemesananRow) {
    const conflicts = conflictMap[row.id] ?? [];
    setFailTarget(row);
    setFailReason(
      conflicts.length > 0
        ? `Kalah cepat pembayaran DP: ${conflicts.join(", ")}`
        : ""
    );
    setFailDialogOpen(true);
  }

  async function handleConfirmFail() {
    if (!failTarget) return;
    if (!failReason.trim()) {
      toast.error("Alasan gagal wajib diisi.");
      return;
    }

    setSavingFail(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("pemesanan")
      .update({
        status: "gagal",
        alasan_gagal_atau_batal: failReason.trim(),
      })
      .eq("id", failTarget.id);

    setSavingFail(false);

    if (error) {
      toast.error("Gagal menandai pemesanan gagal: " + error.message);
      return;
    }

    toast.success(`Pemesanan ${failTarget.kode_pemesanan} ditandai Gagal.`);
    setFailDialogOpen(false);
    await fetchAll();
  }

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const matchStatus = statusFilter === "all" || b.status === statusFilter;
      const matchAsal =
        asalFilter === "all" ||
        (b.asal_pemesanan ?? ASAL_PEMESANAN.DATANG_LANGSUNG) === asalFilter;
      return matchStatus && matchAsal;
    });
  }, [bookings, statusFilter, asalFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Pemesanan &amp; Jadwal Sewa
          </h1>
          <p className="text-sm text-muted-foreground">
            Stok baru terkunci setelah DP dibayar (atau dikunci langsung untuk
            Sponsor Rp 0).
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreateDialog}>
            <Plus className="mr-2 h-4 w-4" />
            Buat Pemesanan
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
          <TabsList className="flex flex-wrap">
            <TabsTrigger value="all">Semua</TabsTrigger>
            <TabsTrigger value="menunggu_dp">Menunggu DP</TabsTrigger>
            <TabsTrigger value="sudah_dp">Sudah DP (Terkunci)</TabsTrigger>
            <TabsTrigger value="berlangsung">Berlangsung</TabsTrigger>
            <TabsTrigger value="selesai">Selesai</TabsTrigger>
            <TabsTrigger value="gagal">Gagal</TabsTrigger>
            <TabsTrigger value="batal_customer">Batal Customer</TabsTrigger>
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
            <CalendarCheck className="h-4 w-4" />
            Daftar Pemesanan ({filteredBookings.length})
          </CardTitle>
          <CardDescription>
            Sistem otomatis mendeteksi pemesanan Menunggu DP yang kalah cepat DP
            dan mendukung pemberian diskon Sponsor / Lainnya.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode</TableHead>
                  <TableHead>Pemesan &amp; Event</TableHead>
                  <TableHead>Jadwal Sewa</TableHead>
                  <TableHead>Item Produk</TableHead>
                  <TableHead className="text-right">Total / Diskon</TableHead>
                  <TableHead>Status &amp; Peringatan</TableHead>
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
                      Memuat data pemesanan...
                    </TableCell>
                  </TableRow>
                ) : filteredBookings.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Belum ada pemesanan pada filter ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredBookings.map((b) => {
                    const conflicts = conflictMap[b.id] ?? [];
                    const hasConflict =
                      b.status === "menunggu_dp" && conflicts.length > 0;
                    const isSponsorZero =
                      b.status === "menunggu_dp" && Number(b.total_biaya) === 0;
                    const sisaBayar = Math.max(
                      0,
                      Number(b.total_biaya) - Number(b.total_dibayar)
                    );
                    const isLunas = Number(b.total_biaya) > 0 && sisaBayar === 0;
                    const canDiscount =
                      (b.status === "menunggu_dp" ||
                        b.status === "sudah_dp" ||
                        b.status === "berlangsung") &&
                      !isLunas;

                    return (
                      <TableRow key={b.id}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {b.kode_pemesanan}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">
                            {b.customer?.nama ?? "-"}
                            {b.posisi_pemesan && (
                              <span className="ml-1 text-xs font-normal text-muted-foreground">
                                ({b.posisi_pemesan})
                              </span>
                            )}
                          </div>
                          {b.customer?.instansi && (
                            <div className="text-xs text-muted-foreground">
                              {b.customer.instansi}
                            </div>
                          )}
                          {b.nama_event && (
                            <div className="text-xs font-medium text-foreground/80">
                              Event: {b.nama_event}
                              {b.lokasi_event ? ` • ${b.lokasi_event}` : ""}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                            <span>{b.cabang?.nama_cabang ?? "-"}</span>
                            {b.jaminan && (
                              <span>&bull; Jaminan: {b.jaminan}</span>
                            )}
                            <Badge
                              variant={
                                b.asal_pemesanan === ASAL_PEMESANAN.PROSPEK
                                  ? "secondary"
                                  : "outline"
                              }
                              className="text-[10px]"
                            >
                              {ASAL_PEMESANAN_LABEL[
                                b.asal_pemesanan ??
                                  ASAL_PEMESANAN.DATANG_LANGSUNG
                              ]}
                            </Badge>
                            {b.kategori_tarif === "mahasiswa_unsoed" && (
                              <Badge
                                variant="outline"
                                className="border-blue-500/40 bg-blue-500/10 text-[10px] text-blue-700 dark:text-blue-400"
                              >
                                Mahasiswa Unsoed
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div>{formatTanggalLengkap(b.tanggal_mulai)}</div>
                          <div className="text-muted-foreground">
                            s/d {formatTanggalLengkap(b.tanggal_selesai)} (
                            {b.durasi_hari} hari)
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          {(b.pemesanan_item ?? []).map((it) => (
                            <div key={it.id}>
                              {it.jumlah_unit}x{" "}
                              {it.produk?.nama_produk ?? "Produk"}
                            </div>
                          ))}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          <div className="font-semibold">
                            {formatRupiah(b.total_biaya)}
                          </div>
                          {Number(b.nominal_diskon || 0) > 0 && (
                            <div className="text-blue-600">
                              Diskon{" "}
                              {b.jenis_diskon
                                ? JENIS_DISKON_LABEL[b.jenis_diskon]
                                : ""}
                              : -{formatRupiah(b.nominal_diskon)}
                            </div>
                          )}
                          {b.link_mou && (
                            <a
                              href={b.link_mou}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-primary underline"
                            >
                              Lihat MoU <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          <div className="text-muted-foreground">
                            Bayar: {formatRupiah(b.total_dibayar)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <Badge
                              variant={
                                b.status === "gagal" ||
                                b.status === "batal_customer"
                                  ? "destructive"
                                  : b.status === "sudah_dp" ||
                                    b.status === "selesai"
                                  ? "default"
                                  : "secondary"
                              }
                              className="w-fit"
                            >
                              {b.status === "sudah_dp" && isLunas
                                ? "Siap Diambil (Lunas)"
                                : STATUS_PEMESANAN_LABEL[
                                    b.status as StatusPemesanan
                                  ] ?? b.status}
                            </Badge>
                            {b.jenis_diskon === "sponsor" && (
                              <Badge className="w-fit bg-blue-600 text-[10px]">
                                Sponsor
                              </Badge>
                            )}
                            {hasConflict && (
                              <Badge
                                variant="destructive"
                                className="w-fit gap-1 animate-pulse"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                Stok Tidak Mencukupi (Kalah DP)
                              </Badge>
                            )}
                            {b.catatan && (
                              <span className="max-w-[200px] text-[11px] text-muted-foreground">
                                Catatan: {b.catatan}
                              </span>
                            )}
                            {b.alasan_gagal_atau_batal && (
                              <span className="max-w-[200px] text-[11px] text-destructive">
                                {b.alasan_gagal_atau_batal}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        {canManage && (
                          <TableCell className="text-right">
                            <div className="flex flex-wrap justify-end gap-1">
                              {b.status !== "gagal" &&
                                b.status !== "batal_customer" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setNotaPemesananId(b.id)}
                                  >
                                    <FileText className="mr-1 h-3.5 w-3.5" />
                                    Nota
                                  </Button>
                                )}
                              {canDiscount && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setDiskonTarget({
                                      id: b.id,
                                      kode_pemesanan: b.kode_pemesanan,
                                      subtotal_sebelum_diskon:
                                        Number(
                                          b.subtotal_sebelum_diskon ||
                                            b.total_biaya
                                        ),
                                      total_biaya: Number(b.total_biaya),
                                      total_dibayar: Number(b.total_dibayar),
                                      jenis_diskon: b.jenis_diskon,
                                      nominal_diskon: Number(
                                        b.nominal_diskon || 0
                                      ),
                                      link_mou: b.link_mou,
                                      catatan: b.catatan,
                                    })
                                  }
                                >
                                  <Tag className="mr-1 h-3.5 w-3.5" />
                                  Diskon
                                </Button>
                              )}
                              {isSponsorZero && !hasConflict && (
                                <Button
                                  size="sm"
                                  onClick={() => setSponsorLockTarget(b)}
                                >
                                  <Lock className="mr-1 h-3.5 w-3.5" />
                                  Kunci Stok (Sponsor)
                                </Button>
                              )}
                              {b.status === "menunggu_dp" && hasConflict && (
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => openFailModal(b)}
                                >
                                  <XCircle className="mr-1 h-3.5 w-3.5" />
                                  Tandai Gagal
                                </Button>
                              )}
                              {!isSponsorZero &&
                                !isLunas &&
                                (b.status === "menunggu_dp" ||
                                  b.status === "sudah_dp" ||
                                  b.status === "berlangsung") && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      router.push(
                                        `/pembayaran?pemesanan_id=${b.id}`
                                      )
                                    }
                                  >
                                    <CreditCard className="mr-1 h-3.5 w-3.5" />
                                    Pembayaran
                                  </Button>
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

      {/* Dialog Buat Pemesanan */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open && (prefilledProspekId || prefilledCustomerId)) {
            router.replace("/pemesanan");
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Buat Pemesanan Baru</DialogTitle>
            <DialogDescription>
              Isi langsung identitas pemesan, detail event, produk sewa, dan
              diskon (jika ada).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-4">
            {(branches.length === 0 || produkList.length === 0) && (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
                Pastikan data master <strong>Cabang</strong> dan{" "}
                <strong>Produk</strong> sudah terisi sebelum membuat pemesanan.
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Cabang *</Label>
                <Select
                  value={cabangId}
                  items={branches.map((b) => ({
                    value: b.id,
                    label: b.nama_cabang,
                  }))}
                  onValueChange={(v) => v && setCabangId(v)}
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
                <Label>Kategori Tarif Penyewa</Label>
                <Select
                  value={kategoriTarif}
                  items={[
                    { value: "umum", label: "Tarif Umum" },
                    {
                      value: "mahasiswa_unsoed",
                      label: "Tarif Khusus Mahasiswa Unsoed",
                    },
                  ]}
                  onValueChange={(v) => v && setKategoriTarif(v as KategoriTarif)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="umum">Tarif Umum</SelectItem>
                    <SelectItem value="mahasiswa_unsoed">
                      Tarif Khusus Mahasiswa Unsoed
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Asal Pemesanan</Label>
                <Select
                  value={asalPemesanan}
                  items={[
                    {
                      value: ASAL_PEMESANAN.DATANG_LANGSUNG,
                      label: ASAL_PEMESANAN_LABEL[ASAL_PEMESANAN.DATANG_LANGSUNG],
                    },
                    {
                      value: ASAL_PEMESANAN.PROSPEK,
                      label: ASAL_PEMESANAN_LABEL[ASAL_PEMESANAN.PROSPEK],
                    },
                  ]}
                  onValueChange={(v) =>
                    v && setAsalPemesanan(v as AsalPemesanan)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ASAL_PEMESANAN.DATANG_LANGSUNG}>
                      {ASAL_PEMESANAN_LABEL[ASAL_PEMESANAN.DATANG_LANGSUNG]}
                    </SelectItem>
                    <SelectItem value={ASAL_PEMESANAN.PROSPEK}>
                      {ASAL_PEMESANAN_LABEL[ASAL_PEMESANAN.PROSPEK]}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="nama_pemesan">Nama Pemesan / PIC *</Label>
                <Input
                  id="nama_pemesan"
                  value={namaPemesan}
                  onChange={(e) => {
                    setNamaPemesan(e.target.value);
                    setLinkedCustomerId("");
                  }}
                  placeholder="Contoh: Budi Santoso"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="kontak_pemesan">Kontak (WA/HP)</Label>
                <Input
                  id="kontak_pemesan"
                  value={kontakPemesan}
                  onChange={(e) => setKontakPemesan(e.target.value)}
                  placeholder="0812xxxxxxxx"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="instansi_pemesan">Organisasi / Instansi</Label>
                <Input
                  id="instansi_pemesan"
                  value={instansiPemesan}
                  onChange={(e) => setInstansiPemesan(e.target.value)}
                  placeholder="Contoh: Diesnat Infor / BEM Unsoed"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="posisi_booking">Posisi Pemesan</Label>
                <Input
                  id="posisi_booking"
                  value={posisiPemesan}
                  onChange={(e) => setPosisiPemesan(e.target.value)}
                  placeholder="Contoh: Sie Perlengkapan / Ketua"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="nama_event_booking">Nama Event</Label>
                <Input
                  id="nama_event_booking"
                  value={namaEvent}
                  onChange={(e) => setNamaEvent(e.target.value)}
                  placeholder="Contoh: Diesnat Infor 2026"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lokasi_event_booking">Lokasi Event</Label>
                <Input
                  id="lokasi_event_booking"
                  value={lokasiEvent}
                  onChange={(e) => setLokasiEvent(e.target.value)}
                  placeholder="Contoh: Graha Widyatama"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="jaminan_booking">Jaminan</Label>
                <Input
                  id="jaminan_booking"
                  value={jaminan}
                  onChange={(e) => setJaminan(e.target.value)}
                  placeholder="KTP Asli / KTM / Deposit"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tgl_mulai">Tanggal &amp; Jam Mulai *</Label>
                <Input
                  id="tgl_mulai"
                  type="datetime-local"
                  value={tanggalMulai}
                  onChange={(e) => setTanggalMulai(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tgl_selesai">Tanggal &amp; Jam Selesai *</Label>
                <Input
                  id="tgl_selesai"
                  type="datetime-local"
                  value={tanggalSelesai}
                  onChange={(e) => setTanggalSelesai(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
              <span>
                Durasi Terhitung: <strong>{durasiHari} Hari</strong>
              </span>
              {durasiHari >= 2 ? (
                <Badge className="gap-1 bg-emerald-600">
                  <Sparkles className="h-3 w-3" />
                  Harga Khusus (&ge; 2 Hari) Aktif
                </Badge>
              ) : (
                <Badge variant="secondary">Harga Normal (1 Hari)</Badge>
              )}
              <Badge
                variant={
                  kategoriTarif === "mahasiswa_unsoed" ? "default" : "outline"
                }
              >
                Tarif: {KATEGORI_TARIF_LABEL[kategoriTarif]}
              </Badge>
              {checkingStock && (
                <span className="ml-auto flex items-center text-xs text-muted-foreground">
                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                  Cek stok...
                </span>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Daftar Produk Disewa</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={draftItems.length >= produkList.length}
                  onClick={handleAddDraftItem}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Tambah Item
                </Button>
              </div>

              <div className="space-y-2">
                {calculatedDraft.map((item, idx) => {
                  const usedByOther = new Set(
                    draftItems
                      .filter((_, i) => i !== idx)
                      .map((d) => d.produk_id)
                  );
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-12 items-center gap-2 rounded-md border p-2.5"
                    >
                      <div className="col-span-12 min-w-0 sm:col-span-5">
                        <Select
                          value={item.produk_id}
                          items={produkList.map((p) => ({
                            value: p.id,
                            label: p.nama_produk,
                          }))}
                          onValueChange={(val) => {
                            if (!val) return;
                            if (usedByOther.has(val)) {
                              toast.error(
                                "Produk tersebut sudah ada di baris lain."
                              );
                              return;
                            }
                            setDraftItems((prev) =>
                              prev.map((d, i) =>
                                i === idx ? { ...d, produk_id: val } : d
                              )
                            );
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Pilih produk" />
                          </SelectTrigger>
                          <SelectContent>
                            {produkList.map((p) => (
                              <SelectItem
                                key={p.id}
                                value={p.id}
                                disabled={usedByOther.has(p.id)}
                              >
                                {p.nama_produk}
                                {usedByOther.has(p.id) ? " (sudah dipilih)" : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                    <div className="col-span-4 sm:col-span-2">
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        placeholder="1"
                        value={item.jumlahStr}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftItems((prev) =>
                            prev.map((d, i) =>
                              i === idx ? { ...d, jumlahStr: val } : d
                            )
                          );
                        }}
                      />
                    </div>

                    <div className="col-span-6 text-xs sm:col-span-4">
                      <div className="font-medium">
                        {formatRupiah(item.subtotal)}
                      </div>
                      <div
                        className={
                          item.jumlah_unit > item.stokTersedia
                            ? "font-semibold text-destructive"
                            : "text-muted-foreground"
                        }
                      >
                        Tersedia: {item.stokTersedia} unit (
                        {formatRupiah(item.hargaSatuan)}/hr)
                      </div>
                    </div>

                      <div className="col-span-2 flex justify-end sm:col-span-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={draftItems.length <= 1}
                          onClick={() =>
                            setDraftItems((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tombol & Panel Diskon */}
            <div className="space-y-3 rounded-md border p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Tag className="h-4 w-4 text-primary" />
                  Diskon / Sponsor
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={useDiskon ? "secondary" : "outline"}
                  onClick={() => setUseDiskon((prev) => !prev)}
                >
                  {useDiskon ? "Batalkan Diskon" : "+ Tambah Diskon"}
                </Button>
              </div>

              {useDiskon && (
                <div className="space-y-3 border-t pt-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Jenis Diskon *</Label>
                      <Select
                        value={jenisDiskon}
                        items={[
                          { value: "sponsor", label: "Sponsor" },
                          { value: "lainnya", label: "Lainnya" },
                        ]}
                        onValueChange={(v) => v && setJenisDiskon(v as JenisDiskon)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="sponsor">Sponsor</SelectItem>
                          <SelectItem value="lainnya">Lainnya</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label>Cakupan Diskon</Label>
                      <div className="grid grid-cols-2 rounded-md border bg-muted/40 p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setDiskonMode("global")}
                          className={`rounded-sm py-1.5 font-medium transition-colors ${
                            diskonMode === "global"
                              ? "bg-background text-foreground shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          Total Pesanan
                        </button>
                        <button
                          type="button"
                          onClick={() => setDiskonMode("per_item")}
                          className={`rounded-sm py-1.5 font-medium transition-colors ${
                            diskonMode === "per_item"
                              ? "bg-background text-foreground shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          Per Item
                        </button>
                      </div>
                    </div>
                  </div>

                  {diskonMode === "global" ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="nominal_diskon_draft">
                          Potongan Diskon (% atau Rp) *
                        </Label>
                        {subtotalDraft > 0 && (
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            className="h-auto p-0 text-xs"
                            onClick={() => {
                              setNominalDiskonStr(String(subtotalDraft));
                              setDiskonPctStr("100");
                            }}
                          >
                            Gratis (Rp 0)
                          </Button>
                        )}
                      </div>
                      <div className="grid grid-cols-12 gap-2">
                        <div className="relative col-span-4">
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            placeholder="0"
                            className="pr-6 text-right"
                            value={diskonPctStr}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              handleGlobalDiskonPctChange(e.target.value)
                            }
                          />
                          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                            %
                          </span>
                        </div>
                        <div className="relative col-span-8">
                          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                            Rp
                          </span>
                          <Input
                            id="nominal_diskon_draft"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={subtotalDraft}
                            placeholder="0"
                            className="pl-8 text-right"
                            value={nominalDiskonStr}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              handleGlobalDiskonNomChange(e.target.value)
                            }
                          />
                        </div>
                      </div>
                      {diskonMelebihiSubtotal && (
                        <p className="text-xs text-destructive">
                          Maksimal diskon {formatRupiah(subtotalDraft)}.
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-md border bg-muted/20 p-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">
                          Atur Diskon Masing-Masing Item (boleh 0)
                        </span>
                        <span className="text-muted-foreground">
                          Total Diskon:{" "}
                          <strong className="text-foreground">
                            {formatRupiah(nominalDiskonDraft)}
                          </strong>
                        </span>
                      </div>
                      {calculatedDraft.map((item) => {
                        const entry = itemDiskonMap[item.produk_id] ?? {
                          nom: "",
                          pct: "",
                        };
                        const itemExceeds = item.diskonItem > item.subtotal;
                        return (
                          <div
                            key={item.produk_id}
                            className="flex flex-col gap-1.5 rounded border bg-background p-2 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-medium">
                                {item.namaProduk}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                Bruto: {formatRupiah(item.subtotal)} → Bersih:{" "}
                                <strong className="text-foreground">
                                  {formatRupiah(item.subtotalBersih)}
                                </strong>
                              </div>
                              {itemExceeds && (
                                <p className="text-[11px] text-destructive">
                                  Melebihi subtotal item!
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <div className="relative w-20">
                                <Input
                                  type="number"
                                  min={0}
                                  max={100}
                                  step="0.01"
                                  placeholder="0"
                                  className="h-8 pr-6 text-right text-xs"
                                  value={entry.pct}
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) =>
                                    handleItemDiskonPctChange(
                                      item.produk_id,
                                      item.subtotal,
                                      e.target.value
                                    )
                                  }
                                />
                                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                                  %
                                </span>
                              </div>
                              <div className="relative w-28">
                                <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                                  Rp
                                </span>
                                <Input
                                  type="number"
                                  min={0}
                                  max={item.subtotal}
                                  placeholder="0"
                                  className="h-8 pl-7 text-right text-xs"
                                  value={entry.nom}
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) =>
                                    handleItemDiskonNomChange(
                                      item.produk_id,
                                      item.subtotal,
                                      e.target.value
                                    )
                                  }
                                />
                              </div>
                              {item.subtotal > 0 && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-8 px-2 text-[11px]"
                                  onClick={() =>
                                    handleItemDiskonPctChange(
                                      item.produk_id,
                                      item.subtotal,
                                      "100"
                                    )
                                  }
                                >
                                  100%
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {jenisDiskon === "sponsor" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="link_mou_draft">
                        Link MoU Sponsor (Google Drive) *
                      </Label>
                      <Input
                        id="link_mou_draft"
                        type="url"
                        value={linkMou}
                        onChange={(e) => setLinkMou(e.target.value)}
                        placeholder="https://drive.google.com/..."
                        required={useDiskon && jenisDiskon === "sponsor"}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="catatan_booking">
                {useDiskon
                  ? "Catatan / Keterangan Diskon (Wajib diisi) *"
                  : "Catatan (Opsional)"}
              </Label>
              <Textarea
                id="catatan_booking"
                rows={2}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder={
                  useDiskon
                    ? "Wajib jelaskan alasan/kesepakatan diskon ini"
                    : "Catatan pengambilan / acara"
                }
                required={useDiskon}
              />
            </div>

            <div className="space-y-1 rounded-md bg-muted px-4 py-3 text-sm">
              {useDiskon && (
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Subtotal Item:</span>
                  <span>
                    {formatRupiah(subtotalDraft)} &minus; Diskon{" "}
                    {formatRupiah(nominalDiskonDraft)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="font-medium">Total Biaya Akhir:</span>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold">
                    {formatRupiah(totalBiayaDraft)}
                  </span>
                  {useDiskon && totalBiayaDraft === 0 && (
                    <Badge className="bg-blue-600">Gratis / Rp 0</Badge>
                  )}
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={
                  submitting ||
                  hasStockIssueInDraft ||
                  durasiHari <= 0 ||
                  diskonMelebihiSubtotal
                }
              >
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan Pemesanan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Atur Diskon pada Pemesanan Existing */}
      <DiskonModal
        open={Boolean(diskonTarget)}
        onOpenChange={(open) => !open && setDiskonTarget(null)}
        pemesanan={diskonTarget}
        onSaved={fetchAll}
      />

      {/* Konfirmasi Kunci Stok Sponsor Rp 0 */}
      <ConfirmDialog
        open={Boolean(sponsorLockTarget)}
        onOpenChange={(open) => !open && setSponsorLockTarget(null)}
        title="Kunci Stok untuk Transaksi Sponsor?"
        description={`Transaksi ${sponsorLockTarget?.kode_pemesanan ?? ""} bernilai Rp 0 (Sponsor). Stok pada tanggal tersebut akan dikunci dan transaksi langsung siap untuk serah terima barang di menu Transaksi.`}
        confirmLabel="Ya, Kunci Stok"
        loading={lockingSponsor}
        onConfirm={handleConfirmSponsorLock}
      />

      {/* Dialog Tandai Gagal */}
      <Dialog open={failDialogOpen} onOpenChange={setFailDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tandai Pemesanan Gagal</DialogTitle>
            <DialogDescription>
              Pemesanan{" "}
              <strong className="font-mono">
                {failTarget?.kode_pemesanan}
              </strong>{" "}
              akan diubah statusnya menjadi Gagal karena stok kalah cepat DP.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="fail_reason">Alasan Gagal (Wajib)</Label>
            <Textarea
              id="fail_reason"
              rows={3}
              value={failReason}
              onChange={(e) => setFailReason(e.target.value)}
              placeholder="Contoh: Kalah cepat pembayaran DP dengan pemesanan lain, stok tidak mencukupi"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setFailDialogOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmFail}
              disabled={savingFail}
            >
              {savingFail && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Konfirmasi Tandai Gagal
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

export default function PemesananPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat halaman pemesanan...
        </div>
      }
    >
      <PemesananContent />
    </Suspense>
  );
}
