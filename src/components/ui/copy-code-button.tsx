"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

interface CopyCodeButtonProps {
  code: string | null | undefined;
  className?: string;
}

export function CopyCodeButton({ code, className }: CopyCodeButtonProps) {
  const [copied, setCopied] = useState(false);

  if (!code) return null;

  async function handleCopy(e: React.MouseEvent) {
    e.stopPropagation();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Fallback bila clipboard diblokir browser
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? "Kode tersalin!" : `Salin kode ${code}`}
      aria-label={`Salin kode ${code}`}
      className={cn(
        "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        copied && "text-emerald-600 hover:text-emerald-600",
        className
      )}
    >
      {copied ? (
        <Check className="h-3 w-3" />
      ) : (
        <Copy className="h-3 w-3" />
      )}
    </button>
  );
}
