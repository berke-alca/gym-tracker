"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, Pencil, Plus, Search, Target, Trash2, Trophy } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { Input, Select } from "@/components/ui/input";
import { Badge, EmptyState, ErrorState, PageLoader, ProgressBar } from "@/components/ui/feedback";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { evaluateGoal, type GoalContext } from "@/lib/goals";
import { GOAL_TYPES, RECORD_TYPES, muscleLabel, type GoalType, type RecordType } from "@/lib/constants";
import { addDays, errorMessage, fmtDate, fmtNum, fmtRelativeDay, parseDecimal, startOfMonth, todayISO } from "@/lib/utils";

async function load() {
  const since = addDays(startOfMonth(new Date()), -7).toISOString();
  const [goals, records, weights, sessions, exercises] = await Promise.all([api.listGoals(), api.listCurrentRecords(), api.listWeights(), api.listSessionsLight(since), api.listExercises()]);
  return { goals, records, weights, sessions, exercises };
}

export function GoalsView() {
  const params = useSearchParams();
  const [tab, setTab] = useState<"ziele" | "rekorde">(params.get("tab") === "rekorde" ? "rekorde" : "ziele");
  const { data, error, loading, reload } = useAsync(load, []);

  return (
    <div>
      <PageHeader title="Ziele & Rekorde" back="/profil" />
      <Segmented
        className="mb-5"
        value={tab}
        onChange={setTab}
        options={[
          { value: "ziele", label: "Ziele" },
          { value: "rekorde", label: "Persönliche Rekorde" },
        ]}
      />
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <PageLoader rows={3} />}
      {data && (tab === "ziele" ? <GoalsTab data={data} reload={reload} /> : <RecordsTab records={data.records} />)}
    </div>
  );
}

type Data = Awaited<ReturnType<typeof load>>;

function GoalsTab({ data, reload }: { data: Data; reload: () => void }) {
  const confirm = useConfirm();
  const toast = useToast();
  const [editing, setEditing] = useState<Data["goals"][number] | null | "new">(null);
  const ctx: GoalContext = { weights: data.weights, records: data.records, sessionDates: data.sessions.map((s) => s.started_at) };

  const list = data.goals.map((g) => ({ g, s: evaluateGoal(g, ctx) }));
  const open = list.filter((x) => !x.s.reached);
  const reached = list.filter((x) => x.s.reached);

  async function remove(id: string) {
    if (!(await confirm({ title: "Ziel löschen?", confirmLabel: "Löschen", danger: true }))) return;
    try {
      await api.deleteGoal(id);
      reload();
    } catch (e) {
      toast.error("Löschen fehlgeschlagen", errorMessage(e));
    }
  }

  async function toggleAchieved(g: Data["goals"][number]) {
    try {
      await api.markGoalAchieved(g.id, !g.achieved_at);
      if (!g.achieved_at) toast.success("Ziel erreicht! 🎉", g.title);
      reload();
    } catch (e) {
      toast.error("Speichern fehlgeschlagen", errorMessage(e));
    }
  }

  const render = ({ g, s }: (typeof list)[number]) => (
    <Card key={g.id} className={s.reached ? "border-emerald-400/30 p-5" : "p-5"}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-semibold">
            {s.reached && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
            <span className="truncate">{g.title}</span>
          </p>
          <p className="text-xs text-muted">
            {GOAL_TYPES[g.goal_type as GoalType]?.label}
            {g.exercise ? ` · ${g.exercise.name}` : ""}
          </p>
        </div>
        <div className="flex shrink-0">
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Bearbeiten" onClick={() => setEditing(g)}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-danger" aria-label="Löschen" onClick={() => remove(g.id)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="mt-4 flex items-baseline justify-between text-sm">
        <span className="text-2xl font-bold tabular-nums">
          {s.current !== null ? fmtNum(s.current, 1) : "–"}
          <span className="ml-1 text-sm font-normal text-muted">
            / {fmtNum(Number(g.target_value), 1)} {s.unit}
          </span>
        </span>
        <span className="text-sm font-semibold tabular-nums text-accent">{Math.round(s.progress)} %</span>
      </div>
      <ProgressBar value={s.progress} className="mt-2" barClassName={s.reached ? "bg-emerald-400" : undefined} />
      <div className="mt-3 flex items-center justify-between text-xs text-muted">
        <span className="inline-flex items-center gap-1">
          {g.deadline ? (
            <>
              <CalendarClock className="h-3.5 w-3.5" /> bis {fmtDate(g.deadline)} ({fmtRelativeDay(g.deadline)})
            </>
          ) : g.start_value !== null ? (
            `Start: ${fmtNum(Number(g.start_value), 1)} ${s.unit}`
          ) : null}
        </span>
        <button type="button" onClick={() => toggleAchieved(g)} className="font-medium hover:text-fg">
          {g.achieved_at ? "Wieder öffnen" : "Als erreicht markieren"}
        </button>
      </div>
    </Card>
  );

  return (
    <div className="space-y-5">
      <Button size="lg" className="w-full sm:w-auto" onClick={() => setEditing("new")}>
        <Plus className="h-5 w-5" /> Neues Ziel
      </Button>
      {list.length === 0 && <EmptyState icon={<Target className="h-5 w-5" />} title="Noch keine Ziele" text="Zum Beispiel: 80 kg Körpergewicht, 100 kg Bankdrücken, 10 Trainings pro Monat oder 20 Klimmzüge." />}
      <div className="grid gap-3 md:grid-cols-2">{open.map(render)}</div>
      {reached.length > 0 && (
        <>
          <h2 className="pt-2 text-xs font-semibold uppercase tracking-wider text-subtle">Erreicht</h2>
          <div className="grid gap-3 md:grid-cols-2">{reached.map(render)}</div>
        </>
      )}
      {editing && <GoalForm initial={editing === "new" ? null : editing} data={data} ctx={ctx} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast.success("Ziel gespeichert"); reload(); }} />}
    </div>
  );
}

