"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import {
  DURASI_HARGA_KHUSUS_MIN_HARI,
  NOTA_POLICY_URL,
  NOTA_TERMS_NOTES,
  USER_ROLE_LABEL,
  type UserRole,
} from "@/lib/constants";
import {
  formatRupiah,
  formatTanggal,
  formatTanggalLengkap,
} from "@/lib/formatters";
import { calcDefaultDiscountPercent } from "@/lib/rental-utils";
import {
  downloadNotaA4Jpg,
  downloadNotaA4Pdf,
} from "@/lib/document-export";
import { Button } from "@/components/ui/button";
import { CopyCodeButton } from "@/components/ui/copy-code-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FileDown,
  FileText,
  ImageDown,
  Loader2,
  ScrollText,
} from "lucide-react";
import { toast } from "sonner";

interface NotaBookingData {
  id: string;
  kode_pemesanan: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  durasi_hari: number;
  kategori_tarif: string | null;
  hari_terlambat: number | null;
  biaya_keterlambatan: number | null;
  catatan_keterlambatan: string | null;
  subtotal_sebelum_diskon: number;
  jenis_diskon: string | null;
  nominal_diskon: number;
  total_biaya: number;
  total_dibayar: number;
  status: string;
  nama_event: string | null;
  lokasi_event: string | null;
  posisi_pemesan: string | null;
  jaminan: string | null;
  catatan: string | null;
  cabang: {
    nama_cabang: string;
    kode_cabang: string;
    alamat: string | null;
    no_telepon: string | null;
  } | null;
  customer: {
    nama: string;
    kontak: string | null;
    email: string | null;
    alamat: string | null;
    instansi: string | null;
  } | null;
  pemesanan_item: Array<{
    id: string;
    jumlah_unit: number;
    harga_asli_per_hari?: number | null;
    harga_satuan_dipakai: number;
    diskon_item?: number | null;
    subtotal: number;
    produk: {
      nama_produk: string;
      kode_produk: string;
      harga_asli_per_hari?: number | null;
    } | null;
  }>;
  pembayaran: Array<{
    id: string;
    jenis_pembayaran: string;
    nominal: number;
    metode_pembayaran: string;
    tanggal_bayar: string;
    is_hangus: boolean;
  }>;
}

