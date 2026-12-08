"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Tag } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { JENIS_DISKON_LABEL, type JenisDiskon } from "@/lib/constants";
import { formatRupiah } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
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

export interface DiskonTargetPemesanan {
  id: string;
  kode_pemesanan: string;
  subtotal_sebelum_diskon: number;
  total_biaya: number;
  total_dibayar: number;
  jenis_diskon: JenisDiskon | null;
  nominal_diskon: number;
  link_mou: string | null;
  catatan: string | null;
}

interface DiskonItemRow {
  id: string;
  produk_id: string;
  namaProduk: string;
  subtotalBruto: number;
  diskonItem: number;
}

interface DiskonModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pemesanan: DiskonTargetPemesanan | null;
  onSaved: () => void | Promise<void>;
}

export function DiskonModal({
  open,
  onOpenChange,
  pemesanan,
  onSaved,
}: DiskonModalProps) {
  const [diskonMode, setDiskonMode] = useState<"global" | "per_item">("global");
  const [jenisDiskon, setJenisDiskon] = useState<JenisDiskon>("sponsor");
  const [nominalStr, setNominalStr] = useState("");
  const [pctStr, setPctStr] = useState("");
  const [items, setItems] = useState<DiskonItemRow[]>([]);
  const [itemDiskonMap, setItemDiskonMap] = useState<
    Record<string, { nom: string; pct: string }>
  >({});
  const [linkMou, setLinkMou] = useState("");
  const [catatan, setCatatan] = useState("");
  const [saving, setSaving] = useState(false);

  const subtotalAwal = pemesanan
    ? Number(pemesanan.subtotal_sebelum_diskon || pemesanan.total_biaya || 0)
    : 0;

  useEffect(() => {
    if (!pemesanan || !open) return;
    let cancelled = false;

    setJenisDiskon(pemesanan.jenis_diskon ?? "sponsor");
    const initNom = Number(pemesanan.nominal_diskon || 0);
    setNominalStr(initNom > 0 ? String(initNom) : "");
    setPctStr(
      initNom > 0 && subtotalAwal > 0
        ? String(Number(((initNom / subtotalAwal) * 100).toFixed(2)))
        : ""
    );
    setLinkMou(pemesanan.link_mou ?? "");
    setCatatan(pemesanan.catatan ?? "");

    async function loadItems() {
      const supabase = createClient();
      const { data } = await supabase
        .from("pemesanan_item")
        .select("id, produk_id, diskon_item, subtotal, produk(nama_produk)")
        .eq("pemesanan_id", pemesanan!.id);

      if (cancelled) return;

      const parsed: DiskonItemRow[] = (
        (data ?? []) as unknown as Array<{
          id: string;
          produk_id: string;
          diskon_item?: number | null;
          subtotal: number;
          produk: { nama_produk: string } | null;
        }>
      ).map((r) => {
        const dItem = Number(r.diskon_item || 0);
        const sub = Number(r.subtotal || 0);
        return {
          id: r.id,
          produk_id: r.produk_id,
          namaProduk: r.produk?.nama_produk ?? "Produk",
          subtotalBruto: sub + dItem,
          diskonItem: dItem,
        };
      });

      const hasPerItem = parsed.some((r) => r.diskonItem > 0);
      setItems(parsed);
      setDiskonMode(hasPerItem ? "per_item" : "global");

      const map: Record<string, { nom: string; pct: string }> = {};
      for (const it of parsed) {
        const pct =
          it.subtotalBruto > 0 && it.diskonItem > 0
            ? String(
                Number(((it.diskonItem / it.subtotalBruto) * 100).toFixed(2))
              )
            : "";
        map[it.id] = {
          nom: it.diskonItem > 0 ? String(it.diskonItem) : "",
          pct,
        };
      }
      setItemDiskonMap(map);
    }

    void loadItems();
    return () => {
      cancelled = true;
    };
  }, [pemesanan, open, subtotalAwal]);

  function handleGlobalNomChange(raw: string) {
    setNominalStr(raw);
    const nom = Math.max(0, Math.round(Number(raw) || 0));
    const pct =
      subtotalAwal > 0 ? Number(((nom / subtotalAwal) * 100).toFixed(2)) : 0;
    setPctStr(raw === "" ? "" : String(pct));
  }

  function handleGlobalPctChange(raw: string) {
    setPctStr(raw);
    const pct = Math.max(0, Number(raw) || 0);
    const nom = Math.round(subtotalAwal * (pct / 100));
    setNominalStr(raw === "" ? "" : String(nom));
  }

  function handleItemNomChange(
    itemId: string,
    bruto: number,
    raw: string
  ) {
    const nom = Math.max(0, Math.round(Number(raw) || 0));
    const pct = bruto > 0 ? Number(((nom / bruto) * 100).toFixed(2)) : 0;
    setItemDiskonMap((prev) => ({
      ...prev,
      [itemId]: { nom: raw, pct: raw === "" ? "" : String(pct) },
    }));
  }

  function handleItemPctChange(
    itemId: string,
    bruto: number,
    raw: string
  ) {
    const pct = Math.max(0, Number(raw) || 0);
    const nom = Math.round(bruto * (pct / 100));
    setItemDiskonMap((prev) => ({
      ...prev,
      [itemId]: { nom: raw === "" ? "" : String(nom), pct: raw },
    }));
  }

  const nominalDiskon =
    diskonMode === "per_item"
      ? items.reduce(
          (sum, it) =>
            sum + Math.max(0, Math.round(Number(itemDiskonMap[it.id]?.nom) || 0)),
          0
        )
      : Math.max(0, Math.round(Number(nominalStr) || 0));

  const itemExceeds =
    diskonMode === "per_item" &&
    items.some(
      (it) =>
        Math.max(0, Math.round(Number(itemDiskonMap[it.id]?.nom) || 0)) >
        it.subtotalBruto
    );

  const totalSetelahDiskon = Math.max(0, subtotalAwal - nominalDiskon);
  const exceedsSubtotal = nominalDiskon > subtotalAwal || itemExceeds;
  const belowPaid =
    pemesanan !== null &&
    totalSetelahDiskon < Number(pemesanan.total_dibayar || 0);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!pemesanan) return;

    if (nominalDiskon <= 0) {
      toast.error("Nominal diskon harus lebih dari Rp 0.");
      return;
    }
    if (exceedsSubtotal) {
      toast.error(
        `Nominal diskon maksimal adalah ${formatRupiah(subtotalAwal)} (atau tidak melebihi subtotal tiap item).`
      );
      return;
    }
    if (belowPaid) {
      toast.error(
        `Total setelah diskon (${formatRupiah(totalSetelahDiskon)}) tidak boleh lebih kecil dari pembayaran yang sudah masuk (${formatRupiah(pemesanan.total_dibayar)}).`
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

    setSaving(true);
    const supabase = createClient();

    // Update diskon_item & subtotal pada pemesanan_item
    for (const it of items) {
      const nextDiskonItem =
        diskonMode === "per_item"
          ? Math.max(0, Math.round(Number(itemDiskonMap[it.id]?.nom) || 0))
          : 0;
      const nextSubtotal = Math.max(0, it.subtotalBruto - nextDiskonItem);
      const { error: itemErr } = await supabase
        .from("pemesanan_item")
        .update({
          diskon_item: nextDiskonItem,
          subtotal: nextSubtotal,
        })
        .eq("id", it.id);

      if (itemErr) {
        setSaving(false);
        toast.error("Gagal memperbarui diskon item: " + itemErr.message);
        return;
      }
    }

    const { error } = await supabase
      .from("pemesanan")
      .update({
        subtotal_sebelum_diskon: subtotalAwal,
        jenis_diskon: jenisDiskon,
        nominal_diskon: nominalDiskon,
        link_mou: jenisDiskon === "sponsor" ? linkMou.trim() : null,
        total_biaya: totalSetelahDiskon,
        catatan: catatan.trim(),
      })
      .eq("id", pemesanan.id);

    setSaving(false);
    if (error) {
      toast.error("Gagal menyimpan diskon: " + error.message);
      return;
    }

    toast.success(
      `Diskon ${JENIS_DISKON_LABEL[jenisDiskon]} berhasil diterapkan pada ${pemesanan.kode_pemesanan}.`
    );
    onOpenChange(false);
    await onSaved();
  }

  async function handleClearDiscount() {
    if (!pemesanan) return;
    setSaving(true);
    const supabase = createClient();

    for (const it of items) {
      await supabase
        .from("pemesanan_item")
        .update({
          diskon_item: 0,
          subtotal: it.subtotalBruto,
        })
        .eq("id", it.id);
    }

    const { error } = await supabase
      .from("pemesanan")
      .update({
        jenis_diskon: null,
        nominal_diskon: 0,
        link_mou: null,
        total_biaya: subtotalAwal,
      })
      .eq("id", pemesanan.id);

    setSaving(false);
    if (error) {
      toast.error("Gagal menghapus diskon: " + error.message);
      return;
    }

    toast.success(`Diskon pada ${pemesanan.kode_pemesanan} dibatalkan.`);
    onOpenChange(false);
    await onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto p-5 sm:max-w-lg sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tag className="h-4 w-4" />
            Atur Diskon Pemesanan
          </DialogTitle>
          <DialogDescription>
            Transaksi{" "}
            <strong className="font-mono">{pemesanan?.kode_pemesanan}</strong>{" "}
            &bull; Subtotal awal:{" "}
            <strong>{formatRupiah(subtotalAwal)}</strong>
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4">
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

          {jenisDiskon === "sponsor" && (
            <div className="space-y-1.5 rounded-md border border-blue-500/30 bg-blue-500/5 p-3">
              <Label htmlFor="modal_link_mou">
                Link MoU Sponsor (Google Drive) *
              </Label>
              <Input
                id="modal_link_mou"
                type="url"
                value={linkMou}
                onChange={(e) => setLinkMou(e.target.value)}
                placeholder="https://drive.google.com/..."
                required
              />
            </div>
          )}

          {diskonMode === "global" ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="modal_nominal_diskon">
                  Potongan Diskon (% atau Rp) *
                </Label>
                {subtotalAwal > 0 && (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={() => {
                      setNominalStr(String(subtotalAwal));
                      setPctStr("100");
                    }}
                  >
                    Gratis 100% (Rp 0)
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
                    value={pctStr}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => handleGlobalPctChange(e.target.value)}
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
                    id="modal_nominal_diskon"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={subtotalAwal}
                    placeholder="0"
                    className="pl-8 text-right"
                    value={nominalStr}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => handleGlobalNomChange(e.target.value)}
                  />
                </div>
              </div>
              {exceedsSubtotal && (
                <p className="text-xs text-destructive">
                  Maksimal diskon adalah {formatRupiah(subtotalAwal)}.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2 rounded-md border bg-muted/20 p-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">Diskon per Item (boleh 0)</span>
                <span className="text-muted-foreground">
                  Total:{" "}
                  <strong className="text-foreground">
                    {formatRupiah(nominalDiskon)}
                  </strong>
                </span>
              </div>
              {items.map((it) => {
                const entry = itemDiskonMap[it.id] ?? { nom: "", pct: "" };
                const nomVal = Math.max(
                  0,
                  Math.round(Number(entry.nom) || 0)
                );
                const bersih = Math.max(0, it.subtotalBruto - nomVal);
                return (
                  <div
                    key={it.id}
                    className="flex flex-col gap-1.5 rounded border bg-background p-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium">
                        {it.namaProduk}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Bruto: {formatRupiah(it.subtotalBruto)} → Bersih:{" "}
                        <strong className="text-foreground">
                          {formatRupiah(bersih)}
                        </strong>
                      </div>
                      {nomVal > it.subtotalBruto && (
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
                            handleItemPctChange(
                              it.id,
                              it.subtotalBruto,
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
                          max={it.subtotalBruto}
                          placeholder="0"
                          className="h-8 pl-7 text-right text-xs"
                          value={entry.nom}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            handleItemNomChange(
                              it.id,
                              it.subtotalBruto,
                              e.target.value
                            )
                          }
                        />
                      </div>
                      {it.subtotalBruto > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 px-2 text-[11px]"
                          onClick={() =>
                            handleItemPctChange(it.id, it.subtotalBruto, "100")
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

          <div className="space-y-1.5">
            <Label htmlFor="modal_catatan_diskon">
              Catatan / Keterangan Diskon (Wajib) *
            </Label>
            <Textarea
              id="modal_catatan_diskon"
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder={
                jenisDiskon === "sponsor"
                  ? "Contoh: Sponsor media partner Dies Natalis, logo di spanduk & IG"
                  : "Contoh: Diskon khusus pelanggan lama / negosiasi panitia"
              }
              required
            />
          </div>

          <div className="flex items-center justify-between rounded-md bg-muted px-3 py-2.5 text-sm">
            <span>Total Setelah Diskon:</span>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold">
                {formatRupiah(totalSetelahDiskon)}
              </span>
              {totalSetelahDiskon === 0 && (
                <Badge className="bg-blue-600">Gratis / Rp 0</Badge>
              )}
            </div>
          </div>

          {belowPaid && (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                Perhatian: Total setelah diskon ({formatRupiah(totalSetelahDiskon)})
                lebih kecil dari uang yang sudah dibayar customer (
                {formatRupiah(pemesanan?.total_dibayar)}).
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
            {pemesanan &&
            (pemesanan.nominal_diskon > 0 || pemesanan.jenis_diskon) ? (
              <Button
                type="button"
                variant="outline"
                className="text-destructive hover:text-destructive"
                disabled={saving}
                onClick={handleClearDiscount}
              >
                Hapus Diskon
              </Button>
            ) : (
              <span />
            )}
            <div className="flex justify-end gap-2">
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
                disabled={saving || exceedsSubtotal || belowPaid}
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan Diskon
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
