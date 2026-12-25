"use client";

import * as React from "react";
import { RotateCcw, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface MonthOption {
  value: string;
  label: string;
}

interface TableToolbarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  monthValue?: string;
  onMonthChange?: (value: string) => void;
  monthOptions?: MonthOption[];
  monthPlaceholder?: string;
  extraFilters?: React.ReactNode;
  totalFiltered: number;
  totalAll: number;
  hasActiveFilter?: boolean;
  onReset?: () => void;
  summaryExtra?: React.ReactNode;
}

export function TableToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Cari data...",
  monthValue,
  onMonthChange,
  monthOptions,
  monthPlaceholder = "Semua Bulan",
  extraFilters,
  totalFiltered,
  totalAll,
  hasActiveFilter,
  onReset,
  summaryExtra,
}: TableToolbarProps) {
  const showReset =
    Boolean(onReset) &&
    (hasActiveFilter ??
      (searchValue.trim() !== "" ||
        (monthValue !== undefined && monthValue !== "ALL")));

  return (
    <div className="mb-4 space-y-2.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {/* Search Input */}
        <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-9 pl-8.5 pr-8 text-xs"
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Hapus pencarian"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Month Filter */}
        {monthValue !== undefined && onMonthChange && (
          <div className="w-full sm:w-44">
            <Select
              value={monthValue}
              items={[
                { value: "ALL", label: monthPlaceholder },
                ...(monthOptions ?? []),
              ]}
              onValueChange={(v) => onMonthChange(v ?? "ALL")}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder={monthPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{monthPlaceholder}</SelectItem>
                {(monthOptions ?? []).map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Extra Filters Slot */}
        {extraFilters}
      </div>

      {/* Summary & Reset Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            Menampilkan{" "}
            <strong className="text-foreground">{totalFiltered}</strong> dari{" "}
            {totalAll} data
          </span>
          {summaryExtra}
        </div>
        {showReset && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={onReset}
          >
            <RotateCcw className="mr-1 h-3 w-3" />
            Reset Filter
          </Button>
        )}
      </div>
    </div>
  );
}
