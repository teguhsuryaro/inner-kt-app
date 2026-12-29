"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  CalendarDays,
  ListTodo,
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
  FileSignature,
  History,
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
      {
        title: "List Konten",
        href: "/konten",
        icon: ListTodo,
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
      {
        title: "Template MoU",
        href: "/mou",
        icon: FileSignature,
        allowedRoles: [USER_ROLES.OWNER],
      },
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
      { title: "Riwayat Aktivitas", href: "/riwayat", icon: History, allowedRoles: MANAGEMENT_ROLES },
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
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-14 items-center gap-2.5 px-3.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-300/60 bg-amber-50/60 p-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.svg"
            alt="Logo Kanal Tiga"
            className="h-full w-full object-contain"
          />
        </div>
        <div className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-sm font-bold tracking-tight text-foreground">
            {APP_NAME}
          </span>
          <span className="truncate text-[11px] text-muted-foreground">
            {APP_SUBTITLE}
          </span>
        </div>
      </div>

      <Separator className="opacity-70" />

      <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => {
            if (!item.allowedRoles) return true;
            if (!userRole) return false;
            return item.allowedRoles.includes(userRole);
          });
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.label} className="space-y-0.5">
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/80">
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
                        "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors duration-150",
                        isActive
                          ? "border border-amber-300/60 bg-amber-100/55 font-semibold text-amber-950"
                          : "border border-transparent font-medium text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          isActive
                            ? "text-amber-700"
                            : "text-muted-foreground/80 group-hover:text-foreground"
                        )}
                      />
                      <span className="truncate">{label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <Separator className="opacity-70" />
      <div className="p-2.5">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start rounded-lg text-[13px] font-medium text-rose-700 hover:bg-rose-100/60 hover:text-rose-800"
          onClick={() => setLogoutOpen(true)}
        >
          <LogOut className="mr-2 h-4 w-4" />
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
