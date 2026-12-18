"use client";

import { useEffect, useRef } from "react";
import { Minus, Plus, SkipForward, Timer } from "lucide-react";
import type { RestTimer, WorkoutAction } from "@/lib/workout/active";
import { useNow } from "@/lib/hooks/use-now";
import { fmtClock } from "@/lib/utils";

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch {
    /* Audio nicht verfügbar */
  }
}

/** Pausentimer am unteren Bildschirmrand mit Vibration + Ton am Ende. */
export function RestTimerBar({ rest, paused, dispatch }: { rest: RestTimer; paused: boolean; dispatch: (a: WorkoutAction) => void }) {
  const now = useNow(250, !paused);
  const remaining = Math.ceil((rest.endsAt - now) / 1000);
  const fired = useRef<number | null>(null);

  useEffect(() => {
    if (paused) return;
    if (remaining <= 0 && fired.current !== rest.endsAt) {
      fired.current = rest.endsAt;
      navigator.vibrate?.([200, 100, 200]);
      beep();
      const t = setTimeout(() => dispatch({ type: "stopRest" }), 4000);
      return () => clearTimeout(t);
    }
  }, [remaining, rest.endsAt, paused, dispatch]);

  const pct = rest.duration > 0 ? Math.max(0, Math.min(100, (remaining / rest.duration) * 100)) : 0;
  const over = remaining <= 0;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(var(--safe-bottom)+0.75rem)] animate-slide-up">
      <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-accent/30 bg-surface-2/95 shadow-glow backdrop-blur">
        <div className="h-1 bg-surface-3">
          <div className="h-full bg-accent transition-[width] duration-300 ease-linear" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex items-center gap-3 px-4 py-3">
          <Timer className="h-5 w-5 shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{over ? "Pause vorbei – weiter geht's!" : paused ? "Pause (angehalten)" : "Satzpause"}</p>
            <p className="truncate text-xs text-subtle">{rest.label}</p>
          </div>
          <span className={over ? "font-mono text-2xl font-bold text-accent animate-pulse" : "font-mono text-2xl font-bold tabular-nums"}>{fmtClock(Math.max(0, remaining))}</span>
          <div className="flex gap-1">
            <button type="button" onClick={() => dispatch({ type: "adjustRest", delta: -15 })} className="grid h-9 w-9 place-items-center rounded-xl bg-surface-3 text-muted" aria-label="15 Sekunden weniger">
              <Minus className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => dispatch({ type: "adjustRest", delta: 15 })} className="grid h-9 w-9 place-items-center rounded-xl bg-surface-3 text-muted" aria-label="15 Sekunden mehr">
              <Plus className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => dispatch({ type: "stopRest" })} className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-fg" aria-label="Pause überspringen">
              <SkipForward className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
