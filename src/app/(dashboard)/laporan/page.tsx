"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Download, FileBarChart, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import {
  formatPersentase,
  formatRupiah,
  formatTanggal,
  formatTanggalLengkap,
} from "@/lib/formatters";
import { exportToCsv } from "@/lib/export-utils";
import {
  fetchBensinByPemesananIds,
  summarizeDistribusiPembagian,
  type BensinDistribusiItem,
} from "@/lib/finance-utils";
import { ASAL_PEMESANAN, ASAL_PEMESANAN_LABEL, type AsalPemesanan } from "@/lib/constants";
import type { Pemilik, RiwayatModal } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface PemesananLap {
  id: string;
  kode_pemesanan: string;
  cabang_id: string;
  asal_pemesanan?: AsalPemesanan;
  nama_event?: string | null;
  durasi_hari: number;
  kategori_tarif?: string;
  jenis_diskon?: string | null;
  nominal_diskon?: number;
  link_mou?: string | null;
  total_biaya: number;
  total_dibayar: number;
  status: string;
  alasan_gagal_atau_batal: string | null;
  created_at: string;
  cabang?: { nama_cabang: string } | null;
  customer?: { nama: string } | null;
  pemesanan_item?: Array<{
    jumlah_unit: number;
    is_harga_khusus: boolean;
    subtotal: number;
    produk?: { nama_produk: string } | null;
  }>;
}

interface PembayaranLap {
  id: string;
  jenis_pembayaran: string;
  nominal: number;
  metode_pembayaran: string;
  tanggal_bayar: string;
  is_hangus: boolean;
  pemesanan?: {
    kode_pemesanan: string;
    customer?: { nama: string } | null;
  } | null;
  cabang?: { nama_cabang: string } | null;
}

interface PengeluaranLap {
  id: string;
  kategori: string;
  nominal: number;
  tanggal: string;
  keterangan: string | null;
  cabang?: { nama_cabang: string } | null;
  karyawan?: { nama_karyawan: string } | null;
  alokasi_bensin_produk?: Array<{
    proporsi_persen: number;
    nominal_alokasi: number;
    produk?: { nama_produk: string } | null;
  }>;
}

interface PembagianLap {
  id: string;
  pemesanan_id: string;
  tanggal_transaksi: string;
  dasar_pembagian: number;
  alokasi_gaji_45: number;
  alokasi_dividen_50: number;
  alokasi_kas_5: number;
  created_at: string;
  pemesanan?: { kode_pemesanan: string } | null;
  cabang?: { nama_cabang: string } | null;
  pembagian_gaji_detail?: Array<{
    karyawan_id: string;
    persentase: number;
    nominal: number;
    sudah_dibayar: boolean;
    karyawan?: {
      nama_karyawan: string;
      jabatan: string | null;
      profile_id: string | null;
    } | null;
  }>;
  pembagian_dividen_detail?: Array<{
    pemilik_id: string;
    persentase_awal: number;
    persentase_final: number;
    nominal: number;
    alasan_perubahan: string | null;
    sudah_dibayar: boolean;
    produk?: { nama_produk: string } | null;
    pemilik?: { nama_pemilik: string; profile_id: string | null } | null;
  }>;
  bensin_items?: BensinDistribusiItem[];
}

interface StokLap {
  id: string;
  total_stok: number;
  stok_rusak_maintenance: number;
  cabang?: { nama_cabang: string } | null;
  produk?: { nama_produk: string; nilai_aset_per_unit: number } | null;
}

interface OwnershipLap {
  id: string;
  cabang_id?: string | null;
  persentase: number;
  cabang?: { nama_cabang: string } | null;
  produk?: { nama_produk: string } | null;
  pemilik?: { nama_pemilik: string } | null;
}

