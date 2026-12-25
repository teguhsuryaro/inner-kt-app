"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  ListTodo,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";
import { formatTanggal } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type {
  KontenPlatform,
  KontenStatus,
  KontenTodo,
} from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Card, CardContent } from "@/components/ui/card";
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

const PLATFORM_LABEL: Record<KontenPlatform, string> = {
  ig_reels: "IG Reels",
  tiktok: "TikTok",
  ig_feed_story: "IG Feed / Story",
  youtube_shorts: "YouTube Shorts",
  lainnya: "Lainnya",
};

const STATUS_LABEL: Record<KontenStatus, string> = {
  ide: "Ide",
  proses: "Proses",
  siap_upload: "Siap Upload",
  sudah_upload: "Sudah Upload",
};

const STATUS_BADGE_CLASS: Record<KontenStatus, string> = {
  ide: "border-amber-200/80 bg-amber-50 text-amber-800",
  proses: "border-violet-200/80 bg-violet-50 text-violet-700",
  siap_upload: "border-emerald-200/80 bg-emerald-50 text-emerald-700",
  sudah_upload: "border-rose-200/80 bg-rose-50 text-rose-700",
};

const KANBAN_COLUMNS: Array<{
  key: KontenStatus;
  label: string;
  bgClass: string;
  dotClass: string;
  titleClass: string;
}> = [
  {
    key: "ide",
    label: "Ide",
    bgClass: "bg-amber-100/35 border-amber-200/70",
    dotClass: "bg-amber-500/80",
    titleClass: "text-amber-950",
  },
  {
    key: "proses",
    label: "Proses / Edit",
    bgClass: "bg-violet-100/30 border-violet-200/70",
    dotClass: "bg-violet-500/80",
    titleClass: "text-violet-950",
  },
  {
    key: "siap_upload",
    label: "Siap Upload",
    bgClass: "bg-emerald-100/30 border-emerald-200/70",
    dotClass: "bg-emerald-500/80",
    titleClass: "text-emerald-950",
  },
  {
    key: "sudah_upload",
    label: "Sudah Upload",
    bgClass: "bg-rose-100/25 border-rose-200/70",
    dotClass: "bg-rose-500/80",
    titleClass: "text-rose-950",
  },
];

const PLATFORM_ITEMS: Array<{ value: KontenPlatform; label: string }> = (
  Object.keys(PLATFORM_LABEL) as KontenPlatform[]
).map((pf) => ({ value: pf, label: PLATFORM_LABEL[pf] }));

const STATUS_ITEMS: Array<{ value: KontenStatus; label: string }> = [
  { value: "ide", label: "Ide" },
  { value: "proses", label: "Proses / Edit" },
  { value: "siap_upload", label: "Siap Upload" },
  { value: "sudah_upload", label: "Sudah Upload" },
];

const STATUS_BORDER_LEFT: Record<KontenStatus, string> = {
  ide: "border-l-amber-400",
  proses: "border-l-violet-400",
  siap_upload: "border-l-emerald-500",
  sudah_upload: "border-l-rose-400",
};

type StatusTab = "belum_upload" | "semua" | KontenStatus;

