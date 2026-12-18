"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Check, ChevronRight, Play } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { useOnSynced } from "@/components/providers/sync-provider";
import { Card, CardHeader } from "@/components/ui/card";
import { ErrorState, ProgressBar, Skeleton } from "@/components/ui/feedback";
import { Stat } from "@/components/ui/stat";
import { OfflineBanner } from "@/components/layout/sync-indicator";
import { evaluateGoal } from "@/lib/goals";
import { planColor, RECORD_TYPES, type RecordType } from "@/lib/constants";
import { addDays, cn, fmtDate, fmtDateShort, fmtNum, fmtRelativeDay, startOfWeek, toISODate, todayISO } from "@/lib/utils";

async function loadDashboard() {
  const since = toISODate(addDays(startOfWeek(new Date()), -7 * 7));
  const weekStart = startOfWeek(new Date());
  const [profile, weights, sessions, last, next, goals, records, plans, recent, events] = await Promise.all([
    api.getProfile(),
    api.listWeights(),
    api.listSessionsLight(new Date(since).toISOString()),
    api.listSessions({ limit: 1 }),
    api.nextPlannedEvent(todayISO()),
    api.listGoals(),
    api.listCurrentRecords(),
    api.listPlans(),
    api.listRecentRecords(3),
    api.listCalendarEvents(toISODate(weekStart), toISODate(addDays(weekStart, 6))),
  ]);
  return { profile, weights, sessions, last: last[0] ?? null, next, goals, records, plans, recent, events };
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

    // Wochenübersicht Mo–So: absolvierte und geplante Trainings
    const week = Array.from({ length: 7 }, (_, i) => {
      const day = addDays(startOfWeek(new Date()), i);
      const iso = toISODate(day);
      const done = data.sessions.filter((s) => toISODate(new Date(s.started_at)) === iso);
      const planned = data.events.filter((e) => e.date === iso);
      return { day, iso, done, planned };
    });

    const ctx = { weights: w, records: data.records, sessionDates: data.sessions.map((s) => s.started_at) };
    const goals = data.goals
      .map((g) => ({ g, s: evaluateGoal(g, ctx) }))
      .sort((a, b) => Number(a.s.reached) - Number(b.s.reached))
      .slice(0, 3);

    return { latest, change, thisWeek, week, goals, refDate: ref?.date ?? null };
  }, [data]);

  const name = data?.profile.display_name?.split(" ")[0];
  const todayPlan = data?.next?.plan && data.next.date === todayISO() ? data.next.plan : null;

  return (
    <div className="space-y-6">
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

      {/* Hauptaktion: Training starten */}
      <section className="space-y-3">
        <Link
          href={todayPlan ? `/training?plan=${todayPlan.id}` : "/training"}
          className="flex items-center justify-between gap-4 rounded-[var(--radius-card)] bg-accent p-5 text-accent-fg shadow-glow transition active:scale-[0.98]"
        >
          <span className="min-w-0">
            <span className="block text-sm font-semibold opacity-70">{todayPlan ? "Heute geplant" : "Bereit?"}</span>
            <span className="block truncate text-2xl font-bold tracking-tight">{todayPlan ? todayPlan.name : "Training starten"}</span>
          </span>
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-accent-fg/10">
            <Play className="h-7 w-7 fill-current" />
          </span>
        </Link>
        {data && data.plans.length > 0 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
            {data.plans.slice(0, 8).map((p) => {
              const c = planColor(p.color);
              return (
                <Link key={p.id} href={`/training?plan=${p.id}`} className="flex h-11 shrink-0 items-center gap-2 rounded-2xl border border-line bg-surface px-4 text-[15px] font-medium hover:bg-surface-2">
                  <span className={cn("h-2.5 w-2.5 rounded-full", c.dot)} />
                  {p.name}
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Wochenkalender */}
      <Card>
        <CardHeader
          title="Deine Woche"
          action={<Link href="/kalender" className="text-sm font-semibold text-accent">Kalender</Link>}
        />
        <div className="grid grid-cols-7 gap-1.5 p-4 pt-3">
          {derived
            ? derived.week.map(({ day, iso, done, planned }) => {
                const isToday = iso === todayISO();
                const trained = done.length > 0;
                const plan = planned.find((e) => e.type === "training");
                const rest = planned.some((e) => e.type === "ruhetag");
                return (
                  <Link
                    key={iso}
                    href={`/kalender?datum=${iso}`}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-2xl py-2.5 transition active:scale-95",
                      trained ? "bg-accent text-accent-fg" : "bg-surface-2 hover:bg-surface-3",
                      isToday && !trained && "ring-2 ring-accent",
                    )}
                    aria-label={`${fmtDate(iso)}${trained ? ", trainiert" : plan ? ", Training geplant" : rest ? ", Ruhetag" : ""}`}
                  >
                    <span className={cn("text-[10px] font-semibold uppercase", trained ? "text-accent-fg/70" : "text-subtle")}>
                      {day.toLocaleDateString("de-DE", { weekday: "short" }).slice(0, 2)}
                    </span>
                    <span className="text-base font-bold tabular-nums">{day.getDate()}</span>
                    <span className="flex h-1.5 items-center">
                      {trained ? (
                        <Check className="h-3 w-3" />
                      ) : plan ? (
                        <span className={cn("h-1.5 w-1.5 rounded-full", planColor(plan.plan?.color).dot)} />
                      ) : rest ? (
                        <span className="h-1.5 w-1.5 rounded-full bg-subtle" />
                      ) : null}
                    </span>
                  </Link>
                );
              })
            : <Skeleton className="col-span-7 h-20" />}
        </div>
        {data?.next && data.next.date !== todayISO() && (
          <Link href={`/kalender?datum=${data.next.date}`} className="flex items-center justify-between border-t border-line/60 px-5 py-3.5 text-sm hover:bg-surface-2">
            <span className="text-muted">
              Nächstes Training: <span className="font-semibold text-fg">{data.next.plan?.name ?? data.next.title ?? "Training"}</span> · {fmtRelativeDay(data.next.date)}
            </span>
            <ChevronRight className="h-4 w-4 text-subtle" />
          </Link>
        )}
        {data && !data.next && (
          <Link href="/kalender" className="block border-t border-line/60 px-5 py-3.5 text-sm text-muted hover:bg-surface-2 hover:text-fg">
            Noch nichts geplant – Trainingstage im Kalender festlegen →
          </Link>
        )}
      </Card>

      {/* Zwei Kennzahlen statt vieler */}
      <div className="grid grid-cols-2 gap-3">
        {loading && !data ? (
          Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-[112px]" />)
        ) : derived && data ? (
          <>
            <Stat
              label="Diese Woche"
              value={derived.thisWeek.length}
              unit={`von ${data.profile.weekly_workout_goal}`}
              hint={derived.thisWeek.length >= data.profile.weekly_workout_goal ? "Wochenziel erreicht 🎉" : "Trainings"}
              trend={derived.thisWeek.length >= data.profile.weekly_workout_goal ? "up" : "neutral"}
            />
            <Link href="/koerper">
              <Stat
                label="Körpergewicht"
                value={derived.latest ? fmtNum(Number(derived.latest.weight), 1) : "–"}
                unit={derived.latest ? "kg" : undefined}
                trend={derived.change === null ? "neutral" : derived.change > 0 ? "up" : "down"}
                hint={
                  derived.change !== null
                    ? `${derived.change > 0 ? "+" : ""}${fmtNum(derived.change, 1)} kg seit ${fmtDateShort(derived.refDate!)}`
                    : derived.latest
                      ? fmtRelativeDay(derived.latest.date)
                      : "Tippen zum Eintragen"
                }
              />
            </Link>
          </>
        ) : null}
      </div>

      {/* Ziele nur zeigen, wenn es welche gibt */}
      {derived && derived.goals.length > 0 && (
        <Card>
          <CardHeader title="Deine Ziele" action={<Link href="/ziele" className="text-sm font-medium text-muted hover:text-fg">Alle</Link>} />
          <div className="space-y-4 p-5 pt-4">
            {derived.goals.map(({ g, s }) => (
              <div key={g.id}>
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium">{g.title}</span>
                  <span className="shrink-0 text-sm tabular-nums text-muted">
                    {s.current !== null ? fmtNum(s.current, 1) : "–"} / {fmtNum(Number(g.target_value), 1)} {s.unit}
                  </span>
                </div>
                <ProgressBar value={s.progress} barClassName={s.reached ? "bg-emerald-400" : undefined} />
              </div>
            ))}
          </div>
        </Card>
      )}

      {data && data.recent.length > 0 && (
        <Card>
          <CardHeader title="Neue Rekorde" action={<Link href="/ziele?tab=rekorde" className="text-sm font-medium text-muted hover:text-fg">Alle</Link>} />
          <ul className="divide-y divide-line/60 px-5 pb-3 pt-2">
            {data.recent.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.exercise?.name}</p>
                  <p className="text-sm text-muted">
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
