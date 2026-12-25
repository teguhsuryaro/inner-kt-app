"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Tag, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  JENIS_DISKON_LABEL,
  KATEGORI_TARIF_LABEL,
  type JenisDiskon,
  type KategoriTarif,
} from "@/lib/constants";
import { formatRupiah } from "@/lib/formatters";
import {
  calculateDurationDays,
  checkStockAvailability,
  getUnitPriceForDuration,
} from "@/lib/rental-utils";
import { logActivity } from "@/lib/audit-log";
import type { Pemesanan, Produk, Profile } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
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

export interface EditPemesananItemJoin {
  id: string;
  produk_id: string;
  jumlah_unit: number;
  harga_satuan_dipakai: number;
  is_harga_khusus: boolean;
  diskon_item?: number;
  subtotal: number;
  produk?: { kode_produk: string; nama_produk: string } | null;
}

export interface EditPemesananBooking extends Pemesanan {
  cabang?: { nama_cabang: string } | null;
  customer?: {
    nama: string;
    kontak: string | null;
    instansi: string | null;
  } | null;
  pemesanan_item?: EditPemesananItemJoin[];
}

interface DraftItem {
  produk_id: string;
  jumlahStr: string;
}

function isoToDateTimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

interface EditPemesananModalProps {
  booking: EditPemesananBooking | null;
  produkList: Produk[];
  userProfile: Pick<Profile, "id" | "nama_lengkap" | "role"> | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<void> | void;
}

