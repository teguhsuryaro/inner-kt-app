import type { SupabaseClient } from "@supabase/supabase-js";
import { PEMBAGIAN_HASIL } from "@/lib/constants";

export interface ProdukRevenueInput {
  produk_id: string;
  nama_produk: string;
  pendapatan: number;
}

export interface AlokasiBensinItem {
  produk_id: string;
  nama_produk: string;
  pendapatan_produk_acuan: number;
  proporsi_persen: number;
  nominal_alokasi: number;
}

export function hitungProporsiBensin(
  nominalBensin: number,
  revenues: ProdukRevenueInput[]
): AlokasiBensinItem[] {
  const totalPendapatan = revenues.reduce(
    (sum, r) => sum + Number(r.pendapatan || 0),
    0
  );

  if (totalPendapatan <= 0 || revenues.length === 0) {
    return [];
  }

  return revenues.map((r) => {
    const proporsi = (Number(r.pendapatan) / totalPendapatan) * 100;
    const alokasi = Math.round(nominalBensin * (proporsi / 100));
    return {
      produk_id: r.produk_id,
      nama_produk: r.nama_produk,
      pendapatan_produk_acuan: Number(r.pendapatan),
      proporsi_persen: Number(proporsi.toFixed(2)),
      nominal_alokasi: alokasi,
    };
  });
}

/**
 * Menghitung nominal alokasi Gaji, Dividen, dan Kas berdasarkan rasio persentase.
 * Menjamin jika persenKas === 0 maka alokasiKas tepat Rp 0 (tidak ada Rp 1 pembulatan nyasar ke Kas).
 */
export function computePoolAllocations(
  dasarPembagian: number,
  persenGaji: number,
  persenDividen: number,
  persenKas: number
): {
  alokasiGaji: number;
  alokasiDividen: number;
  alokasiKas: number;
} {
  const dasar = Math.max(0, Math.round(dasarPembagian));
  if (dasar === 0) {
    return { alokasiGaji: 0, alokasiDividen: 0, alokasiKas: 0 };
  }
  if (persenKas <= 0) {
    if (persenDividen <= 0) {
      return { alokasiGaji: dasar, alokasiDividen: 0, alokasiKas: 0 };
    }
    if (persenGaji <= 0) {
      return { alokasiGaji: 0, alokasiDividen: dasar, alokasiKas: 0 };
    }
    const alokasiGaji = Math.round(dasar * (persenGaji / 100));
    const alokasiDividen = Math.max(0, dasar - alokasiGaji);
    return { alokasiGaji, alokasiDividen, alokasiKas: 0 };
  }
  const alokasiGaji = Math.round(dasar * (persenGaji / 100));
  const alokasiDividen = Math.round(dasar * (persenDividen / 100));
  const alokasiKas = Math.max(0, dasar - alokasiGaji - alokasiDividen);
  return { alokasiGaji, alokasiDividen, alokasiKas };
}

/**
 * Menghitung & membuat draf Pembagian Hasil otomatis saat transaksi selesai,
 * mengikuti rasio default cabang (persen_gaji / persen_dividen / persen_kas).
 */
