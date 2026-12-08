import { createClient } from "@supabase/supabase-js";

/**
 * Membuat Supabase Admin client (hanya untuk server-side API route)
 * menggunakan SUPABASE_SERVICE_ROLE_KEY agar dapat mengelola auth.users.
 */
export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
