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
      <div className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-1.5 text-sm">
        <Building2 className="h-4 w-4 text-muted-foreground" />
        <span className="font-medium">
          {selectedBranch?.nama_cabang ?? "Cabang Terkait"}
        </span>
        <Badge variant="secondary" className="gap-1 text-xs">
          <Lock className="h-3 w-3" />
          Terkunci
        </Badge>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Building2 className="hidden h-4 w-4 text-muted-foreground sm:block" />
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
        <SelectTrigger className="h-9 w-[150px] sm:w-[230px]">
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
