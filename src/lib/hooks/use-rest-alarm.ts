"use client";

import { useEffect, useRef } from "react";
import type { RestTimer } from "@/lib/workout/active";
import { clearRestAlarm, pushEnabled, refreshPushSubscription, setRestAlarm } from "@/lib/push";

/**
 * Hält den Server-Wecker für die Push-Nachricht „Pause vorbei“ synchron mit
 * dem Pausentimer: starten, ±15 s verschieben, überspringen, Training pausieren.
 * Mehrere schnelle Tipps (+15 +15) werden zu einem Aufruf zusammengefasst.
 */
export function useRestAlarm(rest: RestTimer | null, paused: boolean) {
  const armed = useRef(false);
  const endsAt = rest && !paused ? rest.endsAt : null;
  const label = rest?.label ?? "";

  // Gerät beim Öffnen des Trainings erneut melden (Kontowechsel, erneuertes Abo)
  useEffect(() => {
    refreshPushSubscription().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!pushEnabled()) return;
    const t = setTimeout(() => {
      if (endsAt !== null && endsAt > Date.now() + 1000) {
        armed.current = true;
        setRestAlarm(endsAt, label).catch(() => {
          /* offline: Timer in der App läuft trotzdem */
        });
      } else if (armed.current) {
        armed.current = false;
        clearRestAlarm().catch(() => undefined);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [endsAt, label]);
}
