import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BranchProvider } from "@/contexts/branch-context";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { Topbar } from "@/components/layout/topbar";
import { KaryawanRouteGuard } from "@/components/layout/karyawan-route-guard";
import type { Cabang, Profile } from "@/types/database";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  let user = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data.user;
  } catch {
    // Fallback ke sesi lokal jika jaringan ke Supabase Auth sempat timeout
  }

  if (!user) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      user = sessionData.session?.user ?? null;
    } catch {
      user = null;
    }
  }

  if (!user) {
    redirect("/login");
  }

  let userProfile: Profile | null = null;
  let profileErrorMessage: string | null = null;
  let branches: Cabang[] = [];

  try {
    const { data: profileData, error: profileError } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      profileErrorMessage = profileError.message;
    } else if (profileData) {
      userProfile = profileData as Profile;
    }
  } catch {
    // Tabel profiles belum tersedia sebelum migrasi dijalankan
  }

  try {
    const { data: branchData } = await supabase
      .from("cabang")
      .select("*")
      .eq("is_active", true)
      .order("nama_cabang", { ascending: true });

    if (branchData) {
      branches = branchData as Cabang[];
    }
  } catch {
    // Tabel cabang belum tersedia sebelum migrasi dijalankan
  }

  return (
    <BranchProvider branches={branches} userProfile={userProfile}>
      <div className="flex min-h-screen overflow-x-clip bg-background">
        <aside className="hidden w-60 shrink-0 border-r border-border bg-sidebar lg:block">
          <div className="sticky top-0 h-screen">
            <AppSidebar />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar userEmail={user.email ?? ""} />
          <main className="min-w-0 flex-1 p-3 sm:p-4 lg:p-5">
            <div className="mx-auto w-full max-w-[1240px]">
              {!userProfile && (
                <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                  Profil pengguna (<code>public.profiles</code>) tidak dapat dimuat
                  untuk akun <strong>{user.email}</strong>
                  {profileErrorMessage ? ` (${profileErrorMessage})` : ""}.
                  Pastikan migrasi SQL, GRANT akses, dan role <code>owner</code>{" "}
                  sudah dijalankan di Supabase SQL Editor.
                </div>
              )}
              <KaryawanRouteGuard>{children}</KaryawanRouteGuard>
            </div>
          </main>
        </div>
      </div>
    </BranchProvider>
  );
}