interface NotaModalProps {
  pemesananId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const JENIS_BAYAR_LABEL: Record<string, string> = {
  dp: "DP / Uang Muka",
  cicilan: "Cicilan",
  pelunasan: "Pelunasan",
};

const DISKON_LABEL: Record<string, string> = {
  nominal: "Diskon Tambahan",
  persen: "Diskon Tambahan",
  sponsor: "Diskon Sponsor",
  media_partner: "Diskon Media Partner",
  lainnya: "Diskon Tambahan",
};

function getTarifDiscountLabel(
  kategoriTarif: string | null | undefined,
  durasiHari: number
): string {
  const isUnsoed = kategoriTarif === "mahasiswa_unsoed";
  const isMultiDay = durasiHari >= DURASI_HARGA_KHUSUS_MIN_HARI;
  if (isUnsoed && isMultiDay) return "Potongan Tarif Unsoed (≥2 Hari)";
  if (isUnsoed) return "Potongan Tarif Mahasiswa Unsoed";
  if (isMultiDay) return "Potongan Tarif Sewa ≥2 Hari";
  return "Potongan Tarif Khusus";
}

function waitTwoFrames(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

export function NotaModal({ pemesananId, open, onOpenChange }: NotaModalProps) {
  const { userProfile } = useBranch();
  const docRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "jpg" | null>(null);
  const [data, setData] = useState<NotaBookingData | null>(null);
  const [karyawanJabatan, setKaryawanJabatan] = useState<string | null>(null);
  const [previewPage, setPreviewPage] = useState<1 | 2>(1);
  const [stampTime, setStampTime] = useState<Date>(() => new Date());

  // Ambil jabatan karyawan jika pengguna ber-role karyawan
  useEffect(() => {
    if (!open || !userProfile) return;
    setStampTime(new Date());
    setPreviewPage(1);

    if (userProfile.role !== "karyawan") {
      setKaryawanJabatan(null);
      return;
    }

    let cancelled = false;
    const supabase = createClient();

    supabase
      .from("karyawan")
      .select("jabatan")
      .eq("profile_id", userProfile.id)
      .maybeSingle()
      .then(({ data: emp }) => {
        if (!cancelled) {
          const jab = emp?.jabatan?.trim() || null;
          setKaryawanJabatan(jab);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, userProfile]);

  useEffect(() => {
    if (!open || !pemesananId) return;
    let cancelled = false;
    const supabase = createClient();

    const load = async () => {
      setLoading(true);
      const { data: res, error } = await supabase
        .from("pemesanan")
        .select(
          `id, kode_pemesanan, tanggal_mulai, tanggal_selesai, durasi_hari, kategori_tarif,
           hari_terlambat, biaya_keterlambatan, catatan_keterlambatan,
           subtotal_sebelum_diskon, jenis_diskon, nominal_diskon, total_biaya, total_dibayar, status,
           nama_event, lokasi_event, posisi_pemesan, jaminan, catatan,
           cabang(nama_cabang, kode_cabang, alamat, no_telepon),
           customer(nama, kontak, email, alamat, instansi),
           pemesanan_item(id, jumlah_unit, harga_asli_per_hari, harga_satuan_dipakai, diskon_item, subtotal, produk(nama_produk, kode_produk, harga_asli_per_hari)),
           pembayaran(id, jenis_pembayaran, nominal, metode_pembayaran, tanggal_bayar, is_hangus)`
        )
        .eq("id", pemesananId)
        .single();

      if (!cancelled) {
        if (error) {
          toast.error("Gagal memuat data nota: " + error.message);
          setData(null);
        } else {
          setData(res as unknown as NotaBookingData);
        }
        setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [open, pemesananId]);

  const buildDownloaderStamp = (date: Date): string => {
    const nama = userProfile?.nama_lengkap?.trim() || "Tim Kanal Tiga";
    const roleLabel = userProfile?.role
      ? USER_ROLE_LABEL[userProfile.role as UserRole] || userProfile.role
      : "Internal";
    const jabatanAtauRole = karyawanJabatan || roleLabel;
    const waktuWib = formatTanggal(date, "dd MMM yyyy, HH:mm");
    return `Diunduh oleh: ${nama} (${jabatanAtauRole}) • ${waktuWib} WIB`;
  };

  const downloaderStampText = buildDownloaderStamp(stampTime);

  const handleDownloadPdf = async () => {
    if (!data) return;
    setExporting("pdf");
    try {
      const now = new Date();
      setStampTime(now);
      if (previewPage !== 1) {
        setPreviewPage(1);
      }
      await waitTwoFrames();

      if (!docRef.current) {
        throw new Error("Elemen nota belum siap untuk diekspor.");
      }

      const filename = `Kanal Tiga - Nota #${data.kode_pemesanan}`;
      await downloadNotaA4Pdf(docRef.current, filename, {
        kodePemesanan: data.kode_pemesanan,
        namaEvent: data.nama_event || data.customer?.nama,
        cabangNama: data.cabang?.nama_cabang,
        cabangKontak: data.cabang?.no_telepon,
        notes: NOTA_TERMS_NOTES,
        policyUrl: NOTA_POLICY_URL,
        downloaderStamp: buildDownloaderStamp(now),
      });
      toast.success("Nota PDF (2 halaman A4) berhasil diunduh");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengekspor Nota PDF"
      );
    } finally {
      setExporting(null);
    }
  };

  const handleDownloadJpg = async () => {
    if (!data) return;
    setExporting("jpg");
    try {
      const now = new Date();
      setStampTime(now);
      if (previewPage !== 1) {
        setPreviewPage(1);
      }
      await waitTwoFrames();

      if (!docRef.current) {
        throw new Error("Elemen nota belum siap untuk diekspor.");
      }

      const filename = `Kanal Tiga - Nota #${data.kode_pemesanan}`;
      await downloadNotaA4Jpg(docRef.current, filename);
      toast.success("Nota JPG (A4) berhasil diunduh");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengekspor Nota JPG"
      );
    } finally {
      setExporting(null);
    }
  };

  const validPayments = (data?.pembayaran ?? [])
    .filter((p) => !p.is_hangus)
    .sort(
      (a, b) =>
        new Date(a.tanggal_bayar).getTime() - new Date(b.tanggal_bayar).getTime()
    );
  const totalTerbayar = validPayments.reduce(
    (s, p) => s + Number(p.nominal || 0),
    0
  );
  const subtotalBruto =
    Number(data?.subtotal_sebelum_diskon || 0) ||
    (data?.pemesanan_item ?? []).reduce((s, i) => s + Number(i.subtotal || 0), 0);
  const diskon = Number(data?.nominal_diskon || 0);
  const hariTerlambat = Math.max(0, Number(data?.hari_terlambat || 0));
  const biayaKeterlambatan = Math.max(0, Number(data?.biaya_keterlambatan || 0));
  const totalTagihan = Number(data?.total_biaya || 0);
  const sisaTagihan = Math.max(0, totalTagihan - totalTerbayar);
  const isLunas = totalTagihan === 0 || sisaTagihan === 0;
  const lastPaymentDate =
    isLunas && validPayments.length > 0
      ? validPayments[validPayments.length - 1].tanggal_bayar
      : null;

  // Perhitungan Harga Asli & Potongan Tarif (fallback ke master produk untuk transaksi lama)
  const durasiNota = Math.max(1, Number(data?.durasi_hari || 1));
  const durasiTotalAktual = durasiNota + hariTerlambat;
  const getItemHargaAsli = (
    item: NotaBookingData["pemesanan_item"][number]
  ): number => {
    const snapshot = Number(item.harga_asli_per_hari || 0);
    if (snapshot > 0) return snapshot;
    return Number(item.produk?.harga_asli_per_hari || 0);
  };

  const totalDiskonTarif = (data?.pemesanan_item ?? []).reduce((sum, item) => {
    const asli = getItemHargaAsli(item);
    const jual = Number(item.harga_satuan_dipakai || 0);
    if (asli > jual) {
      return sum + (asli - jual) * Number(item.jumlah_unit || 0) * durasiNota;
    }
    return sum;
  }, 0);
  const subtotalHargaAsli = subtotalBruto + totalDiskonTarif;
  const tarifDiscountLabel = getTarifDiscountLabel(
    data?.kategori_tarif,
    durasiNota
  );
  // Hitung total potongan secara eksak (Harga Normal - Tagihan Sewa Bersih) agar tidak pernah double-count
  const tagihanSewaBersih = Math.max(0, totalTagihan - biayaKeterlambatan);
  const totalHemat = Math.max(0, subtotalHargaAsli - tagihanSewaBersih);
  const totalHematPct =
    subtotalHargaAsli > 0 && totalHemat > 0
      ? Math.round((totalHemat / subtotalHargaAsli) * 100)
      : 0;

  // Palet status kalem & profesional
  const badgeStyle = isLunas
    ? { label: "LUNAS", bg: "#f0fdf4", color: "#166534", border: "#dcfce7" }
    : totalTerbayar > 0
      ? {
          label: "DP / BELUM LUNAS",
          bg: "#fefce8",
          color: "#854d0e",
          border: "#fef08a",
        }
      : {
          label: "BELUM BAYAR",
          bg: "#fef2f2",
          color: "#991b1b",
          border: "#fecaca",
        };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-4xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pr-7">
            <div className="min-w-0">
              <DialogTitle className="flex flex-wrap items-center gap-1.5 text-base sm:text-lg">
                <span>Nota Penyewaan</span>
                {data && (
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-normal text-muted-foreground">
                    (#{data.kode_pemesanan})
                    <CopyCodeButton code={data.kode_pemesanan} />
                  </span>
                )}
              </DialogTitle>
              <DialogDescription className="mt-0.5">
                {data
                  ? `Format A4 — PDF (2 hal. dengan link ketentuan aktif) atau JPG (1 hal. ringkas).`
                  : "Memuat pratinjau nota..."}
              </DialogDescription>
            </div>
            {data && (
              <div className="flex flex-wrap shrink-0 items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 sm:flex-none"
                  onClick={handleDownloadJpg}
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
                  className="flex-1 sm:flex-none"
                  onClick={handleDownloadPdf}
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
            )}
          </div>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : !data ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Data nota tidak ditemukan.
          </p>
        ) : (
          <div className="space-y-2.5">
            {/* Switcher Pratinjau Halaman 1 & Halaman 2 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-lg border bg-muted/50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewPage(1)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                    previewPage === 1
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Hal. 1: Nota (A4)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPage(2)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                    previewPage === 2
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <ScrollText className="h-3.5 w-3.5" />
                  Hal. 2: Notes / Ketentuan (PDF)
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground sm:hidden">
                Geser ke samping untuk melihat seluruh kertas A4.
              </p>
            </div>

            <div className="max-w-full overflow-x-auto rounded-lg border bg-muted/40 p-2.5 sm:p-5">
              {/* HALAMAN 1: NOTA A4 (794 x 1123 px) — Alur Vertikal Bersih ala Invoice Korporat */}
              {previewPage === 1 && (
                <div
                  ref={docRef}
                  style={{
                    width: "794px",
                    minHeight: "1123px",
                    backgroundColor: "#ffffff",
                    color: "#0f172a",
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    fontFamily:
                      "var(--font-jakarta), system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
                  }}
                  className="mx-auto shadow-sm"
                >
                  {/* Brand Accent Bar Tipis */}
                  <div
                    style={{
                      height: 5,
                      width: "100%",
                      background:
                        "linear-gradient(90deg, #1e293b 0%, #1e293b 80%, #d97706 80%, #d97706 100%)",
                      flexShrink: 0,
                    }}
                  />

                  <div
                    style={{
                      flex: 1,
                      display: "flex",
                      flexDirection: "column",
                      padding: "40px 48px 34px",
                    }}
                  >
                    {/* 1. HEADER: Brand (Kiri) & Judul Nota + Status (Kanan) */}
                    <div
                      className="flex items-start justify-between pb-6"
                      style={{ borderBottom: "1px solid #e2e8f0" }}
                    >
                      <div className="flex items-start gap-3.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/logo.svg"
                          alt="Kanal Tiga"
                          style={{
                            width: 50,
                            height: 50,
                            objectFit: "contain",
                            marginTop: 2,
                          }}
                        />
                        <div>
                          <div
                            style={{
                              fontSize: 20,
                              fontWeight: 800,
                              letterSpacing: "-0.02em",
                              color: "#0f172a",
                              lineHeight: 1.15,
                            }}
                          >
                            KANAL TIGA
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              color: "#334155",
                              marginTop: 3,
                            }}
                          >
                            {data.cabang?.nama_cabang ?? "Cabang Utama"}
                          </div>
                          {data.cabang?.alamat && (
                            <div
                              style={{
                                fontSize: 11,
                                color: "#64748b",
                                marginTop: 2,
                                maxWidth: 320,
                                lineHeight: 1.4,
                              }}
                            >
                              {data.cabang.alamat}
                            </div>
                          )}
                          {data.cabang?.no_telepon && (
                            <div
                              style={{
                                fontSize: 11,
                                color: "#64748b",
                                marginTop: 1,
                              }}
                            >
                              Telp/WA: {data.cabang.no_telepon}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-right">
                        <div
                          style={{
                            fontSize: 18,
                            fontWeight: 800,
                            letterSpacing: "0.05em",
                            color: "#0f172a",
                          }}
                        >
                          NOTA PENYEWAAN
                        </div>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: "#475569",
                            marginTop: 3,
                            fontFamily: "monospace",
                          }}
                        >
                          #{data.kode_pemesanan}
                        </div>
                        <div style={{ marginTop: 10 }}>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "3.5px 12px",
                              borderRadius: 5,
                              fontSize: 10.5,
                              fontWeight: 700,
                              letterSpacing: "0.05em",
                              backgroundColor: badgeStyle.bg,
                              color: badgeStyle.color,
                              border: `1px solid ${badgeStyle.border}`,
                            }}
                          >
                            {badgeStyle.label}
                          </span>
                        </div>
                        {lastPaymentDate && (
                          <div
                            style={{
                              fontSize: 10.5,
                              color: "#64748b",
                              marginTop: 5,
                            }}
                          >
                            Lunas: {formatTanggal(lastPaymentDate, "dd MMM yyyy")}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 2. INFO PENYEWA & PERIODE SEWA (Tanpa kotak berat, lega & mudah dipindai) */}
                    <div
                      className="grid grid-cols-2 gap-10 py-6"
                      style={{ fontSize: 12 }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: "0.08em",
                            color: "#64748b",
                            marginBottom: 8,
                          }}
                        >
                          Ditagihkan Kepada
                        </div>
                        <div
                          style={{
                            fontSize: 15,
                            fontWeight: 700,
                            color: "#0f172a",
                            lineHeight: 1.3,
                          }}
                        >
                          {data.nama_event || data.customer?.nama || "-"}
                        </div>
                        <div
                          style={{
                            color: "#334155",
                            marginTop: 4,
                            fontWeight: 500,
                          }}
                        >
                          PIC: {data.customer?.nama ?? "-"}
                          {data.posisi_pemesan ? ` (${data.posisi_pemesan})` : ""}
                        </div>
                        {data.customer?.instansi && (
                          <div style={{ color: "#475569", marginTop: 2 }}>
                            {data.customer.instansi}
                          </div>
                        )}
                        {data.customer?.kontak && (
                          <div style={{ color: "#475569", marginTop: 2 }}>
                            Telp/WA: {data.customer.kontak}
                          </div>
                        )}
                        {data.customer?.alamat && (
                          <div style={{ color: "#64748b", marginTop: 2 }}>
                            {data.customer.alamat}
                          </div>
                        )}
                      </div>

                      <div>
                        <div
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: "0.08em",
                            color: "#64748b",
                            marginBottom: 8,
                          }}
                        >
                          Periode &amp; Detail Sewa
                        </div>
                        <table
                          style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            fontSize: 12,
                          }}
                        >
                          <tbody>
                            <tr>
                              <td
                                style={{
                                  color: "#64748b",
                                  paddingBottom: 4,
                                  width: 72,
                                  verticalAlign: "top",
                                }}
                              >
                                Mulai
                              </td>
                              <td
                                style={{
                                  color: "#0f172a",
                                  fontWeight: 500,
                                  paddingBottom: 4,
                                }}
                              >
                                {formatTanggalLengkap(data.tanggal_mulai)}
                              </td>
                            </tr>
                            <tr>
                              <td
                                style={{
                                  color: "#64748b",
                                  paddingBottom: 4,
                                  verticalAlign: "top",
                                }}
                              >
                                Selesai
                              </td>
                              <td
                                style={{
                                  color: "#0f172a",
                                  fontWeight: 500,
                                  paddingBottom: 4,
                                }}
                              >
                                {formatTanggalLengkap(data.tanggal_selesai)}
                              </td>
                            </tr>
                            <tr>
                              <td
                                style={{
                                  color: "#64748b",
                                  paddingBottom: 4,
                                  verticalAlign: "top",
                                }}
                              >
                                Durasi
                              </td>
                              <td
                                style={{
                                  color: "#0f172a",
                                  fontWeight: 600,
                                  paddingBottom: 4,
                                }}
                              >
                                {durasiNota} hari
                                {hariTerlambat > 0 && (
                                  <span
                                    style={{
                                      color: "#78350f",
                                      fontWeight: 600,
                                      marginLeft: 5,
                                      fontSize: 11,
                                    }}
                                  >
                                    (+{hariTerlambat} hr terlambat · Total{" "}
                                    {durasiTotalAktual} hr)
                                  </span>
                                )}
                              </td>
                            </tr>
                            {data.lokasi_event && (
                              <tr>
                                <td
                                  style={{
                                    color: "#64748b",
                                    paddingBottom: 4,
                                    verticalAlign: "top",
                                  }}
                                >
                                  Lokasi
                                </td>
                                <td
                                  style={{
                                    color: "#334155",
                                    paddingBottom: 4,
                                  }}
                                >
                                  {data.lokasi_event}
                                </td>
                              </tr>
                            )}
                            {data.jaminan && (
                              <tr>
                                <td
                                  style={{
                                    color: "#64748b",
                                    verticalAlign: "top",
                                  }}
                                >
                                  Jaminan
                                </td>
                                <td style={{ color: "#334155" }}>
                                  {data.jaminan}
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* 3. TABEL RINCIAN ITEM */}
                    <div style={{ marginTop: 4 }}>
                      <table
                        style={{
                          width: "100%",
                          borderCollapse: "collapse",
                          fontSize: 12,
                        }}
                      >
                        <thead>
                          <tr
                            style={{
                              backgroundColor: "#f8fafc",
                              borderTop: "1px solid #cbd5e1",
                              borderBottom: "1px solid #cbd5e1",
                            }}
                          >
                            <th
                              style={{
                                textAlign: "left",
                                padding: "10px 12px",
                                fontWeight: 700,
                                fontSize: 10.5,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: "#475569",
                              }}
                            >
                              Item / Peralatan
                            </th>
                            <th
                              style={{
                                textAlign: "center",
                                padding: "10px 8px",
                                fontWeight: 700,
                                fontSize: 10.5,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: "#475569",
                                width: 76,
                              }}
                            >
                              Qty
                            </th>
                            <th
                              style={{
                                textAlign: "center",
                                padding: "10px 8px",
                                fontWeight: 700,
                                fontSize: 10.5,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: "#475569",
                                width: 76,
                              }}
                            >
                              Durasi
                            </th>
                            <th
                              style={{
                                textAlign: "right",
                                padding: "10px 12px",
                                fontWeight: 700,
                                fontSize: 10.5,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: "#475569",
                                width: 150,
                              }}
                            >
                              Harga / Hari
                            </th>
                            <th
                              style={{
                                textAlign: "right",
                                padding: "10px 12px",
                                fontWeight: 700,
                                fontSize: 10.5,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: "#475569",
                                width: 120,
                              }}
                            >
                              Subtotal
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {(data.pemesanan_item ?? []).map((item) => {
                            const hargaAsli = getItemHargaAsli(item);
                            const hargaJual = Number(
                              item.harga_satuan_dipakai || 0
                            );
                            const promoPct = calcDefaultDiscountPercent(
                              hargaAsli,
                              hargaJual
                            );
                            return (
                              <tr
                                key={item.id}
                                style={{ borderBottom: "1px solid #e2e8f0" }}
                              >
                                <td
                                  style={{
                                    padding: "11px 12px",
                                    fontWeight: 500,
                                  }}
                                >
                                  <div style={{ color: "#0f172a" }}>
                                    {item.produk?.nama_produk ?? "-"}
                                  </div>
                                  {Number(item.diskon_item || 0) > 0 && (
                                    <div
                                      style={{
                                        fontSize: 10.5,
                                        color: "#047857",
                                        marginTop: 2,
                                      }}
                                    >
                                      Potongan item: −
                                      {formatRupiah(Number(item.diskon_item))}
                                    </div>
                                  )}
                                </td>
                                <td
                                  style={{
                                    padding: "11px 8px",
                                    textAlign: "center",
                                    color: "#334155",
                                  }}
                                >
                                  {item.jumlah_unit} unit
                                </td>
                                <td
                                  style={{
                                    padding: "11px 8px",
                                    textAlign: "center",
                                    color: "#334155",
                                  }}
                                >
                                  {durasiNota} hari
                                </td>
                                <td
                                  style={{
                                    padding: "11px 12px",
                                    textAlign: "right",
                                  }}
                                >
                                  {promoPct > 0 ? (
                                    <div>
                                      <div
                                        style={{
                                          textDecoration: "line-through",
                                          color: "#94a3b8",
                                          fontSize: 10.5,
                                          lineHeight: 1.25,
                                        }}
                                      >
                                        {formatRupiah(hargaAsli)}
                                      </div>
                                      <div
                                        style={{
                                          fontWeight: 600,
                                          color: "#0f172a",
                                          marginTop: 2,
                                          whiteSpace: "nowrap",
                                        }}
                                      >
                                        {formatRupiah(hargaJual)}{" "}
                                        <span
                                          style={{
                                            fontSize: 10,
                                            fontWeight: 600,
                                            color: "#047857",
                                          }}
                                        >
                                          (−{promoPct}%)
                                        </span>
                                      </div>
                                    </div>
                                  ) : (
                                    <span style={{ color: "#0f172a" }}>
                                      {formatRupiah(hargaJual)}
                                    </span>
                                  )}
                                </td>
                                <td
                                  style={{
                                    padding: "11px 12px",
                                    textAlign: "right",
                                    fontWeight: 600,
                                    color: "#0f172a",
                                  }}
                                >
                                  {formatRupiah(Number(item.subtotal))}
                                </td>
                              </tr>
                            );
                          })}

                          {/* Baris Keterlambatan */}
                          {hariTerlambat > 0 && biayaKeterlambatan > 0 && (
                            <tr
                              style={{
                                backgroundColor: "#faf8f5",
                                borderBottom: "1px solid #e2e8f0",
                              }}
                            >
                              <td
                                style={{
                                  padding: "11px 12px",
                                  fontWeight: 600,
                                  color: "#0f172a",
                                }}
                              >
                                <div>
                                  Biaya Keterlambatan Pengembalian (+
                                  {hariTerlambat} hari)
                                </div>
                                {data.catatan_keterlambatan && (
                                  <div
                                    style={{
                                      fontSize: 10.5,
                                      fontWeight: 400,
                                      color: "#64748b",
                                      marginTop: 2,
                                    }}
                                  >
                                    Catatan: {data.catatan_keterlambatan}
                                  </div>
                                )}
                              </td>
                              <td
                                style={{
                                  padding: "11px 8px",
                                  textAlign: "center",
                                  color: "#64748b",
                                }}
                              >
                                —
                              </td>
                              <td
                                style={{
                                  padding: "11px 8px",
                                  textAlign: "center",
                                  fontWeight: 600,
                                  color: "#78350f",
                                }}
                              >
                                +{hariTerlambat} hari
                              </td>
                              <td
                                style={{
                                  padding: "11px 12px",
                                  textAlign: "right",
                                  color: "#475569",
                                }}
                              >
                                {formatRupiah(
                                  Math.round(biayaKeterlambatan / hariTerlambat)
                                )}
                              </td>
                              <td
                                style={{
                                  padding: "11px 12px",
                                  textAlign: "right",
                                  fontWeight: 700,
                                  color: "#78350f",
                                }}
                              >
                                {formatRupiah(biayaKeterlambatan)}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* 4. RINGKASAN TOTAL (Menyatu lurus di bawah kanan tabel, rapi & anti-wrap) */}
                    <div
                      className="flex justify-end"
                      style={{ marginTop: 16 }}
                    >
                      <div style={{ width: 390, fontSize: 12 }}>
                        {totalDiskonTarif > 0 ? (
                          <>
                            <div
                              className="flex items-baseline justify-between gap-4"
                              style={{ padding: "5px 12px" }}
                            >
                              <span style={{ color: "#64748b" }}>
                                Harga Normal
                              </span>
                              <span
                                style={{
                                  color: "#94a3b8",
                                  textDecoration: "line-through",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {formatRupiah(subtotalHargaAsli)}
                              </span>
                            </div>
                            <div
                              className="flex items-baseline justify-between gap-4"
                              style={{ padding: "5px 12px" }}
                            >
                              <span style={{ color: "#475569" }}>
                                {tarifDiscountLabel}
                              </span>
                              <span
                                style={{
                                  fontWeight: 600,
                                  color: "#047857",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                − {formatRupiah(totalDiskonTarif)}
                              </span>
                            </div>
                          </>
                        ) : (
                          <div
                            className="flex items-baseline justify-between gap-4"
                            style={{ padding: "5px 12px" }}
                          >
                            <span style={{ color: "#64748b" }}>
                              Subtotal Sewa
                            </span>
                            <span
                              style={{
                                fontWeight: 600,
                                color: "#0f172a",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {formatRupiah(subtotalBruto)}
                            </span>
                          </div>
                        )}

                        {diskon > 0 && (
                          <div
                            className="flex items-baseline justify-between gap-4"
                            style={{ padding: "5px 12px" }}
                          >
                            <span style={{ color: "#475569" }}>
                              {data.jenis_diskon
                                ? (DISKON_LABEL[data.jenis_diskon] ??
                                  "Diskon Tambahan")
                                : "Diskon Tambahan"}
                            </span>
                            <span
                              style={{
                                fontWeight: 600,
                                color: "#047857",
                                whiteSpace: "nowrap",
                              }}
                            >
                              − {formatRupiah(diskon)}
                            </span>
                          </div>
                        )}

                        {biayaKeterlambatan > 0 && (
                          <div
                            className="flex items-baseline justify-between gap-4"
                            style={{ padding: "5px 12px" }}
                          >
                            <span style={{ color: "#92400e" }}>
                              Biaya Keterlambatan (+{hariTerlambat} hr)
                            </span>
                            <span
                              style={{
                                fontWeight: 600,
                                color: "#92400e",
                                whiteSpace: "nowrap",
                              }}
                            >
                              + {formatRupiah(biayaKeterlambatan)}
                            </span>
                          </div>
                        )}

                        <div
                          className="flex items-baseline justify-between gap-4"
                          style={{
                            marginTop: 8,
                            padding: "11px 12px",
                            borderTop: "1.5px solid #0f172a",
                            borderBottom: "1px solid #e2e8f0",
                            fontSize: 14.5,
                            fontWeight: 800,
                            color: "#0f172a",
                          }}
                        >
                          <span>Total Tagihan</span>
                          <span style={{ whiteSpace: "nowrap" }}>
                            {formatRupiah(totalTagihan)}
                          </span>
                        </div>

                        <div
                          className="flex items-baseline justify-between gap-4"
                          style={{ padding: "8px 12px 4px" }}
                        >
                          <span style={{ color: "#475569" }}>
                            Total Terbayar
                          </span>
                          <span
                            style={{
                              fontWeight: 600,
                              color: totalTerbayar > 0 ? "#047857" : "#0f172a",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {formatRupiah(totalTerbayar)}
                          </span>
                        </div>

                        <div
                          className="flex items-baseline justify-between gap-4"
                          style={{
                            padding: "4px 12px 8px",
                            fontWeight: 700,
                            color: sisaTagihan > 0 ? "#b45309" : "#0f172a",
                          }}
                        >
                          <span>Sisa Tagihan</span>
                          <span style={{ whiteSpace: "nowrap" }}>
                            {formatRupiah(sisaTagihan)}
                          </span>
                        </div>

                        {totalHemat > 0 && (
                          <div
                            className="flex items-center justify-between gap-4"
                            style={{
                              marginTop: 4,
                              padding: "7px 12px",
                              borderRadius: 6,
                              backgroundColor: "#f0fdf4",
                              border: "1px solid #dcfce7",
                              fontSize: 11.5,
                              color: "#166534",
                            }}
                          >
                            <span>
                              Total hemat Anda
                              {totalHematPct > 0 ? ` (${totalHematPct}%)` : ""}
                            </span>
                            <span
                              style={{
                                fontWeight: 700,
                                whiteSpace: "nowrap",
                              }}
                            >
                              {formatRupiah(totalHemat)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 5. RIWAYAT PEMBAYARAN (Tabel Ringkas Full-Width ala DomaiNesia) */}
                    <div style={{ marginTop: 28 }}>
                      <div
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.08em",
                          color: "#64748b",
                          marginBottom: 8,
                        }}
                      >
                        Riwayat Pembayaran
                      </div>
                      <table
                        style={{
                          width: "100%",
                          borderCollapse: "collapse",
                          fontSize: 11.5,
                        }}
                      >
                        <thead>
                          <tr
                            style={{
                              backgroundColor: "#f8fafc",
                              borderTop: "1px solid #cbd5e1",
                              borderBottom: "1px solid #cbd5e1",
                            }}
                          >
                            <th
                              style={{
                                textAlign: "left",
                                padding: "7px 12px",
                                fontWeight: 700,
                                fontSize: 10,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: "#475569",
                              }}
                            >
                              Tanggal
                            </th>
                            <th
                              style={{
                                textAlign: "left",
                                padding: "7px 12px",
                                fontWeight: 700,
                                fontSize: 10,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: "#475569",
                              }}
                            >
                              Keterangan
                            </th>
                            <th
                              style={{
                                textAlign: "left",
                                padding: "7px 12px",
                                fontWeight: 700,
                                fontSize: 10,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: "#475569",
                              }}
                            >
                              Metode
                            </th>
                            <th
                              style={{
                                textAlign: "right",
                                padding: "7px 12px",
                                fontWeight: 700,
                                fontSize: 10,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: "#475569",
                              }}
                            >
                              Nominal
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {validPayments.length === 0 ? (
                            <tr style={{ borderBottom: "1px solid #e2e8f0" }}>
                              <td
                                colSpan={4}
                                style={{
                                  padding: "10px 12px",
                                  color: "#64748b",
                                  fontStyle: "italic",
                                  textAlign: "center",
                                }}
                              >
                                Belum ada pembayaran tercatat.
                              </td>
                            </tr>
                          ) : (
                            validPayments.map((p) => (
                              <tr
                                key={p.id}
                                style={{ borderBottom: "1px solid #e2e8f0" }}
                              >
                                <td
                                  style={{
                                    padding: "8px 12px",
                                    color: "#334155",
                                  }}
                                >
                                  {formatTanggalLengkap(p.tanggal_bayar)}
                                </td>
                                <td
                                  style={{
                                    padding: "8px 12px",
                                    fontWeight: 500,
                                    color: "#0f172a",
                                  }}
                                >
                                  {JENIS_BAYAR_LABEL[p.jenis_pembayaran] ??
                                    p.jenis_pembayaran}
                                </td>
                                <td
                                  style={{
                                    padding: "8px 12px",
                                    color: "#475569",
                                  }}
                                >
                                  {p.metode_pembayaran
                                    ? p.metode_pembayaran.toUpperCase()
                                    : "-"}
                                </td>
                                <td
                                  style={{
                                    padding: "8px 12px",
                                    textAlign: "right",
                                    fontWeight: 600,
                                    color: "#0f172a",
                                  }}
                                >
                                  {formatRupiah(Number(p.nominal))}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* 6. CATATAN PEMESANAN (Jika ada) */}
                    {data.catatan && (
                      <div style={{ marginTop: 18, fontSize: 11.5 }}>
                        <span style={{ fontWeight: 700, color: "#334155" }}>
                          Catatan Pemesanan:{" "}
                        </span>
                        <span style={{ color: "#475569" }}>{data.catatan}</span>
                      </div>
                    )}

                    {/* 7. FOOTER A4 (Menempel Rapi di Bawah) */}
                    <div style={{ marginTop: "auto", paddingTop: 28 }}>
                      <div
                        style={{
                          paddingTop: 12,
                          borderTop: "1px solid #e2e8f0",
                          fontSize: 10.5,
                          color: "#64748b",
                          lineHeight: 1.55,
                        }}
                      >
                        <div>
                          Keterlambatan pengembalian, kerusakan, dan kehilangan
                          unit dikenakan biaya sesuai ketentuan Kanal Tiga.
                          Ketentuan lengkap:{" "}
                          <span
                            style={{
                              color: "#1d4ed8",
                              textDecoration: "underline",
                              fontWeight: 500,
                            }}
                          >
                            {NOTA_POLICY_URL}
                          </span>
                        </div>
                        <div
                          style={{
                            marginTop: 6,
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 12,
                          }}
                        >
                          <span>
                            Terima kasih telah mempercayakan kebutuhan peralatan
                            Anda kepada Kanal Tiga.
                          </span>
                          <span
                            style={{
                              fontWeight: 500,
                              color: "#475569",
                              textAlign: "right",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {downloaderStampText}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* PRATINJAU HALAMAN 2: NOTES / SYARAT & KETENTUAN (PDF) */}
              {previewPage === 2 && (
                <div
                  style={{
                    width: "794px",
                    minHeight: "1123px",
                    backgroundColor: "#ffffff",
                    color: "#0f172a",
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    fontFamily:
                      "var(--font-jakarta), system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
                  }}
                  className="mx-auto shadow-sm"
                >
                  {/* Brand Accent Bar Tipis */}
                  <div
                    style={{
                      height: 5,
                      width: "100%",
                      background:
                        "linear-gradient(90deg, #1e293b 0%, #1e293b 80%, #d97706 80%, #d97706 100%)",
                      flexShrink: 0,
                    }}
                  />

                  <div
                    style={{
                      flex: 1,
                      display: "flex",
                      flexDirection: "column",
                      padding: "40px 52px 34px",
                    }}
                  >
                    {/* Header Kecil */}
                    <div
                      className="flex items-start justify-between pb-4"
                      style={{ borderBottom: "1px solid #e2e8f0" }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize: 16,
                            fontWeight: 800,
                            color: "#0f172a",
                          }}
                        >
                          KANAL TIGA
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: "#64748b",
                            marginTop: 2,
                          }}
                        >
                          {data.cabang?.nama_cabang
                            ? `${data.cabang.nama_cabang} — Syarat & Ketentuan Penyewaan`
                            : "Syarat & Ketentuan Penyewaan"}
                        </div>
                      </div>
                      <div className="text-right">
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: "#475569",
                            fontFamily: "monospace",
                          }}
                        >
                          NOTA #{data.kode_pemesanan}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: "#64748b",
                            marginTop: 2,
                          }}
                        >
                          {data.nama_event || data.customer?.nama || ""}
                        </div>
                      </div>
                    </div>

                    {/* Judul Notes */}
                    <div style={{ marginTop: 28 }}>
                      <div
                        style={{
                          fontSize: 18,
                          fontWeight: 800,
                          color: "#0f172a",
                        }}
                      >
                        Notes / Syarat &amp; Ketentuan
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "#64748b",
                          marginTop: 4,
                        }}
                      >
                        Mohon perhatikan ketentuan penyewaan peralatan Kanal
                        Tiga berikut ini:
                      </div>
                    </div>

                    {/* Daftar Poin */}
                    <ol
                      style={{
                        marginTop: 22,
                        paddingLeft: 0,
                        listStyle: "none",
                        display: "flex",
                        flexDirection: "column",
                        gap: 14,
                        fontSize: 12.5,
                        lineHeight: 1.6,
                        color: "#334155",
                      }}
                    >
                      {NOTA_TERMS_NOTES.map((note, idx) => (
                        <li
                          key={idx}
                          style={{
                            display: "flex",
                            gap: 10,
                            alignItems: "flex-start",
                          }}
                        >
                          <span
                            style={{
                              fontWeight: 700,
                              color: "#0f172a",
                              minWidth: 20,
                            }}
                          >
                            {idx + 1}.
                          </span>
                          <span>{note}</span>
                        </li>
                      ))}

                      <li
                        style={{
                          display: "flex",
                          gap: 10,
                          alignItems: "flex-start",
                        }}
                      >
                        <span
                          style={{
                            fontWeight: 700,
                            color: "#0f172a",
                            minWidth: 20,
                          }}
                        >
                          {NOTA_TERMS_NOTES.length + 1}.
                        </span>
                        <div>
                          <div>
                            Untuk membaca syarat, ketentuan, dan kebijakan
                            privasi lengkap silakan kunjungi halaman berikut:
                          </div>
                          <a
                            href={NOTA_POLICY_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: "inline-block",
                              marginTop: 4,
                              color: "#1d4ed8",
                              fontWeight: 600,
                              textDecoration: "underline",
                            }}
                          >
                            {NOTA_POLICY_URL}
                          </a>
                        </div>
                      </li>
                    </ol>

                    {/* Info Kontak Cabang */}
                    {(data.cabang?.no_telepon || data.cabang?.nama_cabang) && (
                      <div
                        style={{
                          marginTop: 28,
                          backgroundColor: "#f8fafc",
                          border: "1px solid #e2e8f0",
                          borderRadius: 6,
                          padding: "14px 16px",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: "#0f172a",
                          }}
                        >
                          Butuh Bantuan atau Perpanjangan Sewa?
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: "#475569",
                            marginTop: 4,
                          }}
                        >
                          {data.cabang?.no_telepon
                            ? `Hubungi ${data.cabang.nama_cabang || "Kanal Tiga"} melalui Telp/WA: ${data.cabang.no_telepon}`
                            : `Hubungi admin ${data.cabang?.nama_cabang || "Kanal Tiga"} sebelum batas waktu pengembalian berakhir.`}
                        </div>
                      </div>
                    )}

                    {/* Footer Halaman 2 */}
                    <div
                      style={{
                        marginTop: "auto",
                        paddingTop: 16,
                        borderTop: "1px solid #e2e8f0",
                        fontSize: 11,
                        color: "#64748b",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span>{downloaderStampText}</span>
                      <span>Halaman 2 dari 2</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
