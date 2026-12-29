"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";
import {
  Check,
  Eye,
  FileDown,
  FileSignature,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
import type { MouDokumen } from "@/types/database";
import { formatRupiah, formatTanggal } from "@/lib/formatters";
import { logActivity } from "@/lib/audit-log";
import { downloadMouPdf, generateNomorMou } from "@/lib/mou-pdf";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { TableToolbar, type MonthOption } from "@/components/ui/table-toolbar";
import { TablePagination } from "@/components/ui/table-pagination";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

interface MouRowWithCabang extends MouDokumen {
  cabang?: {
    nama_cabang: string;
    alamat: string | null;
    no_telepon: string | null;
  } | null;
}

interface BookingAutofillOption {
  id: string;
  kode_pemesanan: string;
  cabang_id: string;
  nama_event: string | null;
  lokasi_event: string | null;
  posisi_pemesan: string | null;
  tanggal_mulai: string;
  tanggal_selesai: string;
  jenis_diskon: string | null;
  subtotal_sebelum_diskon: number;
  total_biaya: number;
  customer?: {
    nama: string;
    kontak: string | null;
    instansi: string | null;
    alamat: string | null;
  } | null;
  pemesanan_item?: Array<{
    jumlah_unit: number;
    produk?: { nama_produk: string } | null;
  }>;
}

const BENEFIT_PRESETS: Array<{ id: string; label: string; text: string }> = [
  {
    id: "logo_publikasi",
    label: "Logo di Pamflet / Banner / Backdrop",
    text: "Pemasangan logo resmi Kanal Tiga pada seluruh media publikasi acara (pamflet, poster, banner, backdrop, dan media cetak/digital lainnya).",
  },
  {
    id: "ig_tag",
    label: "Tag & Mention Instagram @kanaltiga",
    text: "Menandai (tag) dan menyebut (mention) akun Instagram resmi Kanal Tiga pada unggahan feed, reels, maupun story publikasi acara.",
  },
  {
    id: "adlibs_mc",
    label: "Ad-libs MC Selama Acara",
    text: "Penyebutan nama dan layanan Kanal Tiga oleh MC (ad-libs) secara berkala selama rangkaian acara berlangsung.",
  },
  {
    id: "xbanner",
    label: "Pemasangan X-Banner di Lokasi",
    text: "Menyediakan ruang penempatan X-Banner / standing banner Kanal Tiga di area strategis lokasi acara.",
  },
  {
    id: "dokumentasi",
    label: "Dokumentasi Pemakaian HT untuk Konten",
    text: "Memberikan izin serta dokumentasi foto/video pemakaian unit HT oleh panitia untuk kebutuhan portofolio dan konten media sosial Kanal Tiga.",
  },
  {
    id: "caption_sponsor",
    label: "Penyebutan di Caption Publikasi",
    text: "Mencantumkan nama Kanal Tiga sebagai Official Communication Partner / Sponsor pada caption publikasi resmi acara.",
  },
];

interface MouFormState {
  nomor_mou: string;
  pemesanan_id: string;
  cabang_id: string;
  tanggal_mou: string;
  kota_mou: string;
  pihak_pertama_nama: string;
  pihak_pertama_jabatan: string;
  pihak_pertama_alamat: string;
  pihak_kedua_nama: string;
  pihak_kedua_jabatan: string;
  pihak_kedua_instansi: string;
  pihak_kedua_kontak: string;
  pihak_kedua_alamat: string;
  nama_acara: string;
  lokasi_acara: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  daftar_unit_text: string;
  nilai_kontraprestasi: string;
  nominal_dibayar: string;
  benefit_sponsor: string;
  ketentuan_tambahan: string;
}

function todayYmd(): string {
  return format(new Date(), "yyyy-MM-dd");
}

function isoToYmd(iso: string | null | undefined): string {
  if (!iso) return todayYmd();
  const parsed = parseISO(iso);
  if (Number.isNaN(parsed.getTime())) return todayYmd();
  return format(parsed, "yyyy-MM-dd");
}

export default function MouPage() {
  const router = useRouter();
  const { userProfile, branches, selectedBranchId } = useBranch();
  const isOwner = userProfile?.role === USER_ROLES.OWNER;

  const [rows, setRows] = useState<MouRowWithCabang[]>([]);
  const [bookings, setBookings] = useState<BookingAutofillOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter & pagination
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<MouRowWithCabang | null>(null);
  const [saving, setSaving] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [form, setForm] = useState<MouFormState>({
    nomor_mou: "",
    pemesanan_id: "NONE",
    cabang_id: "NONE",
    tanggal_mou: todayYmd(),
    kota_mou: "Purwokerto",
    pihak_pertama_nama: "",
    pihak_pertama_jabatan: "Owner Kanal Tiga",
    pihak_pertama_alamat: "",
    pihak_kedua_nama: "",
    pihak_kedua_jabatan: "",
    pihak_kedua_instansi: "",
    pihak_kedua_kontak: "",
    pihak_kedua_alamat: "",
    nama_acara: "",
    lokasi_acara: "",
    tanggal_mulai: todayYmd(),
    tanggal_selesai: todayYmd(),
    daftar_unit_text: "",
    nilai_kontraprestasi: "0",
    nominal_dibayar: "0",
    benefit_sponsor: "",
    ketentuan_tambahan: "",
  });

  // Preview & Delete Modal
  const [previewRow, setPreviewRow] = useState<MouRowWithCabang | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MouRowWithCabang | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    if (!isOwner) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const supabase = createClient();

    let mouQuery = supabase
      .from("mou_dokumen")
      .select("*, cabang(nama_cabang, alamat, no_telepon)")
      .order("tanggal_mou", { ascending: false })
      .order("created_at", { ascending: false });

    if (selectedBranchId !== "all") {
      mouQuery = mouQuery.eq("cabang_id", selectedBranchId);
    }

    let bookingQuery = supabase
      .from("pemesanan")
      .select(
        "id, kode_pemesanan, cabang_id, nama_event, lokasi_event, posisi_pemesan, tanggal_mulai, tanggal_selesai, jenis_diskon, subtotal_sebelum_diskon, total_biaya, customer(nama, kontak, instansi, alamat), pemesanan_item(jumlah_unit, produk(nama_produk))"
      )
      .order("created_at", { ascending: false })
      .limit(100);

    if (selectedBranchId !== "all") {
      bookingQuery = bookingQuery.eq("cabang_id", selectedBranchId);
    }

    const [mouRes, bookingRes] = await Promise.all([mouQuery, bookingQuery]);

    if (mouRes.error) {
      toast.error("Gagal memuat riwayat MoU: " + mouRes.error.message);
      setRows([]);
    } else {
      setRows((mouRes.data ?? []) as unknown as MouRowWithCabang[]);
    }

    if (!bookingRes.error) {
      const list = (bookingRes.data ?? []) as unknown as BookingAutofillOption[];
      // Urutkan pesanan sponsor di paling atas
      list.sort((a, b) => {
        const aSponsor = a.jenis_diskon === "sponsor" ? 0 : 1;
        const bSponsor = b.jenis_diskon === "sponsor" ? 0 : 1;
        return aSponsor - bSponsor;
      });
      setBookings(list);
    }

    setLoading(false);
  }, [isOwner, selectedBranchId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Month filter options
  const monthOptions = useMemo<MonthOption[]>(() => {
    const map = new Map<string, string>();
    for (const r of rows) {
      if (!r.tanggal_mou) continue;
      const ym = r.tanggal_mou.slice(0, 7);
      if (!map.has(ym)) {
        const parsed = parseISO(`${ym}-01`);
        const label = Number.isNaN(parsed.getTime())
          ? ym
          : format(parsed, "MMMM yyyy", { locale: idLocale });
        map.set(ym, label);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([value, label]) => ({ value, label }));
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (monthFilter !== "ALL" && !r.tanggal_mou.startsWith(monthFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        r.nomor_mou.toLowerCase().includes(q) ||
        r.nama_acara.toLowerCase().includes(q) ||
        r.pihak_kedua_instansi.toLowerCase().includes(q) ||
        r.pihak_kedua_nama.toLowerCase().includes(q)
      );
    });
  }, [rows, search, monthFilter]);

  const paginatedRows = useMemo(() => {
    if (pageSize <= 0) return filteredRows;
    const start = (currentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, monthFilter]);

  const stats = useMemo(() => {
    const total = rows.length;
    const fullSponsor = rows.filter(
      (r) => Number(r.nominal_dibayar || 0) === 0
    ).length;
    const parsial = total - fullSponsor;
    return { total, fullSponsor, parsial };
  }, [rows]);

  const bookingSelectItems = useMemo(() => {
    const base = [
      { value: "NONE", label: "— Isi Manual (Tanpa Auto-Fill) —" },
    ];
    for (const b of bookings) {
      const acara = b.nama_event || b.customer?.nama || b.kode_pemesanan;
      const tag = b.jenis_diskon === "sponsor" ? "[Sponsor] " : "";
      base.push({
        value: b.id,
        label: `${tag}${acara} (${b.kode_pemesanan})`,
      });
    }
    return base;
  }, [bookings]);

  const cabangSelectItems = useMemo(() => {
    return [
      { value: "NONE", label: "— Tidak Ditautkan —" },
      ...branches.map((c) => ({ value: c.id, label: c.nama_cabang })),
    ];
  }, [branches]);

  function getNextNomorMou(dateStr?: string): string {
    const refDate = dateStr ? parseISO(dateStr) : new Date();
    const safeDate = Number.isNaN(refDate.getTime()) ? new Date() : refDate;
    const yearStr = String(safeDate.getFullYear());
    let maxSeq = 0;
    for (const r of rows) {
      if (!r.tanggal_mou?.startsWith(yearStr) && !r.nomor_mou.endsWith(`/${yearStr}`)) {
        continue;
      }
      const match = r.nomor_mou.match(/^(\d+)\//);
      if (match) {
        const num = Number(match[1]);
        if (!Number.isNaN(num) && num > maxSeq) maxSeq = num;
      }
    }
    return generateNomorMou(maxSeq + 1, safeDate);
  }

  function openCreateModal() {
    const defaultCabang =
      selectedBranchId !== "all"
        ? branches.find((c) => c.id === selectedBranchId) ?? branches[0]
        : branches[0];

    setEditingRow(null);
    setForm({
      nomor_mou: getNextNomorMou(),
      pemesanan_id: "NONE",
      cabang_id: defaultCabang?.id ?? "NONE",
      tanggal_mou: todayYmd(),
      kota_mou: "Purwokerto",
      pihak_pertama_nama: userProfile?.nama_lengkap || "Owner Kanal Tiga",
      pihak_pertama_jabatan: "Owner Kanal Tiga",
      pihak_pertama_alamat: defaultCabang?.alamat || "",
      pihak_kedua_nama: "",
      pihak_kedua_jabatan: "",
      pihak_kedua_instansi: "",
      pihak_kedua_kontak: "",
      pihak_kedua_alamat: "",
      nama_acara: "",
      lokasi_acara: "",
      tanggal_mulai: todayYmd(),
      tanggal_selesai: todayYmd(),
      daftar_unit_text: "",
      nilai_kontraprestasi: "0",
      nominal_dibayar: "0",
      benefit_sponsor: [
        BENEFIT_PRESETS[0].text,
        BENEFIT_PRESETS[1].text,
        BENEFIT_PRESETS[2].text,
      ].join("\n"),
      ketentuan_tambahan: "",
    });
    setFormOpen(true);
  }

  function openEditModal(row: MouRowWithCabang) {
    setEditingRow(row);
    setForm({
      nomor_mou: row.nomor_mou,
      pemesanan_id: row.pemesanan_id ?? "NONE",
      cabang_id: row.cabang_id ?? "NONE",
      tanggal_mou: row.tanggal_mou,
      kota_mou: row.kota_mou || "Purwokerto",
      pihak_pertama_nama: row.pihak_pertama_nama,
      pihak_pertama_jabatan: row.pihak_pertama_jabatan,
      pihak_pertama_alamat: row.pihak_pertama_alamat ?? "",
      pihak_kedua_nama: row.pihak_kedua_nama,
      pihak_kedua_jabatan: row.pihak_kedua_jabatan,
      pihak_kedua_instansi: row.pihak_kedua_instansi,
      pihak_kedua_kontak: row.pihak_kedua_kontak ?? "",
      pihak_kedua_alamat: row.pihak_kedua_alamat ?? "",
      nama_acara: row.nama_acara,
      lokasi_acara: row.lokasi_acara ?? "",
      tanggal_mulai: row.tanggal_mulai,
      tanggal_selesai: row.tanggal_selesai,
      daftar_unit_text: row.daftar_unit_text,
      nilai_kontraprestasi: String(Number(row.nilai_kontraprestasi || 0)),
      nominal_dibayar: String(Number(row.nominal_dibayar || 0)),
      benefit_sponsor: row.benefit_sponsor,
      ketentuan_tambahan: row.ketentuan_tambahan ?? "",
    });
    setFormOpen(true);
  }

  function handleAutofillBooking(bookingId: string) {
    setForm((prev) => ({ ...prev, pemesanan_id: bookingId }));
    if (bookingId === "NONE") return;

    const found = bookings.find((b) => b.id === bookingId);
    if (!found) return;

    const unitSummary = (found.pemesanan_item ?? [])
      .map(
        (pi) => `${pi.jumlah_unit} unit ${pi.produk?.nama_produk ?? "Peralatan"}`
      )
      .join(", ");

    const cabangObj = branches.find((c) => c.id === found.cabang_id);

    setForm((prev) => ({
      ...prev,
      pemesanan_id: found.id,
      cabang_id: found.cabang_id || prev.cabang_id,
      pihak_pertama_alamat: cabangObj?.alamat || prev.pihak_pertama_alamat,
      nama_acara: found.nama_event || found.customer?.nama || prev.nama_acara,
      lokasi_acara: found.lokasi_event || prev.lokasi_acara,
      tanggal_mulai: isoToYmd(found.tanggal_mulai),
      tanggal_selesai: isoToYmd(found.tanggal_selesai),
      pihak_kedua_nama: found.customer?.nama || prev.pihak_kedua_nama,
      pihak_kedua_jabatan:
        found.posisi_pemesan || prev.pihak_kedua_jabatan || "Perwakilan Panitia",
      pihak_kedua_instansi:
        found.customer?.instansi || prev.pihak_kedua_instansi,
      pihak_kedua_kontak: found.customer?.kontak || prev.pihak_kedua_kontak,
      pihak_kedua_alamat: found.customer?.alamat || prev.pihak_kedua_alamat,
      daftar_unit_text: unitSummary || prev.daftar_unit_text,
      nilai_kontraprestasi: String(
        Number(found.subtotal_sebelum_diskon || found.total_biaya || 0)
      ),
      nominal_dibayar: String(Number(found.total_biaya || 0)),
    }));
    toast.success(`Data dari ${found.kode_pemesanan} berhasil diisikan.`);
  }

  function toggleBenefitPreset(presetText: string) {
    setForm((prev) => {
      const lines = prev.benefit_sponsor
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const exists = lines.includes(presetText);
      const nextLines = exists
        ? lines.filter((l) => l !== presetText)
        : [...lines, presetText];
      return { ...prev, benefit_sponsor: nextLines.join("\n") };
    });
  }

  async function handleSave(andDownloadPdf = false) {
    if (!form.nomor_mou.trim()) {
      toast.error("Nomor MoU wajib diisi.");
      return;
    }
    if (!form.tanggal_mou || !form.tanggal_mulai || !form.tanggal_selesai) {
      toast.error("Tanggal MoU, Tanggal Mulai, dan Tanggal Selesai wajib diisi.");
      return;
    }
    if (form.tanggal_selesai < form.tanggal_mulai) {
      toast.error("Tanggal selesai sewa tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    if (!form.pihak_pertama_nama.trim()) {
      toast.error("Nama Pihak Pertama (Kanal Tiga) wajib diisi.");
      return;
    }
    if (
      !form.pihak_kedua_nama.trim() ||
      !form.pihak_kedua_jabatan.trim() ||
      !form.pihak_kedua_instansi.trim()
    ) {
      toast.error("Nama, Jabatan, dan Instansi Pihak Kedua wajib diisi.");
      return;
    }
    if (!form.nama_acara.trim() || !form.daftar_unit_text.trim()) {
      toast.error("Nama Acara dan Rincian Peralatan wajib diisi.");
      return;
    }
    if (!form.benefit_sponsor.trim()) {
      toast.error("Kewajiban / Benefit Sponsor wajib diisi minimal 1 poin.");
      return;
    }

    setSaving(true);
    const supabase = createClient();

    const payload = {
      nomor_mou: form.nomor_mou.trim(),
      pemesanan_id: form.pemesanan_id === "NONE" ? null : form.pemesanan_id,
      cabang_id: form.cabang_id === "NONE" ? null : form.cabang_id,
      tanggal_mou: form.tanggal_mou,
      kota_mou: form.kota_mou.trim() || "Purwokerto",
      pihak_pertama_nama: form.pihak_pertama_nama.trim(),
      pihak_pertama_jabatan:
        form.pihak_pertama_jabatan.trim() || "Owner Kanal Tiga",
      pihak_pertama_alamat: form.pihak_pertama_alamat.trim() || null,
      pihak_kedua_nama: form.pihak_kedua_nama.trim(),
      pihak_kedua_jabatan: form.pihak_kedua_jabatan.trim(),
      pihak_kedua_instansi: form.pihak_kedua_instansi.trim(),
      pihak_kedua_kontak: form.pihak_kedua_kontak.trim() || null,
      pihak_kedua_alamat: form.pihak_kedua_alamat.trim() || null,
      nama_acara: form.nama_acara.trim(),
      lokasi_acara: form.lokasi_acara.trim() || null,
      tanggal_mulai: form.tanggal_mulai,
      tanggal_selesai: form.tanggal_selesai,
      daftar_unit_text: form.daftar_unit_text.trim(),
      nilai_kontraprestasi: Math.max(0, Number(form.nilai_kontraprestasi || 0)),
      nominal_dibayar: Math.max(0, Number(form.nominal_dibayar || 0)),
      benefit_sponsor: form.benefit_sponsor.trim(),
      ketentuan_tambahan: form.ketentuan_tambahan.trim() || null,
    };

    try {
      if (editingRow) {
        const { error } = await supabase
          .from("mou_dokumen")
          .update(payload)
          .eq("id", editingRow.id);

        if (error) {
          if (error.code === "23505") {
            throw new Error(
              "Nomor MoU sudah digunakan. Klik tombol refresh di samping Nomor MoU untuk membuat nomor baru."
            );
          }
          throw new Error(error.message);
        }

        await logActivity(supabase, {
          userProfile,
          cabangId: payload.cabang_id,
          module: "mou",
          action: "edit",
          entityId: editingRow.id,
          entityLabel: payload.nomor_mou,
          summary: `Mengubah MoU Sponsor "${payload.nama_acara}" (${payload.pihak_kedua_instansi})`,
          beforeData: {
            nomor_mou: editingRow.nomor_mou,
            nama_acara: editingRow.nama_acara,
          },
          afterData: {
            nomor_mou: payload.nomor_mou,
            nama_acara: payload.nama_acara,
          },
        });

        toast.success("Dokumen MoU berhasil diperbarui.");
      } else {
        const { data: inserted, error } = await supabase
          .from("mou_dokumen")
          .insert({
            ...payload,
            created_by: userProfile?.id ?? null,
          })
          .select("id")
          .single();

        if (error) {
          if (error.code === "23505") {
            throw new Error(
              "Nomor MoU sudah digunakan. Klik tombol refresh di samping Nomor MoU untuk membuat nomor baru."
            );
          }
          throw new Error(error.message);
        }

        await logActivity(supabase, {
          userProfile,
          cabangId: payload.cabang_id,
          module: "mou",
          action: "create",
          entityId: inserted?.id ?? null,
          entityLabel: payload.nomor_mou,
          summary: `Membuat MoU Sponsor "${payload.nama_acara}" (${payload.pihak_kedua_instansi})`,
          afterData: {
            nomor_mou: payload.nomor_mou,
            nama_acara: payload.nama_acara,
            nilai_kontraprestasi: payload.nilai_kontraprestasi,
            nominal_dibayar: payload.nominal_dibayar,
          },
        });

        toast.success("Dokumen MoU berhasil disimpan ke riwayat.");
      }

      if (andDownloadPdf) {
        const cabangObj = branches.find((c) => c.id === payload.cabang_id);
        await downloadMouPdf({
          ...payload,
          cabang_nama: cabangObj?.nama_cabang ?? null,
          cabang_telepon: cabangObj?.no_telepon ?? null,
        });
        toast.success("PDF MoU A4 berhasil diunduh.");
      }

      setFormOpen(false);
      await fetchData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan dokumen MoU."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDownloadRowPdf(row: MouRowWithCabang) {
    setExportingId(row.id);
    try {
      await downloadMouPdf({
        ...row,
        cabang_nama: row.cabang?.nama_cabang ?? null,
        cabang_telepon: row.cabang?.no_telepon ?? null,
      });
      toast.success(`PDF MoU ${row.nomor_mou} berhasil diunduh.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengekspor PDF MoU."
      );
    } finally {
      setExportingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const supabase = createClient();

    const { error } = await supabase
      .from("mou_dokumen")
      .delete()
      .eq("id", deleteTarget.id);

    if (error) {
      toast.error("Gagal menghapus MoU: " + error.message);
    } else {
      await logActivity(supabase, {
        userProfile,
        cabangId: deleteTarget.cabang_id,
        module: "mou",
        action: "delete",
        entityId: deleteTarget.id,
        entityLabel: deleteTarget.nomor_mou,
        summary: `Menghapus MoU Sponsor "${deleteTarget.nama_acara}" (${deleteTarget.pihak_kedua_instansi})`,
        beforeData: {
          nomor_mou: deleteTarget.nomor_mou,
          nama_acara: deleteTarget.nama_acara,
          pihak_kedua_instansi: deleteTarget.pihak_kedua_instansi,
        },
      });
      toast.success("Dokumen MoU berhasil dihapus.");
      setDeleteTarget(null);
      await fetchData();
    }
    setDeleting(false);
  }

  // Guard strictly Owner-only
  if (userProfile && !isOwner) {
    return (
      <Card className="mx-auto max-w-lg mt-10">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-destructive">
            <ShieldAlert className="h-5 w-5" />
            Akses Khusus Owner
          </CardTitle>
          <CardDescription>
            Halaman Template MoU Sponsor hanya dapat diakses oleh akun Owner
            Kanal Tiga.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            size="sm"
            variant="outline"
            onClick={() => router.push("/kalender")}
          >
            Kembali ke Jadwal &amp; Kalender
          </Button>
        </CardContent>
      </Card>
    );
  }

  const nilaiNormalPreview = Math.max(0, Number(form.nilai_kontraprestasi || 0));
  const nominalBayarPreview = Math.max(0, Number(form.nominal_dibayar || 0));
  const subsidiPreview = Math.max(0, nilaiNormalPreview - nominalBayarPreview);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <FileSignature className="h-6 w-6 text-primary" />
            Template MoU Sponsor
          </h1>
          <p className="text-sm text-muted-foreground">
            Buat, simpan riwayat, dan unduh surat perjanjian kerja sama (MoU)
            A4 resmi untuk sponsor &amp; media partner.
          </p>
        </div>
        <Button onClick={openCreateModal} className="w-full sm:w-auto">
          <Plus className="mr-1.5 h-4 w-4" />
          Buat MoU Baru
        </Button>
      </div>

      {/* KPI Ringkas */}
      <div className="grid grid-cols-3 gap-2.5">
        <Card size="sm" className="kt-wash-lavender">
          <CardContent>
            <p className="text-[11px] font-medium text-muted-foreground">
              Total MoU Tersimpan
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums">
              {stats.total}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="kt-wash-mint">
          <CardContent>
            <p className="text-[11px] font-medium text-emerald-700">
              Full Sponsor (Rp 0)
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-800">
              {stats.fullSponsor}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="kt-wash-amber">
          <CardContent>
            <p className="text-[11px] font-medium text-amber-800">
              Sponsor Parsial
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-900">
              {stats.parsial}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Daftar Riwayat MoU */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Riwayat Dokumen MoU</CardTitle>
          <CardDescription className="text-xs">
            Seluruh MoU yang pernah dibuat tersimpan rapi dan dapat diedit atau
            diunduh ulang kapan saja.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TableToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari nomor MoU, nama acara, instansi, atau perwakilan..."
            monthValue={monthFilter}
            onMonthChange={setMonthFilter}
            monthOptions={monthOptions}
            totalFiltered={filteredRows.length}
            totalAll={rows.length}
            onReset={() => {
              setSearch("");
              setMonthFilter("ALL");
            }}
          />

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : paginatedRows.length === 0 ? (
            <div className="rounded-lg border border-dashed py-12 text-center space-y-2">
              <p className="text-sm text-muted-foreground">
                {rows.length === 0
                  ? "Belum ada dokumen MoU tersimpan."
                  : "Tidak ada MoU yang cocok dengan filter pencarian."}
              </p>
              {rows.length === 0 && (
                <Button size="sm" variant="outline" onClick={openCreateModal}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Buat MoU Pertama
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nomor &amp; Tanggal MoU</TableHead>
                      <TableHead>Acara &amp; Instansi</TableHead>
                      <TableHead>Periode Sewa</TableHead>
                      <TableHead className="text-right">Skema Nilai</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedRows.map((row) => {
                      const isFull = Number(row.nominal_dibayar || 0) === 0;
                      return (
                        <TableRow key={row.id}>
                          <TableCell>
                            <div className="font-mono text-xs font-semibold">
                              {row.nomor_mou}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {formatTanggal(row.tanggal_mou, "dd MMM yyyy")} ·{" "}
                              {row.kota_mou}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="font-medium text-sm">
                              {row.nama_acara}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {row.pihak_kedua_instansi} · PIC:{" "}
                              {row.pihak_kedua_nama}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            <div>
                              {formatTanggal(row.tanggal_mulai, "dd MMM yyyy")}{" "}
                              –{" "}
                              {formatTanggal(
                                row.tanggal_selesai,
                                "dd MMM yyyy"
                              )}
                            </div>
                            <div className="truncate max-w-[220px] text-[11px]">
                              {row.daftar_unit_text}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] mb-1",
                                isFull
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-amber-200 bg-amber-50 text-amber-800"
                              )}
                            >
                              {isFull ? "Full Sponsor" : "Sponsor Parsial"}
                            </Badge>
                            <div className="text-xs font-medium tabular-nums">
                              {isFull
                                ? `Subsidi ${formatRupiah(Number(row.nilai_kontraprestasi))}`
                                : `Bayar ${formatRupiah(Number(row.nominal_dibayar))}`}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                disabled={exportingId === row.id}
                                onClick={() => void handleDownloadRowPdf(row)}
                              >
                                {exportingId === row.id ? (
                                  <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <FileDown className="mr-1 h-3.5 w-3.5" />
                                )}
                                PDF
                              </Button>
                              <Button
                                size="icon-xs"
                                variant="ghost"
                                title="Pratinjau MoU"
                                onClick={() => setPreviewRow(row)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon-xs"
                                variant="ghost"
                                title="Edit MoU"
                                onClick={() => openEditModal(row)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon-xs"
                                variant="ghost"
                                className="text-destructive hover:text-destructive"
                                title="Hapus MoU"
                                onClick={() => setDeleteTarget(row)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {paginatedRows.map((row) => {
                  const isFull = Number(row.nominal_dibayar || 0) === 0;
                  return (
                    <div
                      key={row.id}
                      className="rounded-xl border border-border/80 bg-card p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-semibold text-muted-foreground">
                            {row.nomor_mou}
                          </div>
                          <div className="text-sm font-semibold leading-snug">
                            {row.nama_acara}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {row.pihak_kedua_instansi} · {row.pihak_kedua_nama}
                          </div>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            "shrink-0 text-[10px]",
                            isFull
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                          )}
                        >
                          {isFull ? "Full Sponsor" : "Parsial"}
                        </Badge>
                      </div>

                      <div className="text-xs text-muted-foreground space-y-0.5">
                        <div>
                          Periode:{" "}
                          {formatTanggal(row.tanggal_mulai, "dd MMM yyyy")} –{" "}
                          {formatTanggal(row.tanggal_selesai, "dd MMM yyyy")}
                        </div>
                        <div className="line-clamp-2">
                          Unit: {row.daftar_unit_text}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-xs"
                          disabled={exportingId === row.id}
                          onClick={() => void handleDownloadRowPdf(row)}
                        >
                          {exportingId === row.id ? (
                            <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <FileDown className="mr-1 h-3.5 w-3.5" />
                          )}
                          Download PDF
                        </Button>
                        <div className="flex items-center gap-1">
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            onClick={() => setPreviewRow(row)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            onClick={() => openEditModal(row)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => setDeleteTarget(row)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <TablePagination
                currentPage={currentPage}
                totalItems={filteredRows.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* FORM MODAL BUAT / EDIT MOU (1 Halaman Lega + Section Card + Sticky Footer) */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="flex w-[calc(100vw-1rem)] sm:max-w-3xl max-h-[92dvh] flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-border/80 bg-card px-5 py-4 pr-11">
            <DialogTitle className="text-base sm:text-lg">
              {editingRow ? "Edit Dokumen MoU" : "Buat MoU Sponsor Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Isi bagian yang dinamis saja — pasal-pasal standar hukum Kanal
              Tiga akan otomatis disusun dalam format PDF A4 Times New Roman.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-4 overflow-y-auto bg-muted/20 px-4 py-4 sm:px-5">
            {/* Tautan Pemesanan (Bersih & Profesional) */}
            <section className="rounded-xl border border-border/80 bg-card p-4 space-y-2.5">
              <Label className="text-xs font-semibold text-foreground">
                Tautkan ke Data Pemesanan (Opsional)
              </Label>
              <Select
                value={form.pemesanan_id}
                items={bookingSelectItems}
                onValueChange={(v) => handleAutofillBooking(v ?? "NONE")}
              >
                <SelectTrigger className="h-9 bg-background text-xs">
                  <SelectValue placeholder="Pilih pemesanan untuk mengambil data otomatis..." />
                </SelectTrigger>
                <SelectContent>
                  {bookingSelectItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Pilih pemesanan sponsor yang sudah dibuat agar data acara, PIC,
                periode, unit, dan nilai sponsor langsung terisi.
              </p>
            </section>

            {/* Bagian 1: Info Surat */}
            <section className="rounded-xl border border-border/80 bg-card p-4 space-y-3.5">
              <div className="flex items-center gap-2 border-b border-border/60 pb-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                  1
                </span>
                <h3 className="text-xs font-semibold text-foreground">
                  Informasi Surat MoU
                </h3>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="nomor_mou" className="text-xs">
                    Nomor MoU *
                  </Label>
                  <div className="flex gap-1.5">
                    <Input
                      id="nomor_mou"
                      value={form.nomor_mou}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, nomor_mou: e.target.value }))
                      }
                      placeholder="001/MoU-KT/XII/2026"
                      className="h-9 font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-9 w-9 shrink-0"
                      title="Generate ulang nomor MoU"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          nomor_mou: getNextNomorMou(p.tanggal_mou),
                        }))
                      }
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Cabang Terkait</Label>
                  <Select
                    value={form.cabang_id}
                    items={cabangSelectItems}
                    onValueChange={(v) => {
                      const nextId = v ?? "NONE";
                      const cabangObj = branches.find((c) => c.id === nextId);
                      setForm((p) => ({
                        ...p,
                        cabang_id: nextId,
                        pihak_pertama_alamat:
                          cabangObj?.alamat || p.pihak_pertama_alamat,
                      }));
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {cabangSelectItems.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tanggal_mou" className="text-xs">
                    Tanggal Penandatanganan *
                  </Label>
                  <Input
                    id="tanggal_mou"
                    type="date"
                    value={form.tanggal_mou}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, tanggal_mou: e.target.value }))
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kota_mou" className="text-xs">
                    Kota Penandatanganan *
                  </Label>
                  <Input
                    id="kota_mou"
                    value={form.kota_mou}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, kota_mou: e.target.value }))
                    }
                    placeholder="Purwokerto"
                    className="h-9 text-xs"
                  />
                </div>
              </div>
            </section>

            {/* Bagian 2: Pihak Pertama */}
            <section className="rounded-xl border border-border/80 bg-card p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                    2
                  </span>
                  <h3 className="text-xs font-semibold text-foreground">
                    Pihak Pertama (Kanal Tiga)
                  </h3>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  Otomatis dari profil Owner
                </span>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="p1_nama" className="text-xs">
                    Nama Perwakilan *
                  </Label>
                  <Input
                    id="p1_nama"
                    value={form.pihak_pertama_nama}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        pihak_pertama_nama: e.target.value,
                      }))
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p1_jabatan" className="text-xs">
                    Jabatan *
                  </Label>
                  <Input
                    id="p1_jabatan"
                    value={form.pihak_pertama_jabatan}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        pihak_pertama_jabatan: e.target.value,
                      }))
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="p1_alamat" className="text-xs">
                    Alamat Operasional Kanal Tiga
                  </Label>
                  <Input
                    id="p1_alamat"
                    value={form.pihak_pertama_alamat}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        pihak_pertama_alamat: e.target.value,
                      }))
                    }
                    placeholder="Alamat cabang / operasional"
                    className="h-9 text-xs"
                  />
                </div>
              </div>
            </section>

            {/* Bagian 3: Pihak Kedua */}
            <section className="rounded-xl border border-border/80 bg-card p-4 space-y-3.5">
              <div className="flex items-center gap-2 border-b border-border/60 pb-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                  3
                </span>
                <h3 className="text-xs font-semibold text-foreground">
                  Pihak Kedua (Panitia / Instansi)
                </h3>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="p2_nama" className="text-xs">
                    Nama Perwakilan *
                  </Label>
                  <Input
                    id="p2_nama"
                    value={form.pihak_kedua_nama}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        pihak_kedua_nama: e.target.value,
                      }))
                    }
                    placeholder="Contoh: Budi Santoso"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p2_jabatan" className="text-xs">
                    Jabatan di Kepanitiaan *
                  </Label>
                  <Input
                    id="p2_jabatan"
                    value={form.pihak_kedua_jabatan}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        pihak_kedua_jabatan: e.target.value,
                      }))
                    }
                    placeholder="Contoh: Ketua Pelaksana / Koor Perlengkapan"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p2_instansi" className="text-xs">
                    Organisasi / Himpunan / Instansi *
                  </Label>
                  <Input
                    id="p2_instansi"
                    value={form.pihak_kedua_instansi}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        pihak_kedua_instansi: e.target.value,
                      }))
                    }
                    placeholder="Contoh: BEM Fakultas Teknik Unsoed"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p2_kontak" className="text-xs">
                    No. Telepon / WhatsApp
                  </Label>
                  <Input
                    id="p2_kontak"
                    value={form.pihak_kedua_kontak}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        pihak_kedua_kontak: e.target.value,
                      }))
                    }
                    placeholder="08xxxxxxxxxx"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="p2_alamat" className="text-xs">
                    Alamat / Sekretariat (Opsional)
                  </Label>
                  <Input
                    id="p2_alamat"
                    value={form.pihak_kedua_alamat}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        pihak_kedua_alamat: e.target.value,
                      }))
                    }
                    placeholder="Alamat sekretariat organisasi"
                    className="h-9 text-xs"
                  />
                </div>
              </div>
            </section>

            {/* Bagian 4: Detail Acara & Kontraprestasi */}
            <section className="rounded-xl border border-border/80 bg-card p-4 space-y-3.5">
              <div className="flex items-center gap-2 border-b border-border/60 pb-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                  4
                </span>
                <h3 className="text-xs font-semibold text-foreground">
                  Detail Acara, Peralatan, &amp; Kontraprestasi
                </h3>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="nama_acara" className="text-xs">
                    Nama Acara / Kegiatan *
                  </Label>
                  <Input
                    id="nama_acara"
                    value={form.nama_acara}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, nama_acara: e.target.value }))
                    }
                    placeholder="Contoh: Soedirman Technophoria 2026"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lokasi_acara" className="text-xs">
                    Lokasi Acara
                  </Label>
                  <Input
                    id="lokasi_acara"
                    value={form.lokasi_acara}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, lokasi_acara: e.target.value }))
                    }
                    placeholder="Contoh: Auditorium Graha Widyatama Unsoed"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tgl_mulai" className="text-xs">
                    Tanggal Mulai Sewa *
                  </Label>
                  <Input
                    id="tgl_mulai"
                    type="date"
                    value={form.tanggal_mulai}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, tanggal_mulai: e.target.value }))
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tgl_selesai" className="text-xs">
                    Tanggal Selesai Sewa *
                  </Label>
                  <Input
                    id="tgl_selesai"
                    type="date"
                    value={form.tanggal_selesai}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        tanggal_selesai: e.target.value,
                      }))
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="daftar_unit" className="text-xs">
                    Rincian Peralatan yang Dipinjamkan *
                  </Label>
                  <Input
                    id="daftar_unit"
                    value={form.daftar_unit_text}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        daftar_unit_text: e.target.value,
                      }))
                    }
                    placeholder="Contoh: 25 unit HT Baofeng BF-888s, 25 unit Earphone HT"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="nilai_kontraprestasi" className="text-xs">
                    Nilai Sewa Normal (Rp)
                  </Label>
                  <Input
                    id="nilai_kontraprestasi"
                    type="number"
                    min={0}
                    value={form.nilai_kontraprestasi}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        nilai_kontraprestasi: e.target.value,
                      }))
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="nominal_dibayar" className="text-xs">
                    Nominal Dibayar Panitia (0 = Full Sponsor)
                  </Label>
                  <Input
                    id="nominal_dibayar"
                    type="number"
                    min={0}
                    value={form.nominal_dibayar}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        nominal_dibayar: e.target.value,
                      }))
                    }
                    className="h-9 text-xs"
                  />
                </div>
              </div>
              {nilaiNormalPreview > 0 && (
                <div className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                  Ringkasan skema di Pasal 1:{" "}
                  <strong className="text-foreground">
                    {nominalBayarPreview === 0
                      ? `Full Sponsor (Subsidi 100% senilai ${formatRupiah(nilaiNormalPreview)})`
                      : `Subsidi Sponsor ${formatRupiah(subsidiPreview)} · Panitia bayar ${formatRupiah(nominalBayarPreview)}`}
                  </strong>
                </div>
              )}
            </section>

            {/* Bagian 5: Benefit Sponsor */}
            <section className="rounded-xl border border-border/80 bg-card p-4 space-y-3">
              <div className="flex items-center gap-2 border-b border-border/60 pb-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                  5
                </span>
                <h3 className="text-xs font-semibold text-foreground">
                  Kewajiban / Benefit Sponsor (Feedback Panitia) *
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BENEFIT_PRESETS.map((preset) => {
                  const active = form.benefit_sponsor.includes(preset.text);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => toggleBenefitPreset(preset.text)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                        active
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {active && <Check className="h-3 w-3" />}
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <Textarea
                rows={5}
                value={form.benefit_sponsor}
                onChange={(e) =>
                  setForm((p) => ({ ...p, benefit_sponsor: e.target.value }))
                }
                placeholder="Tulis 1 poin benefit per baris..."
                className="text-xs leading-relaxed"
              />
              <p className="text-[11px] text-muted-foreground">
                Klik template di atas untuk menambah/menghapus cepat, atau tulis
                langsung 1 poin per baris (otomatis diberi huruf a, b, c di
                Pasal 3).
              </p>
            </section>

            {/* Bagian 6: Ketentuan Tambahan */}
            <section className="rounded-xl border border-border/80 bg-card p-4 space-y-3">
              <div className="flex items-center gap-2 border-b border-border/60 pb-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                  6
                </span>
                <h3 className="text-xs font-semibold text-foreground">
                  Ketentuan Tambahan (Opsional)
                </h3>
              </div>
              <Textarea
                rows={3}
                value={form.ketentuan_tambahan}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    ketentuan_tambahan: e.target.value,
                  }))
                }
                placeholder="Opsional — tulis 1 poin per baris jika ada kesepakatan khusus tambahan (akan masuk ke Pasal 5)."
                className="text-xs leading-relaxed"
              />
            </section>
          </div>

          <DialogFooter className="shrink-0 flex-col-reverse gap-2 border-t border-border/80 bg-card px-5 py-3.5 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setFormOpen(false)}
              disabled={saving}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleSave(false)}
              disabled={saving}
            >
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Simpan Saja
            </Button>
            <Button
              type="button"
              onClick={() => void handleSave(true)}
              disabled={saving}
            >
              {saving ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="mr-1.5 h-4 w-4" />
              )}
              Simpan &amp; Download PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL PRATINJAU RINGKAS MOU */}
      <Dialog
        open={Boolean(previewRow)}
        onOpenChange={(open) => !open && setPreviewRow(null)}
      >
        <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <FileSignature className="h-4 w-4 text-primary" />
              Pratinjau MoU — {previewRow?.nomor_mou}
            </DialogTitle>
            <DialogDescription>
              Ringkasan isi dokumen sebelum mengunduh PDF A4 siap tanda tangan.
            </DialogDescription>
          </DialogHeader>

          {previewRow && (
            <div className="space-y-4 text-xs leading-relaxed">
              <div className="rounded-lg border bg-muted/30 p-3.5 space-y-1.5">
                <div className="font-bold text-sm text-foreground">
                  {previewRow.nama_acara}
                </div>
                <div className="text-muted-foreground">
                  Tanggal MoU:{" "}
                  <strong className="text-foreground">
                    {previewRow.kota_mou},{" "}
                    {formatTanggal(previewRow.tanggal_mou, "dd MMMM yyyy")}
                  </strong>
                </div>
                <div className="text-muted-foreground">
                  Periode Sewa:{" "}
                  <strong className="text-foreground">
                    {formatTanggal(previewRow.tanggal_mulai, "dd MMMM yyyy")}{" "}
                    s.d.{" "}
                    {formatTanggal(previewRow.tanggal_selesai, "dd MMMM yyyy")}
                  </strong>
                </div>
                {previewRow.lokasi_acara && (
                  <div className="text-muted-foreground">
                    Lokasi: {previewRow.lokasi_acara}
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border p-3 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Pihak Pertama (Kanal Tiga)
                  </div>
                  <div className="font-semibold">
                    {previewRow.pihak_pertama_nama}
                  </div>
                  <div className="text-muted-foreground">
                    {previewRow.pihak_pertama_jabatan}
                  </div>
                  {previewRow.pihak_pertama_alamat && (
                    <div className="text-muted-foreground">
                      {previewRow.pihak_pertama_alamat}
                    </div>
                  )}
                </div>
                <div className="rounded-lg border p-3 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Pihak Kedua (Panitia)
                  </div>
                  <div className="font-semibold">
                    {previewRow.pihak_kedua_nama}
                  </div>
                  <div className="text-muted-foreground">
                    {previewRow.pihak_kedua_jabatan} —{" "}
                    {previewRow.pihak_kedua_instansi}
                  </div>
                  {previewRow.pihak_kedua_kontak && (
                    <div className="text-muted-foreground">
                      Telp/WA: {previewRow.pihak_kedua_kontak}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-foreground">
                  Rincian Peralatan &amp; Nilai
                </div>
                <p className="text-muted-foreground">
                  {previewRow.daftar_unit_text}
                </p>
                <p className="text-muted-foreground">
                  Nilai Sewa Normal:{" "}
                  <strong className="text-foreground">
                    {formatRupiah(Number(previewRow.nilai_kontraprestasi))}
                  </strong>{" "}
                  · Dibayar Panitia:{" "}
                  <strong className="text-foreground">
                    {formatRupiah(Number(previewRow.nominal_dibayar))}
                  </strong>
                </p>
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-foreground">
                  Kewajiban / Benefit Sponsor (Pasal 3)
                </div>
                <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                  {previewRow.benefit_sponsor
                    .split(/\r?\n/)
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                </ul>
              </div>

              {previewRow.ketentuan_tambahan && (
                <div className="space-y-1">
                  <div className="font-semibold text-foreground">
                    Ketentuan Tambahan (Pasal 5)
                  </div>
                  <p className="whitespace-pre-line text-muted-foreground">
                    {previewRow.ketentuan_tambahan}
                  </p>
                </div>
              )}

              <DialogFooter className="pt-2">
                <Button
                  variant="outline"
                  onClick={() => setPreviewRow(null)}
                >
                  Tutup
                </Button>
                <Button
                  disabled={exportingId === previewRow.id}
                  onClick={() => void handleDownloadRowPdf(previewRow)}
                >
                  {exportingId === previewRow.id ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <FileDown className="mr-1.5 h-4 w-4" />
                  )}
                  Download PDF A4
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* KONFIRMASI HAPUS */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus Dokumen MoU?"
        description={
          deleteTarget
            ? `Dokumen MoU ${deleteTarget.nomor_mou} untuk "${deleteTarget.nama_acara}" akan dihapus permanen dari riwayat.`
            : ""
        }
        confirmLabel="Ya, Hapus"
        variant="destructive"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
