"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type { Cabang, Profile } from "@/types/database";
import { USER_ROLES } from "@/lib/constants";

export type BranchFilterValue = "all" | string;

interface BranchContextValue {
  selectedBranchId: BranchFilterValue;
  setSelectedBranchId: (branchId: BranchFilterValue) => void;
  branches: Cabang[];
  selectedBranch: Cabang | null;
  isLockedToBranch: boolean;
  userProfile: Profile | null;
}

const BranchContext = createContext<BranchContextValue | undefined>(undefined);

interface BranchProviderProps {
  children: React.ReactNode;
  branches: Cabang[];
  userProfile: Profile | null;
}

export function BranchProvider({
  children,
  branches,
  userProfile,
}: BranchProviderProps) {
  const isLockedToBranch =
    userProfile?.role === USER_ROLES.ADMIN_CABANG ||
    userProfile?.role === USER_ROLES.KARYAWAN;

  const initialBranchId: BranchFilterValue =
    isLockedToBranch && userProfile?.cabang_id ? userProfile.cabang_id : "all";

  const [selectedBranchId, setSelectedBranchIdState] =
    useState<BranchFilterValue>(initialBranchId);

  const setSelectedBranchId = useCallback(
    (branchId: BranchFilterValue) => {
      if (isLockedToBranch && userProfile?.cabang_id) {
        setSelectedBranchIdState(userProfile.cabang_id);
        return;
      }
      setSelectedBranchIdState(branchId);
    },
    [isLockedToBranch, userProfile?.cabang_id]
  );

  const selectedBranch = useMemo(() => {
    if (selectedBranchId === "all") return null;
    return branches.find((b) => b.id === selectedBranchId) ?? null;
  }, [branches, selectedBranchId]);

  const value = useMemo<BranchContextValue>(
    () => ({
      selectedBranchId,
      setSelectedBranchId,
      branches,
      selectedBranch,
      isLockedToBranch,
      userProfile,
    }),
    [
      selectedBranchId,
      setSelectedBranchId,
      branches,
      selectedBranch,
      isLockedToBranch,
      userProfile,
    ]
  );

  return (
    <BranchContext.Provider value={value}>{children}</BranchContext.Provider>
  );
}

export function useBranch() {
  const context = useContext(BranchContext);
  if (!context) {
    throw new Error("useBranch harus digunakan di dalam BranchProvider");
  }
  return context;
}
