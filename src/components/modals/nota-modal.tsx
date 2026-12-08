"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah, formatTanggalLengkap } from "@/lib/formatters";
import { downloadElementAsJpg, downloadElementAsPdf } from "@/lib/document-export";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileDown, ImageDown, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface NotaBookingData {
  id: string;
  kode_pemesanan: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  durasi_hari: number;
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
    harga_satuan_dipakai: number;
    diskon_item?: number | null;
    subtotal: number;
    produk: {
      nama_produk: string;
      kode_produk: string;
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
  nominal: "Diskon Nominal",
  persen: "Diskon Persen",
  sponsor: "Sponsor",
  media_partner: "Media Partner",
};

export function NotaModal({ pemesananId, open, onOpenChange }: NotaModalProps) {
  const docRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "jpg" | null>(null);
  const [data, setData] = useState<NotaBookingData | null>(null);

  useEffect(() => {
    if (!open || !pemesananId) return;
    let cancelled = false;
    const supabase = createClient();

    const load = async () => {
      setLoading(true);
      const { data: res, error } = await supabase
        .from("pemesanan")
        .select(
          `id, kode_pemesanan, tanggal_mulai, tanggal_selesai, durasi_hari,
           subtotal_sebelum_diskon, jenis_diskon, nominal_diskon, total_biaya, total_dibayar, status,
           nama_event, lokasi_event, posisi_pemesan, jaminan, catatan,
           cabang(nama_cabang, kode_cabang, alamat, no_telepon),
           customer(nama, kontak, email, alamat, instansi),
           pemesanan_item(id, jumlah_unit, harga_satuan_dipakai, diskon_item, subtotal, produk(nama_produk, kode_produk)),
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

  const handleDownloadPdf = async () => {
    if (!docRef.current || !data) return;
    setExporting("pdf");
    try {
      await downloadElementAsPdf(docRef.current, `Nota_${data.kode_pemesanan}`);
      toast.success("Nota PDF berhasil diunduh");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengekspor Nota PDF"
      );
    } finally {
      setExporting(null);
    }
  };

  const handleDownloadJpg = async () => {
    if (!docRef.current || !data) return;
    setExporting("jpg");
    try {
      await downloadElementAsJpg(docRef.current, `Nota_${data.kode_pemesanan}`);
      toast.success("Nota JPG berhasil diunduh");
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
  const totalTagihan = Number(data?.total_biaya || 0);
  const sisaTagihan = Math.max(0, totalTagihan - totalTerbayar);

  const badgeStyle =
    totalTagihan === 0 || sisaTagihan === 0
      ? { label: "LUNAS", bg: "#dcfce7", color: "#15803d" }
      : totalTerbayar > 0
        ? { label: "DP / TERBAYAR SEBAGIAN", bg: "#fef3c7", color: "#b45309" }
        : { label: "BELUM BAYAR", bg: "#fee2e2", color: "#b91c1c" };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-4xl max-h-[92vh] overflow-y-auto p-5 sm:p-6">
        <DialogHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pr-8">
            <div className="min-w-0">
              <DialogTitle>Nota Penyewaan</DialogTitle>
              <DialogDescription className="mt-0.5">
                {data
                  ? `Pratinjau dokumen resmi ${data.kode_pemesanan} — unduh dalam format PDF atau JPG.`
                  : "Memuat pratinjau nota..."}
              </DialogDescription>
            </div>
            {data && (
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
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
          <div className="overflow-x-auto rounded-lg border bg-muted/30 p-3 sm:p-5">
            {/* Printable white canvas (fixed width for consistent PDF/JPG layout) */}
            <div
              ref={docRef}
              style={{
                width: "720px",
                backgroundColor: "#ffffff",
                color: "#0f172a",
                fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
              }}
              className="mx-auto rounded-md border border-slate-200 p-8 shadow-sm"
            >
              {/* Header */}
              <div
                className="flex items-start justify-between pb-5"
                style={{ borderBottom: "2px solid #0f172a" }}
              >
                <div className="flex items-center gap-3.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/logo.svg"
                    alt="Kanal Tiga"
                    style={{ width: 44, height: 44 }}
                  />
                  <div>
                    <div
                      style={{
                        fontSize: 20,
                        fontWeight: 800,
                        letterSpacing: "-0.02em",
                        color: "#0f172a",
                      }}
                    >
                      KANAL TIGA
                    </div>
                    <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>
                      {data.cabang?.nama_cabang ?? "Cabang Utama"}
                    </div>
                    {data.cabang?.alamat && (
                      <div style={{ fontSize: 11, color: "#64748b", marginTop: 1 }}>
                        {data.cabang.alamat}
                      </div>
                    )}
                    {data.cabang?.no_telepon && (
                      <div style={{ fontSize: 11, color: "#64748b" }}>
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
                      letterSpacing: "0.04em",
                      color: "#0f172a",
                    }}
                  >
                    NOTA PENYEWAAN
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: "#334155",
                      marginTop: 2,
                      fontFamily: "monospace",
                    }}
                  >
                    {data.kode_pemesanan}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <span
                      style={{
                        display: "inline-block",
                        padding: "3px 10px",
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 700,
                        backgroundColor: badgeStyle.bg,
                        color: badgeStyle.color,
                      }}
                    >
                      {badgeStyle.label}
                    </span>
                  </div>
                </div>
              </div>

              {/* Customer & Event Info */}
              <div className="grid grid-cols-2 gap-6 py-5" style={{ fontSize: 12 }}>
                <div>
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                      color: "#64748b",
                      marginBottom: 6,
                    }}
                  >
                    Data Penyewa
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>
                    {data.customer?.nama ?? "-"}
                  </div>
                  {data.customer?.instansi && (
                    <div style={{ color: "#334155", marginTop: 2 }}>
                      Instansi: {data.customer.instansi}
                      {data.posisi_pemesan ? ` (${data.posisi_pemesan})` : ""}
                    </div>
                  )}
                  {data.customer?.kontak && (
                    <div style={{ color: "#334155", marginTop: 2 }}>
                      Telp/WA: {data.customer.kontak}
                    </div>
                  )}
                  {data.customer?.alamat && (
                    <div style={{ color: "#475569", marginTop: 2 }}>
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
                      letterSpacing: "0.06em",
                      color: "#64748b",
                      marginBottom: 6,
                    }}
                  >
                    Detail Acara &amp; Periode Sewa
                  </div>
                  {data.nama_event && (
                    <div style={{ fontWeight: 600, color: "#0f172a" }}>
                      Acara: {data.nama_event}
                    </div>
                  )}
                  {data.lokasi_event && (
                    <div style={{ color: "#334155", marginTop: 2 }}>
                      Lokasi: {data.lokasi_event}
                    </div>
                  )}
                  <div style={{ color: "#334155", marginTop: 2 }}>
                    Mulai: {formatTanggalLengkap(data.tanggal_mulai)}
                  </div>
                  <div style={{ color: "#334155", marginTop: 1 }}>
                    Selesai: {formatTanggalLengkap(data.tanggal_selesai)}
                  </div>
                  {data.jaminan && (
                    <div style={{ color: "#334155", marginTop: 2 }}>
                      Jaminan: {data.jaminan}
                    </div>
                  )}
                </div>
              </div>

              {/* Items Table */}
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
                          padding: "8px 10px",
                          fontWeight: 700,
                          color: "#334155",
                        }}
                      >
                        Item / Peralatan
                      </th>
                      <th
                        style={{
                          textAlign: "center",
                          padding: "8px 8px",
                          fontWeight: 700,
                          color: "#334155",
                        }}
                      >
                        Qty
                      </th>
                      <th
                        style={{
                          textAlign: "center",
                          padding: "8px 8px",
                          fontWeight: 700,
                          color: "#334155",
                        }}
                      >
                        Durasi
                      </th>
                      <th
                        style={{
                          textAlign: "right",
                          padding: "8px 10px",
                          fontWeight: 700,
                          color: "#334155",
                        }}
                      >
                        Harga / Hari
                      </th>
                      <th
                        style={{
                          textAlign: "right",
                          padding: "8px 10px",
                          fontWeight: 700,
                          color: "#334155",
                        }}
                      >
                        Subtotal
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.pemesanan_item ?? []).map((item) => (
                      <tr
                        key={item.id}
                        style={{ borderBottom: "1px solid #e2e8f0" }}
                      >
                        <td style={{ padding: "8px 10px", fontWeight: 500 }}>
                          <div>{item.produk?.nama_produk ?? "-"}</div>
                          {Number(item.diskon_item || 0) > 0 && (
                            <div style={{ fontSize: 10.5, color: "#b91c1c" }}>
                              Diskon item: −{formatRupiah(Number(item.diskon_item))}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: "8px 8px", textAlign: "center" }}>
                          {item.jumlah_unit} unit
                        </td>
                        <td style={{ padding: "8px 8px", textAlign: "center" }}>
                          {data.durasi_hari} hari
                        </td>
                        <td style={{ padding: "8px 10px", textAlign: "right" }}>
                          {formatRupiah(Number(item.harga_satuan_dipakai))}
                        </td>
                        <td
                          style={{
                            padding: "8px 10px",
                            textAlign: "right",
                            fontWeight: 600,
                          }}
                        >
                          {formatRupiah(Number(item.subtotal))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals & Payment History */}
              <div className="grid grid-cols-2 gap-6" style={{ marginTop: 18 }}>
                {/* Left: Payment History */}
                <div style={{ fontSize: 11.5 }}>
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                      color: "#64748b",
                      marginBottom: 6,
                    }}
                  >
                    Riwayat Pembayaran Valid
                  </div>
                  {validPayments.length === 0 ? (
                    <div style={{ color: "#64748b", fontStyle: "italic" }}>
                      Belum ada pembayaran tercatat.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {validPayments.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between"
                          style={{
                            padding: "5px 8px",
                            backgroundColor: "#f8fafc",
                            borderRadius: 4,
                            border: "1px solid #e2e8f0",
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, color: "#0f172a" }}>
                              {JENIS_BAYAR_LABEL[p.jenis_pembayaran] ??
                                p.jenis_pembayaran}
                              {p.metode_pembayaran
                                ? ` (${p.metode_pembayaran.toUpperCase()})`
                                : ""}
                            </div>
                            <div style={{ fontSize: 10.5, color: "#64748b" }}>
                              {formatTanggalLengkap(p.tanggal_bayar)}
                            </div>
                          </div>
                          <div style={{ fontWeight: 700, color: "#15803d" }}>
                            {formatRupiah(Number(p.nominal))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {data.catatan && (
                    <div style={{ marginTop: 12 }}>
                      <div
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.06em",
                          color: "#64748b",
                          marginBottom: 3,
                        }}
                      >
                        Catatan
                      </div>
                      <div style={{ color: "#475569" }}>{data.catatan}</div>
                    </div>
                  )}
                </div>

                {/* Right: Financial Summary */}
                <div
                  style={{
                    backgroundColor: "#f8fafc",
                    border: "1px solid #cbd5e1",
                    borderRadius: 6,
                    padding: "12px 14px",
                    fontSize: 12,
                    alignSelf: "start",
                  }}
                >
                  <div className="flex justify-between py-1">
                    <span style={{ color: "#475569" }}>Subtotal</span>
                    <span style={{ fontWeight: 600 }}>
                      {formatRupiah(subtotalBruto)}
                    </span>
                  </div>
                  {diskon > 0 && (
                    <div className="flex justify-between py-1">
                      <span style={{ color: "#475569" }}>
                        {data.jenis_diskon
                          ? (DISKON_LABEL[data.jenis_diskon] ?? "Diskon")
                          : "Diskon"}
                      </span>
                      <span style={{ fontWeight: 600, color: "#b91c1c" }}>
                        − {formatRupiah(diskon)}
                      </span>
                    </div>
                  )}
                  <div
                    className="flex justify-between py-2 mt-1"
                    style={{
                      borderTop: "1px solid #cbd5e1",
                      fontSize: 14,
                      fontWeight: 800,
                    }}
                  >
                    <span>Total Tagihan</span>
                    <span>{formatRupiah(totalTagihan)}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span style={{ color: "#15803d", fontWeight: 600 }}>
                      Total Terbayar
                    </span>
                    <span style={{ color: "#15803d", fontWeight: 700 }}>
                      {formatRupiah(totalTerbayar)}
                    </span>
                  </div>
                  <div
                    className="flex justify-between pt-2 mt-1"
                    style={{
                      borderTop: "1px dashed #cbd5e1",
                      fontWeight: 700,
                      color: sisaTagihan > 0 ? "#b45309" : "#15803d",
                    }}
                  >
                    <span>Sisa Tagihan</span>
                    <span>{formatRupiah(sisaTagihan)}</span>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div
                style={{
                  marginTop: 28,
                  paddingTop: 12,
                  borderTop: "1px solid #e2e8f0",
                  fontSize: 11,
                  color: "#64748b",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span>
                  Terima kasih telah mempercayakan kebutuhan peralatan Anda kepada
                  Kanal Tiga.
                </span>
                <span>Dokumen resmi dicetak dari sistem Kanal Tiga</span>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
