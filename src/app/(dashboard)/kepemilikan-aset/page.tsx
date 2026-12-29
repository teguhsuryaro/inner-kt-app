"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  PieChart,
  Save,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
import { formatPersentase } from "@/lib/formatters";
import { logActivity } from "@/lib/audit-log";
import type { KepemilikanAset, Pemilik, Produk } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SuratKepemilikanPanel } from "@/components/kepemilikan/surat-kepemilikan-panel";

const BAR_COLORS = [
  "bg-blue-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-purple-500",
  "bg-rose-500",
  "bg-cyan-500",
  "bg-indigo-500",
];

export default function KepemilikanAsetPage() {
  const { userProfile, branches, selectedBranchId, isLockedToBranch } =
    useBranch();
  const isOwner = userProfile?.role === USER_ROLES.OWNER;

  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [pemilikList, setPemilikList] = useState<Pemilik[]>([]);
  const [selectedCabangId, setSelectedCabangId] = useState<string>("");
  const [selectedProdukId, setSelectedProdukId] = useState<string>("");
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("komposisi");

  // Sinkronkan cabang terpilih dengan filter cabang global
  useEffect(() => {
    if (selectedBranchId !== "all") {
      setSelectedCabangId(selectedBranchId);
    } else if (branches.length > 0 && !selectedCabangId) {
      setSelectedCabangId(branches[0].id);
    }
  }, [selectedBranchId, branches, selectedCabangId]);

  const fetchInitial = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    const [{ data: pData, error: pErr }, { data: pmData, error: pmErr }] =
      await Promise.all([
        supabase
          .from("produk")
          .select("*")
          .eq("is_active", true)
          .order("nama_produk", { ascending: true }),
        supabase
          .from("pemilik")
          .select("*")
          .order("nama_pemilik", { ascending: true }),
      ]);

    if (pErr) toast.error("Gagal memuat produk: " + pErr.message);
    if (pmErr) toast.error("Gagal memuat pemilik: " + pmErr.message);

    const prods = (pData ?? []) as Produk[];
    setProdukList(prods);
    setPemilikList((pmData ?? []) as Pemilik[]);

    if (prods.length > 0 && !selectedProdukId) {
      setSelectedProdukId(prods[0].id);
    }
    setLoading(false);
  }, [selectedProdukId]);

  useEffect(() => {
    fetchInitial();
  }, [fetchInitial]);

  const fetchOwnership = useCallback(
    async (cabangId: string, produkId: string) => {
      if (!cabangId || !produkId) return;
      const supabase = createClient();
      const { data, error } = await supabase
        .from("kepemilikan_aset")
        .select("*")
        .eq("cabang_id", cabangId)
        .eq("produk_id", produkId);

      if (error) {
        toast.error("Gagal memuat komposisi kepemilikan: " + error.message);
        return;
      }

      const nextMap: Record<string, string> = {};
      pemilikList.forEach((pm) => {
        nextMap[pm.id] = "0";
      });
      ((data ?? []) as KepemilikanAset[]).forEach((row) => {
        nextMap[row.pemilik_id] = String(Number(row.persentase || 0));
      });
      setAllocations(nextMap);
    },
    [pemilikList]
  );

  useEffect(() => {
    if (selectedCabangId && selectedProdukId && pemilikList.length > 0) {
      fetchOwnership(selectedCabangId, selectedProdukId);
    }
  }, [selectedCabangId, selectedProdukId, pemilikList, fetchOwnership]);

  const totalPersentase = useMemo(
    () =>
      pemilikList.reduce(
        (sum, pm) => sum + (Number(allocations[pm.id]) || 0),
        0
      ),
    [pemilikList, allocations]
  );

  const isTotalValid =
    pemilikList.length > 0 && Math.abs(totalPersentase - 100) < 0.01;

  async function handleSave() {
    if (!selectedCabangId || !selectedProdukId || !isTotalValid) {
      toast.error(
        "Pilih cabang & produk, serta pastikan total persentase kepemilikan tepat 100%."
      );
      return;
    }

    setSaving(true);
    const supabase = createClient();

    const rows = pemilikList.map((pm) => ({
      cabang_id: selectedCabangId,
      produk_id: selectedProdukId,
      pemilik_id: pm.id,
      persentase: Number(allocations[pm.id]) || 0,
      updated_at: new Date().toISOString(),
    }));

    const { error } = await supabase
      .from("kepemilikan_aset")
      .upsert(rows, { onConflict: "cabang_id,produk_id,pemilik_id" });

    setSaving(false);
    setConfirmOpen(false);

    if (error) {
      toast.error("Gagal menyimpan komposisi kepemilikan: " + error.message);
      return;
    }

    const cabangNama =
      branches.find((b) => b.id === selectedCabangId)?.nama_cabang ?? "Cabang";
    const produkNama =
      produkList.find((p) => p.id === selectedProdukId)?.nama_produk ??
      "Produk";

    await logActivity(supabase, {
      userProfile,
      cabangId: selectedCabangId,
      module: "kepemilikan_aset",
      action: "composition_change",
      entityId: selectedProdukId,
      entityLabel: `${produkNama} (${cabangNama})`,
      summary: `Memperbarui komposisi kepemilikan aset ${produkNama} untuk cabang ${cabangNama}`,
      afterData: Object.fromEntries(
        pemilikList
          .filter((pm) => Number(allocations[pm.id] || 0) > 0)
          .map((pm) => [pm.nama_pemilik, Number(allocations[pm.id] || 0)])
      ),
    });

    toast.success(
      `Komposisi kepemilikan ${produkNama} (${cabangNama}) berhasil disimpan (100%).`
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
          Kepemilikan Aset
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Atur persentase kepemilikan setiap pemilik per produk untuk distribusi
          dividen 50% serta kelola surat keterangan kepemilikan aset resmi.
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v ?? "komposisi")}
        className="space-y-4"
      >
        {isOwner && (
          <TabsList>
            <TabsTrigger value="komposisi" className="gap-1.5">
              <PieChart className="h-3.5 w-3.5" />
              Komposisi Aset
            </TabsTrigger>
            <TabsTrigger value="surat" className="gap-1.5">
              <FileText className="h-3.5 w-3.5" />
              Surat Kepemilikan
            </TabsTrigger>
          </TabsList>
        )}

        <TabsContent value="komposisi" className="mt-0">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PieChart className="h-4 w-4" />
            Pilih Cabang, Produk, &amp; Alokasi Pemilik
          </CardTitle>
          <CardDescription>
            Setiap cabang memiliki otoritas komposisi dividen masing-masing.
            Total persentase kepemilikan per produk pada satu cabang wajib tepat
            100% (Aturan Bisnis 11).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 max-w-2xl">
            <div className="space-y-1.5">
              <Label>Cabang</Label>
              <Select
                value={selectedCabangId}
                items={branches.map((b) => ({
                  value: b.id,
                  label: b.nama_cabang,
                }))}
                onValueChange={(val) => {
                  if (val) setSelectedCabangId(val);
                }}
                disabled={
                  loading || branches.length === 0 || isLockedToBranch
                }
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
              <Label>Produk</Label>
              <Select
                value={selectedProdukId}
                items={produkList.map((p) => ({
                  value: p.id,
                  label: `${p.kode_produk} — ${p.nama_produk}`,
                }))}
                onValueChange={(val) => {
                  if (val) setSelectedProdukId(val);
                }}
                disabled={loading || produkList.length === 0}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih produk" />
                </SelectTrigger>
                <SelectContent>
                  {produkList.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.kode_produk} &mdash; {p.nama_produk}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {produkList.length === 0 || pemilikList.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Pastikan sudah ada minimal 1 produk aktif dan 1 pemilik terdaftar.
            </p>
          ) : (
            <>
              {/* Stacked Horizontal Bar Chart */}
              <div className="space-y-2.5 rounded-xl border bg-muted/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-medium">
                    Visualisasi Komposisi Kepemilikan
                  </span>
                  <Badge variant={isTotalValid ? "default" : "destructive"}>
                    Total: {formatPersentase(totalPersentase, 2)} / 100.00%
                  </Badge>
                </div>

                <div className="flex h-6 w-full overflow-hidden rounded-md bg-muted">
                  {pemilikList.map((pm, idx) => {
                    const pct = Math.max(0, Number(allocations[pm.id]) || 0);
                    if (pct <= 0) return null;
                    const widthPct =
                      totalPersentase > 100
                        ? (pct / totalPersentase) * 100
                        : pct;
                    return (
                      <div
                        key={pm.id}
                        className={`${
                          BAR_COLORS[idx % BAR_COLORS.length]
                        } flex items-center justify-center text-[11px] font-medium text-white transition-all`}
                        style={{ width: `${widthPct}%` }}
                        title={`${pm.nama_pemilik}: ${pct}%`}
                      >
                        {pct >= 8 ? `${pct}%` : ""}
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-3 pt-1">
                  {pemilikList.map((pm, idx) => (
                    <div
                      key={pm.id}
                      className="flex items-center gap-1.5 text-xs"
                    >
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          BAR_COLORS[idx % BAR_COLORS.length]
                        }`}
                      />
                      <span>{pm.nama_pemilik}:</span>
                      <span className="font-medium">
                        {formatPersentase(Number(allocations[pm.id]) || 0, 2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {!isTotalValid ? (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Total Kepemilikan Belum 100%</AlertTitle>
                  <AlertDescription>
                    Saat ini total alokasi adalah{" "}
                    <strong>{formatPersentase(totalPersentase, 2)}</strong>.
                    Sesuaikan hingga tepat <strong>100.00%</strong> untuk
                    mengaktifkan tombol simpan.
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <AlertTitle>Komposisi Valid (100%)</AlertTitle>
                  <AlertDescription>
                    Alokasi kepemilikan untuk produk ini siap disimpan.
                  </AlertDescription>
                </Alert>
              )}

              {/* Form Input Persentase per Pemilik */}
              <div className="space-y-3">
                {pemilikList.map((pm, idx) => (
                  <div
                    key={pm.id}
                    className="flex items-center justify-between gap-4 rounded-md border p-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`h-3 w-3 shrink-0 rounded-full ${
                          BAR_COLORS[idx % BAR_COLORS.length]
                        }`}
                      />
                      <div>
                        <p className="text-sm font-medium">{pm.nama_pemilik}</p>
                        <p className="text-xs text-muted-foreground">
                          {pm.kontak || "Pemilik Aset"}
                        </p>
                      </div>
                    </div>
                    <div className="flex w-32 items-center gap-1.5">
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min={0}
                        max={100}
                        placeholder="0"
                        disabled={!isOwner}
                        value={allocations[pm.id] ?? ""}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          setAllocations((prev) => ({
                            ...prev,
                            [pm.id]: e.target.value,
                          }))
                        }
                      />
                      <span className="text-sm text-muted-foreground">%</span>
                    </div>
                  </div>
                ))}
              </div>

              {isOwner && (
                <div className="flex justify-end">
                  <Button
                    onClick={() => setConfirmOpen(true)}
                    disabled={!isTotalValid || saving}
                  >
                    {saving ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-4 w-4" />
                    )}
                    Simpan Komposisi Kepemilikan
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
        </TabsContent>

        {isOwner && (
          <TabsContent value="surat" className="mt-0">
            <SuratKepemilikanPanel pemilikList={pemilikList} />
          </TabsContent>
        )}
      </Tabs>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Simpan Komposisi Kepemilikan Aset?"
        description="Perubahan persentase kepemilikan ini akan menjadi acuan perhitungan dividen (50%) untuk transaksi selesai berikutnya pada produk ini."
        confirmLabel="Ya, Simpan Komposisi"
        loading={saving}
        onConfirm={handleSave}
      />
    </div>
  );
}
