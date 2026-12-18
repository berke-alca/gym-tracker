"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { ClipboardList, Dumbbell, History, Home, LayoutGrid, Play } from "lucide-react";
import { cn, fmtClock } from "@/lib/utils";
import { NAV_ACCOUNT, NAV_MAIN, NAV_PROGRESS, isActive, type NavItem } from "./nav-items";
import { SyncIndicator } from "./sync-indicator";
import { activeWorkoutSnapshot, subscribeActiveWorkout } from "@/lib/workout/storage";
import { elapsedSeconds, type ActiveWorkout } from "@/lib/workout/active";
import { useNow } from "@/lib/hooks/use-now";
import { Logo } from "./logo";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { PageLoader } from "@/components/ui/feedback";

function SidebarLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={cn(
        "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
        active ? "bg-surface-2 text-fg" : "text-muted hover:bg-surface-2/60 hover:text-fg",
      )}
    >
      <Icon className={cn("h-[18px] w-[18px]", active ? "text-accent" : "text-subtle group-hover:text-muted")} />
      {item.label}
    </Link>
  );
}

function Sidebar({ pathname }: { pathname: string }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line/70 bg-[#0e0e11] px-4 py-6 md:flex">
      <Link href="/" className="mb-8 flex items-center gap-2.5 px-2">
        <Logo />
      </Link>
      <Link
        href="/training"
        className="mb-6 flex items-center justify-center gap-2 rounded-2xl bg-accent py-3 text-sm font-bold text-accent-fg shadow-glow transition active:scale-[0.98]"
      >
        <Play className="h-4 w-4 fill-current" /> Training starten
      </Link>
      <nav className="flex-1 space-y-6 overflow-y-auto">
        <div className="space-y-1">
          {NAV_MAIN.map((i) => (
            <SidebarLink key={i.href} item={i} pathname={pathname} />
          ))}
        </div>
        <div>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-subtle">Fortschritt</p>
          <div className="space-y-1">
            {NAV_PROGRESS.map((i) => (
              <SidebarLink key={i.href} item={i} pathname={pathname} />
            ))}
          </div>
        </div>
      </nav>
      <div className="space-y-2 border-t border-line/70 pt-4">
        <SyncIndicator />
        {NAV_ACCOUNT.map((i) => (
          <SidebarLink key={i.href} item={i} pathname={pathname} />
        ))}
      </div>
    </aside>
  );
}

const BOTTOM: { href: string; label: string; icon: typeof Home; match?: string[] }[] = [
  { href: "/", label: "Start", icon: Home },
  { href: "/plaene", label: "Pläne", icon: ClipboardList, match: ["/plaene", "/uebungen"] },
  { href: "/training", label: "Training", icon: Dumbbell },
  { href: "/verlauf", label: "Verlauf", icon: History, match: ["/verlauf", "/kalender"] },
  { href: "/mehr", label: "Mehr", icon: LayoutGrid, match: ["/mehr", ...NAV_PROGRESS.map((n) => n.href), "/profil"] },
];

function BottomNav({ pathname }: { pathname: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-[#0e0e11]/90 backdrop-blur-xl md:hidden pb-safe">
      <div className="mx-auto grid max-w-md grid-cols-5 px-2 pt-1.5">
        {BOTTOM.map((item) => {
          const active = (item.match ?? [item.href]).some((h) => isActive(pathname, h));
          const Icon = item.icon;
          if (item.href === "/training") {
            return (
              <Link key={item.href} href={item.href} className="flex flex-col items-center" aria-label="Training">
                <span
                  className={cn(
                    "-mt-5 grid h-14 w-14 place-items-center rounded-2xl bg-accent text-accent-fg shadow-glow transition active:scale-95",
                    active && "ring-4 ring-accent/20",
                  )}
                >
                  <Icon className="h-6 w-6" />
                </span>
                <span className={cn("mt-1 text-[10px] font-medium", active ? "text-fg" : "text-subtle")}>{item.label}</span>
              </Link>
            );
          }
          return (
            <Link key={item.href} href={item.href} className="flex flex-col items-center gap-1 py-1.5">
              <Icon className={cn("h-[22px] w-[22px] transition-colors", active ? "text-accent" : "text-subtle")} />
              <span className={cn("text-[10px] font-medium", active ? "text-fg" : "text-subtle")}>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Schwebender Hinweis, wenn ein Training läuft und man woanders ist. */
function ActiveWorkoutBanner({ pathname }: { pathname: string }) {
  const raw = useSyncExternalStore(subscribeActiveWorkout, activeWorkoutSnapshot, () => null);
  const now = useNow(1000, !!raw);
  if (!raw || pathname.startsWith("/training/live")) return null;
  let w: ActiveWorkout | null = null;
  try {
    w = JSON.parse(raw) as ActiveWorkout;
  } catch {
    return null;
  }
  return (
    <Link
      href="/training/live"
      className="fixed inset-x-3 bottom-[calc(var(--safe-bottom)+5.25rem)] z-30 flex items-center justify-between rounded-2xl border border-accent/30 bg-surface-2/95 px-4 py-3 shadow-glow backdrop-blur animate-slide-up md:bottom-6 md:left-auto md:right-6 md:w-80"
    >
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">{w.pausedAt ? "Training pausiert" : "Training läuft"}</p>
        <p className="truncate text-sm font-semibold">{w.name}</p>
      </div>
      <span className="font-mono text-lg font-bold tabular-nums">{fmtClock(elapsedSeconds(w, now))}</span>
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const immersive = pathname.startsWith("/training/live");
  const hydrated = useHydrated();
  return (
    <div className={cn("min-h-dvh", !immersive && "md:pl-64")}>
      {!immersive && <Sidebar pathname={pathname} />}
      <main
        className={cn(
          "mx-auto w-full max-w-5xl px-4 pt-[calc(var(--safe-top)+1.25rem)] md:px-8 md:pt-8",
          immersive ? "max-w-3xl pb-[calc(var(--safe-bottom)+2rem)]" : "pb-[calc(var(--safe-bottom)+7rem)] md:pb-12",
        )}
      >
        {hydrated ? children : <PageLoader />}
      </main>
      {hydrated && !immersive && <ActiveWorkoutBanner pathname={pathname} />}
      {!immersive && <BottomNav pathname={pathname} />}
    </div>
  );
}
