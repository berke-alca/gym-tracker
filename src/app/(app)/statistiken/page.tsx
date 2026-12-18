"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BarChart3, CalendarCheck, Clock, Dumbbell, History, Layers, Scale, TrendingUp, Trophy } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { useOnSynced } from "@/components/providers/sync-provider";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/input";
import { Stat } from "@/components/ui/stat";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { BarSeries, TrendChart } from "@/components/charts";
import { bucketKey, emptyBuckets, exerciseSeries, strengthGains, type Bucket } from "@/lib/stats";
import { RECORD_TYPES, type RecordType } from "@/lib/constants";
import { addDays, cn, fmtDate, fmtDateShort, fmtDuration, fmtMonth, fmtNum, fmtVolume, fromISODate } from "@/lib/utils";

type Period = "28" | "90" | "180" | "365" | "alle";
type Metric = "maxWeight" | "e1rm" | "volume" | "maxReps" | "totalReps";

const METRICS: { value: Metric; label: string; unit: string }[] = [
  { value: "maxWeight", label: "Max. Gewicht", unit: "kg" },
  { value: "e1rm", label: "1RM (geschätzt)", unit: "kg" },
  { value: "volume", label: "Volumen", unit: "kg" },
  { value: "maxReps", label: "Max. Wdh.", unit: "Wdh." },
  { value: "totalReps", label: "Wdh. gesamt", unit: "Wdh." },
];

async function load(period: Period) {
  const from = period === "alle" ? undefined : addDays(new Date(), -Number(period)).toISOString();
  const [facts, sessions, weights, records] = await Promise.all([api.listSetFacts(from), api.listSessionsLight(from), api.listWeights(), api.listCurrentRecords()]);
  return { facts, sessions, weights, records, from };
}

