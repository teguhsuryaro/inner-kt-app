"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  CalendarDays,
  Building2,
  Users,
  UserCheck,
  Package,
  Boxes,
  PieChart,
  Target,
  CalendarCheck,
  CreditCard,
  ArrowLeftRight,
  Receipt,
  Percent,
  Wallet,
  FileBarChart,
  UserCog,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { APP_NAME, APP_SUBTITLE, USER_ROLES, type UserRole } from "@/lib/constants";
import { useBranch } from "@/contexts/branch-context";
import { createClient } from "@/lib/supabase/client";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

interface NavItem {
  title: string;
  karyawanTitle?: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  allowedRoles?: UserRole[];
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const MANAGEMENT_ROLES: UserRole[] = [
  USER_ROLES.OWNER,
  USER_ROLES.ADMIN_CABANG,
];
const ALL_ROLES: UserRole[] = [
  USER_ROLES.OWNER,
  USER_ROLES.ADMIN_CABANG,
  USER_ROLES.KARYAWAN,
];

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Utama",
    items: [
      {
        title: "Dashboard",
        href: "/",
        icon: LayoutDashboard,
        allowedRoles: MANAGEMENT_ROLES,
      },
      {
        title: "Jadwal & Kalender",
        href: "/kalender",
        icon: CalendarDays,
        allowedRoles: ALL_ROLES,
      },
    ],
  },
  {
    label: "Operasional & Sewa",
    items: [
      { title: "Prospek", href: "/prospek", icon: Target, allowedRoles: MANAGEMENT_ROLES },
      { title: "Pemesanan", href: "/pemesanan", icon: CalendarCheck, allowedRoles: MANAGEMENT_ROLES },
      { title: "Pembayaran", href: "/pembayaran", icon: CreditCard, allowedRoles: MANAGEMENT_ROLES },
      { title: "Transaksi", href: "/transaksi", icon: ArrowLeftRight, allowedRoles: MANAGEMENT_ROLES },
    ],
  },
  {
    label: "Keuangan",
    items: [
      { title: "Pengeluaran", href: "/pengeluaran", icon: Receipt, allowedRoles: MANAGEMENT_ROLES },
      {
        title: "Pembagian Hasil",
        karyawanTitle: "Pendapatan Saya",
        href: "/pembagian-hasil",
        icon: Percent,
        allowedRoles: ALL_ROLES,
      },
      { title: "Kas", href: "/kas", icon: Wallet, allowedRoles: MANAGEMENT_ROLES },
      { title: "Laporan", href: "/laporan", icon: FileBarChart, allowedRoles: MANAGEMENT_ROLES },
    ],
  },
  {
    label: "Master Data & Aset",
    items: [
      { title: "Cabang", href: "/cabang", icon: Building2, allowedRoles: MANAGEMENT_ROLES },
      {
        title: "Akun Pengguna",
        href: "/akun",
        icon: UserCog,
        allowedRoles: [USER_ROLES.OWNER],
      },
      { title: "Pemilik", href: "/pemilik", icon: Users, allowedRoles: MANAGEMENT_ROLES },
      { title: "Karyawan", href: "/karyawan", icon: UserCheck, allowedRoles: MANAGEMENT_ROLES },
      { title: "Produk", href: "/produk", icon: Package, allowedRoles: MANAGEMENT_ROLES },
      { title: "Stok", href: "/stok", icon: Boxes, allowedRoles: ALL_ROLES },
      { title: "Kepemilikan Aset", href: "/kepemilikan-aset", icon: PieChart, allowedRoles: MANAGEMENT_ROLES },
    ],
  },
];

interface AppSidebarProps {
  onNavigate?: () => void;
}

export function AppSidebar({ onNavigate }: AppSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { userProfile } = useBranch();
  const userRole = userProfile?.role;
  const isKaryawan = userRole === USER_ROLES.KARYAWAN;
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleConfirmLogout() {
    setLoggingOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    setLoggingOut(false);
    setLogoutOpen(false);
    onNavigate?.();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex h-full flex-col bg-card text-card-foreground">
      <div className="flex h-14 items-center gap-2.5 px-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-white p-1 shadow-xs">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.svg"
            alt="Logo Kanal Tiga"
            className="h-full w-full object-contain"
          />
        </div>
        <div className="flex flex-col leading-none">
          <span className="text-sm font-bold tracking-tight">{APP_NAME}</span>
          <span className="text-[11px] text-muted-foreground">
            {APP_SUBTITLE}
          </span>
        </div>
      </div>

      <Separator />

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => {
            if (!item.allowedRoles) return true;
            if (!userRole) return false;
            return item.allowedRoles.includes(userRole);
          });
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.label} className="space-y-1">
              <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const isActive =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname === item.href ||
                        pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  const label =
                    isKaryawan && item.karyawanTitle
                      ? item.karyawanTitle
                      : item.title;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-all duration-150",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <Separator />
      <div className="p-3">
        <Button
          variant="ghost"
          className="w-full justify-start text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => setLogoutOpen(true)}
        >
          <LogOut className="mr-2.5 h-4 w-4" />
          Keluar dari Akun
        </Button>
      </div>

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
    </div>
  );
}
