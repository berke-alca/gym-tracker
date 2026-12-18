"use client";

import { useMemo, useState } from "react";
import { Activity } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { BarSeries, MuscleRadar } from "@/components/charts";
import { daysSince, muscleStats } from "@/lib/stats";
import { MUSCLE_KEYS, muscleLabel } from "@/lib/constants";
import { addDays, cn, fmtNum, fmtRelativeDay, fmtVolume } from "@/lib/utils";

type Period = "7" | "28" | "90";

/** Farbe nach Erholungszustand: frisch trainiert = kräftig, lange her = blass. */
function recencyClass(d: number | null) {
  if (d === null) return "bg-surface-2 text-subtle border-line/60";
  if (d <= 1) return "bg-accent text-accent-fg border-accent";
  if (d <= 3) return "bg-accent/60 text-accent-fg border-accent/60";
  if (d <= 7) return "bg-accent/25 text-fg border-accent/30";
  if (d <= 14) return "bg-accent/10 text-fg border-accent/20";
  return "bg-surface-2 text-muted border-line/60";
}

export default function MusclesPage() {
  const [period, setPeriod] = useState<Period>("28");
  // Für "zuletzt trainiert" immer 90 Tage laden, Statistik dann im gewählten Zeitraum
  const { data, error, loading, reload } = useAsync(() => api.listSetFacts(addDays(new Date(), -90).toISOString()), []);
  const muscles = MUSCLE_KEYS.filter((m) => m !== "ganzkoerper");

  const stats = useMemo(() => {
    if (!data) return null;
    const from = addDays(new Date(), -Number(period)).toISOString();
    const inPeriod = data.filter((f) => (f.started_at ?? "") >= from);
    const periodStats = muscleStats(inPeriod, muscles, Number(period));
    const recency = muscleStats(data, muscles, 90);
    return muscles.map((m, i) => ({ ...periodStats[i], lastTrained: recency[i].lastTrained }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, period]);

  const sortedByVolume = useMemo(() => [...(stats ?? [])].sort((a, b) => b.volume - a.volume), [stats]);

  return (
    <div className="space-y-5">
      <PageHeader title="Muskelgruppen" subtitle="Was du trainierst – und was zu kurz kommt" />
      <Segmented
        value={period}
        onChange={setPeriod}
        options={[
          { value: "7", label: "7 Tage" },
          { value: "28", label: "4 Wochen" },
          { value: "90", label: "3 Monate" },
        ]}
      />
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <PageLoader rows={3} />}
      {data && data.length === 0 && <EmptyState icon={<Activity className="h-5 w-5" />} title="Noch keine Trainingsdaten" text="Nach deinen ersten Trainings siehst du hier, welche Muskeln du wie oft trainierst." />}

      {stats && data && data.length > 0 && (
        <>
          <Card>
            <CardHeader title="Zuletzt trainiert" subtitle="Je kräftiger, desto frischer" icon={<Activity className="h-4 w-4" />} />
            <div className="grid grid-cols-2 gap-2 p-5 pt-4 sm:grid-cols-3 lg:grid-cols-4">
              {stats.map((s) => {
                const d = daysSince(s.lastTrained);
                return (
                  <div key={s.muscle} className={cn("rounded-2xl border p-3 transition", recencyClass(d))}>
                    <p className="text-sm font-semibold">{muscleLabel(s.muscle)}</p>
                    <p className="text-[11px] opacity-80">{s.lastTrained ? fmtRelativeDay(s.lastTrained) : "nicht in 90 Tagen"}</p>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3 px-5 pb-4 text-[11px] text-muted">
              <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-accent" /> ≤ 1 Tag</span>
              <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-accent/60" /> ≤ 3 Tage</span>
              <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-accent/25" /> ≤ 7 Tage</span>
              <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-accent/10" /> ≤ 14 Tage</span>
              <span className="flex items-center gap-1"><span className="h-3 w-3 rounded border border-line bg-surface-2" /> länger</span>
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Sätze pro Woche" subtitle="Sekundäre Muskeln zählen halb" />
              <div className="p-3">
                <MuscleRadar data={stats.map((s) => ({ label: muscleLabel(s.muscle), value: s.setsPerWeek }))} unit="Sätze/Woche" valueLabel="Sätze pro Woche" />
              </div>
            </Card>
            <Card>
              <CardHeader title="Volumen pro Muskelgruppe" subtitle="Gewicht × Wiederholungen" />
              <div className="p-5 pt-3">
                <BarSeries horizontal height={Math.max(220, sortedByVolume.filter((s) => s.volume > 0).length * 28)} data={sortedByVolume.filter((s) => s.volume > 0).map((s) => ({ label: muscleLabel(s.muscle), value: s.volume }))} unit="kg" valueLabel="Volumen" />
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader title="Übersicht" />
            <div className="overflow-x-auto p-5 pt-3">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-subtle">
                    <th className="pb-2 font-semibold">Muskel</th>
                    <th className="pb-2 text-right font-semibold">Einheiten/Woche</th>
                    <th className="pb-2 text-right font-semibold">Sätze/Woche</th>
                    <th className="pb-2 text-right font-semibold">Volumen</th>
                    <th className="pb-2 text-right font-semibold">Zuletzt</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedByVolume.map((s) => (
                    <tr key={s.muscle} className="border-t border-line/50">
                      <td className="py-2 font-medium">{muscleLabel(s.muscle)}</td>
                      <td className="py-2 text-right tabular-nums">{fmtNum(s.sessionsPerWeek, 1)}</td>
                      <td className={cn("py-2 text-right tabular-nums", s.setsPerWeek >= 10 ? "text-accent" : s.setsPerWeek < 4 ? "text-amber-300" : "")}>{fmtNum(s.setsPerWeek, 1)}</td>
                      <td className="py-2 text-right tabular-nums">{fmtVolume(s.volume)}</td>
                      <td className="py-2 text-right text-muted">{s.lastTrained ? fmtRelativeDay(s.lastTrained) : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-[11px] text-subtle">Orientierung: Für Muskelaufbau werden häufig ca. 10–20 Arbeitssätze pro Muskelgruppe und Woche empfohlen. Werte unter 4 sind gelb markiert.</p>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