function GoalForm({ initial, data, ctx, onClose, onSaved }: { initial: Data["goals"][number] | null; data: Data; ctx: GoalContext; onClose: () => void; onSaved: () => void }) {
  const [type, setType] = useState<GoalType>((initial?.goal_type as GoalType) ?? "koerpergewicht");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [exerciseId, setExerciseId] = useState(initial?.exercise_id ?? "");
  const [target, setTarget] = useState(initial ? String(initial.target_value).replace(".", ",") : "");
  const [current, setCurrent] = useState(initial?.current_value != null ? String(initial.current_value).replace(".", ",") : "");
  const [unit, setUnit] = useState(initial?.unit ?? "");
  const [deadline, setDeadline] = useState(initial?.deadline ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsExercise = type === "uebung_gewicht" || type === "uebung_wiederholungen";
  const exName = data.exercises.find((e) => e.id === exerciseId)?.name;

  function autoTitle() {
    const t = parseDecimal(target);
    if (t === null) return "";
    switch (type) {
      case "koerpergewicht":
        return `${fmtNum(t, 1)} kg Körpergewicht erreichen`;
      case "uebung_gewicht":
        return exName ? `${fmtNum(t, 1)} kg ${exName}` : "";
      case "uebung_wiederholungen":
        return exName ? `${fmtNum(t, 0)} × ${exName}` : "";
      case "trainings_pro_monat":
        return `${fmtNum(t, 0)} Trainings pro Monat`;
      case "trainings_pro_woche":
        return `${fmtNum(t, 0)} Trainings pro Woche`;
      default:
        return "";
    }
  }

  async function save() {
    setError(null);
    const t = parseDecimal(target);
    if (t === null || t < 0) return setError("Bitte einen gültigen Zielwert eingeben.");
    if (needsExercise && !exerciseId) return setError("Bitte eine Übung auswählen.");
    const finalTitle = title.trim() || autoTitle();
    if (!finalTitle) return setError("Bitte einen Titel eingeben.");
    // Startwert = aktueller Wert beim Anlegen (für Fortschritt, auch bei Abnehmzielen)
    const draft = { goal_type: type, exercise_id: needsExercise ? exerciseId : null, target_value: t, start_value: null, current_value: type === "individuell" ? parseDecimal(current) : null, unit: null, achieved_at: null };
    const startNow = evaluateGoal(draft, ctx).current;
    setSaving(true);
    try {
      await api.saveGoal(
        {
          title: finalTitle.slice(0, 100),
          goal_type: type,
          exercise_id: needsExercise ? exerciseId : null,
          target_value: t,
          start_value: initial ? initial.start_value : (startNow ?? null),
          current_value: type === "individuell" ? parseDecimal(current) : null,
          unit: type === "individuell" ? unit.trim() || null : null,
          deadline: deadline || null,
        },
        initial?.id,
      );
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={initial ? "Ziel bearbeiten" : "Neues Ziel"}
      footer={
        <Button size="lg" className="w-full" onClick={save} loading={saving}>
          Ziel speichern
        </Button>
      }
    >
      <div className="space-y-4">
        <Select label="Art des Ziels" value={type} onChange={(e) => setType(e.target.value as GoalType)}>
          {(Object.keys(GOAL_TYPES) as GoalType[]).map((k) => (
            <option key={k} value={k}>
              {GOAL_TYPES[k].label}
            </option>
          ))}
        </Select>
        {needsExercise && (
          <Select label="Übung" value={exerciseId} onChange={(e) => setExerciseId(e.target.value)}>
            <option value="">Übung wählen …</option>
            {data.exercises.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </Select>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Input label="Zielwert" inputMode="decimal" suffix={type === "individuell" ? unit : GOAL_TYPES[type].unit} value={target} onChange={(e) => setTarget(e.target.value)} required />
          <Input label="Bis (optional)" type="date" min={todayISO()} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </div>
        {type === "individuell" && (
          <div className="grid grid-cols-2 gap-3">
            <Input label="Aktueller Wert" inputMode="decimal" value={current} onChange={(e) => setCurrent(e.target.value)} />
            <Input label="Einheit" maxLength={20} placeholder="z. B. km" value={unit} onChange={(e) => setUnit(e.target.value)} />
          </div>
        )}
        <Input label="Titel" maxLength={100} placeholder={autoTitle() || "z. B. 100 kg Bankdrücken"} value={title} onChange={(e) => setTitle(e.target.value)} hint="Leer lassen für automatischen Titel" />
        {type !== "individuell" && <p className="text-xs text-muted">Der Fortschritt wird automatisch aus deinen Trainings, Rekorden bzw. Gewichtseinträgen berechnet.</p>}
        {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
      </div>
    </Sheet>
  );
}

function RecordsTab({ records }: { records: api.CurrentRecord[] }) {
  const [q, setQ] = useState("");
  const grouped = useMemo(() => {
    const m = new Map<string, api.CurrentRecord[]>();
    for (const r of records) {
      if (!r.exercise_id) continue;
      if (q && !r.exercise_name?.toLowerCase().includes(q.toLowerCase())) continue;
      m.set(r.exercise_id, [...(m.get(r.exercise_id) ?? []), r]);
    }
    return [...m.entries()].sort((a, b) => (a[1][0].exercise_name ?? "").localeCompare(b[1][0].exercise_name ?? "", "de"));
  }, [records, q]);

  if (records.length === 0) {
    return <EmptyState icon={<Trophy className="h-5 w-5" />} title="Noch keine Rekorde" text="Rekorde werden automatisch erkannt, sobald du Trainings speicherst." />;
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Übung suchen …" className="h-12 w-full rounded-2xl border border-line bg-surface-2 pl-11 pr-4 text-[15px] placeholder:text-subtle focus:border-accent/60 focus:outline-none" />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {grouped.map(([exId, list]) => (
          <Card key={exId} className="p-4">
            <div className="mb-3 flex items-start justify-between gap-2">
              <Link href={`/uebungen/${exId}`} className="font-semibold hover:text-accent">
                {list[0].exercise_name}
              </Link>
              <Badge>{muscleLabel(list[0].primary_muscle)}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(RECORD_TYPES) as RecordType[]).map((t) => {
                const r = list.find((x) => x.record_type === t);
                if (!r) return null;
                return (
                  <div key={t} className="rounded-xl bg-surface-2 p-2.5">
                    <p className="text-[10px] text-muted">{RECORD_TYPES[t]}</p>
                    <p className="font-bold tabular-nums">{t === "max_wiederholungen" ? `${fmtNum(Number(r.value), 0)} Wdh.` : `${fmtNum(Number(r.value), 1)} kg`}</p>
                    <p className="text-[10px] text-subtle">
                      {r.weight !== null && r.reps !== null ? `${fmtNum(Number(r.weight), 2)} × ${r.reps} · ` : ""}
                      {r.achieved_at ? fmtDate(r.achieved_at) : ""}
                    </p>
                  </div>
                );
              })}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
