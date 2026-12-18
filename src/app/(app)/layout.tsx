import { Suspense } from "react";
import { AuthProvider } from "@/components/providers/auth-provider";
import { SyncProvider } from "@/components/providers/sync-provider";
import { AppShell } from "@/components/layout/app-shell";
import { PageLoader } from "@/components/ui/feedback";

/** Geschützter Bereich: nur für angemeldete Nutzer (siehe proxy.ts). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <SyncProvider>
        {/* Pfad und Parameter sind erst zur Laufzeit bekannt → Suspense-Grenze */}
        <Suspense
          fallback={
            <div className="mx-auto max-w-5xl px-4 pt-8 md:pl-72">
              <PageLoader />
            </div>
          }
        >
          <AppShell>{children}</AppShell>
        </Suspense>
      </SyncProvider>
    </AuthProvider>
  );
}
