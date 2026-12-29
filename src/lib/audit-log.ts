import type { SupabaseClient } from "@supabase/supabase-js";
import type { Profile } from "@/types/database";

export type AuditModule =
  | "pemesanan"
  | "pembayaran"
  | "transaksi"
  | "pembagian_hasil"
  | "pengeluaran"
  | "kas"
  | "master"
  | "mou"
  | "kepemilikan_aset";

export type AuditAction =
  | "create"
  | "edit"
  | "delete"
  | "undo"
  | "status_change"
  | "composition_change";

export const AUDIT_MODULE_LABEL: Record<AuditModule, string> = {
  pemesanan: "Pemesanan",
  pembayaran: "Pembayaran",
  transaksi: "Transaksi",
  pembagian_hasil: "Pembagian Hasil",
  pengeluaran: "Pengeluaran",
  kas: "Kas",
  master: "Master Data",
  mou: "MoU Sponsor",
  kepemilikan_aset: "Surat Kepemilikan Aset",
};

export const AUDIT_ACTION_LABEL: Record<AuditAction, string> = {
  create: "Buat",
  edit: "Edit",
  delete: "Hapus",
  undo: "Batalkan / Undo",
  status_change: "Ubah Status",
  composition_change: "Ubah Komposisi",
};

export const AUDIT_ACTION_BADGE_CLASS: Record<AuditAction, string> = {
  create:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  edit:
    "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300",
  delete:
    "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300",
  undo:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  status_change:
    "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  composition_change:
    "border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-800 dark:bg-purple-950/40 dark:text-purple-300",
};

export interface LogActivityParams {
  userProfile: Pick<Profile, "id" | "nama_lengkap" | "role"> | null | undefined;
  cabangId?: string | null;
  module: AuditModule;
  action: AuditAction;
  entityId?: string | null;
  entityLabel: string;
  summary: string;
  reason?: string | null;
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
}

/**
 * Mencatat aktivitas ke public.activity_logs secara aman (non-blocking terhadap aksi utama).
 * Kegagalan jaringan/logging tidak akan membatalkan perubahan data utama yang sudah tersimpan.
 */
export async function logActivity(
  supabase: SupabaseClient,
  params: LogActivityParams
): Promise<void> {
  try {
    if (!params.userProfile?.id) {
      console.warn("[audit-log] Dilewati karena userProfile.id tidak tersedia.");
      return;
    }

    const { error } = await supabase.from("activity_logs").insert({
      actor_id: params.userProfile.id,
      actor_name: params.userProfile.nama_lengkap || "Pengguna",
      actor_role: params.userProfile.role || "owner",
      cabang_id: params.cabangId ?? null,
      module: params.module,
      action: params.action,
      entity_id: params.entityId ?? null,
      entity_label: params.entityLabel,
      summary: params.summary,
      reason: params.reason?.trim() || null,
      before_data: params.beforeData ?? null,
      after_data: params.afterData ?? null,
    });

    if (error) {
      console.error("[audit-log] Gagal menyimpan activity_logs:", error.message);
    }
  } catch (err) {
    console.error("[audit-log] Unexpected error:", err);
  }
}
