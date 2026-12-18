"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, ChevronDown, SkipForward } from "lucide-react";
import type { RestTimer, WorkoutAction } from "@/lib/workout/active";
import { useNow } from "@/lib/hooks/use-now";
import { cn, fmtClock } from "@/lib/utils";
import { clearRestAlarm, pushEnabled } from "@/lib/push";
import { PushToggle } from "@/components/pwa/push-toggle";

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

const APPLE_FONT = { fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', system-ui, sans-serif" };

/** Kreisförmiger Fortschritt wie in der iOS-Timer-App. */
function Ring({ size, stroke, fraction, done }: { size: number; stroke: number; fraction: number; done: boolean }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--color-accent)"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={done ? 0 : c * (1 - fraction)}
        style={{ transition: "stroke-dashoffset 300ms linear" }}
      />
    </svg>
  );
}

function RoundButton({ onClick, label, children, primary, big }: { onClick: () => void; label: string; children: ReactNode; primary?: boolean; big?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-medium transition active:scale-95",
        big ? "h-20 w-20 text-base ring-2 ring-offset-[3px] ring-offset-black" : "h-12 w-12 text-sm",
        primary ? "bg-accent text-accent-fg ring-accent/60" : "bg-white/[0.12] text-fg ring-white/15",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Pausentimer: kompakte Leiste unten, antippen für die große Ansicht.
 * Die Zeit wird aus dem Endzeitpunkt berechnet – nach dem Entsperren des
 * Handys stimmt sie sofort wieder. Ist der Sperrbildschirm-Hinweis aktiv,
 * kommt am Ende zusätzlich eine Mitteilung vom Server.
 */
export function RestTimerBar({ rest, paused, dispatch }: { rest: RestTimer; paused: boolean; dispatch: (a: WorkoutAction) => void }) {
  const now = useNow(250, !paused);
  const [expanded, setExpanded] = useState(false);
  const remaining = Math.ceil((rest.endsAt - now) / 1000);
  const fired = useRef<number | null>(null);

  useEffect(() => {
    if (paused) return;
    if (remaining <= 0 && fired.current !== rest.endsAt) {
      fired.current = rest.endsAt;
      navigator.vibrate?.([200, 100, 200]);
      beep();
      // App ist offen → Ton reicht, Server-Mitteilung nicht mehr nötig
      if (document.visibilityState === "visible" && pushEnabled()) clearRestAlarm().catch(() => undefined);
      const t = setTimeout(() => dispatch({ type: "stopRest" }), 4000);
      return () => clearTimeout(t);
    }
  }, [remaining, rest.endsAt, paused, dispatch]);

  const over = remaining <= 0;
  const fraction = rest.duration > 0 ? Math.max(0, Math.min(1, remaining / rest.duration)) : 0;
  const clock = fmtClock(Math.max(0, remaining));
  const status = over ? "Pause vorbei – weiter geht's!" : paused ? "Angehalten" : rest.label || "Satzpause";
  const endTime = new Date(rest.endsAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  const minus = () => dispatch({ type: "adjustRest", delta: -15 });
  const plus = () => dispatch({ type: "adjustRest", delta: 15 });
  const skip = () => {
    setExpanded(false);
    dispatch({ type: "stopRest" });
  };

  if (expanded) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-black/95 px-6 pb-[calc(var(--safe-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+1rem)] backdrop-blur-2xl animate-fade-in" style={APPLE_FONT} role="dialog" aria-label="Pausentimer">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => setExpanded(false)} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-muted" aria-label="Verkleinern">
            <ChevronDown className="h-5 w-5" />
          </button>
          <p className="text-[17px] font-semibold">Satzpause</p>
          <span className="w-10" />
        </div>

        <div className="flex flex-1 flex-col items-center justify-center">
          <div className="relative">
            <Ring size={288} stroke={9} fraction={fraction} done={over} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={cn("text-[76px] font-extralight leading-none tracking-tight tabular-nums", over && "text-accent animate-pulse")}>{clock}</span>
              {!over && (
                <span className="mt-3 flex items-center gap-1.5 text-[15px] text-muted">
                  <Bell className="h-3.5 w-3.5" />
                  {endTime}
                </span>
              )}
            </div>
          </div>
          <p className="mt-6 max-w-xs truncate text-center text-[17px] text-muted">{status}</p>
        </div>

        <div className="mx-auto flex w-full max-w-sm items-center justify-between">
          <RoundButton big onClick={minus} label="15 Sekunden weniger">−15</RoundButton>
          <RoundButton big onClick={plus} label="15 Sekunden mehr">+15</RoundButton>
          <RoundButton big primary onClick={skip} label="Pause überspringen">Weiter</RoundButton>
        </div>
        <div className="mx-auto mt-5 w-full max-w-sm">
          <PushToggle compact />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(var(--safe-bottom)+0.75rem)] animate-slide-up" style={APPLE_FONT}>
      <div className="mx-auto max-w-3xl space-y-2 rounded-[28px] border border-white/10 bg-[#1c1c1e]/90 p-3 shadow-2xl backdrop-blur-2xl">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setExpanded(true)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label="Pausentimer groß anzeigen">
            <span className="relative grid h-14 w-14 shrink-0 place-items-center">
              <span className="absolute inset-0">
                <Ring size={56} stroke={5} fraction={fraction} done={over} />
              </span>
              <span className={cn("h-2 w-2 rounded-full", over ? "bg-accent animate-pulse" : "bg-white/40")} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] text-muted">{status}</span>
              <span className={cn("block text-[38px] font-light leading-none tracking-tight tabular-nums", over && "text-accent")}>{clock}</span>
            </span>
          </button>
          <RoundButton onClick={minus} label="15 Sekunden weniger">−15</RoundButton>
          <RoundButton onClick={plus} label="15 Sekunden mehr">+15</RoundButton>
          <RoundButton primary onClick={skip} label="Pause überspringen">
            <SkipForward className="h-5 w-5" />
          </RoundButton>
        </div>
        <PushToggle compact />
      </div>
    </div>
  );
}
