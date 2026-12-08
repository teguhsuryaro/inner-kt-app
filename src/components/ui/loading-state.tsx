import { Loader2 } from "lucide-react";

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = "Memuat..." }: LoadingStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      <span>{message}</span>
    </div>
  );
}
