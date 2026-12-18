import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Stat({ label, value, unit, hint, icon, trend, className }: { label: string; value: ReactNode; unit?: string; hint?: ReactNode; icon?: ReactNode; trend?: "up" | "down" | "neutral"; className?: string }) {
  return (
    <div className={cn("rounded-[var(--radius-card)] border border-line/70 bg-surface p-4 shadow-card", className)}>
      <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wide text-muted">
        <span className="truncate">{label}</span>
        {icon && <span className="text-accent">{icon}</span>}
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="text-2xl font-bold tracking-tight tabular-nums">{value}</span>
        {unit && <span className="text-sm text-muted">{unit}</span>}
      </div>
      {hint && (
        <div className={cn("mt-1 text-xs", trend === "up" ? "text-accent" : trend === "down" ? "text-sky-300" : "text-subtle")}>{hint}</div>
      )}
    </div>
  );
}
