"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/**
 * true, sobald die Komponente im Browser läuft. Der geschützte App-Bereich
 * rendert seine Inhalte erst dann – sie hängen von der lokalen Zeitzone,
 * localStorage und Nutzerdaten ab und sind ohnehin nicht vorrenderbar.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}
