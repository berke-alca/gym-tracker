"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, Library, Plus, Search } from "lucide-react";
import { fmtNum } from "@/lib/utils";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { filterExercises } from "@/components/exercises/exercise-picker";
import { EQUIPMENT_KEYS, MUSCLE_KEYS, equipmentLabel, muscleLabel } from "@/lib/constants";

export default function ExercisesPage() {
  const { data, error, loading, reload } = useAsync(async () => {
    const [exercises, notes] = await Promise.all([api.listExercises(), api.listExerciseNotes()]);
    return { exercises, notes };
  }, []);
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState("");
  const [equipment, setEquipment] = useState("");
  const [scope, setScope] = useState<"alle" | "notiert" | "eigene">("alle");

  const filtered = useMemo(() => {
    const list = filterExercises(data?.exercises ?? [], q, muscle, equipment);
    if (scope === "eigene") return list.filter((e) => e.user_id);
    if (scope === "notiert") return list.filter((e) => data?.notes[e.id]);
    return list;
  }, [data, q, muscle, equipment, scope]);

  // Gruppiert nach Hauptmuskel
  const groups = useMemo(() => {
    const m = new Map<string, api.Exercise[]>();
    for (const e of filtered) m.set(e.primary_muscle, [...(m.get(e.primary_muscle) ?? []), e]);
    return MUSCLE_KEYS.filter((k) => m.has(k)).map((k) => ({ muscle: k, items: m.get(k)! }));
  }, [filtered]);

  return (
    <div>
      <PageHeader
        title="Übungen & Maschinen"
        subtitle="Tippe eine Übung an, um dein Gewicht zu notieren"
        action={
          <Link href="/uebungen/neu">
            <Button size="sm">
              <Plus className="h-4 w-4" /> Neue Übung
            </Button>
          </Link>
        }
      />
      <div className="mb-5 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Suchen …"
            className="h-12 w-full rounded-2xl border border-line bg-surface-2 pl-11 pr-4 text-[15px] placeholder:text-subtle focus:border-accent/60 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented value={scope} onChange={setScope} options={[
              { value: "alle", label: "Alle" },
              { value: "notiert", label: "Mit Gewicht" },
              { value: "eigene", label: "Eigene" },
            ]} />
          <Select value={muscle} onChange={(e) => setMuscle(e.target.value)} className="h-10 w-auto min-w-40 text-sm">
            <option value="">Alle Muskeln</option>
            {MUSCLE_KEYS.map((m) => (
              <option key={m} value={m}>
                {muscleLabel(m)}
              </option>
            ))}
          </Select>
          <Select value={equipment} onChange={(e) => setEquipment(e.target.value)} className="h-10 w-auto min-w-40 text-sm">
            <option value="">Alle Typen</option>
            {EQUIPMENT_KEYS.map((k) => (
              <option key={k} value={k}>
                {equipmentLabel(k)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <PageLoader rows={5} />}
      {data && filtered.length === 0 && (
        <EmptyState icon={<Library className="h-5 w-5" />} title="Keine Übungen gefunden" text={
            scope === "eigene"
              ? "Du hast noch keine eigenen Übungen angelegt."
              : scope === "notiert"
                ? "Öffne eine Übung und trage unter „Mein Gewicht“ ein, was du schaffst."
                : "Passe Suche oder Filter an."
          } />
      )}

      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.muscle} className="animate-fade-in">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">
              {muscleLabel(g.muscle)} <span className="text-subtle/70">· {g.items.length}</span>
            </h2>
            <div className="overflow-hidden rounded-[var(--radius-card)] border border-line/70 bg-surface">
              {g.items.map((ex, idx) => {
                const note = data?.notes[ex.id];
                return (
                  <Link key={ex.id} href={`/uebungen/${ex.id}`} className={`flex items-center gap-3 px-4 py-3.5 transition hover:bg-surface-2 ${idx > 0 ? "border-t border-line/60" : ""}`}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">
                        {ex.name}
                        {ex.user_id && <span className="ml-2 rounded-full bg-sky-400/15 px-2 py-0.5 align-middle text-[10px] font-semibold text-sky-300">Eigene</span>}
                      </p>
                      <p className="truncate text-sm text-muted">{note?.note ?? equipmentLabel(ex.equipment)}</p>
                    </div>
                    {note?.weight != null && <span className="shrink-0 text-lg font-bold tabular-nums text-accent">{fmtNum(note.weight, 2)} kg</span>}
                    <ChevronRight className="h-5 w-5 shrink-0 text-subtle" />
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
