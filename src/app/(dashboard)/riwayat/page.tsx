"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Eye,
  History,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLE_LABEL, type UserRole } from "@/lib/constants";
import {
  AUDIT_ACTION_BADGE_CLASS,
  AUDIT_ACTION_LABEL,
  AUDIT_MODULE_LABEL,
  type AuditAction,
  type AuditModule,
} from "@/lib/audit-log";
import { formatRupiah, formatTanggalLengkap } from "@/lib/formatters";
import { paginateItems } from "@/lib/table-utils";
import type { ActivityLog } from "@/types/database";
import { TablePagination } from "@/components/ui/table-pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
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

interface ActivityLogRow extends ActivityLog {
  cabang?: { nama_cabang: string } | null;
}

type DateRangePreset = "all" | "today" | "7days" | "this_month" | "custom";

const CURRENCY_KEY_REGEX =
  /(nominal|biaya|harga|total|dibayar|saldo|diskon|gaji|dividen|kas|bensin|parkir|modal|subtotal|pendapatan|pengurang|alokasi)/i;
const PERCENT_KEY_REGEX = /(persen|persentase|porsi)/i;

function humanizeFieldKey(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatAuditValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  if (typeof value === "number") {
    if (PERCENT_KEY_REGEX.test(key)) return `${value}%`;
    if (CURRENCY_KEY_REGEX.test(key)) return formatRupiah(value);
    return value.toLocaleString("id-ID");
  }
  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
      return formatTanggalLengkap(value);
    }
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return value
      .map((item) =>
        typeof item === "object" && item !== null
          ? JSON.stringify(item)
          : String(item)
      )
      .join(", ");
  }
  return JSON.stringify(value);
}

function getAllDiffKeys(
  beforeData: Record<string, unknown> | null,
  afterData: Record<string, unknown> | null
): string[] {
  const keys = new Set<string>();
  if (beforeData) Object.keys(beforeData).forEach((k) => keys.add(k));
  if (afterData) Object.keys(afterData).forEach((k) => keys.add(k));
  return Array.from(keys);
}

