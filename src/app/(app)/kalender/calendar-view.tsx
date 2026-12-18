"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { CalendarRange, Check, ChevronLeft, ChevronRight, Moon, Play, Plus, Repeat, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { useOnSynced } from "@/components/providers/sync-provider";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { Input, Select } from "@/components/ui/input";
import { ErrorState } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { planColor } from "@/lib/constants";
import { addDays, cn, errorMessage, fmtDateLong, fmtDuration, fmtMonth, fmtVolume, isSameDay, isoWeek, startOfMonth, startOfWeek, toISODate, todayISO } from "@/lib/utils";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
type Ev = Awaited<ReturnType<typeof api.listCalendarEvents>>[number];
type Sess = Awaited<ReturnType<typeof api.listSessions>>[number];

async function loadRange(from: Date, to: Date) {
  const [events, sessions, plans] = await Promise.all([
    api.listCalendarEvents(toISODate(from), toISODate(to)),
    api.listSessions({ from: from.toISOString(), to: addDays(to, 1).toISOString() }),
    api.listPlans(),
  ]);
  return { events, sessions, plans };
}

export function CalendarView() {
  const params = useSearchParams();
  const toast = useToast();
  const [view, setView] = useState<"monat" | "woche">("monat");
  const [anchor, setAnchor] = useState(() => {
    const d = params.get("datum");
    return d ? new Date(d) : new Date();
  });
  const [selected, setSelected] = useState<string | null>(params.get("datum"));
  const [recurringOpen, setRecurringOpen] = useState(!!params.get("plan"));

  const range = useMemo(() => {
    if (view === "woche") {
      const s = startOfWeek(anchor);
      return { from: s, to: addDays(s, 6) };
    }
    const s = startOfWeek(startOfMonth(anchor));
    return { from: s, to: addDays(s, 41) };
  }, [view, anchor]);

  const { data, error, reload } = useAsync(() => loadRange(range.from, range.to), [range.from.getTime(), range.to.getTime()]);
  useOnSynced(reload);

  const byDay = useMemo(() => {
    const m = new Map<string, { events: Ev[]; sessions: Sess[] }>();
    const get = (k: string) => m.get(k) ?? (m.set(k, { events: [], sessions: [] }), m.get(k)!);
    for (const e of data?.events ?? []) get(e.date).events.push(e);
    for (const s of data?.sessions ?? []) get(toISODate(new Date(s.started_at))).sessions.push(s);
    return m;
  }, [data]);

  const days = useMemo(() => {
    const n = view === "woche" ? 7 : 42;
    return Array.from({ length: n }, (_, i) => addDays(range.from, i));
  }, [range.from, view]);

  function shift(dir: -1 | 1) {
    setAnchor((a) => (view === "woche" ? addDays(a, 7 * dir) : new Date(a.getFullYear(), a.getMonth() + dir, 1)));
  }

  const today = new Date();
  const monthDone = (data?.sessions ?? []).filter((s) => new Date(s.started_at).getMonth() === anchor.getMonth()).length;

  return (
    <div>
      <PageHeader
        title="Kalender"
        subtitle={view === "monat" ? `${monthDone} Training${monthDone === 1 ? "" : "s"} in diesem Monat` : `KW ${isoWeek(anchor)}`}
        action={
          <Button size="sm" variant="secondary" onClick={() => setRecurringOpen(true)}>
            <Repeat className="h-4 w-4" /> Wochenplan
          </Button>
        }
      />

      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => shift(-1)} aria-label="Zurück">
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <button type="button" onClick={() => setAnchor(new Date())} className="min-w-36 text-center text-base font-semibold capitalize">
            {view === "monat" ? fmtMonth(anchor) : `${toISODate(range.from).slice(8)}.–${fmtDateLong(range.to).split(", ")[1]}`}
          </button>
          <Button variant="ghost" size="icon" onClick={() => shift(1)} aria-label="Weiter">
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
        <Segmented value={view} onChange={setView} options={[{ value: "monat", label: "Monat" }, { value: "woche", label: "Woche" }]} />
      </div>

      {error && <ErrorState message={error} onRetry={reload} />}

      {view === "monat" ? (
        <div className="rounded-[var(--radius-card)] border border-line/70 bg-surface p-2 shadow-card md:p-4">
          <div className="grid grid-cols-7 pb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-subtle">
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const key = toISODate(d);
              const info = byDay.get(key);
              const inMonth = d.getMonth() === anchor.getMonth();
              const isToday = isSameDay(d, today);
              const done = (info?.sessions.length ?? 0) > 0;
              const planned = info?.events.filter((e) => e.type === "training") ?? [];
              const rest = info?.events.some((e) => e.type === "ruhetag");
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelected(key)}
                  className={cn(
                    "relative flex aspect-square flex-col items-center justify-start rounded-xl pt-1.5 text-sm transition md:aspect-[1.3]",
                    inMonth ? "text-fg" : "text-subtle/50",
                    done ? "bg-accent/15" : "hover:bg-surface-2",
                    isToday && "ring-1 ring-accent",
                  )}
                  aria-label={fmtDateLong(d)}
                >
                  <span className={cn("grid h-7 w-7 place-items-center rounded-full text-[13px] font-semibold", done && "bg-accent text-accent-fg")}>{d.getDate()}</span>
                  <span className="mt-1 flex items-center gap-0.5">
                    {planned.slice(0, 3).map((e) => (
                      <span key={e.id} className={cn("h-1.5 w-1.5 rounded-full ring-1 ring-offset-0", planColor(e.plan?.color).dot, done && "opacity-50")} />
                    ))}
                    {rest && <Moon className="h-3 w-3 text-sky-300" />}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-4 px-1 text-[11px] text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-accent" /> Absolviert
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" /> Geplant (Planfarbe)
            </span>
            <span className="flex items-center gap-1.5">
              <Moon className="h-3 w-3 text-sky-300" /> Ruhetag
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {days.map((d) => {
            const key = toISODate(d);
            const info = byDay.get(key);
            const isToday = isSameDay(d, today);
            return (
              <button key={key} type="button" onClick={() => setSelected(key)} className={cn("flex w-full items-start gap-4 rounded-[var(--radius-card)] border bg-surface p-4 text-left transition hover:border-line", isToday ? "border-accent/50" : "border-line/70")}>
                <div className="w-11 shrink-0 text-center">
                  <p className="text-[11px] font-semibold uppercase text-muted">{WEEKDAYS[(d.getDay() + 6) % 7]}</p>
                  <p className={cn("text-xl font-bold", isToday && "text-accent")}>{d.getDate()}</p>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  {info?.sessions.map((s) => (
                    <div key={s.id} className="flex items-center gap-2 rounded-xl bg-accent/15 px-3 py-2 text-sm">
                      <Check className="h-4 w-4 text-accent" />
                      <span className="truncate font-medium">{s.name}</span>
                      <span className="ml-auto shrink-0 text-xs text-muted">{fmtDuration(s.duration_seconds)}</span>
                    </div>
                  ))}
                  {info?.events.map((e) => (
                    <div key={e.id} className="flex items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2 text-sm">
                      {e.type === "ruhetag" ? <Moon className="h-4 w-4 text-sky-300" /> : <span className={cn("h-2 w-2 rounded-full", planColor(e.plan?.color).dot)} />}
                      <span className="truncate text-muted">{e.type === "ruhetag" ? "Ruhetag" : `Geplant: ${e.plan?.name ?? e.title ?? "Training"}`}</span>
                    </div>
                  ))}
                  {!info && <p className="py-2 text-sm text-subtle">Nichts eingetragen</p>}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selected && data && (
        <DaySheet
          date={selected}
          info={byDay.get(selected) ?? { events: [], sessions: [] }}
          plans={data.plans}
          onClose={() => setSelected(null)}
          onChanged={reload}
          toast={toast}
        />
      )}
      {recurringOpen && data && <RecurringSheet plans={data.plans} initialPlan={params.get("plan") ?? ""} onClose={() => setRecurringOpen(false)} onDone={reload} toast={toast} />}
    </div>
  );
}

function DaySheet({ date, info, plans, onClose, onChanged, toast }: { date: string; info: { events: Ev[]; sessions: Sess[] }; plans: api.PlanWithExercises[]; onClose: () => void; onChanged: () => void; toast: ReturnType<typeof useToast> }) {
  const [chosenPlanId, setPlanId] = useState("");
  // Fällt auf den ersten Plan zurück, solange nichts gewählt wurde.
  const planId = plans.some((p) => p.id === chosenPlanId) ? chosenPlanId : (plans[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const isPast = date < todayISO();
  const isToday = date === todayISO();

  async function add(type: "training" | "ruhetag") {
    setBusy(true);
    try {
      await api.saveCalendarEvent({ date, type, plan_id: type === "training" ? planId || null : null, title: type === "ruhetag" ? "Ruhetag" : null });
      toast.success(type === "ruhetag" ? "Ruhetag eingetragen" : "Training geplant");
      onChanged();
    } catch (e) {
      toast.error("Speichern fehlgeschlagen", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      await api.deleteCalendarEvent(id);
      onChanged();
    } catch (e) {
      toast.error("Löschen fehlgeschlagen", errorMessage(e));
    }
  }

  return (
    <Sheet open onClose={onClose} title={fmtDateLong(date)}>
      <div className="space-y-5">
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">Absolviert</h3>
          {info.sessions.length === 0 ? (
            <p className="text-sm text-muted">Kein Training an diesem Tag.</p>
          ) : (
            <div className="space-y-2">
              {info.sessions.map((s) => (
                <Link key={s.id} href={`/verlauf/${s.id}`} className="flex items-center justify-between rounded-2xl bg-accent/10 p-3 text-sm">
                  <span className="flex items-center gap-2 font-semibold">
                    <Check className="h-4 w-4 text-accent" /> {s.name}
                  </span>
                  <span className="text-xs text-muted">
                    {fmtDuration(s.duration_seconds)} · {fmtVolume(Number(s.total_volume))}
                  </span>
                </Link>
              ))}
            </div>
          )}
          {(isPast || isToday) && (
            <Link href={`/training/nachtragen?datum=${date}`} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
              <Plus className="h-4 w-4" /> Training nachtragen
            </Link>
          )}
        </section>

        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">Geplant</h3>
          {info.events.length === 0 && <p className="text-sm text-muted">Nichts geplant.</p>}
          <div className="space-y-2">
            {info.events.map((e) => (
              <div key={e.id} className="flex items-center gap-3 rounded-2xl border border-dashed border-line p-3 text-sm">
                {e.type === "ruhetag" ? <Moon className="h-4 w-4 text-sky-300" /> : <span className={cn("h-2.5 w-2.5 rounded-full", planColor(e.plan?.color).dot)} />}
                <span className="flex-1 font-medium">{e.type === "ruhetag" ? "Ruhetag" : (e.plan?.name ?? e.title ?? "Training")}</span>
                {e.type === "training" && e.plan && (isToday || isPast) && (
                  <Link href={`/training?plan=${e.plan.id}`}>
                    <Button size="sm">
                      <Play className="h-3.5 w-3.5 fill-current" /> Start
                    </Button>
                  </Link>
                )}
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Eintrag löschen" onClick={() => remove(e.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-2 rounded-2xl bg-surface-2 p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-subtle">Eintragen</h3>
          {plans.length > 0 ? (
            <div className="flex gap-2">
              <Select value={planId} onChange={(e) => setPlanId(e.target.value)} className="h-11 flex-1 bg-surface">
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <Button onClick={() => add("training")} loading={busy}>
                <CalendarRange className="h-4 w-4" /> Planen
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted">
              <Link href="/plaene/neu" className="text-accent">
                Erstelle zuerst einen Plan
              </Link>
              , um Trainings zu planen.
            </p>
          )}
          <Button variant="secondary" className="w-full" onClick={() => add("ruhetag")} disabled={busy}>
            <Moon className="h-4 w-4" /> Als Ruhetag markieren
          </Button>
        </section>
      </div>
    </Sheet>
  );
}

function RecurringSheet({ plans, initialPlan, onClose, onDone, toast }: { plans: api.PlanWithExercises[]; initialPlan: string; onClose: () => void; onDone: () => void; toast: ReturnType<typeof useToast> }) {
  const [planId, setPlanId] = useState(initialPlan || plans[0]?.id || "");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [start, setStart] = useState(todayISO());
  const [weeks, setWeeks] = useState(4);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!planId || weekdays.length === 0) return toast.error("Bitte Plan und mindestens einen Wochentag wählen");
    setBusy(true);
    try {
      const n = await api.scheduleRecurring({ planId, weekdays, startDate: start, weeks: Math.max(1, Math.min(52, weeks)) });
      toast.success(`${n} Trainings geplant`);
      onDone();
      onClose();
    } catch (e) {
      toast.error("Planen fehlgeschlagen", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Wochenplan erstellen"
      footer={
        <Button size="lg" className="w-full" onClick={save} loading={busy} disabled={plans.length === 0}>
          Trainings eintragen
        </Button>
      }
    >
      {plans.length === 0 ? (
        <p className="text-sm text-muted">Du hast noch keine Trainingspläne.</p>
      ) : (
        <div className="space-y-4">
          <Select label="Trainingsplan" value={planId} onChange={(e) => setPlanId(e.target.value)}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Wochentage</p>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((d, i) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setWeekdays((w) => (w.includes(i) ? w.filter((x) => x !== i) : [...w, i]))}
                  className={cn("h-11 rounded-xl text-sm font-semibold", weekdays.includes(i) ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted")}
                  aria-pressed={weekdays.includes(i)}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Ab" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            <Input label="Wochen" type="number" min={1} max={52} value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} />
          </div>
        </div>
      )}
    </Sheet>
  );
}
