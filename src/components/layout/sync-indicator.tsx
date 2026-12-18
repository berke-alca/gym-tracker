"use client";

import { CloudOff, CloudUpload, Cloud, Loader2 } from "lucide-react";
import { useSync } from "@/components/providers/sync-provider";
import { useOnline } from "@/lib/hooks/use-online";
import { cn } from "@/lib/utils";

export function SyncIndicator({ compact = false }: { compact?: boolean }) {
  const online = useOnline();
  const { pending, syncing, syncNow, lastError } = useSync();

  let icon = <Cloud className="h-4 w-4 text-accent" />;
  let text = "Synchronisiert";
  if (!online) {
    icon = <CloudOff className="h-4 w-4 text-amber-300" />;
    text = pending ? `Offline · ${pending} ausstehend` : "Offline";
  } else if (syncing) {
    icon = <Loader2 className="h-4 w-4 animate-spin text-accent" />;
    text = "Synchronisiere …";
  } else if (pending) {
    icon = <CloudUpload className="h-4 w-4 text-amber-300" />;
    text = `${pending} nicht synchronisiert`;
  }

  return (
    <button
      type="button"
      onClick={() => online && void syncNow()}
      title={lastError ?? text}
      className={cn("flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs text-muted hover:bg-surface-2", compact && "w-auto px-2")}
    >
      {icon}
      {!compact && <span className="truncate">{text}</span>}
    </button>
  );
}

/** Kompakter Banner oben auf Mobilgeräten, nur wenn etwas nicht stimmt. */
export function OfflineBanner() {
  const online = useOnline();
  const { pending } = useSync();
  if (online && !pending) return null;
  return (
    <div className="mb-4 flex items-center gap-2 rounded-2xl border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-xs text-amber-200 md:hidden">
      {online ? <CloudUpload className="h-4 w-4" /> : <CloudOff className="h-4 w-4" />}
      {online ? `${pending} Training(s) werden synchronisiert …` : "Du bist offline. Trainings werden lokal gespeichert und später synchronisiert."}
    </div>
  );
}
