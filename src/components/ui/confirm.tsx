"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Sheet } from "./sheet";
import { Button } from "./button";

interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

const ConfirmContext = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false);

/** Eigener Bestätigungsdialog statt window.confirm – passend zum Design. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);

  const confirm = useCallback((o: ConfirmOptions) => {
    setOpts(o);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (v: boolean) => {
    resolver.current?.(v);
    resolver.current = null;
    setOpts(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Sheet
        open={!!opts}
        onClose={() => close(false)}
        title={opts?.title}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => close(false)}>
              {opts?.cancelLabel ?? "Abbrechen"}
            </Button>
            <Button variant={opts?.danger ? "danger" : "primary"} className="flex-1" onClick={() => close(true)}>
              {opts?.confirmLabel ?? "Bestätigen"}
            </Button>
          </div>
        }
      >
        {opts?.message && <div className="text-sm text-muted">{opts.message}</div>}
      </Sheet>
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);
