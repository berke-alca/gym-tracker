"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ChevronRight, CloudUpload, History, Plus } from "lucide-react";
import * as api from "@/lib/api";
import { idbOutboxStorage } from "@/lib/offline/store";
import type { OutboxItem } from "@/lib/offline/outbox";
import { useOnSynced, useSync } from "@/components/providers/sync-provider";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, PageLoader, Spinner } from "@/components/ui/feedback";
import { planColor } from "@/lib/constants";
import { cn, errorMessage, fmtDuration, fmtMonth, fmtTime, fmtVolume, fmtWeekday } from "@/lib/utils";

type Row = Awaited<ReturnType<typeof api.listSessions>>[number];
const PAGE = 30;

export default function HistoryPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [pending, setPending] = useState<OutboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { pending: pendingCount } = useSync();

  async function load(reset = false) {
    setLoading(true);
    setError(null);
    try {
      const before = reset || rows.length === 0 ? undefined : rows[rows.length - 1].started_at;
      const page = await api.listSessions({ to: before, limit: PAGE });
      setRows((r) => (reset ? page : [...r, ...page]));
      setMore(page.length === PAGE);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initiales Laden aus Supabase
    void load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    idbOutboxStorage.load().then(setPending);
  }, [pendingCount]);
  useOnSynced(() => void load(true));

  const groups = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows) {
      const key = r.started_at.slice(0, 7);
      m.set(key, [...(m.get(key) ?? []), r]);
    }
    return [...m.entries()];
  }, [rows]);

  return (
    <div>
      <PageHeader
        title="Trainingshistorie"
        action={
          <Link href="/training/nachtragen">
            <Button size="sm" variant="secondary">
              <Plus className="h-4 w-4" /> Nachtragen
            </Button>
          </Link>
        }
      />

      {pending.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <CloudUpload className="h-4 w-4" /> Noch nicht synchronisiert
          </h2>
          <div className="space-y-2">
            {pending.map((p) => (
              <div key={p.id} className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4">
                <p className="font-semibold">{p.payload.name}</p>
                <p className="text-xs text-muted">
                  {fmtWeekday(p.payload.started_at)}, {new Date(p.payload.started_at).toLocaleDateString("de-DE")} · {p.payload.exercises.length} Übungen
                  {p.lastError ? ` · Fehler: ${p.lastError}` : ""}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {error && <ErrorState message={error} onRetry={() => load(true)} />}
      {loading && rows.length === 0 && <PageLoader rows={5} />}
      {!loading && !error && rows.length === 0 && pending.length === 0 && (
        <EmptyState icon={<History className="h-5 w-5" />} title="Noch keine Trainings" text="Nach deinem ersten Training findest du hier alle Einheiten." action={<Link href="/training" className="text-sm font-semibold text-accent">Training starten</Link>} />
      )}

      <div className="space-y-6">
        {groups.map(([month, list]) => (
          <section key={month}>
            <h2 className="mb-2 flex items-baseline justify-between text-xs font-semibold uppercase tracking-wider text-subtle">
              <span>{fmtMonth(`${month}-01`)}</span>
              <span className="normal-case tracking-normal">
                {list.length} Training{list.length === 1 ? "" : "s"} · {fmtVolume(list.reduce((s, r) => s + Number(r.total_volume), 0))}
              </span>
            </h2>
            <div className="space-y-2">
              {list.map((r) => {
                const d = new Date(r.started_at);
                return (
                  <Link key={r.id} href={`/verlauf/${r.id}`} className="flex items-center gap-4 rounded-[var(--radius-card)] border border-line/70 bg-surface p-4 transition hover:border-line animate-fade-in">
                    <div className="w-11 shrink-0 text-center">
                      <p className="text-[11px] font-semibold uppercase text-muted">{fmtWeekday(d)}</p>
                      <p className="text-xl font-bold leading-none">{d.getDate()}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 truncate font-semibold">
                        <span className={cn("h-2 w-2 shrink-0 rounded-full", planColor(r.plan?.color).dot)} />
                        {r.name}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {fmtTime(d)} · {fmtDuration(r.duration_seconds)} · {r.workout_exercises.length} Übungen · {fmtVolume(Number(r.total_volume))}
                      </p>
                    </div>
                    <ChevronRight className="h-5 w-5 text-subtle" />
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {more && rows.length > 0 && (
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" onClick={() => load()} disabled={loading}>
            {loading ? <Spinner className="h-4 w-4" /> : "Ältere laden"}
          </Button>
        </div>
      )}
    </div>
  );
}
