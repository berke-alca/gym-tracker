"use client";

import { useMemo, useState } from "react";
import { Pencil, Scale, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { Stat } from "@/components/ui/stat";
import { TrendChart } from "@/components/charts";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { weekKey } from "@/lib/workout/calc";
import { addDays, errorMessage, fmtDate, fmtDateShort, fmtMonth, fmtNum, fromISODate, parseDecimal, todayISO } from "@/lib/utils";

type Range = "7" | "30" | "90" | "365" | "alle";
type Group = "tag" | "woche" | "monat";

export function WeightSection() {
  const { data, error, loading, reload } = useAsync(async () => {
    const [weights, goals] = await Promise.all([api.listWeights(), api.listGoals()]);
    return { weights, goal: goals.find((g) => g.goal_type === "koerpergewicht" && !g.achieved_at) ?? null };
  }, []);
  const confirm = useConfirm();
  const toast = useToast();
  const [editing, setEditing] = useState<api.WeightEntry | null>(null);
  const [date, setDate] = useState(todayISO());
  const [weight, setWeight] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [range, setRange] = useState<Range>("90");
  const [group, setGroup] = useState<Group>("tag");

  const weights = useMemo(() => data?.weights ?? [], [data]);
  const latest = weights[weights.length - 1];

  const chart = useMemo(() => {
    const from = range === "alle" ? null : addDays(new Date(), -Number(range));
    const list = weights.filter((w) => !from || fromISODate(w.date) >= from);
    if (group === "tag") return list.map((w) => ({ label: fmtDateShort(w.date), value: Number(w.weight), detail: w.note ?? undefined }));
    // Durchschnitt pro Woche/Monat
    const buckets = new Map<string, number[]>();
    for (const w of list) {
      const k = group === "woche" ? weekKey(fromISODate(w.date)) : w.date.slice(0, 7);
      buckets.set(k, [...(buckets.get(k) ?? []), Number(w.weight)]);
    }
    return [...buckets.entries()].map(([k, vs]) => ({
      label: group === "woche" ? `KW ab ${fmtDateShort(k)}` : fmtMonth(`${k}-01`),
      value: Math.round((vs.reduce((a, b) => a + b, 0) / vs.length) * 10) / 10,
      detail: `Ø aus ${vs.length} Messung${vs.length === 1 ? "" : "en"}`,
    }));
  }, [weights, range, group]);

  const stats = useMemo(() => {
    if (!weights.length) return null;
    const vals = weights.map((w) => Number(w.weight));
    const first = vals[0];
    const last = vals[vals.length - 1];
    const weekAgo = [...weights].reverse().find((w) => fromISODate(w.date) <= addDays(new Date(), -7));
    return { min: Math.min(...vals), max: Math.max(...vals), total: last - first, week: weekAgo ? last - Number(weekAgo.weight) : null };
  }, [weights]);

  function startEdit(w: api.WeightEntry) {
    setEditing(w);
    setDate(w.date);
    setWeight(String(w.weight).replace(".", ","));
    setNote(w.note ?? "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function reset() {
    setEditing(null);
    setDate(todayISO());
    setWeight("");
    setNote("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const w = parseDecimal(weight);
    if (w === null || w < 20 || w > 400) return toast.error("Ungültiges Gewicht", "Bitte einen Wert zwischen 20 und 400 kg eingeben.");
    setSaving(true);
    try {
      await api.upsertWeight({ id: editing?.id, date, weight: w, note: note.trim() || null });
      toast.success(editing ? "Eintrag aktualisiert" : "Gewicht gespeichert", `${fmtNum(w, 1)} kg am ${fmtDate(date)}`);
      reset();
      reload();
    } catch (err) {
      toast.error("Speichern fehlgeschlagen", errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove(w: api.WeightEntry) {
    if (!(await confirm({ title: "Eintrag löschen?", message: `${fmtNum(Number(w.weight), 1)} kg vom ${fmtDate(w.date)}`, confirmLabel: "Löschen", danger: true }))) return;
    try {
      await api.deleteWeight(w.id);
      reload();
    } catch (err) {
      toast.error("Löschen fehlgeschlagen", errorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <form onSubmit={save} className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end">
          <Input label="Datum" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} required />
          <Input label="Gewicht" inputMode="decimal" suffix="kg" placeholder={latest ? String(latest.weight).replace(".", ",") : "75,0"} value={weight} onChange={(e) => setWeight(e.target.value)} required />
          <Input label="Notiz" className="col-span-2 sm:col-span-1" maxLength={300} placeholder="optional, z. B. morgens nüchtern" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="col-span-2 flex gap-2 sm:col-span-1">
            {editing && (
              <Button variant="secondary" onClick={reset} className="h-12">
                Abbrechen
              </Button>
            )}
            <Button type="submit" loading={saving} className="h-12 flex-1">
              {editing ? "Aktualisieren" : "Eintragen"}
            </Button>
          </div>
        </form>
      </Card>

      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <PageLoader rows={3} />}

      {stats && latest && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Aktuell" value={fmtNum(Number(latest.weight), 1)} unit="kg" hint={fmtDate(latest.date)} />
          <Stat label="7 Tage" value={stats.week === null ? "–" : `${stats.week > 0 ? "+" : ""}${fmtNum(stats.week, 1)}`} unit={stats.week === null ? undefined : "kg"} hint="Veränderung" trend={stats.week === null ? "neutral" : stats.week > 0 ? "up" : "down"} />
          <Stat label="Gesamt" value={`${stats.total > 0 ? "+" : ""}${fmtNum(stats.total, 1)}`} unit="kg" hint={`seit ${fmtDate(weights[0].date)}`} trend={stats.total > 0 ? "up" : "down"} />
          <Stat label="Min / Max" value={`${fmtNum(stats.min, 1)}–${fmtNum(stats.max, 1)}`} unit="kg" />
        </div>
      )}

      {data && weights.length > 0 && (
        <Card>
          <CardHeader title="Gewichtsverlauf" icon={<Scale className="h-4 w-4" />} />
          <div className="flex flex-wrap gap-2 px-5 pt-4">
            <Segmented
              value={range}
              onChange={setRange}
              options={[
                { value: "7", label: "Woche" },
                { value: "30", label: "Monat" },
                { value: "90", label: "3 M" },
                { value: "365", label: "Jahr" },
                { value: "alle", label: "Alle" },
              ]}
            />
            <Segmented
              value={group}
              onChange={setGroup}
              options={[
                { value: "tag", label: "Tage" },
                { value: "woche", label: "Ø Woche" },
                { value: "monat", label: "Ø Monat" },
              ]}
            />
          </div>
          <div className="p-5 pt-3">
            {chart.length ? <TrendChart data={chart} unit="kg" valueLabel="Gewicht" target={data.goal ? Number(data.goal.target_value) : null} /> : <p className="py-10 text-center text-sm text-muted">Keine Einträge in diesem Zeitraum.</p>}
          </div>
        </Card>
      )}

      {data && weights.length === 0 && <EmptyState icon={<Scale className="h-5 w-5" />} title="Noch keine Einträge" text="Trage dein Gewicht regelmäßig ein – am besten morgens zur gleichen Zeit." />}

      {weights.length > 0 && (
        <Card>
          <CardHeader title="Einträge" subtitle={`${weights.length} insgesamt`} />
          <ul className="divide-y divide-line/60 px-5 pb-2 pt-2">
            {[...weights].reverse().map((w, i, arr) => {
              const prev = arr[i + 1];
              const diff = prev ? Number(w.weight) - Number(prev.weight) : null;
              return (
                <li key={w.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{fmtDate(w.date)}</p>
                    {w.note && <p className="truncate text-xs text-muted">{w.note}</p>}
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tabular-nums">{fmtNum(Number(w.weight), 1)} kg</p>
                    {diff !== null && diff !== 0 && <p className={diff > 0 ? "text-xs text-accent" : "text-xs text-sky-300"}>{`${diff > 0 ? "+" : ""}${fmtNum(diff, 1)}`}</p>}
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => startEdit(w)} aria-label="Bearbeiten">
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-danger" onClick={() => remove(w)} aria-label="Löschen">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
