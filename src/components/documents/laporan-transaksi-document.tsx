"use client";

import { forwardRef } from "react";
import { formatRupiah, formatTanggal } from "@/lib/formatters";
import type { BensinDistribusiItem, RekapPerAkunItem } from "@/lib/finance-utils";

export interface LaporanTransaksiDocProps {
  kodePemesanan: string;
  tanggalTransaksi: string;
  namaCustomer: string;
  namaCabang: string;
  namaAcara?: string | null;
  pendapatanKotor: number;
  biayaOperasional: number;
  totalPendapatan: number;
  persenGaji?: number;
  persenDividen?: number;
  persenKas?: number;
  poolGaji45: number;
  poolDividen50: number;
  alokasiKas5: number;
  statusPembayaran: string;
  gajiList: Array<{
    id: string;
    namaKaryawan: string;
    jabatan: string | null;
    persentaseAwal: number;
    persentase: number;
    nominal: number;
    sudahDibayar: boolean;
    alasanPerubahan: string | null;
  }>;
  bensinList: BensinDistribusiItem[];
  dividenList: Array<{
    id: string;
    namaProduk: string;
    namaPemilik: string;
    persentaseAwal: number;
    persentaseFinal: number;
    nominal: number;
    sudahDibayar: boolean;
    alasanPerubahan: string | null;
  }>;
  rekapPerAkun: RekapPerAkunItem[];
}

const STATUS_LABEL: Record<string, { label: string; bg: string; color: string }> = {
  lunas: { label: "LUNAS", bg: "#dcfce7", color: "#15803d" },
  sebagian_dibayar: { label: "SEBAGIAN DIBAYAR", bg: "#fef3c7", color: "#b45309" },
  belum_dibayar: { label: "BELUM DIBAYAR", bg: "#fee2e2", color: "#b91c1c" },
};

export const LaporanTransaksiDocument = forwardRef<
  HTMLDivElement,
  LaporanTransaksiDocProps