export default function LaporanPage() {
  const { selectedBranch, selectedBranchId } = useBranch();

  const [activeTab, setActiveTab] = useState("pendapatan");
  const [allTime, setAllTime] = useState(true);
  const [startDate, setStartDate] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      .toISOString()
      .slice(0, 10)
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));

  const [pemesananList, setPemesananList] = useState<PemesananLap[]>([]);
  const [pembayaranList, setPembayaranList] = useState<PembayaranLap[]>([]);
  const [pengeluaranList, setPengeluaranList] = useState<PengeluaranLap[]>([]);
  const [pembagianList, setPembagianList] = useState<PembagianLap[]>([]);
  const [kasList, setKasList] = useState<
    Array<{ jenis: "masuk" | "keluar"; nominal: number }>
  >([]);
  const [pemilikList, setPemilikList] = useState<Pemilik[]>([]);
  const [riwayatModal, setRiwayatModal] = useState<
    Array<
      RiwayatModal & {
        pemilik?: { nama_pemilik: string } | null;
        cabang?: { nama_cabang: string } | null;
      }
    >
  >([]);
  const [stokList, setStokList] = useState<StokLap[]>([]);
  const [ownershipList, setOwnershipList] = useState<OwnershipLap[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const startIso = `${startDate}T00:00:00.000Z`;
    const endIso = `${endDate}T23:59:59.999Z`;

    let bQ = supabase
      .from("pemesanan")
      .select(
        "id, kode_pemesanan, cabang_id, asal_pemesanan, nama_event, durasi_hari, kategori_tarif, jenis_diskon, nominal_diskon, link_mou, total_biaya, total_dibayar, status, alasan_gagal_atau_batal, created_at, cabang(nama_cabang), customer(nama), pemesanan_item(jumlah_unit, is_harga_khusus, subtotal, produk(nama_produk))"
      )
      .order("created_at", { ascending: false });

    let payQ = supabase
      .from("pembayaran")
      .select(
        "id, jenis_pembayaran, nominal, metode_pembayaran, tanggal_bayar, is_hangus, pemesanan(kode_pemesanan, customer(nama)), cabang(nama_cabang)"
      )
      .order("tanggal_bayar", { ascending: false });

    let expQ = supabase
      .from("pengeluaran")
      .select(
        "id, kategori, nominal, tanggal, keterangan, cabang(nama_cabang), karyawan(nama_karyawan), alokasi_bensin_produk(proporsi_persen, nominal_alokasi, produk(nama_produk))"
      )
      .order("tanggal", { ascending: false });

    let phQ = supabase
      .from("pembagian_hasil")
      .select(
        "id, pemesanan_id, tanggal_transaksi, dasar_pembagian, alokasi_gaji_45, alokasi_dividen_50, alokasi_kas_5, created_at, cabang(nama_cabang), pemesanan(kode_pemesanan), pembagian_gaji_detail(karyawan_id, persentase, nominal, sudah_dibayar, karyawan(nama_karyawan, jabatan, profile_id)), pembagian_dividen_detail(pemilik_id, persentase_awal, persentase_final, nominal, alasan_perubahan, sudah_dibayar, produk(nama_produk), pemilik(nama_pemilik, profile_id))"
      )
      .order("tanggal_transaksi", { ascending: false })
      .order("created_at", { ascending: false });

    let kasQ = supabase.from("mutasi_kas").select("jenis, nominal");

    if (!allTime) {
      bQ = bQ.gte("tanggal_mulai", startIso).lte("tanggal_mulai", endIso);
      payQ = payQ.gte("tanggal_bayar", startIso).lte("tanggal_bayar", endIso);
      expQ = expQ.gte("tanggal", startDate).lte("tanggal", endDate);
      phQ = phQ.gte("tanggal_transaksi", startDate).lte("tanggal_transaksi", endDate);
      kasQ = kasQ.gte("tanggal", startDate).lte("tanggal", endDate);
    }

    let stokQ = supabase
      .from("stok_cabang")
      .select(
        "id, total_stok, stok_rusak_maintenance, cabang(nama_cabang), produk(nama_produk, nilai_aset_per_unit)"
      );

    let ownQ = supabase
      .from("kepemilikan_aset")
      .select(
        "id, cabang_id, persentase, cabang(nama_cabang), produk(nama_produk), pemilik(nama_pemilik)"
      )
      .gt("persentase", 0);

    if (selectedBranchId !== "all") {
      bQ = bQ.eq("cabang_id", selectedBranchId);
      payQ = payQ.eq("cabang_id", selectedBranchId);
      expQ = expQ.eq("cabang_id", selectedBranchId);
      phQ = phQ.eq("cabang_id", selectedBranchId);
      kasQ = kasQ.eq("cabang_id", selectedBranchId);
      stokQ = stokQ.eq("cabang_id", selectedBranchId);
      ownQ = ownQ.eq("cabang_id", selectedBranchId);
    }

    const [
      { data: bData, error: bErr },
      { data: payData },
      { data: expData },
      { data: phData },
      { data: kData },
      { data: pmData },
      { data: rmData },
      { data: stData },
      { data: ownData },
    ] = await Promise.all([
      bQ,
      payQ,
      expQ,
      phQ,
      kasQ,
      supabase
        .from("pemilik")
        .select("*")
        .order("nama_pemilik", { ascending: true }),
      supabase
        .from("riwayat_modal")
        .select("*, pemilik(nama_pemilik), cabang(nama_cabang)")
        .order("tanggal", { ascending: false }),
      stokQ,
      ownQ,
    ]);

    if (bErr) toast.error("Gagal memuat laporan: " + bErr.message);

    const phRaw = (phData ?? []) as unknown as PembagianLap[];
    const bensinMap = await fetchBensinByPemesananIds(
      supabase,
      phRaw.map((p) => p.pemesanan_id)
    );

    setPemesananList((bData ?? []) as unknown as PemesananLap[]);
    setPembayaranList((payData ?? []) as unknown as PembayaranLap[]);
    setPengeluaranList((expData ?? []) as unknown as PengeluaranLap[]);
    setPembagianList(
      phRaw.map((p) => ({
        ...p,
        bensin_items: bensinMap.get(p.pemesanan_id) ?? [],
      }))
    );
    setKasList(
      (kData ?? []) as Array<{ jenis: "masuk" | "keluar"; nominal: number }>
    );
    setPemilikList((pmData ?? []) as Pemilik[]);
    setRiwayatModal((rmData ?? []) as typeof riwayatModal);
    setStokList((stData ?? []) as unknown as StokLap[]);
    setOwnershipList((ownData ?? []) as unknown as OwnershipLap[]);
    setLoading(false);
  }, [selectedBranchId, startDate, endDate, allTime]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  // Tab 1 Aggregations: Pendapatan
  const completedBookings = useMemo(
    () => pemesananList.filter((p) => p.status === "selesai"),
    [pemesananList]
  );

  const dpHangusList = useMemo(
    () => pembayaranList.filter((p) => p.is_hangus),
    [pembayaranList]
  );

  const pendapatanStats = useMemo(() => {
    const sewaSelesai = completedBookings.reduce(
      (s, b) => s + Number(b.total_biaya || 0),
      0
    );
    const dpHangus = dpHangusList.reduce(
      (s, p) => s + Number(p.nominal || 0),
      0
    );

    const perCabang = new Map<string, number>();
    const perProduk = new Map<string, number>();
    let prospekCount = 0;
    let prospekTotal = 0;
    let langsungCount = 0;
    let langsungTotal = 0;

    for (const b of completedBookings) {
      const biaya = Number(b.total_biaya || 0);
      if (b.asal_pemesanan === ASAL_PEMESANAN.PROSPEK) {
        prospekCount += 1;
        prospekTotal += biaya;
      } else {
        langsungCount += 1;
        langsungTotal += biaya;
      }

      const cName = b.cabang?.nama_cabang ?? "Cabang";
      perCabang.set(cName, (perCabang.get(cName) ?? 0) + biaya);

      // Hitung pendapatan bersih per produk (memotong diskon item & proporsi diskon global / sponsor Rp 0)
      if (biaya > 0) {
        const items = b.pemesanan_item ?? [];
        const sumItemSub = items.reduce(
          (sum, it) => sum + Number(it.subtotal || 0),
          0
        );
        if (sumItemSub > 0) {
          const activeIndices = items
            .map((it, idx) => (Number(it.subtotal || 0) > 0 ? idx : -1))
            .filter((i) => i >= 0);
          const lastActiveIdx =
            activeIndices.length > 0
              ? activeIndices[activeIndices.length - 1]
              : -1;

          let allocated = 0;
          for (let idx = 0; idx < items.length; idx++) {
            const it = items[idx];
            const sub = Number(it.subtotal || 0);
            if (sub <= 0) continue;

            const netItemRev =
              idx === lastActiveIdx
                ? Math.max(0, biaya - allocated)
                : Math.round(biaya * (sub / sumItemSub));
            allocated += netItemRev;

            const pName = it.produk?.nama_produk ?? "Produk";
            perProduk.set(pName, (perProduk.get(pName) ?? 0) + netItemRev);
          }
        }
      }
    }

    return {
      sewaSelesai,
      dpHangus,
      total: sewaSelesai + dpHangus,
      perCabang: Array.from(perCabang.entries()),
      perProduk: Array.from(perProduk.entries()),
      prospekCount,
      prospekTotal,
      langsungCount,
      langsungTotal,
    };
  }, [completedBookings, dpHangusList]);

  // Tab 2 Aggregations: Pengeluaran
  const pengeluaranStats = useMemo(() => {
    let bensin = 0;
    let parkir = 0;
    let lain = 0;
    for (const e of pengeluaranList) {
      const nom = Number(e.nominal || 0);
      if (e.kategori === "bensin") bensin += nom;
      else if (e.kategori === "parkir") parkir += nom;
      else lain += nom;
    }
    return {
      total: bensin + parkir + lain,
      bensin,
      parkir,
      lain,
      bensinList: pengeluaranList.filter((e) => e.kategori === "bensin"),
    };
  }, [pengeluaranList]);

  // Tab 3 Aggregations: Pembagian Hasil & Audit
  const pembagianStats = useMemo(() => {
    const summary = summarizeDistribusiPembagian(pembagianList);
    let totalGaji = 0;
    let totalDividen = 0;
    let totalKas = 0;
    const auditLogs: Array<{
      kode: string;
      produk: string;
      pemilik: string;
      awal: number;
      final: number;
      nominal: number;
      alasan: string;
    }> = [];

    for (const ph of pembagianList) {
      totalGaji += Number(ph.alokasi_gaji_45 || 0);
      totalDividen += Number(ph.alokasi_dividen_50 || 0);
      totalKas += Number(ph.alokasi_kas_5 || 0);

      for (const d of ph.pembagian_dividen_detail ?? []) {
        if (
          d.alasan_perubahan ||
          Math.abs(Number(d.persentase_awal) - Number(d.persentase_final)) >
            0.01
        ) {
          auditLogs.push({
            kode: ph.pemesanan?.kode_pemesanan ?? "-",
            produk: d.produk?.nama_produk ?? "-",
            pemilik: d.pemilik?.nama_pemilik ?? "-",
            awal: Number(d.persentase_awal),
            final: Number(d.persentase_final),
            nominal: Number(d.nominal),
            alasan: d.alasan_perubahan ?? "-",
          });
        }
      }
    }

    let kasKeluar = 0;
    let kasMasuk = 0;
    for (const k of kasList) {
      if (k.jenis === "masuk") kasMasuk += Number(k.nominal || 0);
      else kasKeluar += Number(k.nominal || 0);
    }

    return {
      totalGaji,
      totalDividen,
      totalKas,
      kasMasuk,
      kasKeluar,
      kasSaldo: kasMasuk - kasKeluar,
      gajiPerKaryawan: summary.karyawan,
      dividenPerPemilik: summary.pemilik,
      perAkun: summary.perAkun,
      auditLogs,
    };
  }, [pembagianList, kasList]);

  // Tab 4 Aggregations: Modal & Aset
  const modalAsetStats = useMemo(() => {
    const totalModal = pemilikList.reduce(
      (s, p) => s + Number(p.total_modal_disetor || 0),
      0
    );
    const totalKembali = pemilikList.reduce(
      (s, p) => s + Number(p.total_modal_kembali || 0),
      0
    );
    const nilaiAset = stokList.reduce(
      (s, st) =>
        s +
        Number(st.total_stok || 0) *
          Number(st.produk?.nilai_aset_per_unit || 0),
      0
    );
    return { totalModal, totalKembali, nilaiAset };
  }, [pemilikList, stokList]);

  // Tab 5 Aggregations: DP & Pembatalan
  const dpList = useMemo(
    () => pembayaranList.filter((p) => p.jenis_pembayaran === "dp"),
    [pembayaranList]
  );
  const failedBookings = useMemo(
    () => pemesananList.filter((p) => p.status === "gagal"),
    [pemesananList]
  );

  function handleExportCsv() {
    const suffix = allTime ? "semua-waktu.csv" : `${startDate}_${endDate}.csv`;
    if (activeTab === "pendapatan") {
      exportToCsv(
        `laporan-pendapatan-${suffix}`,
        [
          "Kode",
          "Cabang",
          "Asal Order",
          "Customer",
          "Nama Event",
          "Durasi (Hari)",
          "Total Biaya",
          "Terbayar",
        ],
        completedBookings.map((b) => [
          b.kode_pemesanan,
          b.cabang?.nama_cabang ?? "",
          ASAL_PEMESANAN_LABEL[
            b.asal_pemesanan ?? ASAL_PEMESANAN.DATANG_LANGSUNG
          ],
          b.customer?.nama ?? "",
          b.nama_event ?? "-",
          b.durasi_hari,
          b.total_biaya,
          b.total_dibayar,
        ])
      );
    } else if (activeTab === "pengeluaran") {
      exportToCsv(
        `laporan-pengeluaran-${suffix}`,
        ["Tanggal", "Cabang", "Kategori", "Penerima Bensin", "Nominal", "Keterangan"],
        pengeluaranList.map((e) => [
          e.tanggal,
          e.cabang?.nama_cabang ?? "",
          e.kategori,
          e.karyawan?.nama_karyawan ?? "-",
          e.nominal,
          e.keterangan ?? "",
        ])
      );
    } else if (activeTab === "pembagian") {
      exportToCsv(
        `laporan-pembagian-hasil-${suffix}`,
        ["Kode", "Dasar Pembagian", "Gaji 45%", "Dividen 50%", "Kas 5%"],
        pembagianList.map((ph) => [
          ph.pemesanan?.kode_pemesanan ?? "",
          ph.dasar_pembagian,
          ph.alokasi_gaji_45,
          ph.alokasi_dividen_50,
          ph.alokasi_kas_5,
        ])
      );
    } else if (activeTab === "modal") {
      exportToCsv(
        `laporan-modal-aset-${suffix}`,
        ["Pemilik", "Modal Disetor", "Modal Kembali", "Sisa Target"],
        pemilikList.map((p) => [
          p.nama_pemilik,
          p.total_modal_disetor,
          p.total_modal_kembali,
          Math.max(0, Number(p.total_modal_disetor) - Number(p.total_modal_kembali)),
        ])
      );
    } else {
      exportToCsv(
        `laporan-dp-pembatalan-${suffix}`,
        ["Tanggal", "Kode Pemesanan", "Customer", "Nominal DP", "Status Hangus"],
        dpList.map((d) => [
          d.tanggal_bayar,
          d.pemesanan?.kode_pemesanan ?? "",
          d.pemesanan?.customer?.nama ?? "",
          d.nominal,
          d.is_hangus ? "DP Hangus" : "Valid",
        ])
      );
    }
    toast.success("File CSV berhasil diunduh.");
  }

  const branchLabel =
    selectedBranchId === "all"
      ? "Semua Cabang"
      : selectedBranch?.nama_cabang ?? "Cabang Terpilih";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl sm:text-2xl font-bold tracking-tight">
            <FileBarChart className="h-6 w-6" />
            Laporan Keuangan &amp; Operasional
          </h1>
          <p className="text-sm text-muted-foreground">
            Cabang: <strong>{branchLabel}</strong> &bull;{" "}
            {allTime
              ? "Semua Waktu (Sejak Pendapatan Pertama)"
              : `Periode ${formatTanggal(startDate)} s/d ${formatTanggal(endDate)}`}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-end gap-2">
          <Button
            variant={allTime ? "default" : "outline"}
            className="w-full sm:w-auto"
            onClick={() => setAllTime((prev) => !prev)}
          >
            {allTime ? "Semua Waktu: Aktif" : "Tampilkan Semua Waktu"}
          </Button>
          {!allTime && (
            <>
              <div className="space-y-1">
                <Label className="text-xs">Dari</Label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Sampai</Label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </>
          )}
          <div className="flex w-full gap-2 sm:w-auto">
            <Button variant="outline" className="flex-1 sm:flex-none" onClick={handleExportCsv}>
              <Download className="mr-1.5 h-4 w-4" />
              Ekspor CSV
            </Button>
            <Button className="flex-1 sm:flex-none" onClick={() => window.print()}>
              <Printer className="mr-1.5 h-4 w-4" />
              Cetak / Save PDF
            </Button>
          </div>
        </div>
      </div>

      <div className="rounded-lg border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground md:hidden">
        Tips tampilan HP: Geser tab atau tabel laporan ke samping (← →) untuk
        melihat seluruh kolom angka secara utuh.
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="min-w-0 max-w-full">
        <TabsList className="no-print">
          <TabsTrigger value="pendapatan">1. Pendapatan</TabsTrigger>
          <TabsTrigger value="pengeluaran">2. Pengeluaran</TabsTrigger>
          <TabsTrigger value="pembagian">3. Pembagian Hasil</TabsTrigger>
          <TabsTrigger value="modal">4. Modal &amp; Aset</TabsTrigger>
          <TabsTrigger value="dp">5. DP &amp; Pembatalan</TabsTrigger>
        </TabsList>

        {/* TAB 1: LAPORAN PENDAPATAN */}
        <TabsContent value="pendapatan" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-3">
            <Card size="sm" className="kt-wash-mint col-span-2 sm:col-span-1">
              <CardHeader className="pb-1">
                <CardTitle className="text-[11px] font-medium text-muted-foreground">
                  Total Pendapatan
                </CardTitle>
              </CardHeader>
              <CardContent className="text-lg sm:text-xl font-bold tabular-nums text-emerald-700">
                {formatRupiah(pendapatanStats.total)}
              </CardContent>
            </Card>
            <Card size="sm" className="kt-wash-sky">
              <CardHeader className="pb-1">
                <CardTitle className="text-[11px] font-medium text-muted-foreground">
                  Sewa Selesai
                </CardTitle>
              </CardHeader>
              <CardContent className="text-base sm:text-xl font-bold tabular-nums">
                {formatRupiah(pendapatanStats.sewaSelesai)}
              </CardContent>
            </Card>
            <Card size="sm" className="kt-wash-amber">
              <CardHeader className="pb-1">
                <CardTitle className="text-[11px] font-medium text-muted-foreground">
                  Pemasukan DP Hangus
                </CardTitle>
              </CardHeader>
              <CardContent className="text-base sm:text-xl font-bold tabular-nums text-amber-800">
                {formatRupiah(pendapatanStats.dpHangus)}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Pendapatan per Cabang</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {pendapatanStats.perCabang.length === 0 ? (
                  <p className="text-muted-foreground">Belum ada data.</p>
                ) : (
                  (() => {
                    const maxVal = Math.max(
                      1,
                      ...pendapatanStats.perCabang.map(([, v]) => v)
                    );
                    return pendapatanStats.perCabang.map(([nama, val]) => {
                      const pct = Math.max(4, Math.round((val / maxVal) * 100));
                      return (
                        <div key={nama} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-medium">{nama}</span>
                            <span className="shrink-0 font-semibold tabular-nums">
                              {formatRupiah(val)}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-amber-400"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Pendapatan per Produk</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {pendapatanStats.perProduk.length === 0 ? (
                  <p className="text-muted-foreground">Belum ada data.</p>
                ) : (
                  (() => {
                    const maxVal = Math.max(
                      1,
                      ...pendapatanStats.perProduk.map(([, v]) => v)
                    );
                    return pendapatanStats.perProduk.map(([nama, val]) => {
                      const pct = Math.max(4, Math.round((val / maxVal) * 100));
                      return (
                        <div key={nama} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-medium">{nama}</span>
                            <span className="shrink-0 font-semibold tabular-nums">
                              {formatRupiah(val)}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-emerald-400"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">
                Asal Customer Selesai: Datang Langsung vs Hasil Prospek
              </CardTitle>
              <CardDescription className="text-xs">
                Menunjukkan seberapa banyak transaksi datang menyewa sendiri vs
                hasil penawaran/follow-up tim prospek.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-3.5 text-sm">
                <div>
                  <div className="font-semibold text-emerald-700">
                    Datang Langsung (Inbound)
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {pendapatanStats.langsungCount} transaksi selesai
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="font-bold">
                    {formatRupiah(pendapatanStats.langsungTotal)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {completedBookings.length > 0
                      ? `${Math.round(
                          (pendapatanStats.langsungCount /
                            completedBookings.length) *
                            100
                        )}% transaksi`
                      : "0%"}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-sky-200/70 bg-sky-50/40 p-3.5 text-sm">
                <div>
                  <div className="font-semibold text-sky-700">
                    Dari Prospek (Ditawari)
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {pendapatanStats.prospekCount} transaksi selesai
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="font-bold">
                    {formatRupiah(pendapatanStats.prospekTotal)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {completedBookings.length > 0
                      ? `${Math.round(
                          (pendapatanStats.prospekCount /
                            completedBookings.length) *
                            100
                        )}% transaksi`
                      : "0%"}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Riwayat Transaksi Selesai ({completedBookings.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kode</TableHead>
                    <TableHead>Cabang</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Durasi &amp; Tarif</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Terbayar</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center">
                        Memuat...
                      </TableCell>
                    </TableRow>
                  ) : completedBookings.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground">
                        Tidak ada transaksi selesai pada periode ini.
                      </TableCell>
                    </TableRow>
                  ) : (
                    completedBookings.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell className="font-mono text-xs">
                          {b.kode_pemesanan}
                        </TableCell>
                        <TableCell>{b.cabang?.nama_cabang ?? "-"}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{b.customer?.nama ?? "-"}</span>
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
                          </div>
                          {b.nama_event && (
                            <div className="text-xs text-muted-foreground">
                              {b.nama_event}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          {b.durasi_hari} hari (
                          {b.durasi_hari >= 2 ? "Harga Khusus" : "Harga Normal"}
                          {b.kategori_tarif === "mahasiswa_unsoed"
                            ? " • Unsoed"
                            : ""}
                          )
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          <div>{formatRupiah(b.total_biaya)}</div>
                          {Number(b.nominal_diskon || 0) > 0 && (
                            <div className="text-[11px] font-normal text-blue-600">
                              Diskon {b.jenis_diskon ?? ""}: -
                              {formatRupiah(b.nominal_diskon)}
                            </div>
                          )}
                          {b.link_mou && (
                            <a
                              href={b.link_mou}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] font-normal text-primary underline"
                            >
                              Link MoU
                            </a>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-emerald-600">
                          {formatRupiah(b.total_dibayar)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: LAPORAN PENGELUARAN */}
        <TabsContent value="pengeluaran" className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Total Pengeluaran</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold text-destructive">
                {formatRupiah(pengeluaranStats.total)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Bensin</CardTitle>
              </CardHeader>
              <CardContent className="text-xl font-bold">
                {formatRupiah(pengeluaranStats.bensin)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Parkir</CardTitle>
              </CardHeader>
              <CardContent className="text-xl font-bold">
                {formatRupiah(pengeluaranStats.parkir)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Operasional Lain</CardTitle>
              </CardHeader>
              <CardContent className="text-xl font-bold">
                {formatRupiah(pengeluaranStats.lain)}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Rincian Pengeluaran Bensin &amp; Alokasi Produk
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Cabang</TableHead>
                    <TableHead>Karyawan Penerima</TableHead>
                    <TableHead className="text-right">Nominal</TableHead>
                    <TableHead>Alokasi Proporsional per Produk</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pengeluaranStats.bensinList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        Tidak ada pengeluaran bensin pada periode ini.
                      </TableCell>
                    </TableRow>
                  ) : (
                    pengeluaranStats.bensinList.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="text-xs">
                          {formatTanggal(e.tanggal)}
                        </TableCell>
                        <TableCell>{e.cabang?.nama_cabang ?? "-"}</TableCell>
                        <TableCell className="font-medium">
                          {e.karyawan?.nama_karyawan ?? "-"}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatRupiah(e.nominal)}
                        </TableCell>
                        <TableCell className="text-xs">
                          {(e.alokasi_bensin_produk ?? []).map((al, i) => (
                            <div key={i}>
                              {al.produk?.nama_produk ?? "Produk"}:{" "}
                              {formatPersentase(al.proporsi_persen, 1)} (
                              {formatRupiah(al.nominal_alokasi)})
                            </div>
                          ))}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Daftar Seluruh Pengeluaran ({pengeluaranList.length})
              </CardTitle>
              <CardDescription>
                Seluruh pengeluaran operasional: Bensin, Parkir, dan Operasional
                Lain.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Cabang</TableHead>
                    <TableHead>Kategori</TableHead>
                    <TableHead>Penerima</TableHead>
                    <TableHead className="text-right">Nominal</TableHead>
                    <TableHead>Keterangan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pengeluaranList.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="text-center text-muted-foreground"
                      >
                        Tidak ada pengeluaran pada periode ini.
                      </TableCell>
                    </TableRow>
                  ) : (
                    pengeluaranList.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="text-xs">
                          {formatTanggal(e.tanggal)}
                        </TableCell>
                        <TableCell>{e.cabang?.nama_cabang ?? "-"}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{e.kategori}</Badge>
                        </TableCell>
                        <TableCell>
                          {e.karyawan?.nama_karyawan ?? "-"}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatRupiah(e.nominal)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {e.keterangan || "-"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: LAPORAN PEMBAGIAN HASIL */}
        <TabsContent value="pembagian" className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Total Pool Gaji (45%)</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold text-blue-600">
                {formatRupiah(pembagianStats.totalGaji)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Total Dividen (50%)</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold text-emerald-600">
                {formatRupiah(pembagianStats.totalDividen)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  Kas Bisnis (5%) &bull; Saldo
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-amber-600">
                  {formatRupiah(pembagianStats.kasSaldo)}
                </div>
                <p className="text-xs text-muted-foreground">
                  Masuk {formatRupiah(pembagianStats.kasMasuk)} &bull; Terpakai{" "}
                  {formatRupiah(pembagianStats.kasKeluar)}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">
                  Rekap Gaji per Karyawan (Sudah Dibayar vs Harus Dibagikan)
                </CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Karyawan</TableHead>
                      <TableHead className="text-right">Total Hak</TableHead>
                      <TableHead className="text-right">Dibayar</TableHead>
                      <TableHead className="text-right">
                        Harus Dibagikan
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pembagianStats.gajiPerKaryawan.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={4}
                          className="text-center text-muted-foreground"
                        >
                          Belum ada data.
                        </TableCell>
                      </TableRow>
                    ) : (
                      pembagianStats.gajiPerKaryawan.map((k) => (
                        <TableRow key={k.id}>
                          <TableCell className="text-xs font-medium">
                            <div>{k.nama}</div>
                            {(k.jabatan || (k.hasDuplicateName && k.cabang)) && (
                              <div className="text-[11px] font-normal text-muted-foreground">
                                {[
                                  k.jabatan,
                                  k.hasDuplicateName ? k.cabang : "",
                                ]
                                  .filter(Boolean)
                                  .join(" • ")}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {formatRupiah(k.total)}
                          </TableCell>
                          <TableCell className="text-right text-xs text-emerald-600">
                            {formatRupiah(k.dibayar)}
                          </TableCell>
                          <TableCell className="text-right text-xs font-bold text-amber-600">
                            {formatRupiah(k.sisa)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">
                  Rekap Dividen per Pemilik (Sudah Dibayar vs Harus Dibagikan)
                </CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pemilik</TableHead>
                      <TableHead className="text-right">Total Hak</TableHead>
                      <TableHead className="text-right">Dibayar</TableHead>
                      <TableHead className="text-right">
                        Harus Dibagikan
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pembagianStats.dividenPerPemilik.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={4}
                          className="text-center text-muted-foreground"
                        >
                          Belum ada data.
                        </TableCell>
                      </TableRow>
                    ) : (
                      pembagianStats.dividenPerPemilik.map((pm) => (
                        <TableRow key={pm.id}>
                          <TableCell className="text-xs font-medium">
                            {pm.nama}
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {formatRupiah(pm.total)}
                          </TableCell>
                          <TableCell className="text-right text-xs text-emerald-600">
                            {formatRupiah(pm.dibayar)}
                          </TableCell>
                          <TableCell className="text-right text-xs font-bold text-amber-600">
                            {formatRupiah(pm.sisa)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Rekap Total Hak per Orang / Akun (Gaji + Bensin + Dividen)
              </CardTitle>
              <CardDescription>
                Gabungan seluruh pos gaji, reimburse bensin, dan dividen
                berdasarkan identitas akun penerima.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama / Akun</TableHead>
                    <TableHead>Peran</TableHead>
                    <TableHead className="text-right">Gaji</TableHead>
                    <TableHead className="text-right">Bensin</TableHead>
                    <TableHead className="text-right">Dividen</TableHead>
                    <TableHead className="text-right">Total Hak</TableHead>
                    <TableHead className="text-right">Dibayar</TableHead>
                    <TableHead className="text-right">Harus Dibagikan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pembagianStats.perAkun.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="text-center text-muted-foreground"
                      >
                        Belum ada data.
                      </TableCell>
                    </TableRow>
                  ) : (
                    pembagianStats.perAkun.map((ak) => (
                      <TableRow key={ak.key}>
                        <TableCell className="text-xs font-medium">
                          {ak.nama}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {ak.peranList.map((pr) => (
                              <Badge
                                key={pr}
                                variant="outline"
                                className="text-[10px]"
                              >
                                {pr}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {formatRupiah(ak.gajiTotal)}
                        </TableCell>
                        <TableCell className="text-right text-xs text-amber-700">
                          {ak.bensinTotal > 0 ? formatRupiah(ak.bensinTotal) : "-"}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {formatRupiah(ak.dividenTotal)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-medium">
                          {formatRupiah(ak.totalHak)}
                        </TableCell>
                        <TableCell className="text-right text-xs text-emerald-600">
                          {formatRupiah(ak.sudahDibayar)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-bold text-amber-600">
                          {formatRupiah(ak.sisa)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Log Audit Perubahan Dividen
              </CardTitle>
              <CardDescription>
                Riwayat transaksi yang komposisi dividennya disesuaikan khusus
                (Aturan 12).
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kode Transaksi</TableHead>
                    <TableHead>Produk</TableHead>
                    <TableHead>Pemilik</TableHead>
                    <TableHead className="text-right">Awal &rarr; Final</TableHead>
                    <TableHead className="text-right">Nominal</TableHead>
                    <TableHead>Alasan Perubahan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pembagianStats.auditLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground">
                        Tidak ada perubahan komposisi dividen pada periode ini.
                      </TableCell>
                    </TableRow>
                  ) : (
                    pembagianStats.auditLogs.map((log, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="font-mono text-xs">
                          {log.kode}
                        </TableCell>
                        <TableCell>{log.produk}</TableCell>
                        <TableCell>{log.pemilik}</TableCell>
                        <TableCell className="text-right text-xs">
                          {log.awal}% &rarr; <strong>{log.final}%</strong>
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatRupiah(log.nominal)}
                        </TableCell>
                        <TableCell className="text-xs">{log.alasan}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: LAPORAN MODAL & ASET */}
        <TabsContent value="modal" className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Total Modal Disetor</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold">
                {formatRupiah(modalAsetStats.totalModal)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Total Modal Kembali</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold text-emerald-600">
                {formatRupiah(modalAsetStats.totalKembali)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Nilai Aset Stok Saat Ini</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold">
                {formatRupiah(modalAsetStats.nilaiAset)}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Modal &amp; Sisa Target Pengembalian per Pemilik
                </CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pemilik</TableHead>
                      <TableHead className="text-right">Disetor</TableHead>
                      <TableHead className="text-right">Kembali</TableHead>
                      <TableHead className="text-right">Sisa Target</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pemilikList.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">
                          {p.nama_pemilik}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatRupiah(p.total_modal_disetor)}
                        </TableCell>
                        <TableCell className="text-right text-emerald-600">
                          {formatRupiah(p.total_modal_kembali)}
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {formatRupiah(
                            Math.max(
                              0,
                              Number(p.total_modal_disetor) -
                                Number(p.total_modal_kembali)
                            )
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Kepemilikan Aset &amp; Stok Cabang
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1 text-xs">
                  <p className="font-semibold">Komposisi Kepemilikan Produk:</p>
                  {ownershipList.map((o) => (
                    <div key={o.id} className="flex justify-between">
                      <span>
                        {selectedBranchId === "all" && o.cabang?.nama_cabang
                          ? `[${o.cabang.nama_cabang}] `
                          : ""}
                        {o.produk?.nama_produk ?? "-"} &bull;{" "}
                        {o.pemilik?.nama_pemilik ?? "-"}
                      </span>
                      <span className="font-medium">
                        {formatPersentase(o.persentase, 1)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1 border-t pt-3 text-xs">
                  <p className="font-semibold">
                    Stok Unit per Cabang ({stokList.length}):
                  </p>
                  {stokList.slice(0, 8).map((s) => (
                    <div key={s.id} className="flex justify-between">
                      <span>
                        {s.cabang?.nama_cabang ?? "-"} &bull;{" "}
                        {s.produk?.nama_produk ?? "-"}
                      </span>
                      <span className="font-medium">
                        {s.total_stok} unit (rusak: {s.stok_rusak_maintenance})
                      </span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1 border-t pt-3 text-xs">
                  <p className="font-semibold">
                    Riwayat Penambahan Modal ({riwayatModal.length}):
                  </p>
                  {riwayatModal.slice(0, 5).map((r) => (
                    <div key={r.id} className="flex justify-between">
                      <span>
                        {formatTanggal(r.tanggal)} &bull;{" "}
                        {r.pemilik?.nama_pemilik ?? "-"}
                      </span>
                      <span className="font-medium">
                        {formatRupiah(r.nominal)}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 5: LAPORAN DP & PEMBATALAN */}
        <TabsContent value="dp" className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Total DP Diterima</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold">
                {formatRupiah(
                  dpList.reduce((s, d) => s + Number(d.nominal || 0), 0)
                )}
              </CardContent>
            </Card>
            <Card className="border-amber-500/40 bg-amber-500/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-amber-700 dark:text-amber-400">
                  Total DP Hangus (Pembatalan Customer)
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold text-amber-600">
                {formatRupiah(pendapatanStats.dpHangus)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  Pemesanan Gagal (Kalah DP)
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold text-destructive">
                {failedBookings.length} transaksi
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Riwayat Pembayaran DP ({dpList.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Kode Pemesanan</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead className="text-right">Nominal DP</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dpList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        Belum ada data DP pada periode ini.
                      </TableCell>
                    </TableRow>
                  ) : (
                    dpList.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="text-xs">
                          {formatTanggalLengkap(d.tanggal_bayar)}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {d.pemesanan?.kode_pemesanan ?? "-"}
                        </TableCell>
                        <TableCell>
                          {d.pemesanan?.customer?.nama ?? "-"}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatRupiah(d.nominal)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={d.is_hangus ? "destructive" : "default"}
                          >
                            {d.is_hangus ? "DP Hangus" : "Valid"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Riwayat Pemesanan Gagal (Perebutan Stok)
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kode</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Cabang</TableHead>
                    <TableHead>Alasan Kegagalan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {failedBookings.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground">
                        Tidak ada pemesanan gagal pada periode ini.
                      </TableCell>
                    </TableRow>
                  ) : (
                    failedBookings.map((f) => (
                      <TableRow key={f.id}>
                        <TableCell className="font-mono text-xs">
                          {f.kode_pemesanan}
                        </TableCell>
                        <TableCell>{f.customer?.nama ?? "-"}</TableCell>
                        <TableCell>{f.cabang?.nama_cabang ?? "-"}</TableCell>
                        <TableCell className="text-xs text-destructive">
                          {f.alasan_gagal_atau_batal || "-"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
