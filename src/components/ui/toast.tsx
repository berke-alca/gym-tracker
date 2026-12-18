"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CheckCircle2, Info, XCircle, Trophy } from "lucide-react";
import { cn, uuid } from "@/lib/utils";

type Tone = "success" | "error" | "info" | "record";
interface Toast {
  id: string;
  tone: Tone;
  title: string;
  text?: string;
}

interface ToastApi {
  success: (title: string, text?: string) => void;
  error: (title: string, text?: string) => void;
  info: (title: string, text?: string) => void;
  record: (title: string, text?: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback((tone: Tone, title: string, text?: string) => {
    const id = uuid();
    setToasts((t) => [...t.slice(-3), { id, tone, title, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" || tone === "record" ? 6000 : 3500);
  }, []);

  const api: ToastApi = {
    success: (a, b) => push("success", a, b),
    error: (a, b) => push("error", a, b),
    info: (a, b) => push("info", a, b),
    record: (a, b) => push("record", a, b),
  };

  const icons = {
    success: <CheckCircle2 className="h-5 w-5 text-accent" />,
    error: <XCircle className="h-5 w-5 text-danger" />,
    info: <Info className="h-5 w-5 text-sky-300" />,
    record: <Trophy className="h-5 w-5 text-amber-300" />,
  };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4 pt-[calc(var(--safe-top)+0.75rem)] md:items-end md:pr-6" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border bg-surface-2/95 p-3.5 shadow-2xl backdrop-blur animate-slide-up",
              t.tone === "error" ? "border-red-500/30" : t.tone === "record" ? "border-amber-400/40" : "border-line",
            )}
            role="status"
          >
            {icons[t.tone]}
            <div className="min-w-0">
              <p className="text-sm font-semibold">{t.title}</p>
              {t.text && <p className="mt-0.5 text-xs text-muted">{t.text}</p>}
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast muss innerhalb von ToastProvider verwendet werden");
  return ctx;
}