>(function LaporanTransaksiDocument(props, ref) {
  const badge =
    STATUS_LABEL[props.statusPembayaran] ?? STATUS_LABEL.belum_dibayar;
  const pGaji = props.persenGaji ?? 45;
  const pDividen = props.persenDividen ?? 50;
  const pKas = props.persenKas ?? 5;

  return (
    <div
      ref={ref}
      style={{
        width: "740px",
        backgroundColor: "#ffffff",
        color: "#0f172a",
        fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
        padding: "32px",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          paddingBottom: 16,
          borderBottom: "2px solid #0f172a",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="Kanal Tiga" style={{ width: 40, height: 40 }} />
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#0f172a" }}>
              KANAL TIGA
            </div>
            <div style={{ fontSize: 11.5, color: "#475569" }}>
              Laporan Keuangan &amp; Pembagian Hasil Internal
            </div>
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 15, fontWeight: 800, fontFamily: "monospace" }}>
            {props.kodePemesanan}
          </div>
          <div style={{ fontSize: 11.5, color: "#475569", marginTop: 2 }}>
            Tanggal: {formatTanggal(props.tanggalTransaksi)}
          </div>
          <div style={{ marginTop: 6 }}>
            <span
              style={{
                display: "inline-block",
                padding: "2px 10px",
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 700,
                backgroundColor: badge.bg,
                color: badge.color,
              }}
            >
              {badge.label}
            </span>
          </div>
        </div>
      </div>

      {/* Info Ringkas */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
          padding: "14px 0",
          fontSize: 12,
          borderBottom: "1px solid #e2e8f0",
        }}
      >
        <div>
          <span style={{ color: "#64748b" }}>Customer: </span>
          <strong>{props.namaCustomer}</strong>
          {props.namaAcara && (
            <div style={{ color: "#475569", marginTop: 2 }}>
              Acara: {props.namaAcara}
            </div>
          )}
        </div>
        <div style={{ textAlign: "right" }}>
          <span style={{ color: "#64748b" }}>Cabang: </span>
          <strong>{props.namaCabang}</strong>
        </div>
      </div>

      {/* Ringkasan Keuangan 45 / 50 / 5 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 10,
          marginTop: 16,
        }}
      >
        <div
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: 6,
            padding: "10px 12px",
            backgroundColor: "#f8fafc",
          }}
        >
          <div style={{ fontSize: 10, color: "#64748b", fontWeight: 700 }}>
            DASAR PEMBAGIAN
          </div>
          <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4 }}>
            {formatRupiah(props.totalPendapatan)}
          </div>
          <div style={{ fontSize: 10, color: "#64748b", marginTop: 3 }}>
            Kotor {formatRupiah(props.pendapatanKotor)}
            {props.biayaOperasional > 0
              ? ` − Biaya ${formatRupiah(props.biayaOperasional)}`
              : ""}
          </div>
        </div>
        <div
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: 6,
            padding: "10px 12px",
          }}
        >
          <div style={{ fontSize: 10, color: "#64748b", fontWeight: 700 }}>
            POOL GAJI ({pGaji}%)
          </div>
          <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4 }}>
            {formatRupiah(props.poolGaji45)}
          </div>
        </div>
        <div
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: 6,
            padding: "10px 12px",
          }}
        >
          <div style={{ fontSize: 10, color: "#64748b", fontWeight: 700 }}>
            DIVIDEN ({pDividen}%)
          </div>
          <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4 }}>
            {formatRupiah(props.poolDividen50)}
          </div>
        </div>
        <div
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: 6,
            padding: "10px 12px",
          }}
        >
          <div style={{ fontSize: 10, color: "#64748b", fontWeight: 700 }}>
            KAS BISNIS ({pKas}%)
          </div>
          <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4, color: "#0369a1" }}>
            {formatRupiah(props.alokasiKas5)}
          </div>
        </div>
      </div>

      {/* Distribusi Gaji + Reimburse Bensin */}
      <div style={{ marginTop: 20 }}>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
          1. Distribusi Gaji Karyawan ({pGaji}%) &amp; Reimburse Bensin
        </div>
        <table
          style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}
        >
          <thead>
            <tr
              style={{
                backgroundColor: "#f8fafc",
                borderTop: "1px solid #cbd5e1",
                borderBottom: "1px solid #cbd5e1",
              }}
            >
              <th style={{ textAlign: "left", padding: "6px 8px" }}>Penerima</th>
              <th style={{ textAlign: "left", padding: "6px 8px" }}>Komponen</th>
              <th style={{ textAlign: "center", padding: "6px 8px" }}>Porsi</th>
              <th style={{ textAlign: "right", padding: "6px 8px" }}>Nominal</th>
              <th style={{ textAlign: "center", padding: "6px 8px" }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {props.gajiList.map((g) => (
              <tr key={g.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                <td style={{ padding: "6px 8px", fontWeight: 600 }}>
                  {g.namaKaryawan}
                  {g.alasanPerubahan && (
                    <div style={{ fontSize: 10, color: "#b45309", fontWeight: 400 }}>
                      Diubah: {g.persentaseAwal}% → {g.persentase}% ({g.alasanPerubahan})
                    </div>
                  )}
                </td>
                <td style={{ padding: "6px 8px", color: "#475569" }}>
                  Gaji{g.jabatan ? ` (${g.jabatan})` : ""}
                </td>
                <td style={{ padding: "6px 8px", textAlign: "center" }}>
                  {g.persentase}%
                </td>
                <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 600 }}>
                  {formatRupiah(g.nominal)}
                </td>
                <td
                  style={{
                    padding: "6px 8px",
                    textAlign: "center",
                    fontWeight: 600,
                    color: g.sudahDibayar ? "#15803d" : "#b45309",
                  }}
                >
                  {g.sudahDibayar ? "Dibayar" : "Belum"}
                </td>
              </tr>
            ))}
            {props.bensinList.map((b) => (
              <tr
                key={b.id}
                style={{
                  borderBottom: "1px solid #e2e8f0",
                  backgroundColor: "#fffbeb",
                }}
              >
                <td style={{ padding: "6px 8px", fontWeight: 600 }}>
                  {b.karyawan?.nama_karyawan ?? "Pengantar"}
                </td>
                <td style={{ padding: "6px 8px", color: "#92400e" }}>
                  Reimburse Bensin (Potong Omzet)
                </td>
                <td style={{ padding: "6px 8px", textAlign: "center" }}>—</td>
                <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 600 }}>
                  {formatRupiah(Number(b.nominal))}
                </td>
                <td
                  style={{
                    padding: "6px 8px",
                    textAlign: "center",
                    fontWeight: 600,
                    color: b.sudah_dibayar ? "#15803d" : "#b45309",
                  }}
                >
                  {b.sudah_dibayar ? "Dibayar" : "Belum"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Distribusi Dividen */}
      <div style={{ marginTop: 20 }}>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
          2. Distribusi Dividen Pemilik Modal ({pDividen}%)
        </div>
        <table
          style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}
        >
          <thead>
            <tr
              style={{
                backgroundColor: "#f8fafc",
                borderTop: "1px solid #cbd5e1",
                borderBottom: "1px solid #cbd5e1",
              }}
            >
              <th style={{ textAlign: "left", padding: "6px 8px" }}>Produk</th>
              <th style={{ textAlign: "left", padding: "6px 8px" }}>Pemilik</th>
              <th style={{ textAlign: "center", padding: "6px 8px" }}>Porsi</th>
              <th style={{ textAlign: "right", padding: "6px 8px" }}>Nominal</th>
              <th style={{ textAlign: "center", padding: "6px 8px" }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {props.dividenList.map((d) => (
              <tr key={d.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                <td style={{ padding: "6px 8px" }}>{d.namaProduk}</td>
                <td style={{ padding: "6px 8px", fontWeight: 600 }}>
                  {d.namaPemilik}
                  {d.alasanPerubahan && (
                    <div style={{ fontSize: 10, color: "#b45309", fontWeight: 400 }}>
                      Diubah: {d.persentaseAwal}% → {d.persentaseFinal}% ({d.alasanPerubahan})
                    </div>
                  )}
                </td>
                <td style={{ padding: "6px 8px", textAlign: "center" }}>
                  {d.persentaseFinal}%
                </td>
                <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 600 }}>
                  {formatRupiah(d.nominal)}
                </td>
                <td
                  style={{
                    padding: "6px 8px",
                    textAlign: "center",
                    fontWeight: 600,
                    color: d.sudahDibayar ? "#15803d" : "#b45309",
                  }}
                >
                  {d.sudahDibayar ? "Dibayar" : "Belum"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Ringkasan Transfer per Orang */}
      {props.rekapPerAkun.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
            3. Ringkasan Total Hak per Orang / Akun (Transaksi Ini)
          </div>
          <table
            style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}
          >
            <thead>
              <tr
                style={{
                  backgroundColor: "#f8fafc",
                  borderTop: "1px solid #cbd5e1",
                  borderBottom: "1px solid #cbd5e1",
                }}
              >
                <th style={{ textAlign: "left", padding: "6px 8px" }}>Nama</th>
                <th style={{ textAlign: "right", padding: "6px 8px" }}>Gaji</th>
                <th style={{ textAlign: "right", padding: "6px 8px" }}>Bensin</th>
                <th style={{ textAlign: "right", padding: "6px 8px" }}>Dividen</th>
                <th style={{ textAlign: "right", padding: "6px 8px" }}>Total Hak</th>
                <th style={{ textAlign: "right", padding: "6px 8px" }}>Sisa</th>
              </tr>
            </thead>
            <tbody>
              {props.rekapPerAkun.map((a) => (
                <tr key={a.key} style={{ borderBottom: "1px solid #e2e8f0" }}>
                  <td style={{ padding: "6px 8px", fontWeight: 600 }}>{a.nama}</td>
                  <td style={{ padding: "6px 8px", textAlign: "right" }}>
                    {formatRupiah(a.gajiTotal)}
                  </td>
                  <td style={{ padding: "6px 8px", textAlign: "right" }}>
                    {formatRupiah(a.bensinTotal)}
                  </td>
                  <td style={{ padding: "6px 8px", textAlign: "right" }}>
                    {formatRupiah(a.dividenTotal)}
                  </td>
                  <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 700 }}>
                    {formatRupiah(a.totalHak)}
                  </td>
                  <td
                    style={{
                      padding: "6px 8px",
                      textAlign: "right",
                      fontWeight: 700,
                      color: a.sisa > 0 ? "#b45309" : "#15803d",
                    }}
                  >
                    {formatRupiah(a.sisa)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer */}
      <div
        style={{
          marginTop: 24,
          paddingTop: 10,
          borderTop: "1px solid #e2e8f0",
          fontSize: 10.5,
          color: "#64748b",
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span>Dokumen Internal — Kanal Tiga</span>
        <span>Diekspor pada {formatTanggal(new Date().toISOString())}</span>
      </div>
    </div>
  );
});