export async function generatePembagianHasil(
  supabase: SupabaseClient,
  pemesananId: string,
  userId?: string | null,
  tanggalTransaksi?: string
): Promise<{ id: string; alreadyExists: boolean }> {
  // Cek apakah sudah pernah dibuat (idempotent)
  const { data: existing } = await supabase
    .from("pembagian_hasil")
    .select("id")
    .eq("pemesanan_id", pemesananId)
    .maybeSingle();

  if (existing) {
    return { id: existing.id, alreadyExists: true };
  }

  const { data: pemesanan, error: pErr } = await supabase
    .from("pemesanan")
    .select(
      "id, kode_pemesanan, cabang_id, tanggal_selesai, total_biaya, cabang(persen_gaji, persen_dividen, persen_kas), pemesanan_item(produk_id, jumlah_unit, harga_satuan_dipakai, subtotal)"
    )
    .eq("id", pemesananId)
    .single();

  if (pErr || !pemesanan) {
    throw new Error(pErr?.message ?? "Pemesanan tidak ditemukan.");
  }

  const cabangRatio = pemesanan.cabang as unknown as {
    persen_gaji?: number | null;
    persen_dividen?: number | null;
    persen_kas?: number | null;
  } | null;

  const persenGaji = Number(
    cabangRatio?.persen_gaji ?? PEMBAGIAN_HASIL.GAJI_PERSEN
  );
  const persenDividen = Number(
    cabangRatio?.persen_dividen ?? PEMBAGIAN_HASIL.DIVIDEN_PERSEN
  );
  const persenKas = Number(
    cabangRatio?.persen_kas ?? PEMBAGIAN_HASIL.KAS_PERSEN
  );

  const effectiveDate =
    tanggalTransaksi?.trim() ||
    (pemesanan.tanggal_selesai
      ? String(pemesanan.tanggal_selesai).slice(0, 10)
      : new Date().toISOString().slice(0, 10));

  // Hitung total biaya pengurang transaksi (bensin/parkir/operasional) yang tertaut ke pemesanan ini
  const { data: linkedExpenses } = await supabase
    .from("pengeluaran")
    .select("kategori, nominal, sudah_dibayar")
    .eq("pemesanan_id", pemesanan.id);

  const linkedList = (linkedExpenses ?? []) as Array<{
    kategori: string;
    nominal: number;
    sudah_dibayar?: boolean;
  }>;
  const pendapatanKotor = Number(pemesanan.total_biaya || 0);
  const pengurangBiaya =
    pendapatanKotor > 0
      ? linkedList.reduce((sum, e) => sum + Number(e.nominal || 0), 0)
      : 0;
  const dasarPembagian = Math.max(0, pendapatanKotor - pengurangBiaya);

  const hasUnpaidBensin = linkedList.some(
    (e) =>
      e.kategori === "bensin" && Number(e.nominal || 0) > 0 && !e.sudah_dibayar
  );

  const {
    alokasiGaji: alokasiGaji45,
    alokasiDividen: alokasiDividen50,
    alokasiKas: alokasiKas5,
  } = computePoolAllocations(
    dasarPembagian,
    persenGaji,
    persenDividen,
    persenKas
  );

  const initialStatus =
    dasarPembagian === 0
      ? hasUnpaidBensin
        ? "belum_dibayar"
        : "lunas"
      : "belum_dibayar";

  const { data: ph, error: phErr } = await supabase
    .from("pembagian_hasil")
    .insert({
      pemesanan_id: pemesanan.id,
      cabang_id: pemesanan.cabang_id,
      tanggal_transaksi: effectiveDate,
      persen_gaji: persenGaji,
      persen_dividen: persenDividen,
      persen_kas: persenKas,
      pendapatan_kotor: pendapatanKotor,
      pengurang_biaya: pengurangBiaya,
      dasar_pembagian: dasarPembagian,
      alokasi_gaji_45: alokasiGaji45,
      alokasi_dividen_50: alokasiDividen50,
      alokasi_kas_5: alokasiKas5,
      status_pembayaran: initialStatus,
    })
    .select("id")
    .single();

  if (phErr || !ph) {
    throw new Error(phErr?.message ?? "Gagal membuat header pembagian hasil.");
  }

  // Jika sponsor 100% (dasarPembagian === 0), tidak ada kewajiban gaji/dividen/kas
  if (dasarPembagian === 0) {
    return { id: ph.id, alreadyExists: false };
  }

  // 1. Detail Gaji Karyawan (berdasarkan persentase_gaji cabang)
  const { data: karyawanList } = await supabase
    .from("karyawan")
    .select("id, persentase_gaji")
    .eq("cabang_id", pemesanan.cabang_id)
    .eq("is_active", true);

  if (karyawanList && karyawanList.length > 0 && alokasiGaji45 > 0) {
    const activeIndices = karyawanList
      .map((k, idx) => (Number(k.persentase_gaji || 0) > 0 ? idx : -1))
      .filter((i) => i >= 0);
    const lastActiveIdx =
      activeIndices.length > 0 ? activeIndices[activeIndices.length - 1] : -1;

    let allocatedGaji = 0;
    const gajiRows = karyawanList.map((k, idx) => {
      const pct = Number(k.persentase_gaji || 0);
      let nom = 0;
      if (pct > 0) {
        if (idx === lastActiveIdx) {
          nom = Math.max(0, alokasiGaji45 - allocatedGaji);
        } else {
          nom = Math.round(alokasiGaji45 * (pct / 100));
          allocatedGaji += nom;
        }
      }
      return {
        pembagian_hasil_id: ph.id,
        karyawan_id: k.id,
        persentase_awal: pct,
        persentase: pct,
        nominal: nom,
        sudah_dibayar: false,
      };
    });
    const { error: gajiErr } = await supabase
      .from("pembagian_gaji_detail")
      .insert(gajiRows);
    if (gajiErr) throw new Error(gajiErr.message);
  }

  // 2. Detail Dividen Pemilik (proporsional setelah diskon per item produk; fallback ke tarif harian bila sponsor 100% terkena denda keterlambatan)
  const items =
    (pemesanan.pemesanan_item as Array<{
      produk_id: string;
      jumlah_unit?: number;
      harga_satuan_dipakai?: number;
      subtotal: number;
    }>) ?? [];

  if (items.length > 0 && alokasiDividen50 > 0) {
    const rawSubtotalSum = items.reduce(
      (sum, i) => sum + Number(i.subtotal || 0),
      0
    );
    const useDailyRateFallback = rawSubtotalSum <= 0;
    const getItemWeight = (it: {
      jumlah_unit?: number;
      harga_satuan_dipakai?: number;
      subtotal: number;
    }) =>
      useDailyRateFallback
        ? Number(it.jumlah_unit || 0) * Number(it.harga_satuan_dipakai || 0)
        : Number(it.subtotal || 0);

    const totalItemSubtotal = items.reduce(
      (sum, i) => sum + getItemWeight(i),
      0
    );
    const produkIds = Array.from(new Set(items.map((i) => i.produk_id)));
    const { data: ownerships } = await supabase
      .from("kepemilikan_aset")
      .select("produk_id, pemilik_id, persentase")
      .eq("cabang_id", pemesanan.cabang_id)
      .in("produk_id", produkIds);

    const dividenRows: Array<{
      pembagian_hasil_id: string;
      produk_id: string;
      pemilik_id: string;
      persentase_awal: number;
      persentase_final: number;
      nominal: number;
      sudah_dibayar: boolean;
    }> = [];

    const activeItemIndices = items
      .map((it, idx) => (getItemWeight(it) > 0 ? idx : -1))
      .filter((i) => i >= 0);
    const lastActiveItemIdx =
      activeItemIndices.length > 0
        ? activeItemIndices[activeItemIndices.length - 1]
        : -1;

    let allocatedDividenTotal = 0;
    for (let itemIdx = 0; itemIdx < items.length; itemIdx++) {
      const item = items[itemIdx];
      const itemSub = getItemWeight(item);

      let itemDividenPool = 0;
      if (itemSub > 0 && totalItemSubtotal > 0) {
        itemDividenPool =
          itemIdx === lastActiveItemIdx
            ? Math.max(0, alokasiDividen50 - allocatedDividenTotal)
            : Math.round(alokasiDividen50 * (itemSub / totalItemSubtotal));
        allocatedDividenTotal += itemDividenPool;
      }

      const owners = (ownerships ?? []).filter(
        (o) => o.produk_id === item.produk_id && Number(o.persentase) > 0
      );

      let allocatedOwners = 0;
      for (let oIdx = 0; oIdx < owners.length; oIdx++) {
        const owner = owners[oIdx];
        const pct = Number(owner.persentase);
        let nom = 0;
        if (itemDividenPool > 0) {
          nom =
            oIdx === owners.length - 1
              ? Math.max(0, itemDividenPool - allocatedOwners)
              : Math.round(itemDividenPool * (pct / 100));
          allocatedOwners += nom;
        }

        dividenRows.push({
          pembagian_hasil_id: ph.id,
          produk_id: item.produk_id,
          pemilik_id: owner.pemilik_id,
          persentase_awal: pct,
          persentase_final: pct,
          nominal: nom,
          sudah_dibayar: false,
        });
      }
    }

    if (dividenRows.length > 0) {
      const { error: divErr } = await supabase
        .from("pembagian_dividen_detail")
        .insert(dividenRows);
      if (divErr) throw new Error(divErr.message);
    }
  }

  // 3. Mutasi Kas Bisnis (masuk otomatis bila > 0)
  if (alokasiKas5 > 0) {
    const { error: kasErr } = await supabase.from("mutasi_kas").insert({
      cabang_id: pemesanan.cabang_id,
      pembagian_hasil_id: ph.id,
      jenis: "masuk",
      nominal: alokasiKas5,
      tanggal: effectiveDate,
      keterangan: `Alokasi Kas ${persenKas}% dari transaksi ${pemesanan.kode_pemesanan}`,
      created_by: userId ?? null,
    });
    if (kasErr) throw new Error(kasErr.message);
  }

  return { id: ph.id, alreadyExists: false };
}

