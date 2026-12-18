"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Library, Plus, Search } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { MuscleChip } from "@/components/exercises/muscle-chips";
import { filterExercises } from "@/components/exercises/exercise-picker";
import { EQUIPMENT_KEYS, MUSCLE_KEYS, equipmentLabel, muscleLabel } from "@/lib/constants";

export default function ExercisesPage() {
  const { data, error, loading, reload } = useAsync(api.listExercises, []);
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState("");
  const [equipment, setEquipment] = useState("");
  const [scope, setScope] = useState<"alle" | "eigene">("alle");

  const filtered = useMemo(() => {
    const list = filterExercises(data ?? [], q, muscle, equipment);
    return scope === "eigene" ? list.filter((e) => e.user_id) : list;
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
        title="Übungsbibliothek"
        subtitle={data ? `${data.length} Übungen` : undefined}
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
          <Segmented value={scope} onChange={setScope} options={[{ value: "alle", label: "Alle" }, { value: "eigene", label: "Eigene" }]} />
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
        <EmptyState icon={<Library className="h-5 w-5" />} title="Keine Übungen gefunden" text={scope === "eigene" ? "Du hast noch keine eigenen Übungen angelegt." : "Passe Suche oder Filter an."} />
      )}

      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.muscle} className="animate-fade-in">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">
              {muscleLabel(g.muscle)} <span className="text-subtle/70">· {g.items.length}</span>
            </h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {g.items.map((ex) => (
                <Link key={ex.id} href={`/uebungen/${ex.id}`} className="rounded-2xl border border-line/70 bg-surface p-4 transition hover:border-line hover:bg-surface-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold leading-tight">{ex.name}</p>
                    {ex.user_id && <span className="shrink-0 rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">Eigene</span>}
                  </div>
                  <p className="mt-1 text-xs text-muted">{equipmentLabel(ex.equipment)}</p>
                  {ex.secondary_muscles.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {ex.secondary_muscles.slice(0, 3).map((m) => (
                        <MuscleChip key={m} muscle={m} />
                      ))}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
