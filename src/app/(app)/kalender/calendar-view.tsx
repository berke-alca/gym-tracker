"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Moon, Pencil, Play, Plus, RotateCcw } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { useOnSynced } from "@/components/providers/sync-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { planColor } from "@/lib/constants";
import { plannedFor, weekdayIndex, WEEKDAY_NAMES, type PlannedItem } from "@/lib/schedule";
import { addDays, cn, errorMessage, fmtDateLong, fmtDuration, fmtMonth, isSameDay, startOfMonth, startOfWeek, toISODate, todayISO } from "@/lib/utils";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
type Ev = Awaited<ReturnType<typeof api.listCalendarEvents>>[number];
type Sess = Awaited<ReturnType<typeof api.listSessions>>[number];
type Plan = api.PlanWithExercises;

async function loadRange(from: Date, to: Date) {
  const [events, sessions, plans, schedule] = await Promise.all([
    api.listCalendarEvents(toISODate(from), toISODate(to)),
    api.listSessions({ from: from.toISOString(), to: addDays(to, 1).toISOString() }),
    api.listPlans(),
    api.getWeeklySchedule(),
  ]);
  return { events, sessions, plans, schedule };
}

/** Auswahl für einen Tag: ein Training, Ruhetag oder (optional) frei. */
type Choice = { type: "training"; planId: string } | { type: "ruhetag" } | { type: "frei" };

