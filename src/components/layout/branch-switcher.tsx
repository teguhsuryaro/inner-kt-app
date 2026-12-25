"use client";

import { Building2, Lock } from "lucide-react";
import { useBranch } from "@/contexts/branch-context";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export function BranchSwitcher() {
  const {
    selectedBranchId,
    setSelectedBranchId,
    branches,
    selectedBranch,
    isLockedToBranch,
  } = useBranch();

  if (isLockedToBranch) {
    return (
      <div className="flex min-w-0 max-w-[220px] items-center gap-1.5 rounded-lg border border-border/80 bg-muted/50 px-2.5 py-1.5 text-xs sm:max-w-none sm:gap-2 sm:px-3 sm:text-sm">
        <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="truncate font-medium">
          {selectedBranch?.nama_cabang ?? "Cabang Terkait"}
        </span>
        <Badge variant="secondary" className="hidden shrink-0 gap-1 text-[11px] sm:inline-flex">
          <Lock className="h-3 w-3" />
          Terkunci
        </Badge>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <Building2 className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" />
      <Select
        value={selectedBranchId}
        items={[
          { value: "all", label: "Semua Cabang" },
          ...branches.map((b) => ({ value: b.id, label: b.nama_cabang })),
        ]}
        onValueChange={(value) => {
          if (value) setSelectedBranchId(value);
        }}
      >
        <SelectTrigger className="h-9 w-full min-w-[140px] max-w-[195px] rounded-lg bg-background/60 sm:w-[230px] sm:max-w-[250px]">
          <SelectValue placeholder="Pilih Cabang" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Semua Cabang</SelectItem>
          {branches.map((branch) => (
            <SelectItem key={branch.id} value={branch.id}>
              {branch.nama_cabang}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
