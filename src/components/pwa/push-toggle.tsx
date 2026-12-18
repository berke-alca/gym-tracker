"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Share } from "lucide-react";
import { enablePush, getPushState, type PushState } from "@/lib/push";
import { useToast } from "@/components/ui/toast";
import { cn, errorMessage } from "@/lib/utils";

const TEXT: Record<PushState, string> = {
  on: "Sperrbildschirm-Hinweis ist an",
  off: "Hinweis auf dem Sperrbildschirm, wenn die Pause vorbei ist",
  denied: "Mitteilungen sind blockiert – in den iPhone-Einstellungen unter Mitteilungen → IronLog erlauben",
  "needs-install": "Für den Sperrbildschirm-Hinweis: In Safari auf Teilen → „Zum Home-Bildschirm“ und IronLog von dort öffnen",
  unsupported: "Dieser Browser kann keine Mitteilungen anzeigen",
};

/**
 * Schalter für die Push-Nachricht „Pause vorbei“.
 * compact: kleine Zeile im Pausentimer (verschwindet, sobald aktiv).
 */
export function PushToggle({ compact }: { compact?: boolean }) {
  const toast = useToast();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getPushState()
      .then((s) => alive && setState(s))
      .catch(() => alive && setState("unsupported"));
    return () => {
      alive = false;
    };
  }, []);

  if (state === null) return null;
  if (compact && (state === "on" || state === "unsupported")) return null;

  async function turnOn() {
    setBusy(true);
    try {
      const s = await enablePush();
      setState(s);
      if (s === "on") toast.success("Mitteilungen an", "Du bekommst einen Hinweis, sobald die Pause vorbei ist – auch bei gesperrtem Bildschirm.");
    } catch (e) {
      toast.error("Hat nicht geklappt", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const canEnable = state === "off";
  const Icon = state === "needs-install" ? Share : state === "on" ? Bell : state === "off" ? Bell : BellOff;

  if (compact) {
    return (
      <button
        type="button"
        onClick={canEnable ? turnOn : undefined}
        disabled={busy || !canEnable}
        className={cn("flex w-full items-center gap-2 rounded-2xl bg-white/[0.06] px-3 py-2.5 text-left text-xs text-muted", canEnable && "active:bg-white/10")}
      >
        <Icon className="h-4 w-4 shrink-0 text-accent" />
        <span className="flex-1">{canEnable ? "Hinweis auf dem Sperrbildschirm aktivieren" : TEXT[state]}</span>
      </button>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", state === "on" ? "bg-accent/15 text-accent" : "bg-surface-3 text-muted")}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Pausen-Hinweis</p>
        <p className="text-sm text-muted">{TEXT[state]}</p>
      </div>
      {canEnable && (
        <button type="button" onClick={turnOn} disabled={busy} className="h-10 shrink-0 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-60">
          Aktivieren
        </button>
      )}
    </div>
  );
}
