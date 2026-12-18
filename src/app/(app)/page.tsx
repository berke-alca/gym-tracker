"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowDownRight, ArrowUpRight, CalendarClock, ChevronRight, Dumbbell, Flame, Play, Scale, Target, Trophy } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { useOnSynced } from "@/components/providers/sync-provider";
import { Card, CardHeader } from "@/components/ui/card";
import { ErrorState, ProgressBar, Skeleton, EmptyState } from "@/components/ui/feedback";
import { Stat } from "@/components/ui/stat";
import { BarSeries } from "@/components/charts";
import { OfflineBanner } from "@/components/layout/sync-indicator";
import { evaluateGoal } from "@/lib/goals";
import { weekKey } from "@/lib/workout/calc";
import { planColor, RECORD_TYPES, type RecordType } from "@/lib/constants";
import { addDays, cn, fmtDate, fmtDateShort, fmtDuration, fmtNum, fmtRelativeDay, fmtVolume, startOfWeek, toISODate, todayISO } from "@/lib/utils";

async function loadDashboard() {
  const since = toISODate(addDays(startOfWeek(new Date()), -7 * 7));
  const [profile, weights, sessions, last, next, goals, records, plans, recent] = await Promise.all([
    api.getProfile(),
    api.listWeights(),
    api.listSessionsLight(new Date(since).toISOString()),
    api.listSessions({ limit: 1 }),
    api.nextPlannedEvent(todayISO()),
    api.listGoals(),
    api.listCurrentRecords(),
    api.listPlans(),
    api.listRecentRecords(3),
  ]);
  return { profile, weights, sessions, last: last[0] ?? null, next, goals, records, plans, recent };
}

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return "Guten Morgen";
  if (h < 18) return "Hallo";
  return "Guten Abend";
}

