"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { addMonths, format, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";
import {
  Eye,
  FileDown,
  FileText,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import type {
  BentukInvestasiAset,
  JenisJangkaWaktuAset,
  MekanismePenyelesaianAset,
  Pemilik,
  StatusSuratKepemilikan,
  SuratKepemilikanAset,
} from "@/types/database";
import { formatRupiah, formatTanggal } from "@/lib/formatters";
import { logActivity } from "@/lib/audit-log";
import {
  BENTUK_INVESTASI_LABEL,
  downloadSuratKepemilikanPdf,
  generateNomorSuratKepemilikan,
  MEKANISME_PENYELESAIAN_LABEL,
} from "@/lib/surat-kepemilikan-pdf";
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

interface SuratRowWithCabang extends SuratKepemilikanAset {
  cabang?: {
    nama_cabang: string;
    alamat: string | null;
    no_telepon: string | null;
  } | null;
}

interface OwnershipSummaryRow {
  cabang_id: string;
  pemilik_id: string;
  persentase: number;
  produk?: { nama_produk: string } | null;
}

interface SuratFormState {
  nomor_surat: string;
  pemilik_id: string;
  cabang_id: string;
  status_surat: StatusSuratKepemilikan;
  tanggal_surat: string;
  kota_surat: string;
  pihak_pertama_nama: string;
  pihak_pertama_jabatan: string;
  pihak_pertama_alamat: string;
  pihak_kedua_nama: string;
  pihak_kedua_nik: string;
  pihak_kedua_kontak: string;
  pihak_kedua_alamat: string;
  pihak_kedua_rekening: string;
  bentuk_investasi: BentukInvestasiAset;
  nominal_uang: string;
  rincian_barang: string;
  estimasi_nilai_barang: string;
  rincian_porsi_text: string;
  jenis_jangka_waktu: JenisJangkaWaktuAset;
  tanggal_mulai: string;
  tanggal_berakhir: string;
  batas_konfirmasi_hari: string;
  mekanisme_penyelesaian: MekanismePenyelesaianAset;
  keterangan_penyelesaian: string;
  ketentuan_tambahan: string;
}

const STATUS_SURAT_LABEL: Record<StatusSuratKepemilikan, string> = {
  aktif: "Aktif",
  diperpanjang: "Diperpanjang",
  dialihkan: "Dialihkan",
  berakhir: "Berakhir",
};

const STATUS_SURAT_CLASS: Record<StatusSuratKepemilikan, string> = {
  aktif: "border-emerald-200 bg-emerald-50 text-emerald-700",
  diperpanjang: "border-blue-200 bg-blue-50 text-blue-700",
  dialihkan: "border-amber-200 bg-amber-50 text-amber-800",
  berakhir: "border-slate-200 bg-slate-100 text-slate-600",
};

const STATUS_ITEMS = [
  { value: "aktif", label: "Aktif" },
  { value: "diperpanjang", label: "Diperpanjang" },
  { value: "dialihkan", label: "Dialihkan" },
  { value: "berakhir", label: "Berakhir" },
];

const BENTUK_ITEMS = [
  { value: "uang", label: "Dana / Uang Tunai" },
  { value: "barang", label: "Unit Barang / Aset Fisik" },
  { value: "kombinasi", label: "Kombinasi (Dana & Unit Barang)" },
];

const JANGKA_ITEMS = [
  { value: "berjangka", label: "Berjangka (Ada Tanggal Berakhir)" },
  { value: "tanpa_jangka", label: "Tanpa Jangka Waktu (Minimal H-30)" },
];

const MEKANISME_ITEMS = [
  { value: "pengembalian_unit", label: "Pengembalian Unit Fisik Aset" },
  {
    value: "buyback_nilai_wajar",
    label: "Pencairan Dana (Buyback Nilai Wajar)",
  },
  {
    value: "pengembalian_dana_khusus",
    label: "Pencairan Dana / Kesepakatan Khusus",
  },
  {
    value: "pengalihan_pihak_lain",
    label: "Pengalihan Kepemilikan ke Pihak Lain",
  },
];

function todayYmd(): string {
  return format(new Date(), "yyyy-MM-dd");
}

function addMonthsYmd(baseYmd: string, months: number): string {
  const parsed = parseISO(baseYmd);
  const base = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return format(addMonths(base, months), "yyyy-MM-dd");
}

interface SuratKepemilikanPanelProps {
  pemilikList: Pemilik[];
}

export function SuratKepemilikanPanel({
  pemilikList,
}: SuratKepemilikanPanelProps) {
  const { userProfile, branches, selectedBranchId } = useBranch();

  const [rows, setRows] = useState<SuratRowWithCabang[]>([]);
  const [ownershipRows, setOwnershipRows] = useState<OwnershipSummaryRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<SuratRowWithCabang | null>(null);
  const [saving, setSaving] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);

  const [previewRow, setPreviewRow] = useState<SuratRowWithCabang | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SuratRowWithCabang | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState<SuratFormState>({
    nomor_surat: "",
    pemilik_id: "NONE",
    cabang_id: "NONE",
    status_surat: "aktif",
    tanggal_surat: todayYmd(),
    kota_surat: "Purwokerto",
    pihak_pertama_nama: "",
    pihak_pertama_jabatan: "Owner Kanal Tiga",
    pihak_pertama_alamat: "",
    pihak_kedua_nama: "",
    pihak_kedua_nik: "",
    pihak_kedua_kontak: "",
    pihak_kedua_alamat: "",
    pihak_kedua_rekening: "",
    bentuk_investasi: "uang",
    nominal_uang: "0",
    rincian_barang: "",
    estimasi_nilai_barang: "0",
    rincian_porsi_text: "",
    jenis_jangka_waktu: "berjangka",
    tanggal_mulai: todayYmd(),
    tanggal_berakhir: addMonthsYmd(todayYmd(), 6),
    batas_konfirmasi_hari: "30",
    mekanisme_penyelesaian: "pengembalian_unit",
    keterangan_penyelesaian: "",
    ketentuan_tambahan: "",
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    let suratQuery = supabase
      .from("surat_kepemilikan_aset")
      .select("*, cabang(nama_cabang, alamat, no_telepon)")
      .order("tanggal_surat", { ascending: false })
      .order("created_at", { ascending: false });

    if (selectedBranchId !== "all") {
      suratQuery = suratQuery.eq("cabang_id", selectedBranchId);
    }

    const ownQuery = supabase
      .from("kepemilikan_aset")
      .select("cabang_id, pemilik_id, persentase, produk(nama_produk)")
      .gt("persentase", 0);

    const [suratRes, ownRes] = await Promise.all([suratQuery, ownQuery]);

    if (suratRes.error) {
      toast.error(
        "Gagal memuat riwayat surat kepemilikan: " + suratRes.error.message
      );
      setRows([]);
    } else {
      setRows((suratRes.data ?? []) as unknown as SuratRowWithCabang[]);
    }

    if (!ownRes.error) {
      setOwnershipRows((ownRes.data ?? []) as unknown as OwnershipSummaryRow[]);
    }
    setLoading(false);
  }, [selectedBranchId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const monthOptions = useMemo<MonthOption[]>(() => {
    const map = new Map<string, string>();
    for (const r of rows) {
      if (!r.tanggal_surat) continue;
      const ym = r.tanggal_surat.slice(0, 7);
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
      if (monthFilter !== "ALL" && !r.tanggal_surat.startsWith(monthFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        r.nomor_surat.toLowerCase().includes(q) ||
        r.pihak_kedua_nama.toLowerCase().includes(q) ||
        (r.cabang?.nama_cabang ?? "").toLowerCase().includes(q) ||
        (r.rincian_barang ?? "").toLowerCase().includes(q) ||
        r.rincian_porsi_text.toLowerCase().includes(q)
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
    const aktif = rows.filter(
      (r) => r.status_surat === "aktif" || r.status_surat === "diperpanjang"
    ).length;
    const berjangka = rows.filter(
      (r) => r.jenis_jangka_waktu === "berjangka"
    ).length;
    return { total, aktif, berjangka };
  }, [rows]);

  const pemilikSelectItems = useMemo(
    () => [
      { value: "NONE", label: "— Isi Manual (Di Luar Daftar Pemilik) —" },
      ...pemilikList.map((pm) => ({
        value: pm.id,
        label: pm.kontak ? `${pm.nama_pemilik} (${pm.kontak})` : pm.nama_pemilik,
      })),
    ],
    [pemilikList]
  );

  const cabangSelectItems = useMemo(
    () => [
      { value: "NONE", label: "— Pilih Cabang Penempatan —" },
      ...branches.map((c) => ({ value: c.id, label: c.nama_cabang })),
    ],
    [branches]
  );

  function getNextNomorSurat(dateStr?: string): string {
    const refDate = dateStr ? parseISO(dateStr) : new Date();
    const safeDate = Number.isNaN(refDate.getTime()) ? new Date() : refDate;
    const yearStr = String(safeDate.getFullYear());
    let maxSeq = 0;
    for (const r of rows) {
      if (
        !r.tanggal_surat?.startsWith(yearStr) &&
        !r.nomor_surat.endsWith(`/${yearStr}`)
      ) {
        continue;
      }
      const match = r.nomor_surat.match(/^(\d+)\//);
      if (match) {
        const num = Number(match[1]);
        if (!Number.isNaN(num) && num > maxSeq) maxSeq = num;
      }
    }
    return generateNomorSuratKepemilikan(maxSeq + 1, safeDate);
  }

  function buildOwnershipTextForPemilik(
    pemilikId: string,
    cabangId?: string
  ): string {
    const owned = ownershipRows.filter(
      (o) =>
        o.pemilik_id === pemilikId &&
        Number(o.persentase) > 0 &&
        (!cabangId || cabangId === "NONE" || o.cabang_id === cabangId)
    );
    if (owned.length === 0) return "";
    return owned
      .map(
        (o) =>
          `${o.produk?.nama_produk ?? "Produk"}: ${Number(o.persentase)}%`
      )
      .join(", ");
  }

  function handleSelectPemilik(pemilikId: string) {
    setForm((prev) => ({ ...prev, pemilik_id: pemilikId }));
    if (pemilikId === "NONE") return;

    const pm = pemilikList.find((p) => p.id === pemilikId);
    if (!pm) return;

    const modalDisetor = Number(pm.total_modal_disetor || 0);

    setForm((prev) => {
      const porsiAuto = buildOwnershipTextForPemilik(pemilikId, prev.cabang_id);
      return {
        ...prev,
        pemilik_id: pm.id,
        pihak_kedua_nama: pm.nama_pemilik,
        pihak_kedua_kontak: pm.kontak || prev.pihak_kedua_kontak,
        rincian_porsi_text: porsiAuto || prev.rincian_porsi_text,
        nominal_uang:
          Number(prev.nominal_uang || 0) === 0 && modalDisetor > 0
            ? String(modalDisetor)
            : prev.nominal_uang,
      };
    });
  }

  function openCreateModal() {
    const defaultCabang =
      selectedBranchId !== "all"
        ? branches.find((c) => c.id === selectedBranchId) ?? branches[0]
        : branches[0];
    const today = todayYmd();

    setEditingRow(null);
    setForm({
      nomor_surat: getNextNomorSurat(today),
      pemilik_id: "NONE",
      cabang_id: defaultCabang?.id ?? "NONE",
      status_surat: "aktif",
      tanggal_surat: today,
      kota_surat: "Purwokerto",
      pihak_pertama_nama: userProfile?.nama_lengkap || "Owner Kanal Tiga",
      pihak_pertama_jabatan: "Owner Kanal Tiga",
      pihak_pertama_alamat: defaultCabang?.alamat || "",
      pihak_kedua_nama: "",
      pihak_kedua_nik: "",
      pihak_kedua_kontak: "",
      pihak_kedua_alamat: "",
      pihak_kedua_rekening: "",
      bentuk_investasi: "uang",
      nominal_uang: "0",
      rincian_barang: "",
      estimasi_nilai_barang: "0",
      rincian_porsi_text: "",
      jenis_jangka_waktu: "berjangka",
      tanggal_mulai: today,
      tanggal_berakhir: addMonthsYmd(today, 6),
      batas_konfirmasi_hari: "30",
      mekanisme_penyelesaian: "pengembalian_unit",
      keterangan_penyelesaian: "",
      ketentuan_tambahan: "",
    });
    setFormOpen(true);
  }

  function openEditModal(row: SuratRowWithCabang) {
    setEditingRow(row);
    setForm({
      nomor_surat: row.nomor_surat,
      pemilik_id: row.pemilik_id ?? "NONE",
      cabang_id: row.cabang_id ?? "NONE",
      status_surat: row.status_surat,
      tanggal_surat: row.tanggal_surat,
      kota_surat: row.kota_surat || "Purwokerto",
      pihak_pertama_nama: row.pihak_pertama_nama,
      pihak_pertama_jabatan: row.pihak_pertama_jabatan,
      pihak_pertama_alamat: row.pihak_pertama_alamat ?? "",
      pihak_kedua_nama: row.pihak_kedua_nama,
      pihak_kedua_nik: row.pihak_kedua_nik ?? "",
      pihak_kedua_kontak: row.pihak_kedua_kontak ?? "",
      pihak_kedua_alamat: row.pihak_kedua_alamat ?? "",
      pihak_kedua_rekening: row.pihak_kedua_rekening ?? "",
      bentuk_investasi: row.bentuk_investasi,
      nominal_uang: String(Number(row.nominal_uang || 0)),
      rincian_barang: row.rincian_barang ?? "",
      estimasi_nilai_barang: String(Number(row.estimasi_nilai_barang || 0)),
      rincian_porsi_text: row.rincian_porsi_text,
      jenis_jangka_waktu: row.jenis_jangka_waktu,
      tanggal_mulai: row.tanggal_mulai,
      tanggal_berakhir: row.tanggal_berakhir ?? "",
      batas_konfirmasi_hari: String(Number(row.batas_konfirmasi_hari || 30)),
      mekanisme_penyelesaian: row.mekanisme_penyelesaian,
      keterangan_penyelesaian: row.keterangan_penyelesaian ?? "",
      ketentuan_tambahan: row.ketentuan_tambahan ?? "",
    });
    setFormOpen(true);
  }

  async function handleSave(andDownloadPdf = false) {
    if (!form.nomor_surat.trim()) {
      toast.error("Nomor surat wajib diisi.");
      return;
    }
    if (form.cabang_id === "NONE") {
      toast.error("Pilih cabang penempatan investasi terlebih dahulu.");
      return;
    }
    if (!form.pihak_pertama_nama.trim() || !form.pihak_kedua_nama.trim()) {
      toast.error("Nama Pihak Pertama dan Nama Pemilik Aset wajib diisi.");
      return;
    }
    if (
      (form.bentuk_investasi === "uang" ||
        form.bentuk_investasi === "kombinasi") &&
      Number(form.nominal_uang || 0) <= 0
    ) {
      toast.error("Nominal dana investasi wajib diisi lebih dari 0.");
      return;
    }
    if (
      (form.bentuk_investasi === "barang" ||
        form.bentuk_investasi === "kombinasi") &&
      !form.rincian_barang.trim()
    ) {
      toast.error("Rincian unit barang yang diinvestasikan wajib diisi.");
      return;
    }
    if (!form.rincian_porsi_text.trim()) {
      toast.error("Rincian porsi kepemilikan / bagi hasil wajib diisi.");
      return;
    }
    if (!form.tanggal_surat || !form.tanggal_mulai) {
      toast.error("Tanggal surat dan tanggal mulai wajib diisi.");
      return;
    }
    if (form.jenis_jangka_waktu === "berjangka") {
      if (!form.tanggal_berakhir) {
        toast.error(
          "Tanggal berakhir wajib diisi untuk investasi berjangka."
        );
        return;
      }
      if (form.tanggal_berakhir <= form.tanggal_mulai) {
        toast.error("Tanggal berakhir harus setelah tanggal mulai.");
        return;
      }
    }

    setSaving(true);
    const supabase = createClient();

    const payload = {
      nomor_surat: form.nomor_surat.trim(),
      pemilik_id: form.pemilik_id === "NONE" ? null : form.pemilik_id,
      cabang_id: form.cabang_id === "NONE" ? null : form.cabang_id,
      status_surat: form.status_surat,
      tanggal_surat: form.tanggal_surat,
      kota_surat: form.kota_surat.trim() || "Purwokerto",
      pihak_pertama_nama: form.pihak_pertama_nama.trim(),
      pihak_pertama_jabatan:
        form.pihak_pertama_jabatan.trim() || "Owner Kanal Tiga",
      pihak_pertama_alamat: form.pihak_pertama_alamat.trim() || null,
      pihak_kedua_nama: form.pihak_kedua_nama.trim(),
      pihak_kedua_nik: form.pihak_kedua_nik.trim() || null,
      pihak_kedua_kontak: form.pihak_kedua_kontak.trim() || null,
      pihak_kedua_alamat: form.pihak_kedua_alamat.trim() || null,
      pihak_kedua_rekening: form.pihak_kedua_rekening.trim() || null,
      bentuk_investasi: form.bentuk_investasi,
      nominal_uang:
        form.bentuk_investasi === "barang"
          ? 0
          : Math.max(0, Number(form.nominal_uang || 0)),
      rincian_barang:
        form.bentuk_investasi === "uang"
          ? null
          : form.rincian_barang.trim() || null,
      estimasi_nilai_barang:
        form.bentuk_investasi === "uang"
          ? 0
          : Math.max(0, Number(form.estimasi_nilai_barang || 0)),
      rincian_porsi_text: form.rincian_porsi_text.trim(),
      jenis_jangka_waktu: form.jenis_jangka_waktu,
      tanggal_mulai: form.tanggal_mulai,
      tanggal_berakhir:
        form.jenis_jangka_waktu === "berjangka"
          ? form.tanggal_berakhir || null
          : null,
      batas_konfirmasi_hari: Math.max(
        7,
        Number(form.batas_konfirmasi_hari || 30)
      ),
      mekanisme_penyelesaian: form.mekanisme_penyelesaian,
      keterangan_penyelesaian: form.keterangan_penyelesaian.trim() || null,
      ketentuan_tambahan: form.ketentuan_tambahan.trim() || null,
    };

    try {
      if (editingRow) {
        const { error } = await supabase
          .from("surat_kepemilikan_aset")
          .update(payload)
          .eq("id", editingRow.id);

        if (error) {
          if (error.code === "23505") {
            throw new Error(
              "Nomor surat sudah digunakan. Klik tombol refresh untuk nomor baru."
            );
          }
          throw new Error(error.message);
        }

        await logActivity(supabase, {
          userProfile,
          cabangId: payload.cabang_id,
          module: "kepemilikan_aset",
          action: "edit",
          entityId: editingRow.id,
          entityLabel: payload.nomor_surat,
          summary: `Mengubah Surat Kepemilikan Aset atas nama ${payload.pihak_kedua_nama}`,
          beforeData: {
            nomor_surat: editingRow.nomor_surat,
            status_surat: editingRow.status_surat,
          },
          afterData: {
            nomor_surat: payload.nomor_surat,
            status_surat: payload.status_surat,
          },
        });
        toast.success("Surat kepemilikan aset berhasil diperbarui.");
      } else {
        const { data: inserted, error } = await supabase
          .from("surat_kepemilikan_aset")
          .insert({
            ...payload,
            created_by: userProfile?.id ?? null,
          })
          .select("id")
          .single();

        if (error) {
          if (error.code === "23505") {
            throw new Error(
              "Nomor surat sudah digunakan. Klik tombol refresh untuk nomor baru."
            );
          }
          throw new Error(error.message);
        }

        await logActivity(supabase, {
          userProfile,
          cabangId: payload.cabang_id,
          module: "kepemilikan_aset",
          action: "create",
          entityId: inserted?.id ?? null,
          entityLabel: payload.nomor_surat,
          summary: `Membuat Surat Kepemilikan Aset atas nama ${payload.pihak_kedua_nama} (${BENTUK_INVESTASI_LABEL[payload.bentuk_investasi]})`,
          afterData: {
            nomor_surat: payload.nomor_surat,
            bentuk_investasi: payload.bentuk_investasi,
            jenis_jangka_waktu: payload.jenis_jangka_waktu,
          },
        });
        toast.success("Surat kepemilikan aset berhasil disimpan ke riwayat.");
      }

      if (andDownloadPdf) {
        const cabangObj = branches.find((c) => c.id === payload.cabang_id);
        await downloadSuratKepemilikanPdf({
          ...payload,
          cabang_nama: cabangObj?.nama_cabang ?? null,
          cabang_telepon: cabangObj?.no_telepon ?? null,
        });
        toast.success("PDF Surat Kepemilikan A4 berhasil diunduh.");
      }

      setFormOpen(false);
      await fetchData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan surat."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDownloadRowPdf(row: SuratRowWithCabang) {
    setExportingId(row.id);
    try {
      await downloadSuratKepemilikanPdf({
        ...row,
        cabang_nama: row.cabang?.nama_cabang ?? null,
        cabang_telepon: row.cabang?.no_telepon ?? null,
      });
      toast.success(`PDF ${row.nomor_surat} berhasil diunduh.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengekspor PDF."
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
      .from("surat_kepemilikan_aset")
      .delete()
      .eq("id", deleteTarget.id);

    if (error) {
      toast.error("Gagal menghapus surat: " + error.message);
    } else {
      await logActivity(supabase, {
        userProfile,
        cabangId: deleteTarget.cabang_id,
        module: "kepemilikan_aset",
        action: "delete",
        entityId: deleteTarget.id,
        entityLabel: deleteTarget.nomor_surat,
        summary: `Menghapus Surat Kepemilikan Aset atas nama ${deleteTarget.pihak_kedua_nama}`,
        beforeData: {
          nomor_surat: deleteTarget.nomor_surat,
          pihak_kedua_nama: deleteTarget.pihak_kedua_nama,
        },
      });
      toast.success("Surat kepemilikan berhasil dihapus.");
      setDeleteTarget(null);
      await fetchData();
    }
    setDeleting(false);
  }

  return (
    <div className="space-y-4">
      {/* Header Bar + KPI */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Riwayat Surat Kepemilikan Aset
          </h2>
          <p className="text-xs text-muted-foreground">
            Terbitkan, simpan riwayat, dan unduh surat keterangan kepemilikan
            aset &amp; investasi (PDF A4 Times New Roman).
          </p>
        </div>
        <Button onClick={openCreateModal} className="w-full sm:w-auto">
          <Plus className="mr-1.5 h-4 w-4" />
          Buat Surat Kepemilikan
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <Card size="sm" className="kt-wash-lavender">
          <CardContent>
            <p className="text-[11px] font-medium text-muted-foreground">
              Total Surat
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums">
              {stats.total}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="kt-wash-mint">
          <CardContent>
            <p className="text-[11px] font-medium text-emerald-700">
              Status Aktif
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-800">
              {stats.aktif}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="kt-wash-amber">
          <CardContent>
            <p className="text-[11px] font-medium text-amber-800">
              Skema Berjangka
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-900">
              {stats.berjangka}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Daftar Surat Tersimpan
          </CardTitle>
          <CardDescription className="text-xs">
            Semua surat kepemilikan tersimpan aman khusus Owner dan dapat
            diunduh ulang atau diperbarui statusnya.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TableToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari nomor surat, nama investor, cabang, atau barang..."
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
            <div className="flex items-center justify-center py-14">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : paginatedRows.length === 0 ? (
            <div className="rounded-lg border border-dashed py-12 text-center space-y-2">
              <p className="text-sm text-muted-foreground">
                {rows.length === 0
                  ? "Belum ada surat kepemilikan aset tersimpan."
                  : "Tidak ada surat yang cocok dengan pencarian."}
              </p>
              {rows.length === 0 && (
                <Button size="sm" variant="outline" onClick={openCreateModal}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Buat Surat Pertama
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
                      <TableHead>Nomor &amp; Tanggal</TableHead>
                      <TableHead>Pemilik Aset &amp; Cabang</TableHead>
                      <TableHead>Bentuk Investasi</TableHead>
                      <TableHead>Jangka Waktu</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedRows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell>
                          <div className="font-mono text-xs font-semibold">
                            {row.nomor_surat}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {formatTanggal(row.tanggal_surat, "dd MMM yyyy")}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-sm">
                            {row.pihak_kedua_nama}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {row.cabang?.nama_cabang ?? "—"}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium">
                            {BENTUK_INVESTASI_LABEL[row.bentuk_investasi]}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate max-w-[210px]">
                            {row.bentuk_investasi === "uang"
                              ? formatRupiah(Number(row.nominal_uang))
                              : row.bentuk_investasi === "barang"
                                ? row.rincian_barang
                                : `${formatRupiah(Number(row.nominal_uang))} + ${row.rincian_barang ?? ""}`}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {row.jenis_jangka_waktu === "berjangka" ? (
                            <>
                              <div className="font-medium text-foreground">
                                Berjangka
                              </div>
                              <div className="text-[11px]">
                                {formatTanggal(row.tanggal_mulai, "dd MMM yy")}{" "}
                                –{" "}
                                {formatTanggal(
                                  row.tanggal_berakhir,
                                  "dd MMM yy"
                                )}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="font-medium text-foreground">
                                Tanpa Jangka
                              </div>
                              <div className="text-[11px]">
                                Mulai{" "}
                                {formatTanggal(row.tanggal_mulai, "dd MMM yy")}{" "}
                                · Min. H-{row.batas_konfirmasi_hari}
                              </div>
                            </>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px]",
                              STATUS_SURAT_CLASS[row.status_surat]
                            )}
                          >
                            {STATUS_SURAT_LABEL[row.status_surat]}
                          </Badge>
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
                              title="Pratinjau"
                              onClick={() => setPreviewRow(row)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              title="Edit"
                              onClick={() => openEditModal(row)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              className="text-destructive hover:text-destructive"
                              title="Hapus"
                              onClick={() => setDeleteTarget(row)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {paginatedRows.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-xl border border-border/80 bg-card p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] font-semibold text-muted-foreground">
                          {row.nomor_surat}
                        </div>
                        <div className="text-sm font-semibold">
                          {row.pihak_kedua_nama}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {row.cabang?.nama_cabang ?? "—"}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          "shrink-0 text-[10px]",
                          STATUS_SURAT_CLASS[row.status_surat]
                        )}
                      >
                        {STATUS_SURAT_LABEL[row.status_surat]}
                      </Badge>
                    </div>

                    <div className="text-xs text-muted-foreground space-y-0.5">
                      <div>
                        Investasi:{" "}
                        <strong className="text-foreground">
                          {BENTUK_INVESTASI_LABEL[row.bentuk_investasi]}
                        </strong>
                      </div>
                      <div>
                        Jangka:{" "}
                        {row.jenis_jangka_waktu === "berjangka"
                          ? `${formatTanggal(row.tanggal_mulai, "dd MMM yyyy")} – ${formatTanggal(row.tanggal_berakhir, "dd MMM yyyy")}`
                          : `Tanpa Jangka (Mulai ${formatTanggal(row.tanggal_mulai, "dd MMM yyyy")})`}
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
                ))}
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

      {/* FORM MODAL 1 HALAMAN RAPI (Sticky Header & Footer, Tanpa Elemen Slop) */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="flex w-[calc(100vw-1rem)] sm:max-w-3xl max-h-[92dvh] flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-border/80 bg-card px-5 py-4 pr-11">
            <DialogTitle className="text-base sm:text-lg">
              {editingRow
                ? "Edit Surat Kepemilikan Aset"
                : "Buat Surat Kepemilikan Aset"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Lengkapi data investasi, jangka waktu, dan mekanisme penyelesaian
              untuk menghasilkan surat resmi A4 (Times New Roman).
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-4 overflow-y-auto bg-muted/20 px-4 py-4 sm:px-5">
            {/* Bagian 1: Info Surat & Cabang */}
            <section className="rounded-xl border border-border/80 bg-card p-4 space-y-3.5">
              <div className="flex items-center gap-2 border-b border-border/60 pb-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                  1
                </span>
                <h3 className="text-xs font-semibold text-foreground">
                  Informasi Surat &amp; Penempatan Cabang
                </h3>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ska_nomor" className="text-xs">
                    Nomor Surat *
                  </Label>
                  <div className="flex gap-1.5">
                    <Input
                      id="ska_nomor"
                      value={form.nomor_surat}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, nomor_surat: e.target.value }))
                      }
                      placeholder="001/SKA-KT/XII/2026"
                      className="h-9 font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-9 w-9 shrink-0"
                      title="Buat nomor surat baru"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          nomor_surat: getNextNomorSurat(p.tanggal_surat),
                        }))
                      }
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Cabang Penempatan *</Label>
                  <Select
                    value={form.cabang_id}
                    items={cabangSelectItems}
                    onValueChange={(v) => {
                      const nextId = v ?? "NONE";
                      const cabangObj = branches.find((c) => c.id === nextId);
                      setForm((p) => {
                        const nextPorsi =
                          p.pemilik_id !== "NONE"
                            ? buildOwnershipTextForPemilik(p.pemilik_id, nextId)
                            : "";
                        return {
                          ...p,
                          cabang_id: nextId,
                          pihak_pertama_alamat:
                            cabangObj?.alamat || p.pihak_pertama_alamat,
                          rincian_porsi_text: nextPorsi || p.rincian_porsi_text,
                        };
                      });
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
                  <Label htmlFor="ska_tanggal" className="text-xs">
                    Tanggal Penandatanganan *
                  </Label>
                  <Input
                    id="ska_tanggal"
                    type="date"
                    value={form.tanggal_surat}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, tanggal_surat: e.target.value }))
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="ska_kota" className="text-xs">
                      Kota *
                    </Label>
                    <Input
                      id="ska_kota"
                      value={form.kota_surat}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, kota_surat: e.target.value }))
                      }
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Status Surat</Label>
                    <Select
                      value={form.status_surat}
                      items={STATUS_ITEMS}
                      onValueChange={(v) =>
                        setForm((p) => ({
                          ...p,
                          status_surat:
                            (v as StatusSuratKepemilikan) ?? "aktif",
                        }))
                      }
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_ITEMS.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </section>

            {/* Bagian 2: Identitas Para Pihak */}
            <section className="rounded-xl border border-border/80 bg-card p-4 space-y-3.5">
              <div className="flex items-center gap-2 border-b border-border/60 pb-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                  2
                </span>
                <h3 className="text-xs font-semibold text-foreground">
                  Identitas Pengelola &amp; Pemilik Aset (Investor)
                </h3>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ska_p1_nama" className="text-xs">
                    Pihak Pertama (Pengelola) *
                  </Label>
                  <Input
                    id="ska_p1_nama"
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
                  <Label htmlFor="ska_p1_jab" className="text-xs">
                    Jabatan Pengelola *
                  </Label>
                  <Input
                    id="ska_p1_jab"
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
              </div>

              <div className="border-t border-border/60 pt-3 space-y-3.5">
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    Pilih Pemilik Terdaftar (mengisi nama, kontak, rekening
                    &amp; porsi)
                  </Label>
                  <Select
                    value={form.pemilik_id}
                    items={pemilikSelectItems}
                    onValueChange={(v) => handleSelectPemilik(v ?? "NONE")}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {pemilikSelectItems.map((pm) => (
                        <SelectItem key={pm.value} value={pm.value}>
                          {pm.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ska_p2_nama" className="text-xs">
                      Nama Lengkap Pemilik Aset *
                    </Label>
                    <Input
                      id="ska_p2_nama"
                      value={form.pihak_kedua_nama}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          pihak_kedua_nama: e.target.value,
                        }))
                      }
                      placeholder="Nama sesuai KTP"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ska_p2_nik" className="text-xs">
                      NIK / No. KTP (Opsional)
                    </Label>
                    <Input
                      id="ska_p2_nik"
                      value={form.pihak_kedua_nik}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          pihak_kedua_nik: e.target.value,
                        }))
                      }
                      placeholder="16 digit NIK"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ska_p2_kontak" className="text-xs">
                      No. Telepon / WhatsApp
                    </Label>
                    <Input
                      id="ska_p2_kontak"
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
                  <div className="space-y-1.5">
                    <Label htmlFor="ska_p2_rek" className="text-xs">
                      Rekening Penerima Bagi Hasil
                    </Label>
                    <Input
                      id="ska_p2_rek"
                      value={form.pihak_kedua_rekening}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          pihak_kedua_rekening: e.target.value,
                        }))
                      }
                      placeholder="Contoh: BCA - 1234567890"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="ska_p2_alamat" className="text-xs">
                      Alamat Domisili Pemilik Aset (Opsional)
                    </Label>
                    <Input
                      id="ska_p2_alamat"
                      value={form.pihak_kedua_alamat}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          pihak_kedua_alamat: e.target.value,
                        }))
                      }
                      placeholder="Alamat lengkap"
                      className="h-9 text-xs"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Bagian 3: Bentuk & Rincian Investasi */}
            <section className="rounded-xl border border-border/80 bg-card p-4 space-y-3.5">
              <div className="flex items-center gap-2 border-b border-border/60 pb-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                  3
                </span>
                <h3 className="text-xs font-semibold text-foreground">
                  Bentuk Investasi &amp; Porsi Kepemilikan
                </h3>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs">Bentuk Investasi *</Label>
                  <Select
                    value={form.bentuk_investasi}
                    items={BENTUK_ITEMS}
                    onValueChange={(v) =>
                      setForm((p) => ({
                        ...p,
                        bentuk_investasi:
                          (v as BentukInvestasiAset) ?? "uang",
                      }))
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {BENTUK_ITEMS.map((b) => (
                        <SelectItem key={b.value} value={b.value}>
                          {b.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {(form.bentuk_investasi === "uang" ||
                  form.bentuk_investasi === "kombinasi") && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="ska_uang" className="text-xs">
                      Nominal Dana Investasi (Rp) *
                    </Label>
                    <Input
                      id="ska_uang"
                      type="number"
                      min={0}
                      value={form.nominal_uang}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, nominal_uang: e.target.value }))
                      }
                      placeholder="Contoh: 2000000"
                      className="h-9 text-xs"
                    />
                  </div>
                )}

                {(form.bentuk_investasi === "barang" ||
                  form.bentuk_investasi === "kombinasi") && (
                  <>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="ska_barang" className="text-xs">
                        Rincian Unit Barang yang Diinvestasikan *
                      </Label>
                      <Input
                        id="ska_barang"
                        value={form.rincian_barang}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            rincian_barang: e.target.value,
                          }))
                        }
                        placeholder="Contoh: 10 unit HT Baofeng BF-888s + 10 unit Earphone HT (kondisi baru)"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="ska_nilai_barang" className="text-xs">
                        Estimasi Nilai Aset Awal (Rp — Opsional)
                      </Label>
                      <Input
                        id="ska_nilai_barang"
                        type="number"
                        min={0}
                        value={form.estimasi_nilai_barang}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            estimasi_nilai_barang: e.target.value,
                          }))
                        }
                        placeholder="Sebagai acuan taksiran nilai aset"
                        className="h-9 text-xs"
                      />
                    </div>
                  </>
                )}

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ska_porsi" className="text-xs">
                    Rincian Porsi Kepemilikan / Hak Dividen *
                  </Label>
                  <Input
                    id="ska_porsi"
                    value={form.rincian_porsi_text}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        rincian_porsi_text: e.target.value,
                      }))
                    }
                    placeholder="Contoh: Handy Talkie Baofeng BF-888s: 25%, Earphone HT: 25%"
                    className="h-9 text-xs"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Diambil dari alokasi 50% dividen pendapatan bersih produk
                    terkait di Kanal Tiga.
                  </p>
                </div>
              </div>
            </section>

            {/* Bagian 4: Jangka Waktu & Mekanisme Penyelesaian */}
            <section className="rounded-xl border border-border/80 bg-card p-4 space-y-3.5">
              <div className="flex items-center gap-2 border-b border-border/60 pb-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                  4
                </span>
                <h3 className="text-xs font-semibold text-foreground">
                  Jangka Waktu &amp; Mekanisme Penyelesaian Akhir
                </h3>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs">Skema Jangka Waktu *</Label>
                  <Select
                    value={form.jenis_jangka_waktu}
                    items={JANGKA_ITEMS}
                    onValueChange={(v) => {
                      const nextVal =
                        (v as JenisJangkaWaktuAset) ?? "berjangka";
                      setForm((p) => ({
                        ...p,
                        jenis_jangka_waktu: nextVal,
                        tanggal_berakhir:
                          nextVal === "berjangka" && !p.tanggal_berakhir
                            ? addMonthsYmd(p.tanggal_mulai || todayYmd(), 6)
                            : p.tanggal_berakhir,
                      }));
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {JANGKA_ITEMS.map((j) => (
                        <SelectItem key={j.value} value={j.value}>
                          {j.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ska_mulai" className="text-xs">
                    Tanggal Mulai Kerja Sama *
                  </Label>
                  <Input
                    id="ska_mulai"
                    type="date"
                    value={form.tanggal_mulai}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, tanggal_mulai: e.target.value }))
                    }
                    className="h-9 text-xs"
                  />
                </div>

                {form.jenis_jangka_waktu === "berjangka" ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="ska_akhir" className="text-xs">
                        Tanggal Berakhir *
                      </Label>
                      <div className="flex items-center gap-1">
                        {[
                          { m: 3, label: "3 Bln" },
                          { m: 6, label: "6 Bln" },
                          { m: 12, label: "1 Thn" },
                        ].map((opt) => (
                          <button
                            key={opt.m}
                            type="button"
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                tanggal_berakhir: addMonthsYmd(
                                  p.tanggal_mulai || todayYmd(),
                                  opt.m
                                ),
                              }))
                            }
                            className="rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            +{opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <Input
                      id="ska_akhir"
                      type="date"
                      value={form.tanggal_berakhir}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          tanggal_berakhir: e.target.value,
                        }))
                      }
                      className="h-9 text-xs"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="ska_konfirmasi" className="text-xs">
                      Minimal Pemberitahuan Keluar (Hari)
                    </Label>
                    <Input
                      id="ska_konfirmasi"
                      type="number"
                      min={30}
                      value={form.batas_konfirmasi_hari}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          batas_konfirmasi_hari: e.target.value,
                        }))
                      }
                      className="h-9 text-xs"
                    />
                  </div>
                )}

                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs">
                    Mekanisme Penyelesaian Saat Berakhir / Keluar *
                  </Label>
                  <Select
                    value={form.mekanisme_penyelesaian}
                    items={MEKANISME_ITEMS}
                    onValueChange={(v) =>
                      setForm((p) => ({
                        ...p,
                        mekanisme_penyelesaian:
                          (v as MekanismePenyelesaianAset) ??
                          "pengembalian_unit",
                      }))
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MEKANISME_ITEMS.map((m) => (
                        <SelectItem key={m.value} value={m.value}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ska_ket_selesai" className="text-xs">
                    Detail Tambahan Penyelesaian Akhir (Opsional)
                  </Label>
                  <Input
                    id="ska_ket_selesai"
                    value={form.keterangan_penyelesaian}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        keterangan_penyelesaian: e.target.value,
                      }))
                    }
                    placeholder="Contoh: Buyback dengan penyusutan 15% atau pengembalian dana bertahap 2x"
                    className="h-9 text-xs"
                  />
                </div>
              </div>
            </section>

            {/* Bagian 5: Ketentuan Tambahan */}
            <section className="rounded-xl border border-border/80 bg-card p-4 space-y-3">
              <div className="flex items-center gap-2 border-b border-border/60 pb-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                  5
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
                placeholder="Tulis 1 poin per baris jika ada kesepakatan khusus tambahan (masuk ke Pasal 5)."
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

      {/* MODAL PRATINJAU */}
      <Dialog
        open={Boolean(previewRow)}
        onOpenChange={(open) => !open && setPreviewRow(null)}
      >
        <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-base">
              Pratinjau Surat — {previewRow?.nomor_surat}
            </DialogTitle>
            <DialogDescription>
              Ringkasan isi Surat Keterangan Kepemilikan Aset sebelum unduh PDF
              A4.
            </DialogDescription>
          </DialogHeader>

          {previewRow && (
            <div className="space-y-4 text-xs leading-relaxed">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border p-3 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Pemilik Aset / Investor
                  </div>
                  <div className="font-semibold text-sm">
                    {previewRow.pihak_kedua_nama}
                  </div>
                  {previewRow.pihak_kedua_nik && (
                    <div className="text-muted-foreground">
                      NIK: {previewRow.pihak_kedua_nik}
                    </div>
                  )}
                  {previewRow.pihak_kedua_kontak && (
                    <div className="text-muted-foreground">
                      WA: {previewRow.pihak_kedua_kontak}
                    </div>
                  )}
                  {previewRow.pihak_kedua_rekening && (
                    <div className="text-muted-foreground">
                      Rekening: {previewRow.pihak_kedua_rekening}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border p-3 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Penempatan &amp; Jangka Waktu
                  </div>
                  <div className="font-semibold text-sm">
                    {previewRow.cabang?.nama_cabang ?? "—"}
                  </div>
                  <div className="text-muted-foreground">
                    {previewRow.jenis_jangka_waktu === "berjangka"
                      ? `Berjangka: ${formatTanggal(previewRow.tanggal_mulai, "dd MMM yyyy")} s.d. ${formatTanggal(previewRow.tanggal_berakhir, "dd MMM yyyy")}`
                      : `Tanpa Jangka (Mulai ${formatTanggal(previewRow.tanggal_mulai, "dd MMM yyyy")}, min. H-${previewRow.batas_konfirmasi_hari})`}
                  </div>
                  <div className="text-muted-foreground">
                    Penyelesaian:{" "}
                    {
                      MEKANISME_PENYELESAIAN_LABEL[
                        previewRow.mekanisme_penyelesaian
                      ]
                    }
                  </div>
                </div>
              </div>

              <div className="rounded-lg border bg-muted/20 p-3 space-y-1">
                <div className="font-semibold text-foreground">
                  Bentuk Investasi:{" "}
                  {BENTUK_INVESTASI_LABEL[previewRow.bentuk_investasi]}
                </div>
                {Number(previewRow.nominal_uang) > 0 && (
                  <div className="text-muted-foreground">
                    Nominal Dana:{" "}
                    <strong className="text-foreground">
                      {formatRupiah(Number(previewRow.nominal_uang))}
                    </strong>
                  </div>
                )}
                {previewRow.rincian_barang && (
                  <div className="text-muted-foreground">
                    Rincian Unit: {previewRow.rincian_barang}
                  </div>
                )}
                <div className="text-muted-foreground">
                  Porsi Kepemilikan:{" "}
                  <strong className="text-foreground">
                    {previewRow.rincian_porsi_text}
                  </strong>
                </div>
              </div>

              <DialogFooter className="pt-2">
                <Button variant="outline" onClick={() => setPreviewRow(null)}>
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
        title="Hapus Surat Kepemilikan?"
        description={
          deleteTarget
            ? `Surat ${deleteTarget.nomor_surat} atas nama ${deleteTarget.pihak_kedua_nama} akan dihapus permanen dari riwayat.`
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