/**
 * Mengubah skema pool (persen_gaji / persen_dividen / persen_kas) pada satu transaksi pembagian_hasil
 * (khusus sebelum ada pencairan), menghitung ulang detail Gaji & Dividen, dan menyinkronkan mutasi_kas.
 */
export async function updatePembagianHasilPoolSchema(
  supabase: SupabaseClient,
  params: {
    pembagianHasilId: string;
    cabangId: string;
    kodePemesanan: string;
    tanggalTransaksi: string;
    dasarPembagian: number;
    persenGaji: number;
    persenDividen: number;
    persenKas: number;
    gajiDetails: Array<{ id: string; persentase: number }>;
    dividenDetails: Array<{
      id: string;
      produk_id: string;
      persentase_final: number;
      nominal: number;
    }>;
    userId?: string | null;
  }
): Promise<void> {
  const {
    pembagianHasilId,
    cabangId,
    kodePemesanan,
    tanggalTransaksi,
    dasarPembagian,
    persenGaji,
    persenDividen,
    persenKas,
    gajiDetails,
    dividenDetails,
    userId,
  } = params;

  const { alokasiGaji, alokasiDividen, alokasiKas } = computePoolAllocations(
    dasarPembagian,
    persenGaji,
    persenDividen,
    persenKas
  );

  // 1. Update header pembagian_hasil
  const { error: phErr } = await supabase
    .from("pembagian_hasil")
    .update({
      persen_gaji: persenGaji,
      persen_dividen: persenDividen,
      persen_kas: persenKas,
      alokasi_gaji_45: alokasiGaji,
      alokasi_dividen_50: alokasiDividen,
      alokasi_kas_5: alokasiKas,
    })
    .eq("id", pembagianHasilId);

  if (phErr) throw new Error(phErr.message);

  // 2. Recalculate nominal gaji_detail sesuai persentase masing-masing
  if (gajiDetails.length > 0) {
    const activeIndices = gajiDetails
      .map((g, idx) => (Number(g.persentase) > 0 ? idx : -1))
      .filter((i) => i >= 0);
    const lastActiveIdx =
      activeIndices.length > 0 ? activeIndices[activeIndices.length - 1] : -1;

    let allocatedGaji = 0;
    for (let i = 0; i < gajiDetails.length; i++) {
      const g = gajiDetails[i];
      let newNom = 0;
      if (alokasiGaji > 0 && Number(g.persentase) > 0) {
        if (i === lastActiveIdx) {
          newNom = Math.max(0, alokasiGaji - allocatedGaji);
        } else {
          newNom = Math.round(alokasiGaji * (Number(g.persentase) / 100));
          allocatedGaji += newNom;
        }
      }
      const { error } = await supabase
        .from("pembagian_gaji_detail")
        .update({ nominal: newNom })
        .eq("id", g.id);
      if (error) throw new Error(error.message);
    }
  }

  // 3. Recalculate nominal dividen_detail proporsional terhadap pool tiap produk
  if (dividenDetails.length > 0) {
    const produkSumMap = new Map<string, number>();
    let totalOldDividen = 0;
    for (const d of dividenDetails) {
      const cur = produkSumMap.get(d.produk_id) ?? 0;
      produkSumMap.set(d.produk_id, cur + Number(d.nominal || 0));
      totalOldDividen += Number(d.nominal || 0);
    }

    const produkIds = Array.from(produkSumMap.keys());
    let allocatedDividenTotal = 0;

    for (let pIdx = 0; pIdx < produkIds.length; pIdx++) {
      const produkId = produkIds[pIdx];
      const oldProdukSum = produkSumMap.get(produkId) ?? 0;
      const produkPool =
        pIdx === produkIds.length - 1
          ? Math.max(0, alokasiDividen - allocatedDividenTotal)
          : totalOldDividen > 0
            ? Math.round(alokasiDividen * (oldProdukSum / totalOldDividen))
            : Math.round(alokasiDividen / produkIds.length);
      allocatedDividenTotal += produkPool;

      const prodItems = dividenDetails.filter((d) => d.produk_id === produkId);
      const activeIdxList = prodItems
        .map((d, idx) => (Number(d.persentase_final) > 0 ? idx : -1))
        .filter((i) => i >= 0);
      const lastAct =
        activeIdxList.length > 0 ? activeIdxList[activeIdxList.length - 1] : -1;

      let allocatedProd = 0;
      for (let i = 0; i < prodItems.length; i++) {
        const d = prodItems[i];
        let newNom = 0;
        if (produkPool > 0 && Number(d.persentase_final) > 0) {
          if (i === lastAct) {
            newNom = Math.max(0, produkPool - allocatedProd);
          } else {
            newNom = Math.round(
              produkPool * (Number(d.persentase_final) / 100)
            );
            allocatedProd += newNom;
          }
        }
        const { error } = await supabase
          .from("pembagian_dividen_detail")
          .update({ nominal: newNom })
          .eq("id", d.id);
        if (error) throw new Error(error.message);
      }
    }
  }

  // 4. Sinkronisasi mutasi_kas untuk transaksi ini
  const { data: existingKas } = await supabase
    .from("mutasi_kas")
    .select("id")
    .eq("pembagian_hasil_id", pembagianHasilId);

  if (alokasiKas <= 0) {
    if (existingKas && existingKas.length > 0) {
      const { error: delErr } = await supabase
        .from("mutasi_kas")
        .delete()
        .eq("pembagian_hasil_id", pembagianHasilId);
      if (delErr) throw new Error(delErr.message);
    }
  } else if (existingKas && existingKas.length > 0) {
    const { error: updErr } = await supabase
      .from("mutasi_kas")
      .update({
        nominal: alokasiKas,
        keterangan: `Alokasi Kas ${persenKas}% dari transaksi ${kodePemesanan}`,
      })
      .eq("id", existingKas[0].id);
    if (updErr) throw new Error(updErr.message);
  } else {
    const { error: insErr } = await supabase.from("mutasi_kas").insert({
      cabang_id: cabangId,
      pembagian_hasil_id: pembagianHasilId,
      jenis: "masuk",
      nominal: alokasiKas,
      tanggal: tanggalTransaksi,
      keterangan: `Alokasi Kas ${persenKas}% dari transaksi ${kodePemesanan}`,
      created_by: userId ?? null,
    });
    if (insErr) throw new Error(insErr.message);
  }
}