export function EditPemesananModal({
  booking,
  produkList,
  userProfile,
  open,
  onOpenChange,
  onSaved,
}: EditPemesananModalProps) {
  const isMenungguDp = booking?.status === "menunggu_dp";

  // Customer & Event fields
  const [namaPemesan, setNamaPemesan] = useState("");
  const [kontakPemesan, setKontakPemesan] = useState("");
  const [instansiPemesan, setInstansiPemesan] = useState("");
  const [posisiPemesan, setPosisiPemesan] = useState("");
  const [namaEvent, setNamaEvent] = useState("");
  const [lokasiEvent, setLokasiEvent] = useState("");
  const [jaminan, setJaminan] = useState("");
  const [catatan, setCatatan] = useState("");
  const [kategoriTarif, setKategoriTarif] = useState<KategoriTarif>("umum");

  // Schedule
  const [tanggalMulai, setTanggalMulai] = useState("");
  const [tanggalSelesai, setTanggalSelesai] = useState("");

  // Items (editable when menunggu_dp)
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [stockMap, setStockMap] = useState<Record<string, number>>({});
  const [checkingStock, setCheckingStock] = useState(false);

  // Discount (editable when menunggu_dp)
  const [useDiskon, setUseDiskon] = useState(false);
  const [diskonMode, setDiskonMode] = useState<"global" | "per_item">("global");
  const [jenisDiskon, setJenisDiskon] = useState<JenisDiskon>("sponsor");
  const [nominalDiskonStr, setNominalDiskonStr] = useState("");
  const [itemDiskonMap, setItemDiskonMap] = useState<Record<string, string>>(
    {}
  );
  const [linkMou, setLinkMou] = useState("");

  // Mandatory audit reason
  const [alasanEdit, setAlasanEdit] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !booking) return;

    setNamaPemesan(booking.customer?.nama ?? "");
    setKontakPemesan(booking.customer?.kontak ?? "");
    setInstansiPemesan(booking.customer?.instansi ?? "");
    setPosisiPemesan(booking.posisi_pemesan ?? "");
    setNamaEvent(booking.nama_event ?? "");
    setLokasiEvent(booking.lokasi_event ?? "");
    setJaminan(booking.jaminan ?? "");
    setCatatan(booking.catatan ?? "");
    setKategoriTarif(booking.kategori_tarif ?? "umum");
    setTanggalMulai(isoToDateTimeLocal(booking.tanggal_mulai));
    setTanggalSelesai(isoToDateTimeLocal(booking.tanggal_selesai));

    const existingItems = booking.pemesanan_item ?? [];
    setDraftItems(
      existingItems.map((it) => ({
        produk_id: it.produk_id,
        jumlahStr: String(it.jumlah_unit),
      }))
    );

    const hasPerItemDiskon = existingItems.some(
      (it) => Number(it.diskon_item || 0) > 0
    );
    const hasAnyDiskon =
      Boolean(booking.jenis_diskon) || Number(booking.nominal_diskon || 0) > 0;

    setUseDiskon(hasAnyDiskon);
    setDiskonMode(hasPerItemDiskon ? "per_item" : "global");
    setJenisDiskon(booking.jenis_diskon ?? "sponsor");
    setNominalDiskonStr(
      Number(booking.nominal_diskon || 0) > 0
        ? String(booking.nominal_diskon)
        : ""
    );
    const nextItemMap: Record<string, string> = {};
    for (const it of existingItems) {
      if (Number(it.diskon_item || 0) > 0) {
        nextItemMap[it.produk_id] = String(it.diskon_item);
      }
    }
    setItemDiskonMap(nextItemMap);
    setLinkMou(booking.link_mou ?? "");
    setAlasanEdit("");
  }, [open, booking]);

  const durasiHari = useMemo(() => {
    if (!tanggalMulai || !tanggalSelesai) return booking?.durasi_hari ?? 1;
    const s = new Date(tanggalMulai);
    const e = new Date(tanggalSelesai);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e <= s) {
      return 0;
    }
    return calculateDurationDays(s.toISOString(), e.toISOString());
  }, [tanggalMulai, tanggalSelesai, booking?.durasi_hari]);

  // Live stock check excluding this booking ID
  useEffect(() => {
    if (!open || !booking || !tanggalMulai || !tanggalSelesai) return;
    const s = new Date(tanggalMulai);
    const e = new Date(tanggalSelesai);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e <= s) {
      return;
    }

    let cancelled = false;
    async function runCheck() {
      if (!booking) return;
      setCheckingStock(true);
      const supabase = createClient();
      const sIso = s.toISOString();
      const eIso = e.toISOString();
      const uniqueIds = Array.from(
        new Set(draftItems.map((d) => d.produk_id).filter(Boolean))
      );
      const map: Record<string, number> = {};
      await Promise.all(
        uniqueIds.map(async (pid) => {
          try {
            map[pid] = await checkStockAvailability(
              supabase,
              booking.cabang_id,
              pid,
              sIso,
              eIso,
              booking.id
            );
          } catch {
            map[pid] = 0;
          }
        })
      );
      if (!cancelled) {
        setStockMap(map);
        setCheckingStock(false);
      }
    }

    void runCheck();
    return () => {
      cancelled = true;
    };
  }, [open, booking, tanggalMulai, tanggalSelesai, draftItems]);

  const calculatedItems = useMemo(() => {
    const effDurasi = Math.max(1, durasiHari || 1);
    return draftItems
      .filter((d) => d.produk_id)
      .map((d) => {
        const produk = produkList.find((p) => p.id === d.produk_id);
        const existingItem = booking?.pemesanan_item?.find(
          (it) => it.produk_id === d.produk_id
        );
        const qty = Math.max(0, parseInt(d.jumlahStr, 10) || 0);
        const pricing = produk
          ? getUnitPriceForDuration(produk, effDurasi, kategoriTarif)
          : {
              harga: existingItem?.harga_satuan_dipakai ?? 0,
              isHargaKhusus: existingItem?.is_harga_khusus ?? false,
            };
        const subtotalKotor = pricing.harga * qty * effDurasi;
        const rawDiskonItem = Number(itemDiskonMap[d.produk_id] || 0);
        const diskonItem =
          useDiskon && diskonMode === "per_item"
            ? Math.min(subtotalKotor, Math.max(0, rawDiskonItem))
            : 0;
        const subtotalBersih = Math.max(0, subtotalKotor - diskonItem);
        return {
          produk_id: d.produk_id,
          nama_produk:
            produk?.nama_produk ??
            existingItem?.produk?.nama_produk ??
            "Produk",
          jumlah_unit: qty,
          hargaAsli:
            produk?.harga_asli_per_hari ??
            (existingItem as { harga_asli_per_hari?: number | null } | undefined)
              ?.harga_asli_per_hari ??
            null,
          hargaSatuan: pricing.harga,
          isHargaKhusus: pricing.isHargaKhusus,
          subtotalKotor,
          diskonItem,
          subtotalBersih,
        };
      });
  }, [
    draftItems,
    produkList,
    booking?.pemesanan_item,
    durasiHari,
    kategoriTarif,
    useDiskon,
    diskonMode,
    itemDiskonMap,
  ]);

  const subtotalKotorTotal = useMemo(
    () => calculatedItems.reduce((acc, it) => acc + it.subtotalKotor, 0),
    [calculatedItems]
  );

  const nominalDiskonFinal = useMemo(() => {
    if (!useDiskon) return 0;
    if (diskonMode === "per_item") {
      return calculatedItems.reduce((acc, it) => acc + it.diskonItem, 0);
    }
    const raw = Math.max(0, Number(nominalDiskonStr) || 0);
    return Math.min(subtotalKotorTotal, raw);
  }, [
    useDiskon,
    diskonMode,
    calculatedItems,
    nominalDiskonStr,
    subtotalKotorTotal,
  ]);

  const totalBiayaFinal = Math.max(0, subtotalKotorTotal - nominalDiskonFinal);

  function addItemRow() {
    const usedIds = new Set(draftItems.map((d) => d.produk_id));
    const available = produkList.find((p) => !usedIds.has(p.id));
    if (!available) {
      toast.info("Semua produk aktif sudah ditambahkan.");
      return;
    }
    setDraftItems((prev) => [
      ...prev,
      { produk_id: available.id, jumlahStr: "1" },
    ]);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!booking) return;

    const reason = alasanEdit.trim();
    if (reason.length < 3) {
      toast.error("Alasan perubahan wajib diisi (minimal 3 karakter).");
      return;
    }
    if (!namaPemesan.trim()) {
      toast.error("Nama pemesan wajib diisi.");
      return;
    }
    if (!namaEvent.trim()) {
      toast.error("Nama acara wajib diisi (isi '-' jika belum ada).");
      return;
    }
    if (!tanggalMulai || !tanggalSelesai) {
      toast.error("Tanggal mulai & selesai wajib diisi.");
      return;
    }

    const startDate = new Date(tanggalMulai);
    const endDate = new Date(tanggalSelesai);
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      endDate <= startDate
    ) {
      toast.error("Tanggal & jam selesai harus setelah tanggal & jam mulai.");
      return;
    }

    if (calculatedItems.length === 0) {
      toast.error("Minimal 1 item produk wajib ada.");
      return;
    }
    if (calculatedItems.some((it) => it.jumlah_unit <= 0)) {
      toast.error("Jumlah unit setiap item harus minimal 1.");
      return;
    }

    // Anti duplikat produk
    const idSet = new Set(calculatedItems.map((it) => it.produk_id));
    if (idSet.size !== calculatedItems.length) {
      toast.error("Terdapat produk duplikat dalam daftar item.");
      return;
    }

    // Validasi total_biaya >= total_dibayar
    const totalDibayar = Number(booking.total_dibayar || 0);
    if (totalBiayaFinal < totalDibayar) {
      toast.error(
        `Total biaya baru (${formatRupiah(totalBiayaFinal)}) tidak boleh lebih kecil dari total yang sudah dibayar (${formatRupiah(totalDibayar)}).`
      );
      return;
    }

    if (isMenungguDp && useDiskon && jenisDiskon === "sponsor" && !linkMou.trim()) {
      toast.error("Link MoU Sponsor wajib diisi untuk diskon jenis Sponsor.");
      return;
    }

    setSaving(true);
    const supabase = createClient();
    const newStartIso = startDate.toISOString();
    const newEndIso = endDate.toISOString();

    try {
      // Validasi stok atomik saat sudah_dp / berlangsung (dengan excludePemesananId)
      if (!isMenungguDp) {
        for (const it of calculatedItems) {
          const avail = await checkStockAvailability(
            supabase,
            booking.cabang_id,
            it.produk_id,
            newStartIso,
            newEndIso,
            booking.id
          );
          if (it.jumlah_unit > avail) {
            throw new Error(
              `Stok ${it.nama_produk} tidak mencukupi pada jadwal baru (butuh ${it.jumlah_unit}, tersedia ${avail}).`
            );
          }
        }
      }

      // 1. Perbarui data customer bila nama/kontak/instansi berubah
      const custChanged =
        namaPemesan.trim() !== (booking.customer?.nama ?? "") ||
        (kontakPemesan.trim() || null) !== (booking.customer?.kontak ?? null) ||
        (instansiPemesan.trim() || null) !==
          (booking.customer?.instansi ?? null);

      if (custChanged) {
        const { error: custErr } = await supabase
          .from("customer")
          .update({
            nama: namaPemesan.trim(),
            kontak: kontakPemesan.trim() || null,
            instansi: instansiPemesan.trim() || null,
            posisi_pemesan: posisiPemesan.trim() || null,
          })
          .eq("id", booking.customer_id);
        if (custErr) {
          throw new Error("Gagal memperbarui data customer: " + custErr.message);
        }
      }

      // 2. Perbarui tabel pemesanan
      const updatePayload: Record<string, unknown> = {
        nama_event: namaEvent.trim() || null,
        lokasi_event: lokasiEvent.trim() || null,
        posisi_pemesan: posisiPemesan.trim() || null,
        jaminan: jaminan.trim() || null,
        catatan: catatan.trim() || null,
        tanggal_mulai: newStartIso,
        tanggal_selesai: newEndIso,
        durasi_hari: durasiHari,
        subtotal_sebelum_diskon: subtotalKotorTotal,
        nominal_diskon: nominalDiskonFinal,
        total_biaya: totalBiayaFinal,
      };

      if (isMenungguDp) {
        updatePayload.kategori_tarif = kategoriTarif;
        updatePayload.jenis_diskon = useDiskon ? jenisDiskon : null;
        updatePayload.link_mou =
          useDiskon && jenisDiskon === "sponsor" ? linkMou.trim() : null;
      }

      const { error: updErr } = await supabase
        .from("pemesanan")
        .update(updatePayload)
        .eq("id", booking.id);
      if (updErr) {
        throw new Error("Gagal memperbarui pemesanan: " + updErr.message);
      }

      // 3. Perbarui pemesanan_item (replace saat menunggu_dp, atau update harga/subtotal saat durasi berubah)
      const durasiChanged = durasiHari !== Number(booking.durasi_hari || 1);
      if (isMenungguDp) {
        const { error: delItemErr } = await supabase
          .from("pemesanan_item")
          .delete()
          .eq("pemesanan_id", booking.id);
        if (delItemErr) {
          throw new Error(
            "Gagal memperbarui daftar item: " + delItemErr.message
          );
        }

        const { error: insItemErr } = await supabase
          .from("pemesanan_item")
          .insert(
            calculatedItems.map((it) => ({
              pemesanan_id: booking.id,
              produk_id: it.produk_id,
              jumlah_unit: it.jumlah_unit,
              harga_asli_per_hari: it.hargaAsli,
              harga_satuan_dipakai: it.hargaSatuan,
              is_harga_khusus: it.isHargaKhusus,
              diskon_item:
                useDiskon && diskonMode === "per_item" ? it.diskonItem : 0,
              subtotal:
                useDiskon && diskonMode === "per_item"
                  ? it.subtotalBersih
                  : it.subtotalKotor,
            }))
          );
        if (insItemErr) {
          throw new Error("Gagal menyimpan item baru: " + insItemErr.message);
        }
      } else if (durasiChanged) {
        for (const existing of booking.pemesanan_item ?? []) {
          const calc = calculatedItems.find(
            (c) => c.produk_id === existing.produk_id
          );
          if (!calc) continue;
          const nextDiskonItem = Math.min(
            calc.subtotalKotor,
            Number(existing.diskon_item || 0)
          );
          await supabase
            .from("pemesanan_item")
            .update({
              harga_satuan_dipakai: calc.hargaSatuan,
              is_harga_khusus: calc.isHargaKhusus,
              diskon_item: nextDiskonItem,
              subtotal: Math.max(0, calc.subtotalKotor - nextDiskonItem),
            })
            .eq("id", existing.id);
        }
      }

      // 4. Catat Audit Log
      await logActivity(supabase, {
        userProfile,
        cabangId: booking.cabang_id,
        module: "pemesanan",
        action: "edit",
        entityId: booking.id,
        entityLabel: booking.kode_pemesanan,
        summary: `Mengedit pemesanan ${booking.kode_pemesanan} (${namaEvent.trim() || namaPemesan.trim()})`,
        reason,
        beforeData: {
          nama_pemesan: booking.customer?.nama ?? "-",
          kontak: booking.customer?.kontak ?? "-",
          nama_event: booking.nama_event ?? "-",
          lokasi_event: booking.lokasi_event ?? "-",
          tanggal_mulai: booking.tanggal_mulai,
          tanggal_selesai: booking.tanggal_selesai,
          durasi_hari: booking.durasi_hari,
          nominal_diskon: Number(booking.nominal_diskon || 0),
          total_biaya: Number(booking.total_biaya || 0),
        },
        afterData: {
          nama_pemesan: namaPemesan.trim(),
          kontak: kontakPemesan.trim() || "-",
          nama_event: namaEvent.trim() || "-",
          lokasi_event: lokasiEvent.trim() || "-",
          tanggal_mulai: newStartIso,
          tanggal_selesai: newEndIso,
          durasi_hari: durasiHari,
          nominal_diskon: nominalDiskonFinal,
          total_biaya: totalBiayaFinal,
        },
      });

      toast.success(`Pemesanan ${booking.kode_pemesanan} berhasil diperbarui.`);
      onOpenChange(false);
      await onSaved();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan perubahan."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent preventOutsideClose className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            Edit Pemesanan{" "}
            <span className="font-mono">{booking?.kode_pemesanan}</span>
          </DialogTitle>
          <DialogDescription>
            {isMenungguDp
              ? "Status Menunggu DP: seluruh informasi, jadwal, daftar item, dan diskon dapat diperbarui."
              : "Status Sudah DP / Berlangsung: data penyewa, acara, dan jadwal dapat diperbarui (daftar item & diskon terkunci)."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Data Penyewa & Acara */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Nama Pemesan / PIC *</Label>
              <Input
                value={namaPemesan}
                onChange={(e) => setNamaPemesan(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>No. WA / Kontak</Label>
              <Input
                value={kontakPemesan}
                onChange={(e) => setKontakPemesan(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Instansi / Organisasi</Label>
              <Input
                value={instansiPemesan}
                onChange={(e) => setInstansiPemesan(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Posisi / Jabatan</Label>
              <Input
                value={posisiPemesan}
                onChange={(e) => setPosisiPemesan(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Nama Acara *</Label>
              <Input
                value={namaEvent}
                onChange={(e) => setNamaEvent(e.target.value)}
                placeholder="Contoh: Dies Natalis FEB / isi '-' jika belum ada"
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Lokasi Acara</Label>
              <Input
                value={lokasiEvent}
                onChange={(e) => setLokasiEvent(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Jaminan</Label>
              <Input
                value={jaminan}
                onChange={(e) => setJaminan(e.target.value)}
                placeholder="KTM / KTP / Deposit"
              />
            </div>
            {isMenungguDp && (
              <div className="space-y-1">
                <Label>Kategori Tarif</Label>
                <Select
                  value={kategoriTarif}
                  items={(
                    Object.keys(KATEGORI_TARIF_LABEL) as KategoriTarif[]
                  ).map((k) => ({ value: k, label: KATEGORI_TARIF_LABEL[k] }))}
                  onValueChange={(v) =>
                    setKategoriTarif((v as KategoriTarif) ?? "umum")
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(
                      Object.keys(KATEGORI_TARIF_LABEL) as KategoriTarif[]
                    ).map((k) => (
                      <SelectItem key={k} value={k}>
                        {KATEGORI_TARIF_LABEL[k]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {/* Tanggal & Jam Sewa */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Tanggal &amp; Jam Mulai *</Label>
              <Input
                type="datetime-local"
                value={tanggalMulai}
                onChange={(e) => setTanggalMulai(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Tanggal &amp; Jam Selesai *</Label>
              <Input
                type="datetime-local"
                value={tanggalSelesai}
                onChange={(e) => setTanggalSelesai(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
            <span>
              Durasi Terhitung: <strong>{durasiHari} Hari</strong>
            </span>
            <Badge variant="outline" className="text-[11px]">
              Tarif: {KATEGORI_TARIF_LABEL[kategoriTarif]}
            </Badge>
            {checkingStock && (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> Cek stok...
              </span>
            )}
          </div>

          {/* Daftar Item */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Daftar Produk Disewa</Label>
              {isMenungguDp && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addItemRow}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Tambah Item
                </Button>
              )}
            </div>

            {isMenungguDp ? (
              <div className="space-y-2">
                {draftItems.map((item, idx) => {
                  const calc = calculatedItems.find(
                    (c) => c.produk_id === item.produk_id
                  );
                  const avail = stockMap[item.produk_id];
                  const qtyNum = parseInt(item.jumlahStr, 10) || 0;
                  const lacking =
                    typeof avail === "number" && qtyNum > avail;

                  return (
                    <div
                      key={`${item.produk_id}-${idx}`}
                      className="flex flex-col gap-2 rounded-lg border p-2.5 sm:flex-row sm:items-center"
                    >
                      <div className="flex-1">
                        <Select
                          value={item.produk_id}
                          items={produkList.map((p) => ({
                            value: p.id,
                            label: p.nama_produk,
                          }))}
                          onValueChange={(val) => {
                            if (!val) return;
                            setDraftItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, produk_id: val } : row
                              )
                            );
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Pilih produk" />
                          </SelectTrigger>
                          <SelectContent>
                            {produkList.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.nama_produk}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          min={1}
                          className="w-20"
                          value={item.jumlahStr}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, jumlahStr: e.target.value }
                                  : row
                              )
                            )
                          }
                        />
                        <div className="min-w-[120px] text-right text-xs">
                          <div className="font-semibold">
                            {formatRupiah(calc?.subtotalKotor ?? 0)}
                          </div>
                          {typeof avail === "number" && (
                            <div
                              className={
                                lacking
                                  ? "text-destructive font-medium"
                                  : "text-muted-foreground"
                              }
                            >
                              Tersedia: {avail} unit
                            </div>
                          )}
                        </div>
                        {draftItems.length > 1 && (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() =>
                              setDraftItems((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-lg border bg-muted/20 p-3 text-xs space-y-1">
                {calculatedItems.map((it) => {
                  const avail = stockMap[it.produk_id];
                  const lacking =
                    typeof avail === "number" && it.jumlah_unit > avail;
                  return (
                    <div
                      key={it.produk_id}
                      className="flex items-center justify-between gap-2"
                    >
                      <span>
                        {it.nama_produk} × <strong>{it.jumlah_unit}</strong>
                        {lacking && (
                          <span className="ml-2 text-destructive font-medium">
                            (Stok jadwal baru kurang: sisa {avail})
                          </span>
                        )}
                      </span>
                      <span className="font-medium">
                        {formatRupiah(it.subtotalKotor)}
                      </span>
                    </div>
                  );
                })}
                <p className="pt-1 text-[11px] text-muted-foreground">
                  Daftar item &amp; diskon terkunci karena pesanan sudah
                  memiliki pembayaran masuk.
                </p>
              </div>
            )}
          </div>

          {/* Diskon (hanya editable saat menunggu_dp) */}
          {isMenungguDp && (
            <div className="rounded-lg border p-3 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  <Tag className="h-4 w-4" />
                  <span>Diskon / Sponsor</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={useDiskon ? "secondary" : "outline"}
                  onClick={() => setUseDiskon((v) => !v)}
                >
                  {useDiskon ? "Matikan Diskon" : "Tambah / Edit Diskon"}
                </Button>
              </div>

              {useDiskon && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Jenis Diskon</Label>
                      <Select
                        value={jenisDiskon}
                        items={(
                          Object.keys(JENIS_DISKON_LABEL) as JenisDiskon[]
                        ).map((k) => ({ value: k, label: JENIS_DISKON_LABEL[k] }))}
                        onValueChange={(v) =>
                          setJenisDiskon((v as JenisDiskon) ?? "sponsor")
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(
                            Object.keys(JENIS_DISKON_LABEL) as JenisDiskon[]
                          ).map((k) => (
                            <SelectItem key={k} value={k}>
                              {JENIS_DISKON_LABEL[k]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Mode Diskon</Label>
                      <Select
                        value={diskonMode}
                        items={[
                          { value: "global", label: "Diskon Global" },
                          { value: "per_item", label: "Diskon per Item" },
                        ]}
                        onValueChange={(v) =>
                          setDiskonMode(
                            v === "per_item" ? "per_item" : "global"
                          )
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="global">Diskon Global</SelectItem>
                          <SelectItem value="per_item">
                            Diskon per Item
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {diskonMode === "global" ? (
                    <div className="space-y-1">
                      <Label>Nominal Diskon Global (Rp)</Label>
                      <Input
                        type="number"
                        min={0}
                        max={subtotalKotorTotal}
                        value={nominalDiskonStr}
                        onChange={(e) => setNominalDiskonStr(e.target.value)}
                        placeholder={`Maks ${formatRupiah(subtotalKotorTotal)}`}
                      />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {calculatedItems.map((it) => (
                        <div
                          key={`disc-${it.produk_id}`}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="truncate flex-1">
                            {it.nama_produk} (Subtotal{" "}
                            {formatRupiah(it.subtotalKotor)})
                          </span>
                          <Input
                            type="number"
                            min={0}
                            max={it.subtotalKotor}
                            className="w-36"
                            placeholder="Diskon Rp"
                            value={itemDiskonMap[it.produk_id] ?? ""}
                            onChange={(e) =>
                              setItemDiskonMap((prev) => ({
                                ...prev,
                                [it.produk_id]: e.target.value,
                              }))
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {jenisDiskon === "sponsor" && (
                    <div className="space-y-1">
                      <Label>Link MoU Sponsor *</Label>
                      <Input
                        value={linkMou}
                        onChange={(e) => setLinkMou(e.target.value)}
                        placeholder="https://drive.google.com/..."
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Ringkasan Total */}
          <div className="rounded-lg border bg-muted/30 p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal Kotor</span>
              <span>{formatRupiah(subtotalKotorTotal)}</span>
            </div>
            {nominalDiskonFinal > 0 && (
              <div className="flex justify-between text-blue-600">
                <span>Diskon</span>
                <span>-{formatRupiah(nominalDiskonFinal)}</span>
              </div>
            )}
            <div className="flex justify-between border-t pt-1.5 text-sm font-bold">
              <span>Total Biaya Baru</span>
              <span>{formatRupiah(totalBiayaFinal)}</span>
            </div>
            {Number(booking?.total_dibayar || 0) > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Sudah Dibayar</span>
                <span>{formatRupiah(booking?.total_dibayar ?? 0)}</span>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <Label>Catatan Pemesanan</Label>
            <Textarea
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="alasan-edit-pemesanan">Alasan Perubahan *</Label>
            <Textarea
              id="alasan-edit-pemesanan"
              rows={2}
              placeholder="Contoh: Koreksi bulan acara dari Desember ke Oktober / tambah diskon Earphone 100%..."
              value={alasanEdit}
              onChange={(e) => setAlasanEdit(e.target.value)}
              required
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={saving || alasanEdit.trim().length < 3}
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Simpan Perubahan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
