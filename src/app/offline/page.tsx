import Link from "next/link";
import { WifiOff } from "lucide-react";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-2xl bg-surface-2 text-accent">
        <WifiOff className="h-8 w-8" />
      </div>
      <h1 className="text-2xl font-bold">Du bist offline</h1>
      <p className="max-w-sm text-sm text-muted">
        Diese Seite wurde noch nicht offline gespeichert. Dein laufendes Training und alle beendeten Trainings sind sicher auf dem Gerät und werden synchronisiert, sobald du wieder online bist.
      </p>
      <div className="flex gap-2">
        <Link href="/training/live" className="rounded-2xl bg-accent px-5 py-3 text-sm font-bold text-accent-fg">
          Zum Training
        </Link>
        <Link href="/" className="rounded-2xl bg-surface-3 px-5 py-3 text-sm font-semibold">
          Dashboard
        </Link>
      </div>
    </div>
  );
}
