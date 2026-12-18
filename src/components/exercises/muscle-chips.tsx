"use client";

import { MUSCLE_KEYS, muscleLabel } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function MuscleChip({ muscle, primary }: { muscle: string; primary?: boolean }) {
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium", primary ? "bg-accent/15 text-accent" : "bg-surface-3 text-muted")}>
      {muscleLabel(muscle)}
    </span>
  );
}

/** Mehrfachauswahl von Muskelgruppen als Chips. */
export function MusclePicker({ value, onChange, exclude }: { value: string[]; onChange: (v: string[]) => void; exclude?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {MUSCLE_KEYS.filter((m) => m !== exclude).map((m) => {
        const active = value.includes(m);
        return (
          <button
            key={m}
            type="button"
            onClick={() => onChange(active ? value.filter((x) => x !== m) : [...value, m])}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-medium transition",
              active ? "border-accent/50 bg-accent/15 text-accent" : "border-line bg-surface-2 text-muted hover:text-fg",
            )}
            aria-pressed={active}
          >
            {muscleLabel(m)}
          </button>
        );
      })}
    </div>
  );
}