export default function ListKontenPage() {
  const { userProfile } = useBranch();
  const isOwner = userProfile?.role === USER_ROLES.OWNER;

  const [items, setItems] = useState<KontenTodo[]>([]);
  const [loading, setLoading] = useState(true);

  // Quick-Add bar
  const [quickTitle, setQuickTitle] = useState("");
  const [quickPlatform, setQuickPlatform] =
    useState<KontenPlatform>("ig_reels");
  const [addingQuick, setAddingQuick] = useState(false);

  // Filters
  const [statusTab, setStatusTab] = useState<StatusTab>("belum_upload");
  const [platformFilter, setPlatformFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  // Full Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<KontenTodo | null>(null);
  const [formJudul, setFormJudul] = useState("");
  const [formPlatform, setFormPlatform] = useState<KontenPlatform>("ig_reels");
  const [formStatus, setFormStatus] = useState<KontenStatus>("ide");
  const [formTargetTanggal, setFormTargetTanggal] = useState("");
  const [formCatatan, setFormCatatan] = useState("");
  const [formLink, setFormLink] = useState("");
  const [savingForm, setSavingForm] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<KontenTodo | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchKonten = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("konten_todo")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      toast.error("Gagal memuat list konten: " + error.message);
      setItems([]);
    } else {
      setItems((data ?? []) as KontenTodo[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchKonten();
  }, [fetchKonten]);

  const counts = useMemo(() => {
    const c = { ide: 0, proses: 0, siap_upload: 0, sudah_upload: 0 };
    for (const it of items) {
      if (it.status in c) {
        c[it.status] += 1;
      }
    }
    return c;
  }, [items]);

  const todayStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")}`;
  }, []);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((it) => {
      if (statusTab === "belum_upload" && it.status === "sudah_upload") {
        return false;
      }
      if (
        statusTab !== "belum_upload" &&
        statusTab !== "semua" &&
        it.status !== statusTab
      ) {
        return false;
      }
      if (platformFilter !== "ALL" && it.platform !== platformFilter) {
        return false;
      }
      if (q) {
        const hay = [
          it.judul,
          it.catatan ?? "",
          it.created_by_name,
          PLATFORM_LABEL[it.platform] ?? it.platform,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Urutan pintar: belum upload di atas (target_tanggal terdekat dulu), sudah_upload di bawah
    return [...filtered].sort((a, b) => {
      const aDone = a.status === "sudah_upload" ? 1 : 0;
      const bDone = b.status === "sudah_upload" ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;

      if (a.target_tanggal && b.target_tanggal) {
        if (a.target_tanggal !== b.target_tanggal) {
          return a.target_tanggal < b.target_tanggal ? -1 : 1;
        }
      } else if (a.target_tanggal && !b.target_tanggal) {
        return -1;
      } else if (!a.target_tanggal && b.target_tanggal) {
        return 1;
      }

      return (
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    });
  }, [items, statusTab, platformFilter, search]);

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    const judul = quickTitle.trim();
    if (!judul) return;
    if (!userProfile?.id) {
      toast.error("Sesi pengguna belum siap, silakan muat ulang.");
      return;
    }

    setAddingQuick(true);
    const supabase = createClient();
    const { error } = await supabase.from("konten_todo").insert({
      judul,
      platform: quickPlatform,
      status: "ide",
      created_by: userProfile.id,
      created_by_name: userProfile.nama_lengkap || "Tim Kanal Tiga",
    });

    setAddingQuick(false);
    if (error) {
      toast.error("Gagal menambah ide konten: " + error.message);
      return;
    }

    setQuickTitle("");
    toast.success("Ide konten ditambahkan.");
    await fetchKonten();
  }

  function openCreateFull() {
    setEditing(null);
    setFormJudul(quickTitle.trim());
    setFormPlatform(quickPlatform);
    setFormStatus("ide");
    setFormTargetTanggal("");
    setFormCatatan("");
    setFormLink("");
    setModalOpen(true);
  }

  function openEditModal(item: KontenTodo) {
    setEditing(item);
    setFormJudul(item.judul);
    setFormPlatform(item.platform);
    setFormStatus(item.status);
    setFormTargetTanggal(item.target_tanggal ?? "");
    setFormCatatan(item.catatan ?? "");
    setFormLink(item.link_referensi ?? "");
    setModalOpen(true);
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    const judul = formJudul.trim();
    if (!judul) {
      toast.error("Judul ide konten wajib diisi.");
      return;
    }
    if (!userProfile?.id) return;

    setSavingForm(true);
    const supabase = createClient();

    const payload = {
      judul,
      platform: formPlatform,
      status: formStatus,
      target_tanggal: formTargetTanggal || null,
      catatan: formCatatan.trim() || null,
      link_referensi: formLink.trim() || null,
      updated_at: new Date().toISOString(),
    };

    const { error } = editing
      ? await supabase.from("konten_todo").update(payload).eq("id", editing.id)
      : await supabase.from("konten_todo").insert({
          ...payload,
          created_by: userProfile.id,
          created_by_name: userProfile.nama_lengkap || "Tim Kanal Tiga",
        });

    setSavingForm(false);
    if (error) {
      toast.error("Gagal menyimpan konten: " + error.message);
      return;
    }

    toast.success(
      editing ? "Konten berhasil diperbarui." : "Konten baru ditambahkan."
    );
    setModalOpen(false);
    setQuickTitle("");
    await fetchKonten();
  }

  async function handleQuickStatusChange(
    item: KontenTodo,
    nextStatus: KontenStatus
  ) {
    // Optimistic update agar terasa instan di HP
    setItems((prev) =>
      prev.map((row) =>
        row.id === item.id ? { ...row, status: nextStatus } : row
      )
    );

    const supabase = createClient();
    const { error } = await supabase
      .from("konten_todo")
      .update({
        status: nextStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", item.id);

    if (error) {
      toast.error("Gagal mengubah status: " + error.message);
      await fetchKonten();
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("konten_todo")
      .delete()
      .eq("id", deleteTarget.id);

    setDeleting(false);
    if (error) {
      toast.error("Gagal menghapus konten: " + error.message);
      return;
    }

    toast.success("Item konten dihapus.");
    setDeleteTarget(null);
    await fetchKonten();
  }

  const kanbanByStatus = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map: Record<KontenStatus, KontenTodo[]> = {
      ide: [],
      proses: [],
      siap_upload: [],
      sudah_upload: [],
    };
    const base = items.filter((it) => {
      if (platformFilter !== "ALL" && it.platform !== platformFilter) {
        return false;
      }
      if (q) {
        const hay = [
          it.judul,
          it.catatan ?? "",
          it.created_by_name,
          PLATFORM_LABEL[it.platform] ?? it.platform,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    for (const it of base) {
      if (it.status in map) {
        map[it.status].push(it);
      }
    }
    return map;
  }, [items, platformFilter, search]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <ListTodo className="h-6 w-6 text-primary" />
            List Konten
          </h1>
          <p className="text-sm text-muted-foreground">
            Catat ide, progres edit, dan jadwal upload konten Kanal Tiga secara
            kolaboratif.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={openCreateFull}>
          <Plus className="mr-1.5 h-4 w-4" />
          Tambah Lengkap
        </Button>
      </div>

      {/* 4 Kartu Ringkasan Status */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {(
          [
            {
              key: "ide",
              label: "Ide",
              count: counts.ide,
              accent: "text-amber-800",
              wash: "kt-wash-amber",
            },
            {
              key: "proses",
              label: "Proses / Edit",
              count: counts.proses,
              accent: "text-violet-800",
              wash: "kt-wash-lavender",
            },
            {
              key: "siap_upload",
              label: "Siap Upload",
              count: counts.siap_upload,
              accent: "text-emerald-800",
              wash: "kt-wash-mint",
            },
            {
              key: "sudah_upload",
              label: "Sudah Upload",
              count: counts.sudah_upload,
              accent: "text-rose-800",
              wash: "kt-wash-rose",
            },
          ] as const
        ).map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() =>
              setStatusTab((prev) =>
                prev === card.key ? "belum_upload" : card.key
              )
            }
            className={cn(
              "kt-card-hover rounded-xl border border-border bg-card px-3.5 py-2.5 text-left",
              card.wash,
              statusTab === card.key && "border-primary ring-1 ring-primary"
            )}
          >
            <div className="text-[11px] font-medium text-muted-foreground">
              {card.label}
            </div>
            <div
              className={cn("mt-0.5 text-xl font-bold tabular-nums", card.accent)}
            >
              {card.count}
            </div>
          </button>
        ))}
      </div>

      {/* Bar Quick-Add (Unified Composer — 1 border, tanpa kotak-di-dalam-kotak) */}
      <form
        onSubmit={handleQuickAdd}
        className="overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(31,41,55,0.03)] transition-all focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20"
      >
        <div className="flex flex-col sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-2.5 px-3.5 py-2.5 sm:py-2">
            <Plus className="h-4 w-4 shrink-0 text-muted-foreground/70" />
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Tulis ide konten baru lalu tekan Enter..."
              className="w-full min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/75 focus:outline-none disabled:opacity-50"
              disabled={addingQuick}
            />
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-border/60 bg-muted/25 px-2.5 py-2 sm:border-t-0 sm:border-l sm:bg-transparent sm:py-1.5 sm:pl-2.5 sm:pr-2">
            <Select
              value={quickPlatform}
              items={PLATFORM_ITEMS}
              onValueChange={(v) =>
                v && setQuickPlatform(v as KontenPlatform)
              }
            >
              <SelectTrigger className="h-8 w-36 border-transparent bg-muted/60 text-xs hover:bg-muted sm:w-34">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PLATFORM_ITEMS.map((pf) => (
                  <SelectItem key={pf.value} value={pf.value}>
                    {pf.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="submit"
              size="sm"
              className="h-8 shrink-0 px-3.5 text-xs"
              disabled={addingQuick || !quickTitle.trim()}
            >
              {addingQuick ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                "Tambah"
              )}
            </Button>
          </div>
        </div>
      </form>

      {/* Filter & Search */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              {
                value: "belum_upload",
                label: `Belum Upload (${counts.ide + counts.proses + counts.siap_upload})`,
              },
              { value: "semua", label: `Semua (${items.length})` },
              { value: "ide", label: "Ide" },
              { value: "proses", label: "Proses" },
              { value: "siap_upload", label: "Siap Upload" },
              { value: "sudah_upload", label: "Sudah Upload" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusTab(tab.value)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors",
                statusTab === tab.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-52">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari konten..."
              className="h-8 pl-8 pr-7 text-xs bg-card"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Select
            value={platformFilter}
            items={[
              { value: "ALL", label: "Semua Platform" },
              ...PLATFORM_ITEMS,
            ]}
            onValueChange={(v) => setPlatformFilter(v ?? "ALL")}
          >
            <SelectTrigger className="h-9 w-38 text-xs bg-card">
              <SelectValue placeholder="Semua Platform" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Platform</SelectItem>
              {(Object.keys(PLATFORM_LABEL) as KontenPlatform[]).map((pf) => (
                <SelectItem key={pf} value={pf}>
                  {PLATFORM_LABEL[pf]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Papan Kanban 4 Kolom Pastel (Desktop saat tab Belum Upload / Semua) */}
      {!loading &&
        (statusTab === "belum_upload" || statusTab === "semua") && (
          <div className="hidden lg:grid lg:grid-cols-4 lg:gap-3 lg:items-start">
            {KANBAN_COLUMNS.map((col) => {
              const colItems = kanbanByStatus[col.key] ?? [];
              return (
                <div
                  key={col.key}
                  className={cn(
                    "rounded-xl border p-2.5 space-y-2 min-h-[180px]",
                    col.bgClass
                  )}
                >
                  <div className="flex items-center justify-between px-1 pb-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn("h-2.5 w-2.5 rounded-full", col.dotClass)}
                      />
                      <span
                        className={cn(
                          "text-xs font-bold tracking-tight",
                          col.titleClass
                        )}
                      >
                        {col.label}
                      </span>
                    </div>
                    <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                      {colItems.length}
                    </span>
                  </div>

                  {colItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-black/10 bg-white/40 py-8 text-center text-[11px] text-muted-foreground">
                      Kosong
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {colItems.map((item) => {
                        const isDone = item.status === "sudah_upload";
                        const isOverdue =
                          !isDone &&
                          Boolean(item.target_tanggal) &&
                          item.target_tanggal! < todayStr;
                        const canDelete =
                          isOwner ||
                          (userProfile?.id &&
                            item.created_by === userProfile.id);

                        return (
                          <div
                            key={`kb-${item.id}`}
                            className={cn(
                              "kt-card-hover rounded-xl border border-white/90 bg-white p-3 space-y-2 shadow-[0_2px_8px_-2px_rgba(31,41,55,0.06)]",
                              isDone && "opacity-80"
                            )}
                          >
                            <div className="flex items-start gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleQuickStatusChange(
                                    item,
                                    isDone ? "siap_upload" : "sudah_upload"
                                  )
                                }
                                title={
                                  isDone
                                    ? "Kembalikan ke Siap Upload"
                                    : "Tandai Sudah Upload"
                                }
                                className="mt-0.5 shrink-0 text-muted-foreground transition-colors hover:text-emerald-600"
                              >
                                {isDone ? (
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                ) : (
                                  <Circle className="h-4 w-4" />
                                )}
                              </button>
                              <div
                                className={cn(
                                  "min-w-0 flex-1 text-[13px] font-semibold leading-snug break-words",
                                  isDone && "line-through text-muted-foreground"
                                )}
                              >
                                {item.judul}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="secondary" className="text-[10px]">
                                {PLATFORM_LABEL[item.platform] ?? item.platform}
                              </Badge>
                              {item.target_tanggal && (
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                                    isOverdue
                                      ? "bg-rose-100 text-rose-700"
                                      : "bg-muted text-muted-foreground"
                                  )}
                                >
                                  <Calendar className="h-2.5 w-2.5" />
                                  {formatTanggal(item.target_tanggal)}
                                </span>
                              )}
                            </div>

                            {item.catatan && (
                              <p className="line-clamp-3 text-[11px] text-muted-foreground whitespace-pre-line break-words">
                                {item.catatan}
                              </p>
                            )}

                            {item.link_referensi && (
                              <a
                                href={item.link_referensi}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                              >
                                <ExternalLink className="h-3 w-3 shrink-0" />
                                <span>Referensi / Drive</span>
                              </a>
                            )}

                            <div className="flex items-center justify-between gap-1.5 border-t border-border/60 pt-2">
                              <Select
                                value={item.status}
                                items={STATUS_ITEMS}
                                onValueChange={(v) =>
                                  v &&
                                  void handleQuickStatusChange(
                                    item,
                                    v as KontenStatus
                                  )
                                }
                              >
                                <SelectTrigger className="h-7 w-[118px] text-[10.5px]">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="ide">Ide</SelectItem>
                                  <SelectItem value="proses">Proses</SelectItem>
                                  <SelectItem value="siap_upload">
                                    Siap Upload
                                  </SelectItem>
                                  <SelectItem value="sudah_upload">
                                    Sudah Upload
                                  </SelectItem>
                                </SelectContent>
                              </Select>

                              <div className="flex items-center gap-0.5">
                                <Button
                                  type="button"
                                  size="icon-xs"
                                  variant="ghost"
                                  onClick={() => openEditModal(item)}
                                  title="Edit konten"
                                >
                                  <Pencil className="h-3 w-3" />
                                </Button>
                                {canDelete && (
                                  <Button
                                    type="button"
                                    size="icon-xs"
                                    variant="ghost"
                                    className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                                    onClick={() => setDeleteTarget(item)}
                                    title="Hapus konten"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

      {/* Daftar Konten (Mobile selalu tampil; Desktop tampil saat filter 1 status spesifik) */}
      <div
        className={cn(
          "space-y-2.5",
          (statusTab === "belum_upload" || statusTab === "semua") &&
            "lg:hidden"
        )}
      >
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : filteredItems.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              {items.length === 0
                ? "Belum ada ide konten. Ketik ide pertamamu di kolom atas!"
                : "Tidak ada konten yang cocok dengan filter ini."}
            </CardContent>
          </Card>
        ) : (
          filteredItems.map((item) => {
            const isDone = item.status === "sudah_upload";
            const isOverdue =
              !isDone &&
              Boolean(item.target_tanggal) &&
              item.target_tanggal! < todayStr;
            const canDelete =
              isOwner || (userProfile?.id && item.created_by === userProfile.id);

            return (
              <div
                key={item.id}
                className={cn(
                  "rounded-xl border border-border border-l-4 bg-card p-3.5 space-y-2.5 transition-colors",
                  STATUS_BORDER_LEFT[item.status],
                  isDone && "bg-muted/30 opacity-80"
                )}
              >
                {/* Top Row: Centang + Judul + Aksi Edit/Hapus */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        void handleQuickStatusChange(
                          item,
                          isDone ? "siap_upload" : "sudah_upload"
                        )
                      }
                      title={
                        isDone
                          ? "Kembalikan ke Siap Upload"
                          : "Tandai Sudah Upload"
                      }
                      className="mt-0.5 shrink-0 text-muted-foreground transition-colors hover:text-emerald-600"
                    >
                      {isDone ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <Circle className="h-5 w-5" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <div
                        className={cn(
                          "text-sm font-semibold leading-snug break-words",
                          isDone && "line-through text-muted-foreground"
                        )}
                      >
                        {item.judul}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <Badge variant="outline" className="text-[10px]">
                          {PLATFORM_LABEL[item.platform] ?? item.platform}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px]",
                            STATUS_BADGE_CLASS[item.status]
                          )}
                        >
                          {isDone && <Check className="mr-0.5 h-2.5 w-2.5" />}
                          {STATUS_LABEL[item.status]}
                        </Badge>
                        {item.target_tanggal && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                              isOverdue
                                ? "bg-rose-100 text-rose-700"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            <Calendar className="h-2.5 w-2.5" />
                            {formatTanggal(item.target_tanggal)}
                            {isOverdue ? " (Lewat)" : ""}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => openEditModal(item)}
                      title="Edit konten"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    {canDelete && (
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        onClick={() => setDeleteTarget(item)}
                        title="Hapus konten"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                {item.catatan && (
                  <p className="pl-7 text-xs text-muted-foreground whitespace-pre-line break-words">
                    {item.catatan}
                  </p>
                )}

                {item.link_referensi && (
                  <div className="pl-7">
                    <a
                      href={item.link_referensi}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline break-all"
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" />
                      <span>Buka Referensi / Drive</span>
                    </a>
                  </div>
                )}

                {/* Bottom Row: Author + Pemindah Tahap */}
                <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                  <span className="truncate">oleh {item.created_by_name}</span>
                  <Select
                    value={item.status}
                    items={STATUS_ITEMS}
                    onValueChange={(v) =>
                      v &&
                      void handleQuickStatusChange(item, v as KontenStatus)
                    }
                  >
                    <SelectTrigger className="h-8 w-34 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_ITEMS.map((st) => (
                        <SelectItem key={st.value} value={st.value}>
                          {st.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Tambah / Edit Lengkap */}
      <Dialog
        open={modalOpen}
        onOpenChange={(open) => !savingForm && setModalOpen(open)}
      >
        <DialogContent preventOutsideClose className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Konten" : "Tambah Konten Baru"}
            </DialogTitle>
            <DialogDescription>
              Lengkapi ide konten, platform, target tanggal upload, atau link
              referensi.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveModal} className="space-y-3.5">
            <div className="space-y-1">
              <Label htmlFor="konten-judul">Judul / Ide Konten *</Label>
              <Input
                id="konten-judul"
                value={formJudul}
                onChange={(e) => setFormJudul(e.target.value)}
                placeholder="Contoh: POV antar 30 HT ke Dies Natalis FEB"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Platform</Label>
                <Select
                  value={formPlatform}
                  items={PLATFORM_ITEMS}
                  onValueChange={(v) =>
                    v && setFormPlatform(v as KontenPlatform)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(PLATFORM_LABEL) as KontenPlatform[]).map(
                      (pf) => (
                        <SelectItem key={pf} value={pf}>
                          {PLATFORM_LABEL[pf]}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Status</Label>
                <Select
                  value={formStatus}
                  items={STATUS_ITEMS}
                  onValueChange={(v) => v && setFormStatus(v as KontenStatus)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ide">Ide</SelectItem>
                    <SelectItem value="proses">Proses / Edit</SelectItem>
                    <SelectItem value="siap_upload">Siap Upload</SelectItem>
                    <SelectItem value="sudah_upload">Sudah Upload</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="konten-target">
                Target Tanggal Upload (Opsional)
              </Label>
              <Input
                id="konten-target"
                type="date"
                value={formTargetTanggal}
                onChange={(e) => setFormTargetTanggal(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="konten-link">
                Link Referensi / Google Drive (Opsional)
              </Label>
              <Input
                id="konten-link"
                type="url"
                value={formLink}
                onChange={(e) => setFormLink(e.target.value)}
                placeholder="https://..."
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="konten-catatan">
                Catatan / Skrip Singkat (Opsional)
              </Label>
              <Textarea
                id="konten-catatan"
                rows={3}
                value={formCatatan}
                onChange={(e) => setFormCatatan(e.target.value)}
                placeholder="Ide hook, caption singkat, atau catatan pengambilan video..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={savingForm}
                onClick={() => setModalOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={savingForm || !formJudul.trim()}
              >
                {savingForm && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Simpan Konten
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}
        title="Hapus Item Konten?"
        description={`Item "${deleteTarget?.judul ?? ""}" akan dihapus dari List Konten.`}
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
