"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface TablePaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number; // 20 | 50 | 0 (0 = Semua)
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

export function TablePagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: TablePaginationProps) {
  if (totalItems === 0) return null;

  const isShowAll = pageSize <= 0;
  const totalPages = isShowAll ? 1 : Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = isShowAll ? 1 : (safePage - 1) * pageSize + 1;
  const endIdx = isShowAll
    ? totalItems
    : Math.min(totalItems, safePage * pageSize);

  return (
    <div className="mt-4 flex flex-col gap-2.5 border-t border-border/70 pt-3.5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <div className="tabular-nums">
        Menampilkan{" "}
        <strong className="text-foreground">
          {startIdx}–{endIdx}
        </strong>{" "}
        dari <strong className="text-foreground">{totalItems}</strong> data
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
        <div className="flex items-center gap-1.5">
          <span>Baris:</span>
          <Select
            value={String(pageSize)}
            items={[
              { value: "20", label: "20" },
              { value: "50", label: "50" },
              { value: "0", label: "Semua" },
            ]}
            onValueChange={(v) => {
              const nextSize = Number(v ?? "20");
              onPageSizeChange(nextSize);
              onPageChange(1);
            }}
          >
            <SelectTrigger className="h-8 w-24 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="20">20</SelectItem>
              <SelectItem value="50">50</SelectItem>
              <SelectItem value="0">Semua</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {!isShowAll && totalPages > 1 && (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs"
              disabled={safePage <= 1}
              onClick={() => onPageChange(safePage - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline ml-0.5">Sebelumnya</span>
            </Button>
            <span className="px-2 text-xs font-medium tabular-nums text-foreground">
              {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs"
              disabled={safePage >= totalPages}
              onClick={() => onPageChange(safePage + 1)}
            >
              <span className="hidden sm:inline mr-0.5">Berikutnya</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
