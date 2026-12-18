"use client";

import { useMemo, useState } from "react";
import { Apple, ChevronLeft, ChevronRight, Pencil, Settings2, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { ErrorState, PageLoader, ProgressBar } from "@/components/ui/feedback";
import { BarSeries } from "@/components/charts";
import { useToast } from "@/components/ui/toast";
import { addDays, errorMessage, fmtDateLong, fmtNum, fmtWeekday, fromISODate, parseDecimal, toISODate, todayISO } from "@/lib/utils";

const MACROS = [
  { key: "calories", goal: "calorie_goal", label: "Kalorien", unit: "kcal", color: "bg-accent" },
  { key: "protein", goal: "protein_goal", label: "Protein", unit: "g", color: "bg-sky-400" },
  { key: "carbs", goal: "carbs_goal", label: "Kohlenhydrate", unit: "g", color: "bg-amber-400" },
  { key: "fat", goal: "fat_goal", label: "Fett", unit: "g", color: "bg-rose-400" },
] as const;

type MacroKey = (typeof MACROS)[number]["key"];

export default function NutritionPage() {
  const toast = useToast();
  const [day, setDay] = useState(todayISO());
  const weekFrom = toISODate(addDays(fromISODate(day), -6));
  const { data, error, loading, reload } = useAsync(async () => {
    const [entries, profile] = await Promise.all([api.listNutrition(weekFrom, day), api.getProfile()]);
    return { entries, profile };
  }, [day]);
  const [form, setForm] = useState({ label: "", calories: "", protein: "", carbs: "", fat: "" });
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(false);

  const todays = useMemo(() => (data?.entries ?? []).filter((e) => e.date === day), [data, day]);
  const totals = useMemo(() => {
    const t: Record<MacroKey, number> = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    for (const e of todays) for (const m of MACROS) t[m.key] += Number(e[m.key]);
    return t;
  }, [todays]);

  const week = useMemo(() => {
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = toISODate(addDays(fromISODate(day), -i));
      const kcal = (data?.entries ?? []).filter((e) => e.date === d).reduce((s, e) => s + e.calories, 0);
      out.push({ label: fmtWeekday(d), value: kcal });
    }
    return out;
  }, [data, day]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const vals = {
      calories: Math.round(parseDecimal(form.calories) ?? 0),
      protein: parseDecimal(form.protein) ?? 0,
      carbs: parseDecimal(form.carbs) ?? 0,
      fat: parseDecimal(form.fat) ?? 0,
    };
    if (Object.values(vals).every((v) => v === 0)) return toast.error("Bitte mindestens einen Wert eintragen");
    if (vals.calories > 20000 || vals.protein > 2000 || vals.carbs > 2000 || vals.fat > 2000 || Object.values(vals).some((v) => v < 0)) return toast.error("Ein Wert ist außerhalb des erlaubten Bereichs");
    setSaving(true);
    try {
      await api.saveNutrition({ date: day, label: form.label.trim() || null, ...vals }, editing ?? undefined);
      setForm({ label: "", calories: "", protein: "", carbs: "", fat: "" });
      setEditing(null);
      reload();
    } catch (err) {
      toast.error("Speichern fehlgeschlagen", errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    try {
      await api.deleteNutrition(id);
      reload();
    } catch (err) {
      toast.error("Löschen fehlgeschlagen", errorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Ernährung"
        subtitle="Kalorien & Makros – bewusst einfach"
        action={
          <Button variant="secondary" size="sm" onClick={() => setGoalsOpen(true)}>
            <Settings2 className="h-4 w-4" /> Ziele
          </Button>
        }
      />

      <div className="flex items-center justify-between rounded-2xl bg-surface p-2">
        <Button variant="ghost" size="icon" onClick={() => setDay(toISODate(addDays(fromISODate(day), -1)))} aria-label="Vorheriger Tag">
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <button type="button" onClick={() => setDay(todayISO())} className="text-sm font-semibold">
          {day === todayISO() ? "Heute" : fmtDateLong(day)}
        </button>
        <Button variant="ghost" size="icon" onClick={() => setDay(toISODate(addDays(fromISODate(day), 1)))} disabled={day >= todayISO()} aria-label="Nächster Tag">
          <ChevronRight className="h-5 w-5" />
        </Button>
      </div>

      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <PageLoader rows={2} />}

      {data && (
        <Card className="p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {MACROS.map((m) => {
              const goal = data.profile[m.goal];
              const v = totals[m.key];
              return (
                <div key={m.key}>
                  <div className="mb-1.5 flex items-baseline justify-between text-sm">
                    <span className="font-medium">{m.label}</span>
                    <span className="tabular-nums text-muted">
                      <span className="font-semibold text-fg">{fmtNum(v, 0)}</span>
                      {goal ? ` / ${fmtNum(goal, 0)}` : ""} {m.unit}
                    </span>
                  </div>
                  <ProgressBar value={goal ? (v / goal) * 100 : 0} barClassName={goal && v > goal * 1.05 ? "bg-red-400" : m.color} />
                  {goal ? <p className="mt-1 text-[11px] text-subtle">{v <= goal ? `noch ${fmtNum(goal - v, 0)} ${m.unit}` : `${fmtNum(v - goal, 0)} ${m.unit} über dem Ziel`}</p> : null}
                </div>
              );
            })}
          </div>
          {!data.profile.calorie_goal && (
            <button type="button" onClick={() => setGoalsOpen(true)} className="mt-4 text-xs font-semibold text-accent">
              Tagesziele festlegen →
            </button>
          )}
        </Card>
      )}

      <Card className="p-5">
        <form onSubmit={save} className="space-y-3">
          <Input label={editing ? "Eintrag bearbeiten" : "Eintrag hinzufügen"} placeholder="Mahlzeit (optional), z. B. Frühstück" maxLength={80} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          <div className="grid grid-cols-4 gap-2">
            {MACROS.map((m) => (
              <label key={m.key} className="block">
                <span className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-subtle">{m.key === "calories" ? "kcal" : `${m.label.slice(0, 7)} (g)`}</span>
                <input
                  inputMode="decimal"
                  value={form[m.key]}
                  onChange={(e) => setForm({ ...form, [m.key]: e.target.value })}
                  className="h-11 w-full rounded-xl border border-line bg-surface-2 text-center text-sm tabular-nums focus:border-accent/60 focus:outline-none"
                />
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            {editing && (
              <Button
                variant="secondary"
                onClick={() => {
                  setEditing(null);
                  setForm({ label: "", calories: "", protein: "", carbs: "", fat: "" });
                }}
              >
                Abbrechen
              </Button>
            )}
            <Button type="submit" loading={saving} className="flex-1">
              {editing ? "Aktualisieren" : "Hinzufügen"}
            </Button>
          </div>
        </form>
        {todays.length > 0 && (
          <ul className="mt-4 divide-y divide-line/60">
            {todays.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{e.label || "Eintrag"}</p>
                  <p className="text-xs text-muted">
                    P {fmtNum(Number(e.protein), 0)} g · K {fmtNum(Number(e.carbs), 0)} g · F {fmtNum(Number(e.fat), 0)} g
                  </p>
                </div>
                <span className="font-semibold tabular-nums">{e.calories} kcal</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Bearbeiten"
                  onClick={() => {
                    setEditing(e.id);
                    setForm({ label: e.label ?? "", calories: String(e.calories), protein: String(e.protein), carbs: String(e.carbs), fat: String(e.fat) });
                  }}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-danger" aria-label="Löschen" onClick={() => remove(e.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title="Kalorien der letzten 7 Tage" icon={<Apple className="h-4 w-4" />} />
        <div className="p-5 pt-3">
          <BarSeries data={week} unit="kcal" valueLabel="Kalorien" height={180} />
        </div>
      </Card>

      {goalsOpen && data && (
        <GoalsSheet
          profile={data.profile}
          onClose={() => setGoalsOpen(false)}
          onSaved={() => {
            setGoalsOpen(false);
            toast.success("Tagesziele gespeichert");
            reload();
          }}
        />
      )}
    </div>
  );
}

function GoalsSheet({ profile, onClose, onSaved }: { profile: api.Profile; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({
    calorie_goal: profile.calorie_goal?.toString() ?? "",
    protein_goal: profile.protein_goal?.toString() ?? "",
    carbs_goal: profile.carbs_goal?.toString() ?? "",
    fat_goal: profile.fat_goal?.toString() ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const toInt = (s: string) => (s.trim() ? Math.round(parseDecimal(s) ?? 0) : null);
      await api.updateProfile({ calorie_goal: toInt(v.calorie_goal), protein_goal: toInt(v.protein_goal), carbs_goal: toInt(v.carbs_goal), fat_goal: toInt(v.fat_goal) });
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
      title="Tagesziele"
      footer={
        <Button size="lg" className="w-full" loading={saving} onClick={save}>
          Speichern
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Input label="Kalorien" suffix="kcal" inputMode="numeric" value={v.calorie_goal} onChange={(e) => setV({ ...v, calorie_goal: e.target.value })} />
        <Input label="Protein" suffix="g" inputMode="numeric" value={v.protein_goal} onChange={(e) => setV({ ...v, protein_goal: e.target.value })} />
        <Input label="Kohlenhydrate" suffix="g" inputMode="numeric" value={v.carbs_goal} onChange={(e) => setV({ ...v, carbs_goal: e.target.value })} />
        <Input label="Fett" suffix="g" inputMode="numeric" value={v.fat_goal} onChange={(e) => setV({ ...v, fat_goal: e.target.value })} />
      </div>
      <p className="mt-3 text-xs text-muted">Faustregel Protein beim Muskelaufbau: ca. 1,6–2,2 g pro kg Körpergewicht.</p>
      {error && <p className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
    </Sheet>
  );
}