export default function StatsPage() {
  const [period, setPeriod] = useState<Period>("90");
  const { data, error, loading, reload } = useAsync(() => load(period), [period]);
  useOnSynced(reload);
  const [chosenExerciseId, setExerciseId] = useState("");
  const [metric, setMetric] = useState<Metric>("e1rm");

  const derived = useMemo(() => {
    if (!data) return null;
    const { sessions, facts } = data;
    const start = data.from ? new Date(data.from) : sessions[0] ? new Date(sessions[0].started_at) : new Date();
    const end = new Date();
    const days = Math.max(7, (end.getTime() - start.getTime()) / 86400000);
    const bucket: Bucket = days > 200 ? "monat" : "woche";
    const label = (k: string) => (bucket === "woche" ? fmtDateShort(k) : fmtMonth(k).replace(/ \d{4}$/, ""));

    const vol = emptyBuckets(start, end, bucket);
    const freq = emptyBuckets(start, end, bucket);
    for (const s of sessions) {
      const k = bucketKey(new Date(s.started_at), bucket);
      vol.set(k, (vol.get(k) ?? 0) + Number(s.total_volume));
      freq.set(k, (freq.get(k) ?? 0) + 1);
    }

    const totalVolume = sessions.reduce((a, s) => a + Number(s.total_volume), 0);
    const totalDuration = sessions.reduce((a, s) => a + s.duration_seconds, 0);
    const workSets = facts.filter((f) => !f.is_warmup).length;

    // Übungen nach Häufigkeit
    const counts = new Map<string, { name: string; n: number }>();
    for (const f of facts) if (f.exercise_id) counts.set(f.exercise_id, { name: f.exercise_name ?? "", n: (counts.get(f.exercise_id)?.n ?? 0) + 1 });
    const exercises = [...counts.entries()].sort((a, b) => b[1].n - a[1].n).map(([id, v]) => ({ id, name: v.name }));

    const weightSeries = data.weights.filter((w) => !data.from || fromISODate(w.date) >= new Date(data.from)).map((w) => ({ label: fmtDateShort(w.date), value: Number(w.weight) }));

    return {
      bucket,
      volume: [...vol.entries()].map(([k, v]) => ({ label: label(k), value: Math.round(v) })),
      frequency: [...freq.entries()].map(([k, v]) => ({ label: label(k), value: v })),
      totalVolume,
      avgDuration: sessions.length ? totalDuration / sessions.length : 0,
      perWeek: sessions.length / (days / 7),
      workSets,
      exercises,
      gains: strengthGains(facts).slice(0, 8),
      weightSeries,
    };
  }, [data]);

  // Standardauswahl: häufigste Übung, solange keine gültige Auswahl besteht
  const exerciseId =
    derived && !derived.exercises.some((e) => e.id === chosenExerciseId) ? (derived.exercises[0]?.id ?? "") : chosenExerciseId;

  const series = useMemo(() => {
    if (!data || !exerciseId) return [];
    return exerciseSeries(data.facts, exerciseId).map((p) => ({
      label: fmtDateShort(p.date),
      value: p[metric] === null ? null : Math.round(Number(p[metric]) * 10) / 10,
      detail: `${fmtNum(p.maxWeight, 2)} kg max · ${p.totalReps} Wdh.`,
    }));
  }, [data, exerciseId, metric]);

  const metricInfo = METRICS.find((m) => m.value === metric)!;

  return (
    <div className="space-y-5">
      <PageHeader title="Statistiken" subtitle="Fortschritt & Trainingsdaten" />
      <Segmented
        value={period}
        onChange={setPeriod}
        options={[
          { value: "28", label: "4 W" },
          { value: "90", label: "3 M" },
          { value: "180", label: "6 M" },
          { value: "365", label: "1 J" },
          { value: "alle", label: "Alle" },
        ]}
      />
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <PageLoader rows={4} />}
      {data && derived && data.sessions.length === 0 && (
        <EmptyState icon={<BarChart3 className="h-5 w-5" />} title="Keine Trainings in diesem Zeitraum" text="Wähle einen längeren Zeitraum oder starte dein erstes Training." action={<Link href="/training" className="text-sm font-semibold text-accent">Training starten</Link>} />
      )}

      {data && derived && data.sessions.length > 0 && (
        <div className={cn("space-y-5 transition-opacity", loading && "opacity-60")}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Einheiten" value={data.sessions.length} icon={<CalendarCheck className="h-4 w-4" />} hint={`Ø ${fmtNum(derived.perWeek, 1)} pro Woche`} />
            <Stat label="Volumen" value={fmtVolume(derived.totalVolume)} icon={<Dumbbell className="h-4 w-4" />} hint={`Ø ${fmtVolume(derived.totalVolume / data.sessions.length)} pro Einheit`} />
            <Stat label="Ø Dauer" value={fmtDuration(derived.avgDuration)} icon={<Clock className="h-4 w-4" />} />
            <Stat label="Arbeitssätze" value={derived.workSets} icon={<Layers className="h-4 w-4" />} hint={`Ø ${fmtNum(derived.workSets / data.sessions.length, 0)} pro Einheit`} />
          </div>

          <Card>
            <CardHeader title="Entwicklung einzelner Übungen" icon={<TrendingUp className="h-4 w-4" />} />
            <div className="space-y-3 px-5 pt-4">
              <Select value={exerciseId} onChange={(e) => setExerciseId(e.target.value)} className="h-11 text-sm">
                {derived.exercises.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </Select>
              <div className="-mx-1 overflow-x-auto px-1">
                <Segmented value={metric} onChange={setMetric} options={METRICS.map((m) => ({ value: m.value, label: m.label }))} />
              </div>
            </div>
            <div className="p-5 pt-3">
              {series.filter((s) => s.value !== null).length > 0 ? (
                <TrendChart data={series} unit={metricInfo.unit} valueLabel={metricInfo.label} zeroBased={metric === "volume" || metric === "totalReps"} />
              ) : (
                <p className="py-10 text-center text-sm text-muted">Keine Daten für diese Kennzahl.</p>
              )}
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Trainingsvolumen" subtitle={derived.bucket === "woche" ? "pro Woche" : "pro Monat"} icon={<Dumbbell className="h-4 w-4" />} />
              <div className="p-5 pt-3">
                <BarSeries data={derived.volume} unit="kg" valueLabel="Volumen" />
              </div>
            </Card>
            <Card>
              <CardHeader title="Trainingshäufigkeit" subtitle={derived.bucket === "woche" ? "Einheiten pro Woche" : "Einheiten pro Monat"} icon={<CalendarCheck className="h-4 w-4" />} />
              <div className="p-5 pt-3">
                <BarSeries data={derived.frequency} unit="Einheiten" valueLabel="Einheiten" />
              </div>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Kraftsteigerung" subtitle="Geschätztes 1RM: erste vs. letzte Einheit im Zeitraum" icon={<TrendingUp className="h-4 w-4" />} />
              <div className="p-5 pt-3">
                {derived.gains.length === 0 ? (
                  <p className="text-sm text-muted">Mindestens zwei Einheiten pro Übung nötig.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {derived.gains.map((g) => (
                      <li key={g.exerciseId} className="flex items-center gap-3 text-sm">
                        <Link href={`/uebungen/${g.exerciseId}`} className="min-w-0 flex-1 truncate hover:text-accent">
                          {g.name}
                        </Link>
                        <span className="shrink-0 text-xs tabular-nums text-muted">
                          {fmtNum(g.first, 1)} → {fmtNum(g.last, 1)} kg
                        </span>
                        <span className={cn("w-16 shrink-0 text-right font-semibold tabular-nums", g.pct > 0 ? "text-accent" : g.pct < 0 ? "text-sky-300" : "text-muted")}>
                          {g.pct > 0 ? "+" : ""}
                          {fmtNum(g.pct, 1)} %
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
            <Card>
              <CardHeader title="Persönliche Rekorde" subtitle="Höchstes Gewicht je Übung" icon={<Trophy className="h-4 w-4" />} action={<Link href="/ziele?tab=rekorde" className="text-xs text-muted hover:text-fg">Alle</Link>} />
              <ul className="space-y-2.5 p-5 pt-3 text-sm">
                {data.records
                  .filter((r) => r.record_type === "max_gewicht")
                  .slice(0, 8)
                  .map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate">{r.exercise_name}</span>
                      <span className="shrink-0 text-xs text-muted">{r.achieved_at ? fmtDate(r.achieved_at) : ""}</span>
                      <span className="w-20 shrink-0 text-right font-semibold tabular-nums">
                        {fmtNum(Number(r.value), 1)} kg
                      </span>
                    </li>
                  ))}
                {data.records.length === 0 && <li className="text-muted">Noch keine Rekorde.</li>}
              </ul>
              <p className="px-5 pb-4 text-[11px] text-subtle">Erkannt werden: {Object.values(RECORD_TYPES as Record<RecordType, string>).join(", ")}.</p>
            </Card>
          </div>

          <Card>
            <CardHeader title="Körpergewicht" icon={<Scale className="h-4 w-4" />} action={<Link href="/koerper" className="text-xs text-muted hover:text-fg">Eintragen</Link>} />
            <div className="p-5 pt-3">{derived.weightSeries.length ? <TrendChart data={derived.weightSeries} unit="kg" valueLabel="Gewicht" /> : <p className="py-8 text-center text-sm text-muted">Keine Gewichtseinträge im Zeitraum.</p>}</div>
          </Card>

          <Link href="/verlauf" className="flex items-center justify-center gap-2 rounded-2xl bg-surface p-4 text-sm font-semibold text-muted hover:text-fg">
            <History className="h-4 w-4" /> Komplette Trainingshistorie ansehen
          </Link>
        </div>
      )}
    </div>
  );
}