export default function DashboardPage() {
  const { data, error, loading, reload } = useAsync(loadDashboard, []);
  useOnSynced(reload);

  const derived = useMemo(() => {
    if (!data) return null;
    const w = data.weights;
    const latest = w[w.length - 1] ?? null;
    // Vergleich mit dem Eintrag von vor ca. 30 Tagen (sonst dem ersten)
    const ref = latest ? [...w].reverse().find((e) => new Date(e.date).getTime() <= new Date(latest.date).getTime() - 28 * 86400000) ?? w[0] : null;
    const change = latest && ref && ref.id !== latest.id ? Number(latest.weight) - Number(ref.weight) : null;

    const weekStart = startOfWeek(new Date()).getTime();
    const thisWeek = data.sessions.filter((s) => new Date(s.started_at).getTime() >= weekStart);

    // Volumen der letzten 8 Wochen
    const buckets = new Map<string, number>();
    for (let i = 7; i >= 0; i--) buckets.set(weekKey(addDays(startOfWeek(new Date()), -7 * i)), 0);
    for (const s of data.sessions) {
      const k = weekKey(new Date(s.started_at));
      if (buckets.has(k)) buckets.set(k, (buckets.get(k) ?? 0) + Number(s.total_volume));
    }
    const volume = [...buckets.entries()].map(([k, v]) => ({ label: fmtDateShort(k), value: Math.round(v) }));

    const ctx = { weights: w, records: data.records, sessionDates: data.sessions.map((s) => s.started_at) };
    const goals = data.goals
      .map((g) => ({ g, s: evaluateGoal(g, ctx) }))
      .sort((a, b) => Number(a.s.reached) - Number(b.s.reached))
      .slice(0, 3);

    return { latest, change, thisWeek, volume, goals, refDate: ref?.date ?? null };
  }, [data]);

  const name = data?.profile.display_name?.split(" ")[0];

  return (
    <div className="space-y-5">
      <OfflineBanner />
      <header className="flex items-end justify-between animate-fade-in">
        <div>
          <p className="text-sm text-muted">{greeting()}{name ? "," : ""}</p>
          <h1 className="text-3xl font-bold tracking-tight">{name ?? "Dashboard"}</h1>
        </div>
        <Link href="/profil" className="grid h-11 w-11 place-items-center rounded-2xl bg-surface-2 text-lg font-bold text-accent md:hidden" aria-label="Profil">
          {(name ?? "?").charAt(0).toUpperCase()}
        </Link>
      </header>

      {error && <ErrorState message={error} onRetry={reload} />}

      {/* Schnellstart */}
      <Card className="relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-accent/15 blur-2xl" />
        <div className="relative flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">Schnellstart</p>
            <h2 className="mt-1 text-xl font-bold tracking-tight">
              {data?.next?.plan && data.next.date === todayISO() ? `Heute: ${data.next.plan.name}` : "Bereit fürs Training?"}
            </h2>
            <p className="mt-0.5 text-sm text-muted">Starte einen Plan oder ein freies Training.</p>
          </div>
          <Link
            href={data?.next?.plan && data.next.date === todayISO() ? `/training?plan=${data.next.plan.id}` : "/training"}
            className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-accent text-accent-fg shadow-glow transition active:scale-95"
            aria-label="Training starten"
          >
            <Play className="h-6 w-6 fill-current" />
          </Link>
        </div>
        {data && data.plans.length > 0 && (
          <div className="relative -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1">
            {data.plans.slice(0, 8).map((p) => {
              const c = planColor(p.color);
              return (
                <Link key={p.id} href={`/training?plan=${p.id}`} className={cn("flex shrink-0 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm font-medium hover:border-line/0 hover:ring-1", c.ring)}>
                  <span className={cn("h-2 w-2 rounded-full", c.dot)} />
                  {p.name}
                </Link>
              );
            })}
          </div>
        )}
      </Card>

      {/* Kennzahlen */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {loading && !data ? (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[104px]" />)
        ) : derived && data ? (
          <>
            <Link href="/koerper">
              <Stat
                label="Gewicht"
                icon={<Scale className="h-4 w-4" />}
                value={derived.latest ? fmtNum(Number(derived.latest.weight), 1) : "–"}
                unit={derived.latest ? "kg" : undefined}
                trend={derived.change === null ? "neutral" : derived.change > 0 ? "up" : "down"}
                hint={
                  derived.change !== null ? (
                    <span className="inline-flex items-center gap-0.5">
                      {derived.change > 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                      {derived.change > 0 ? "+" : ""}
                      {fmtNum(derived.change, 1)} kg seit {fmtDateShort(derived.refDate!)}
                    </span>
                  ) : derived.latest ? (
                    fmtRelativeDay(derived.latest.date)
                  ) : (
                    "Noch kein Eintrag"
                  )
                }
              />
            </Link>
            <Stat
              label="Diese Woche"
              icon={<Flame className="h-4 w-4" />}
              value={derived.thisWeek.length}
              unit={`/ ${data.profile.weekly_workout_goal}`}
              hint={derived.thisWeek.length >= data.profile.weekly_workout_goal ? "Wochenziel erreicht 🎉" : `${data.profile.weekly_workout_goal - derived.thisWeek.length} bis zum Wochenziel`}
              trend={derived.thisWeek.length >= data.profile.weekly_workout_goal ? "up" : "neutral"}
            />
            <Stat label="Volumen (Woche)" icon={<Dumbbell className="h-4 w-4" />} value={fmtVolume(derived.thisWeek.reduce((s, x) => s + Number(x.total_volume), 0))} hint="Gewicht × Wiederholungen" />
            <Stat label="Trainingszeit (Woche)" icon={<CalendarClock className="h-4 w-4" />} value={fmtDuration(derived.thisWeek.reduce((s, x) => s + x.duration_seconds, 0))} hint={`${derived.thisWeek.length} Einheit(en)`} />
          </>
        ) : null}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Letztes & nächstes Training */}
        <Card>
          <CardHeader title="Trainings" icon={<Dumbbell className="h-4 w-4" />} action={<Link href="/kalender" className="text-xs text-muted hover:text-fg">Kalender</Link>} />
          <div className="space-y-2 p-5 pt-4">
            {loading && !data ? (
              <Skeleton className="h-32" />
            ) : (
              <>
                <p className="text-xs font-medium uppercase tracking-wide text-subtle">Letztes Training</p>
                {data?.last ? (
                  <Link href={`/verlauf/${data.last.id}`} className="flex items-center justify-between rounded-2xl bg-surface-2 p-3.5 transition hover:bg-surface-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{data.last.name}</p>
                      <p className="text-xs text-muted">
                        {fmtRelativeDay(data.last.started_at)} · {fmtDuration(data.last.duration_seconds)} · {fmtVolume(Number(data.last.total_volume))}
                      </p>
                    </div>
                    <ChevronRight className="h-5 w-5 text-subtle" />
                  </Link>
                ) : (
                  <p className="rounded-2xl bg-surface-2 p-3.5 text-sm text-muted">Noch kein Training absolviert.</p>
                )}
                <p className="pt-2 text-xs font-medium uppercase tracking-wide text-subtle">Nächstes geplantes Training</p>
                {data?.next ? (
                  <Link href={`/kalender?datum=${data.next.date}`} className="flex items-center justify-between rounded-2xl bg-surface-2 p-3.5 transition hover:bg-surface-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", planColor(data.next.plan?.color).dot)} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{data.next.plan?.name ?? data.next.title ?? "Training"}</p>
                        <p className="text-xs text-muted">
                          {fmtDate(data.next.date)} · {fmtRelativeDay(data.next.date)}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-5 w-5 text-subtle" />
                  </Link>
                ) : (
                  <Link href="/kalender" className="block rounded-2xl border border-dashed border-line p-3.5 text-sm text-muted hover:text-fg">
                    Nichts geplant – im Kalender Trainingstage festlegen →
                  </Link>
                )}
              </>
            )}
          </div>
        </Card>

        {/* Ziele */}
        <Card>
          <CardHeader title="Deine Ziele" icon={<Target className="h-4 w-4" />} action={<Link href="/ziele" className="text-xs text-muted hover:text-fg">Alle</Link>} />
          <div className="space-y-4 p-5 pt-4">
            {loading && !data ? (
              <Skeleton className="h-32" />
            ) : derived && derived.goals.length ? (
              derived.goals.map(({ g, s }) => (
                <div key={g.id}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{g.title}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted">
                      {s.current !== null ? fmtNum(s.current, 1) : "–"} / {fmtNum(Number(g.target_value), 1)} {s.unit}
                    </span>
                  </div>
                  <ProgressBar value={s.progress} barClassName={s.reached ? "bg-emerald-400" : undefined} />
                </div>
              ))
            ) : (
              <EmptyState icon={<Target className="h-5 w-5" />} title="Noch keine Ziele" text="Setze dir messbare Ziele und verfolge deinen Fortschritt." action={<Link href="/ziele" className="text-sm font-semibold text-accent">Ziel erstellen</Link>} className="py-6" />
            )}
          </div>
        </Card>
      </div>

      {/* Fortschritt */}
      <Card>
        <CardHeader title="Trainingsvolumen" subtitle="Letzte 8 Wochen" icon={<Flame className="h-4 w-4" />} action={<Link href="/statistiken" className="text-xs text-muted hover:text-fg">Statistiken</Link>} />
        <div className="p-5 pt-3">{derived ? <BarSeries data={derived.volume} unit="kg" valueLabel="Volumen" height={180} /> : <Skeleton className="h-44" />}</div>
      </Card>

      {data && data.recent.length > 0 && (
        <Card>
          <CardHeader title="Neueste Rekorde" icon={<Trophy className="h-4 w-4" />} action={<Link href="/ziele?tab=rekorde" className="text-xs text-muted hover:text-fg">Alle</Link>} />
          <ul className="divide-y divide-line/60 px-5 pb-3 pt-2">
            {data.recent.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.exercise?.name}</p>
                  <p className="text-xs text-muted">
                    {RECORD_TYPES[r.record_type as RecordType]} · {fmtRelativeDay(r.achieved_at)}
                  </p>
                </div>
                <span className="font-semibold tabular-nums text-accent">
                  {r.record_type === "max_wiederholungen" ? `${fmtNum(Number(r.value), 0)} Wdh.` : `${fmtNum(Number(r.value), 1)} kg`}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
