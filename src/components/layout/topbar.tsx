"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Menu, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/contexts/branch-context";
import { BranchSwitcher } from "@/components/layout/branch-switcher";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  admin_cabang: "Admin Cabang",
  karyawan: "Karyawan",
};

interface TopbarProps {
  userEmail: string;
}

export function Topbar({ userEmail }: TopbarProps) {
  const router = useRouter();
  const { userProfile } = useBranch();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleConfirmLogout() {
    setLoggingOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    setLoggingOut(false);
    setLogoutOpen(false);
    router.push("/login");
    router.refresh();
  }

  const displayName = userProfile?.nama_lengkap || userEmail;
  const roleLabel = userProfile?.role
    ? ROLE_LABEL[userProfile.role] ?? userProfile.role
    : "Pengguna";

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border bg-sidebar/95 px-3 backdrop-blur-md supports-[backdrop-filter]:bg-sidebar/85 sm:px-4 lg:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 shrink-0 rounded-xl lg:hidden"
                  aria-label="Buka menu navigasi"
                />
              }
            >
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent side="left" className="w-[272px] max-w-[85vw] p-0">
              <SheetHeader className="sr-only">
                <SheetTitle>Navigasi Inner KT</SheetTitle>
              </SheetHeader>
              <AppSidebar onNavigate={() => setMobileOpen(false)} />
            </SheetContent>
          </Sheet>

          <BranchSwitcher />
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  className="flex items-center gap-2 px-2 sm:px-2.5"
                />
              }
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full border border-amber-200/80 bg-amber-50 text-amber-700">
                <User className="h-4 w-4" />
              </div>
              <div className="hidden flex-col items-start text-left md:flex">
                <span className="max-w-[150px] truncate text-xs font-medium">
                  {displayName}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {roleLabel}
                </span>
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">
                      {displayName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {userEmail}
                    </p>
                    <Badge variant="outline" className="mt-1 w-fit text-[10px]">
                      {roleLabel}
                    </Badge>
                  </div>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setLogoutOpen(true)}
                className="text-destructive focus:text-destructive"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Keluar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setLogoutOpen(true)}
            className="hidden gap-1.5 rounded-xl border-rose-200/70 text-rose-600 hover:bg-rose-50 hover:text-rose-700 sm:inline-flex"
            title="Keluar dari akun"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar</span>
          </Button>
        </div>
      </header>

      <ConfirmDialog
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        title="Keluar dari Sistem?"
        description="Anda akan keluar dari sesi Inner KT dan perlu masuk kembali untuk mengakses aplikasi."
        confirmLabel="Ya, Keluar"
        variant="destructive"
        loading={loggingOut}
        onConfirm={handleConfirmLogout}
      />
    </>
  );
}
