"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useBranch } from "@/contexts/branch-context";
import { USER_ROLES } from "@/lib/constants";

const KARYAWAN_ALLOWED_EXACT = [
  "/kalender",
  "/konten",
  "/pembagian-hasil",
  "/stok",
];

function isAllowedForKaryawan(pathname: string): boolean {
  return KARYAWAN_ALLOWED_EXACT.includes(pathname);
}

export function KaryawanRouteGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { userProfile } = useBranch();

  const isKaryawan = userProfile?.role === USER_ROLES.KARYAWAN;
  const blocked = isKaryawan && !isAllowedForKaryawan(pathname);

  useEffect(() => {
    if (blocked) {
      router.replace("/kalender");
    }
  }, [blocked, router]);

  if (blocked) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-24 text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>Mengalihkan ke Jadwal &amp; Kalender...</span>
      </div>
    );
  }

  return <>{children}</>;
}