export interface BensinDistribusiItem {
  id: string;
  karyawan_id?: string | null;
  nominal: number;
  sudah_dibayar: boolean;
  tanggal_bayar?: string | null;
  keterangan?: string | null;
  karyawan?: {
    nama_karyawan: string;
    jabatan?: string | null;
    profile_id?: string | null;
  } | null;
}

/**
 * Mengambil daftar pengeluaran bensin tertaut transaksi dan mengelompokkannya per pemesanan_id.
 */
export async function fetchBensinByPemesananIds(
  supabase: SupabaseClient,
  pemesananIds: string[]
): Promise<Map<string, BensinDistribusiItem[]>> {
  const bensinMap = new Map<string, BensinDistribusiItem[]>();
  const uniqueIds = Array.from(new Set(pemesananIds.filter(Boolean)));
  if (uniqueIds.length === 0) return bensinMap;

  const { data } = await supabase
    .from("pengeluaran")
    .select(
      "id, pemesanan_id, penerima_karyawan_id, nominal, sudah_dibayar, tanggal_bayar, keterangan, karyawan(nama_karyawan, jabatan, profile_id)"
    )
    .eq("kategori", "bensin")
    .in("pemesanan_id", uniqueIds);

  for (const b of (data ?? []) as unknown as Array<{
    id: string;
    pemesanan_id: string | null;
    penerima_karyawan_id: string | null;
    nominal: number;
    sudah_dibayar: boolean;
    tanggal_bayar: string | null;
    keterangan: string | null;
    karyawan: {
      nama_karyawan: string;
      jabatan: string | null;
      profile_id: string | null;
    } | null;
  }>) {
    if (!b.pemesanan_id) continue;
    const list = bensinMap.get(b.pemesanan_id) ?? [];
    list.push({
      id: b.id,
      karyawan_id: b.penerima_karyawan_id,
      nominal: Number(b.nominal || 0),
      sudah_dibayar: Boolean(b.sudah_dibayar),
      tanggal_bayar: b.tanggal_bayar,
      keterangan: b.keterangan,
      karyawan: b.karyawan,
    });
    bensinMap.set(b.pemesanan_id, list);
  }

  return bensinMap;
}

