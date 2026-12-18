"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { NAV_ACCOUNT, NAV_MAIN, NAV_PROGRESS } from "@/components/layout/nav-items";
import { PageHeader } from "@/components/ui/page-header";
import { SyncIndicator } from "@/components/layout/sync-indicator";

export default function MorePage() {
  const sections = [
    { title: "Training", items: NAV_MAIN.filter((i) => ["/plaene", "/uebungen", "/verlauf"].includes(i.href)) },
    { title: "Fortschritt", items: NAV_PROGRESS },
    { title: "Konto", items: NAV_ACCOUNT },
  ];
  return (
    <div>
      <PageHeader title="Mehr" />
      <div className="space-y-6">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">{s.title}</h2>
            <div className="overflow-hidden rounded-[var(--radius-card)] border border-line/70 bg-surface">
              {s.items.map((i, idx) => (
                <Link key={i.href} href={i.href} className={`flex items-center gap-4 px-4 py-3.5 transition hover:bg-surface-2 ${idx > 0 ? "border-t border-line/60" : ""}`}>
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface-3 text-accent">
                    <i.icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="flex-1 font-medium">{i.label}</span>
                  <ChevronRight className="h-5 w-5 text-subtle" />
                </Link>
              ))}
            </div>
          </section>
        ))}
        <SyncIndicator />
      </div>
    </div>
  );
}