export function CalendarView() {
  const params = useSearchParams();
  const toast = useToast();
  const [anchor, setAnchor] = useState(() => {
    const d = params.get("datum");
    return d ? new Date(d) : new Date();
  });
  const [selected, setSelected] = useState<string>(params.get("datum") ?? todayISO());
  const [editWeekday, setEditWeekday] = useState<number | null>(null);
  const [editDay, setEditDay] = useState(false);

  const range = useMemo(() => {
    const s = startOfWeek(startOfMonth(anchor));
    return { from: s, to: addDays(s, 41) };
  }, [anchor]);

  const { data, error, reload } = useAsync(() => loadRange(range.from, range.to), [range.from.getTime(), range.to.getTime()]);
  useOnSynced(reload);
  const today = todayISO();

  const byDay = useMemo(() => {
    const m = new Map<string, { events: Ev[]; sessions: Sess[] }>();
    const get = (k: string) => m.get(k) ?? (m.set(k, { events: [], sessions: [] }), m.get(k)!);
    for (const e of data?.events ?? []) get(e.date).events.push(e);
    for (const s of data?.sessions ?? []) get(toISODate(new Date(s.started_at))).sessions.push(s);
    return m;
  }, [data]);

  const planById = useMemo(() => new Map((data?.plans ?? []).map((p) => [p.id, p])), [data]);
  const planned = (iso: string): PlannedItem[] => plannedFor(iso, byDay.get(iso)?.events ?? [], data?.schedule ?? [], today);

  const days = useMemo(() => Array.from({ length: 42 }, (_, i) => addDays(range.from, i)), [range.from]);

  async function setWeekday(weekday: number, choice: Choice) {
    try {
      await api.setScheduleDay(weekday, choice.type === "frei" ? null : choice.type === "ruhetag" ? { type: "ruhetag", planId: null } : { type: "training", planId: choice.planId });
      toast.success(`${WEEKDAY_NAMES[weekday]} gespeichert`);
      setEditWeekday(null);
      reload();
    } catch (e) {
      toast.error("Speichern fehlgeschlagen", errorMessage(e));
    }
  }

  /** Einzelnen Tag ändern: ersetzt bestehende Einträge dieses Tages. */
  async function setDay(iso: string, choice: Choice | "zuruecksetzen") {
    try {
      for (const e of byDay.get(iso)?.events ?? []) await api.deleteCalendarEvent(e.id);
      if (choice !== "zuruecksetzen" && choice.type !== "frei") {
        await api.saveCalendarEvent({ date: iso, type: choice.type, plan_id: choice.type === "training" ? choice.planId : null, title: choice.type === "ruhetag" ? "Ruhetag" : null });
      }
      toast.success("Tag gespeichert");
      setEditDay(false);
      reload();
    } catch (e) {
      toast.error("Speichern fehlgeschlagen", errorMessage(e));
    }
  }

  const sel = { iso: selected, info: byDay.get(selected), planned: planned(selected) };
  const selPlan = sel.planned.find((p) => p.type === "training");
  const selPlanObj = selPlan?.planId ? planById.get(selPlan.planId) : undefined;
  const selRest = sel.planned.some((p) => p.type === "ruhetag");
  const selHasOverride = (sel.info?.events.length ?? 0) > 0;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Kalender</h1>
        <p className="mt-1 text-[15px] text-muted">Leg feste Trainingstage fest und starte am Tag mit einem Tipp.</p>
      </header>

      {error && <ErrorState message={error} onRetry={reload} />}

      {/* Monatsansicht */}
      <Card className="p-3 md:p-4">
        <div className="mb-2 flex items-center justify-between">
          <Button variant="ghost" size="icon" onClick={() => setAnchor((a) => new Date(a.getFullYear(), a.getMonth() - 1, 1))} aria-label="Vorheriger Monat">
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <button type="button" onClick={() => { setAnchor(new Date()); setSelected(today); }} className="text-lg font-semibold capitalize">
            {fmtMonth(anchor)}
          </button>
          <Button variant="ghost" size="icon" onClick={() => setAnchor((a) => new Date(a.getFullYear(), a.getMonth() + 1, 1))} aria-label="Nächster Monat">
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
        <div className="grid grid-cols-7 pb-1 text-center text-xs font-semibold text-subtle">
          {WEEKDAYS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        {!data ? (
          <Skeleton className="h-72" />
        ) : (
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const key = toISODate(d);
              const info = byDay.get(key);
              const inMonth = d.getMonth() === anchor.getMonth();
              const done = (info?.sessions.length ?? 0) > 0;
              const p = planned(key);
              const plan = p.find((x) => x.type === "training");
              const rest = p.some((x) => x.type === "ruhetag");
              const isSel = key === selected;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelected(key)}
                  className={cn(
                    "flex aspect-square flex-col items-center justify-center gap-0.5 rounded-xl text-[15px] font-semibold transition",
                    inMonth ? "text-fg" : "text-subtle/40",
                    done ? "bg-accent text-accent-fg" : isSel ? "bg-surface-3" : "hover:bg-surface-2",
                    isSel && "ring-2 ring-fg/70",
                    !isSel && isSameDay(d, new Date()) && "ring-2 ring-accent",
                  )}
                  aria-label={fmtDateLong(d)}
                  aria-pressed={isSel}
                >
                  {d.getDate()}
                  <span className="flex h-2 items-center">
                    {done ? (
                      <Check className="h-3 w-3" strokeWidth={3} />
                    ) : plan ? (
                      <span className={cn("h-2 w-2 rounded-full", planColor(planById.get(plan.planId ?? "")?.color).dot)} />
                    ) : rest ? (
                      <Moon className="h-2.5 w-2.5 text-sky-300" />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-4 px-1 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-accent" /> Trainiert
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-400" /> Geplant
          </span>
          <span className="flex items-center gap-1.5">
            <Moon className="h-3 w-3 text-sky-300" /> Ruhetag
          </span>
        </div>
      </Card>

      {/* Ausgewählter Tag – direkt sichtbar, kein verstecktes Menü */}
      {data && (
        <Card className="p-5">
          <p className="text-sm font-semibold text-muted">{selected === today ? "Heute" : fmtDateLong(selected)}</p>

          {sel.info?.sessions.map((s) => (
            <Link key={s.id} href={`/verlauf/${s.id}`} className="mt-3 flex items-center gap-3 rounded-2xl bg-accent/15 px-4 py-3">
              <Check className="h-5 w-5 text-accent" />
              <span className="min-w-0 flex-1 truncate text-lg font-semibold">{s.name}</span>
              <span className="text-sm text-muted">{fmtDuration(s.duration_seconds)}</span>
            </Link>
          ))}

          {selPlan && !(sel.info?.sessions.length) && (
            <div className="mt-2">
              <p className="flex items-center gap-2 text-2xl font-bold">
                <span className={cn("h-3 w-3 rounded-full", planColor(selPlanObj?.color).dot)} />
                {selPlanObj?.name ?? "Training"}
              </p>
              {selected <= today && selPlanObj && (
                <Link href={`/training?plan=${selPlanObj.id}`} className="mt-4 block">
                  <Button size="lg" className="w-full">
                    <Play className="h-5 w-5 fill-current" /> Jetzt starten
                  </Button>
                </Link>
              )}
            </div>
          )}
          {selRest && !(sel.info?.sessions.length) && (
            <p className="mt-2 flex items-center gap-2 text-2xl font-bold">
              <Moon className="h-6 w-6 text-sky-300" /> Ruhetag
            </p>
          )}
          {!selPlan && !selRest && !(sel.info?.sessions.length) && <p className="mt-2 text-lg text-muted">Nichts geplant</p>}

          <div className="mt-4 grid grid-cols-2 gap-2">
            {selected >= today && (
              <Button variant="secondary" size="lg" onClick={() => setEditDay(true)}>
                <Pencil className="h-4 w-4" /> {selPlan || selRest ? "Ändern" : "Planen"}
              </Button>
            )}
            {selected <= today && (
              <Link href={`/training/nachtragen?datum=${selected}`}>
                <Button variant="secondary" size="lg" className="w-full">
                  <Plus className="h-4 w-4" /> Nachtragen
                </Button>
              </Link>
            )}
          </div>
          {selHasOverride && selected >= today && (
            <button type="button" onClick={() => setDay(selected, "zuruecksetzen")} className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
              <RotateCcw className="h-3.5 w-3.5" /> Auf Wochenplan zurücksetzen
            </button>
          )}
        </Card>
      )}

      {/* Feste Trainingstage */}
      {data && (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">Meine Trainingswoche</h2>
            <p className="text-sm text-muted">Gilt jede Woche. Einzelne Tage änderst du oben im Kalender.</p>
          </div>
          {data.plans.length === 0 ? (
            <Card className="p-5 text-[15px] text-muted">
              Leg zuerst ein Training an, dann kannst du es hier Wochentagen zuweisen.
              <Link href="/plaene/neu?von=training" className="mt-3 block">
                <Button className="w-full">
                  <Plus className="h-4 w-4" /> Training anlegen
                </Button>
              </Link>
            </Card>
          ) : (
            <div className="overflow-hidden rounded-[var(--radius-card)] border border-line/70 bg-surface">
              {WEEKDAY_NAMES.map((name, i) => {
                const s = data.schedule.find((x) => x.weekday === i);
                const plan = s?.planId ? planById.get(s.planId) : undefined;
                return (
                  <button key={name} type="button" onClick={() => setEditWeekday(i)} className={cn("flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-2", i > 0 && "border-t border-line/60")}>
                    <span className="w-24 shrink-0 font-semibold">{name}</span>
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      {s?.type === "training" ? (
                        <>
                          <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", planColor(plan?.color).dot)} />
                          <span className="truncate text-[15px] font-medium">{plan?.name ?? "Training"}</span>
                        </>
                      ) : s?.type === "ruhetag" ? (
                        <span className="flex items-center gap-2 text-[15px] text-muted">
                          <Moon className="h-4 w-4 text-sky-300" /> Ruhetag
                        </span>
                      ) : (
                        <span className="text-[15px] text-subtle">frei</span>
                      )}
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-subtle" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {editWeekday !== null && data && (
        <ChoiceSheet title={`Jeden ${WEEKDAY_NAMES[editWeekday]}`} plans={data.plans} allowFree onClose={() => setEditWeekday(null)} onChoose={(c) => setWeekday(editWeekday, c)} />
      )}
      {editDay && data && (
        <ChoiceSheet title={fmtDateLong(selected)} plans={data.plans} allowFree={selHasOverride || !data.schedule.some((x) => x.weekday === weekdayIndex(selected))} onClose={() => setEditDay(false)} onChoose={(c) => setDay(selected, c)} />
      )}
    </div>
  );
}

function ChoiceSheet({ title, plans, allowFree, onClose, onChoose }: { title: string; plans: Plan[]; allowFree: boolean; onClose: () => void; onChoose: (c: Choice) => void }) {
  const [busy, setBusy] = useState(false);
  const pick = async (c: Choice) => {
    setBusy(true);
    await onChoose(c);
    setBusy(false);
  };
  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="space-y-2">
        {plans.map((p) => (
          <button key={p.id} type="button" disabled={busy} onClick={() => pick({ type: "training", planId: p.id })} className="flex w-full items-center gap-3 rounded-2xl bg-surface-2 px-4 py-4 text-left text-lg font-semibold hover:bg-surface-3 disabled:opacity-60">
            <span className={cn("h-3 w-3 rounded-full", planColor(p.color).dot)} />
            {p.name}
          </button>
        ))}
        <button type="button" disabled={busy} onClick={() => pick({ type: "ruhetag" })} className="flex w-full items-center gap-3 rounded-2xl bg-surface-2 px-4 py-4 text-left text-lg font-semibold hover:bg-surface-3 disabled:opacity-60">
          <Moon className="h-5 w-5 text-sky-300" /> Ruhetag
        </button>
        {allowFree && (
          <button type="button" disabled={busy} onClick={() => pick({ type: "frei" })} className="w-full rounded-2xl px-4 py-3 text-center text-[15px] font-semibold text-muted hover:text-fg disabled:opacity-60">
            Nichts planen
          </button>
        )}
      </div>
    </Sheet>
  );
}