export interface DistribusiInputRow {
  alokasi_kas_5?: number | null;
  cabang?: { nama_cabang: string } | null;
  pembagian_gaji_detail?: Array<{
    karyawan_id: string;
    nominal: number;
    sudah_dibayar: boolean;
    karyawan?: {
      nama_karyawan: string;
      jabatan?: string | null;
      profile_id?: string | null;
    } | null;
  }>;
  pembagian_dividen_detail?: Array<{
    pemilik_id: string;
    nominal: number;
    sudah_dibayar: boolean;
    pemilik?: {
      nama_pemilik: string;
      profile_id?: string | null;
    } | null;
  }>;
  bensin_items?: BensinDistribusiItem[];
}

export interface RekapGajiItem {
  id: string;
  nama: string;
  jabatan: string;
  cabang: string;
  total: number;
  dibayar: number;
  sisa: number;
  hasDuplicateName: boolean;
}

export interface RekapDividenItem {
  id: string;
  nama: string;
  total: number;
  dibayar: number;
  sisa: number;
}

export interface RekapPerAkunItem {
  key: string;
  nama: string;
  peranList: string[];
  gajiTotal: number;
  bensinTotal: number;
  dividenTotal: number;
  totalHak: number;
  sudahDibayar: number;
  sisa: number;
}