export default function RiwayatAktivitasPage() {
  const { selectedBranchId } = useBranch();

  const [logs, setLogs] = useState<ActivityLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter states
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState<string>("all");
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [datePreset, setDatePreset] = useState<DateRangePreset>("all");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Detail modal
  const [detailLog, setDetailLog] = useState<ActivityLogRow | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    let query = supabase
      .from("activity_logs")
      .select("*, cabang(nama_cabang)")
      .order("created_at", { ascending: false })
      .limit(500);

    if (selectedBranchId !== "all") {
      query = query.or(
        `cabang_id.eq.${selectedBranchId},cabang_id.is.null`
      );
    }

    const { data, error } = await query;
    if (error) {
      toast.error("Gagal memuat riwayat aktivitas: " + error.message);
      setLogs([]);
    } else {
      setLogs((data ?? []) as unknown as ActivityLogRow[]);
    }
    setLoading(false);
  }, [selectedBranchId]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    const sevenDaysAgo = new Date(startOfToday);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    return logs.filter((log) => {
      if (moduleFilter !== "all" && log.module !== moduleFilter) return false;
      if (actionFilter !== "all" && log.action !== actionFilter) return false;

      if (datePreset !== "all") {
        const logDate = new Date(log.created_at);
        if (datePreset === "today" && logDate < startOfToday) return false;
        if (datePreset === "7days" && logDate < sevenDaysAgo) return false;
        if (datePreset === "this_month" && logDate < startOfMonth) return false;
        if (datePreset === "custom") {
          if (customStart) {
            const s = new Date(`${customStart}T00:00:00`);
            if (logDate < s) return false;
          }
          if (customEnd) {
            const e = new Date(`${customEnd}T23:59:59.999`);
            if (logDate > e) return false;
          }
        }
      }

      if (q) {
        const haystack = [
          log.entity_label,
          log.summary,
          log.actor_name,
          log.reason ?? "",
          log.cabang?.nama_cabang ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [
    logs,
    search,
    moduleFilter,
    actionFilter,
    datePreset,
    customStart,
    customEnd,
  ]);

  const hasActiveFilter =
    search.trim() !== "" ||
    moduleFilter !== "all" ||
    actionFilter !== "all" ||
    datePreset !== "all";

  useEffect(() => {
    setPage(1);
  }, [search, moduleFilter, actionFilter, datePreset, customStart, customEnd]);

  const paginatedLogs = useMemo(
    () => paginateItems(filteredLogs, page, pageSize),
    [filteredLogs, page, pageSize]
  );

  function resetFilters() {
    setSearch("");
    setModuleFilter("all");
    setActionFilter("all");
    setDatePreset("all");
    setCustomStart("");
    setCustomEnd("");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Riwayat Aktivitas (Audit Log)
          </h1>
          <p className="text-sm text-muted-foreground">
            Catatan permanen seluruh perubahan, pembatalan, dan penghapusan data
            di sistem. Log ini bersifat <em>read-only</em> dan tidak dapat
            diubah atau dihapus.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={fetchLogs}
          disabled={loading}
        >
          <RefreshCw
            className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`}
          />
          Muat Ulang
        </Button>
      </div>

      {/* Filter Bar */}
      <Card>
        <CardContent className="pt-4">
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Cari kode nota, ringkasan, pelaku, alasan..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8"
                />
              </div>

              <div className="md:col-span-3">
                <Select
                  value={moduleFilter}
                  items={[
                    { value: "all", label: "Semua Modul" },
                    ...(Object.keys(AUDIT_MODULE_LABEL) as AuditModule[]).map(
                      (mod) => ({ value: mod, label: AUDIT_MODULE_LABEL[mod] })
                    ),
                  ]}
                  onValueChange={(v) => setModuleFilter(v ?? "all")}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Semua Modul" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Modul</SelectItem>
                    {(Object.keys(AUDIT_MODULE_LABEL) as AuditModule[]).map(
                      (mod) => (
                        <SelectItem key={mod} value={mod}>
                          {AUDIT_MODULE_LABEL[mod]}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="md:col-span-2">
                <Select
                  value={actionFilter}
                  items={[
                    { value: "all", label: "Semua Aksi" },
                    ...(Object.keys(AUDIT_ACTION_LABEL) as AuditAction[]).map(
                      (act) => ({ value: act, label: AUDIT_ACTION_LABEL[act] })
                    ),
                  ]}
                  onValueChange={(v) => setActionFilter(v ?? "all")}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Semua Aksi" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Aksi</SelectItem>
                    {(Object.keys(AUDIT_ACTION_LABEL) as AuditAction[]).map(
                      (act) => (
                        <SelectItem key={act} value={act}>
                          {AUDIT_ACTION_LABEL[act]}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="md:col-span-3">
                <Select
                  value={datePreset}
                  items={[
                    { value: "all", label: "Semua Waktu" },
                    { value: "today", label: "Hari Ini" },
                    { value: "7days", label: "7 Hari Terakhir" },
                    { value: "this_month", label: "Bulan Ini" },
                    { value: "custom", label: "Pilih Tanggal..." },
                  ]}
                  onValueChange={(v) =>
                    setDatePreset((v as DateRangePreset) ?? "all")
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Rentang Waktu" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Waktu</SelectItem>
                    <SelectItem value="today">Hari Ini</SelectItem>
                    <SelectItem value="7days">7 Hari Terakhir</SelectItem>
                    <SelectItem value="this_month">Bulan Ini</SelectItem>
                    <SelectItem value="custom">Pilih Tanggal...</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {datePreset === "custom" && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-muted-foreground">Dari:</span>
                <Input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-40"
                />
                <span className="text-muted-foreground">Sampai:</span>
                <Input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-40"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Menampilkan{" "}
                <strong className="text-foreground">
                  {filteredLogs.length}
                </strong>{" "}
                dari {logs.length} log aktivitas
              </span>
              {hasActiveFilter && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={resetFilters}
                >
                  <RotateCcw className="mr-1 h-3 w-3" />
                  Reset Filter
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabel Riwayat */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4" />
            Daftar Riwayat Aktivitas
          </CardTitle>
          <CardDescription>
            Klik tombol Detail untuk melihat perbandingan nilai Sebelum vs
            Sesudah perubahan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Mobile Card Timeline View */}
          <div className="space-y-3 md:hidden">
            {loading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Memuat riwayat aktivitas...
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                {hasActiveFilter
                  ? "Tidak ada riwayat aktivitas yang cocok dengan filter."
                  : "Belum ada aktivitas tercatat."}
              </div>
            ) : (
              paginatedLogs.map((log) => {
                const modLabel =
                  AUDIT_MODULE_LABEL[log.module as AuditModule] ?? log.module;
                const actLabel =
                  AUDIT_ACTION_LABEL[log.action as AuditAction] ?? log.action;
                const actBadgeClass =
                  AUDIT_ACTION_BADGE_CLASS[log.action as AuditAction] ??
                  "border-slate-200 bg-slate-50 text-slate-700";
                const roleLabel =
                  USER_ROLE_LABEL[log.actor_role as UserRole] ?? log.actor_role;

                return (
                  <div
                    key={`m-${log.id}`}
                    className="rounded-xl border bg-card p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge variant="outline" className="text-[10px]">
                          {modLabel}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${actBadgeClass}`}
                        >
                          {actLabel}
                        </Badge>
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        {formatTanggalLengkap(log.created_at)}
                      </span>
                    </div>

                    <div>
                      <div className="font-mono text-xs font-semibold">
                        {log.entity_label}
                      </div>
                      <div className="text-foreground break-words">
                        {log.summary}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        Oleh {log.actor_name} ({roleLabel})
                        {log.cabang?.nama_cabang
                          ? ` • ${log.cabang.nama_cabang}`
                          : ""}
                      </div>
                    </div>

                    {log.reason && (
                      <div className="rounded bg-muted/40 px-2.5 py-1.5 text-[11px] italic text-foreground/90">
                        &ldquo;{log.reason}&rdquo;
                      </div>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="w-full h-8 text-xs"
                      onClick={() => setDetailLog(log)}
                    >
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                      Lihat Detail Perubahan
                    </Button>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu</TableHead>
                  <TableHead>Pelaku &amp; Role</TableHead>
                  <TableHead>Modul &amp; Aksi</TableHead>
                  <TableHead>Objek &amp; Ringkasan</TableHead>
                  <TableHead>Alasan</TableHead>
                  <TableHead className="text-right">Detail</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Memuat riwayat aktivitas...
                    </TableCell>
                  </TableRow>
                ) : filteredLogs.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      {hasActiveFilter
                        ? "Tidak ada riwayat aktivitas yang cocok dengan filter."
                        : "Belum ada aktivitas tercatat."}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedLogs.map((log) => {
                    const modLabel =
                      AUDIT_MODULE_LABEL[log.module as AuditModule] ??
                      log.module;
                    const actLabel =
                      AUDIT_ACTION_LABEL[log.action as AuditAction] ??
                      log.action;
                    const actBadgeClass =
                      AUDIT_ACTION_BADGE_CLASS[log.action as AuditAction] ??
                      "border-slate-200 bg-slate-50 text-slate-700";
                    const roleLabel =
                      USER_ROLE_LABEL[log.actor_role as UserRole] ??
                      log.actor_role;

                    return (
                      <TableRow key={log.id}>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {formatTanggalLengkap(log.created_at)}
                        </TableCell>
                        <TableCell>
                          <div className="text-sm font-medium">
                            {log.actor_name}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {roleLabel}
                            {log.cabang?.nama_cabang
                              ? ` • ${log.cabang.nama_cabang}`
                              : ""}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="text-[11px]">
                              {modLabel}
                            </Badge>
                            <Badge
                              variant="outline"
                              className={`text-[11px] ${actBadgeClass}`}
                            >
                              {actLabel}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell className="max-w-xs">
                          <div className="font-mono text-xs font-semibold text-foreground">
                            {log.entity_label}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {log.summary}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-[200px] text-xs">
                          {log.reason ? (
                            <span className="italic text-foreground/90">
                              &ldquo;{log.reason}&rdquo;
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            onClick={() => setDetailLog(log)}
                          >
                            <Eye className="mr-1 h-3.5 w-3.5" />
                            Detail
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
          <TablePagination
            currentPage={page}
            totalItems={filteredLogs.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </CardContent>
      </Card>

      {/* Modal Detail Sebelum vs Sesudah */}
      <Dialog
        open={Boolean(detailLog)}
        onOpenChange={(open) => {
          if (!open) setDetailLog(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <span>Detail Aktivitas</span>
              {detailLog && (
                <Badge
                  variant="outline"
                  className={
                    AUDIT_ACTION_BADGE_CLASS[
                      detailLog.action as AuditAction
                    ] ?? ""
                  }
                >
                  {AUDIT_ACTION_LABEL[detailLog.action as AuditAction] ??
                    detailLog.action}
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription>
              {detailLog
                ? `${detailLog.entity_label} — ${detailLog.summary}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {detailLog && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-1 gap-2 rounded-lg border bg-muted/30 p-3 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Waktu: </span>
                  <span className="font-medium">
                    {formatTanggalLengkap(detailLog.created_at)}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Pelaku: </span>
                  <span className="font-medium">
                    {detailLog.actor_name} (
                    {USER_ROLE_LABEL[detailLog.actor_role as UserRole] ??
                      detailLog.actor_role}
                    )
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Modul: </span>
                  <span className="font-medium">
                    {AUDIT_MODULE_LABEL[detailLog.module as AuditModule] ??
                      detailLog.module}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Cabang: </span>
                  <span className="font-medium">
                    {detailLog.cabang?.nama_cabang ?? "Global / Semua Cabang"}
                  </span>
                </div>
                {detailLog.reason && (
                  <div className="sm:col-span-2 border-t pt-2 mt-1">
                    <span className="text-muted-foreground">
                      Alasan Perubahan:{" "}
                    </span>
                    <span className="font-medium text-foreground">
                      &ldquo;{detailLog.reason}&rdquo;
                    </span>
                  </div>
                )}
              </div>

              {/* Perbandingan Sebelum vs Sesudah */}
              {detailLog.before_data || detailLog.after_data ? (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead className="w-[30%] text-xs">Field</TableHead>
                        <TableHead className="w-[35%] text-xs">
                          Sebelum
                        </TableHead>
                        <TableHead className="w-[35%] text-xs">
                          Sesudah
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {getAllDiffKeys(
                        detailLog.before_data,
                        detailLog.after_data
                      ).map((key) => {
                        const beforeVal = detailLog.before_data?.[key];
                        const afterVal = detailLog.after_data?.[key];
                        const beforeText = formatAuditValue(key, beforeVal);
                        const afterText = formatAuditValue(key, afterVal);
                        const isChanged =
                          detailLog.before_data !== null &&
                          detailLog.after_data !== null &&
                          beforeText !== afterText;

                        return (
                          <TableRow
                            key={key}
                            className={
                              isChanged
                                ? "bg-amber-50/50 dark:bg-amber-950/20"
                                : ""
                            }
                          >
                            <TableCell className="text-xs font-medium text-muted-foreground">
                              {humanizeFieldKey(key)}
                            </TableCell>
                            <TableCell className="text-xs break-words">
                              {detailLog.before_data ? beforeText : "—"}
                            </TableCell>
                            <TableCell
                              className={`text-xs break-words ${
                                isChanged ? "font-semibold text-foreground" : ""
                              }`}
                            >
                              {detailLog.after_data ? afterText : "—"}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                  Tidak ada snapshot data sebelum/sesudah pada log ini.
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