/**
 * Menghitung status pembayaran transaksi berdasarkan seluruh item Gaji, Dividen, dan Reimburse Bensin.
 */
export function computePembagianStatus(
  gaji: Array<{ nominal?: number; sudah_dibayar: boolean }> = [],
  dividen: Array<{ nominal?: number; sudah_dibayar: boolean }> = [],
  bensin: Array<{ nominal?: number; sudah_dibayar: boolean }> = []
): "belum_dibayar" | "sebagian_dibayar" | "lunas" {
  const allItems = [...gaji, ...dividen, ...bensin].filter(
    (item) => Number(item.nominal ?? 1) > 0
  );
  if (allItems.length === 0) return "lunas";
  const allPaid = allItems.every((item) => item.sudah_dibayar);
  if (allPaid) return "lunas";
  const anyPaid = allItems.some((item) => item.sudah_dibayar);
  return anyPaid ? "sebagian_dibayar" : "belum_dibayar";
}

/**
 * Mengagregasi kewajiban & pencairan pembagian hasil per jabatan karyawan,
 * per pemilik dividen, serta gabungan per akun/orang (Gaji + Bensin + Dividen).
 */
export function summarizeDistribusiPembagian(rows: DistribusiInputRow[]) {
  const karyawanMap = new Map<
    string,
    Omit<RekapGajiItem, "hasDuplicateName">
  >();
  const pemilikMap = new Map<string, RekapDividenItem>();
  const akunMap = new Map<
    string,
    {
      key: string;
      nama: string;
      peranSet: Set<string>;
      gajiTotal: number;
      bensinTotal: number;
      dividenTotal: number;
      totalHak: number;
      sudahDibayar: number;
      sisa: number;
    }
  >();

  let gajiDibayar = 0;
  let totalGajiSisa = 0;
  let bensinDibayar = 0;
  let totalBensinSisa = 0;
  let dividenDibayar = 0;
  let totalDividenSisa = 0;
  let totalKas = 0;

  for (const ph of rows) {
    totalKas += Number(ph.alokasi_kas_5 || 0);

    for (const g of ph.pembagian_gaji_detail ?? []) {
      const nom = Number(g.nominal || 0);
      const nama = g.karyawan?.nama_karyawan ?? "Karyawan";
      const jabatan = g.karyawan?.jabatan ?? "";
      const cur = karyawanMap.get(g.karyawan_id) ?? {
        id: g.karyawan_id,
        nama,
        jabatan,
        cabang: ph.cabang?.nama_cabang ?? "",
        total: 0,
        dibayar: 0,
        sisa: 0,
      };
      cur.total += nom;
      if (g.sudah_dibayar) {
        cur.dibayar += nom;
        gajiDibayar += nom;
      } else {
        cur.sisa += nom;
        totalGajiSisa += nom;
      }
      karyawanMap.set(g.karyawan_id, cur);

      const akunKey = g.karyawan?.profile_id
        ? `profile:${g.karyawan.profile_id}`
        : `karyawan:${g.karyawan_id}`;
      const akunCur = akunMap.get(akunKey) ?? {
        key: akunKey,
        nama,
        peranSet: new Set<string>(),
        gajiTotal: 0,
        bensinTotal: 0,
        dividenTotal: 0,
        totalHak: 0,
        sudahDibayar: 0,
        sisa: 0,
      };
      akunCur.peranSet.add(jabatan ? `Gaji (${jabatan})` : "Gaji");
      akunCur.gajiTotal += nom;
      akunCur.totalHak += nom;
      if (g.sudah_dibayar) akunCur.sudahDibayar += nom;
      else akunCur.sisa += nom;
      akunMap.set(akunKey, akunCur);
    }

    for (const b of ph.bensin_items ?? []) {
      const nom = Number(b.nominal || 0);
      if (nom <= 0) continue;
      const nama = b.karyawan?.nama_karyawan ?? "Pengantar (Bensin)";
      if (b.sudah_dibayar) bensinDibayar += nom;
      else totalBensinSisa += nom;

      const akunKey = b.karyawan?.profile_id
        ? `profile:${b.karyawan.profile_id}`
        : b.karyawan_id
          ? `karyawan:${b.karyawan_id}`
          : `bensin:${b.id}`;
      const akunCur = akunMap.get(akunKey) ?? {
        key: akunKey,
        nama,
        peranSet: new Set<string>(),
        gajiTotal: 0,
        bensinTotal: 0,
        dividenTotal: 0,
        totalHak: 0,
        sudahDibayar: 0,
        sisa: 0,
      };
      akunCur.peranSet.add("Bensin");
      akunCur.bensinTotal += nom;
      akunCur.totalHak += nom;
      if (b.sudah_dibayar) akunCur.sudahDibayar += nom;
      else akunCur.sisa += nom;
      akunMap.set(akunKey, akunCur);
    }

    for (const d of ph.pembagian_dividen_detail ?? []) {
      const nom = Number(d.nominal || 0);
      const nama = d.pemilik?.nama_pemilik ?? "Pemilik";
      const cur = pemilikMap.get(d.pemilik_id) ?? {
        id: d.pemilik_id,
        nama,
        total: 0,
        dibayar: 0,
        sisa: 0,
      };
      cur.total += nom;
      if (d.sudah_dibayar) {
        cur.dibayar += nom;
        dividenDibayar += nom;
      } else {
        cur.sisa += nom;
        totalDividenSisa += nom;
      }
      pemilikMap.set(d.pemilik_id, cur);

      const akunKey = d.pemilik?.profile_id
        ? `profile:${d.pemilik.profile_id}`
        : `pemilik:${d.pemilik_id}`;
      const akunCur = akunMap.get(akunKey) ?? {
        key: akunKey,
        nama,
        peranSet: new Set<string>(),
        gajiTotal: 0,
        bensinTotal: 0,
        dividenTotal: 0,
        totalHak: 0,
        sudahDibayar: 0,
        sisa: 0,
      };
      akunCur.peranSet.add("Pemilik Dividen");
      akunCur.dividenTotal += nom;
      akunCur.totalHak += nom;
      if (d.sudah_dibayar) akunCur.sudahDibayar += nom;
      else akunCur.sisa += nom;
      akunMap.set(akunKey, akunCur);
    }
  }

  const rawKaryawan = Array.from(karyawanMap.values()).sort(
    (a, b) => b.sisa - a.sisa
  );
  const nameCounts = new Map<string, number>();
  for (const k of rawKaryawan) {
    nameCounts.set(k.nama, (nameCounts.get(k.nama) ?? 0) + 1);
  }

  const karyawan: RekapGajiItem[] = rawKaryawan.map((k) => ({
    ...k,
    hasDuplicateName: (nameCounts.get(k.nama) ?? 0) > 1,
  }));

  const pemilik: RekapDividenItem[] = Array.from(pemilikMap.values()).sort(
    (a, b) => b.sisa - a.sisa
  );

  const perAkun: RekapPerAkunItem[] = Array.from(akunMap.values())
    .map((a) => ({
      key: a.key,
      nama: a.nama,
      peranList: Array.from(a.peranSet),
      gajiTotal: a.gajiTotal,
      bensinTotal: a.bensinTotal,
      dividenTotal: a.dividenTotal,
      totalHak: a.totalHak,
      sudahDibayar: a.sudahDibayar,
      sisa: a.sisa,
    }))
    .sort((a, b) => b.sisa - a.sisa);

  return {
    karyawan,
    pemilik,
    perAkun,
    gajiDibayar,
    totalGajiSisa,
    bensinDibayar,
    totalBensinSisa,
    dividenDibayar,
    totalDividenSisa,
    totalHarusDibagikan: totalGajiSisa + totalBensinSisa + totalDividenSisa,
    totalKas,
  };
}
