"use client";

import { memo, useState } from "react";
import { ArrowDown, ArrowUp, Check, History, MoreHorizontal, Pencil, Plus, Settings2, StickyNote, Trash2, TrendingUp, X } from "lucide-react";
import { topSet } from "@/lib/workout/calc";
import { MachineNoteSheet, machineSummary } from "@/components/exercises/machine-note-sheet";
import type { ActiveExercise, WorkoutAction } from "@/lib/workout/active";
import { suggestedValues } from "@/lib/workout/active";
import { cn, fmtNum, parseDecimal } from "@/lib/utils";

function NumInput({ value, placeholder, onChange, decimal, label, disabled }: { value: number | null; placeholder: string; onChange: (v: number | null) => void; decimal?: boolean; label: string; disabled?: boolean }) {
  // Lokaler Text-Zustand, damit "62," beim Tippen nicht verschwindet
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value === null ? "" : String(value).replace(".", ","));
  return (
    <input
      aria-label={label}
      inputMode={decimal ? "decimal" : "numeric"}
      enterKeyHint="next"
      disabled={disabled}
      value={shown}
      placeholder={placeholder}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^\d.,]/g, "");
        setText(raw);
        const n = decimal ? parseDecimal(raw) : raw === "" ? null : parseInt(raw, 10);
        if (n === null || (Number.isFinite(n) && n >= 0 && n <= 1000)) onChange(n);
      }}
      onBlur={() => setText(null)}
      className={cn(
        "h-12 w-full min-w-0 rounded-xl border bg-surface-2 text-center text-lg font-semibold tabular-nums transition placeholder:font-normal placeholder:text-subtle focus:border-accent/60 focus:outline-none",
        disabled ? "border-transparent bg-transparent text-accent" : "border-line",
      )}
    />
  );
}

/** Karte einer Übung im Live-Training: letzte Werte, Sätze, Abhaken. */
export const ExerciseCard = memo(function ExerciseCard({ ex, index, count, dispatch }: { ex: ActiveExercise; index: number; count: number; dispatch: (a: WorkoutAction) => void }) {
  const [menu, setMenu] = useState(false);
  const [notesOpen, setNotesOpen] = useState(!!ex.notes);
  const [machineOpen, setMachineOpen] = useState(false);
  const machine = machineSummary({ weight: ex.myWeight ?? null, note: ex.machineNote ?? null });
  const done = ex.sets.filter((s) => s.completed).length;
  const last = ex.lastSets;
  const lastTop = topSet(last);
  const todayTop = topSet(ex.sets.filter((s) => s.completed && !s.isWarmup && s.weight !== null && s.reps !== null).map((s) => ({ weight: s.weight!, reps: s.reps! })));
  const todayDelta = todayTop && lastTop ? Math.round((todayTop.weight - lastTop.weight) * 100) / 100 : null;


  return (
    <section className={cn("rounded-[var(--radius-card)] border bg-surface shadow-card transition", ex.completed ? "border-accent/30" : "border-line/70")}>
      <header className="flex items-start justify-between gap-2 p-4 pb-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-lg font-bold leading-tight tracking-tight">
            {ex.completed && <Check className="h-4 w-4 shrink-0 text-accent" />}
            <span className="truncate">{ex.name}</span>
          </h3>
          <p className="text-xs text-muted">
            {done} von {ex.sets.length} Sätzen
          </p>
        </div>
        <div className="relative">
          <button type="button" onClick={() => setMenu((m) => !m)} className="grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-surface-2" aria-label="Optionen">
            <MoreHorizontal className="h-5 w-5" />
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
              <div className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-2xl border border-line bg-surface-2 py-1 text-sm shadow-2xl animate-fade-in">
                {[
                  { icon: Check, label: ex.completed ? "Als offen markieren" : "Übung abschließen", act: () => dispatch({ type: "toggleExercise", exId: ex.id }) },
                  { icon: StickyNote, label: "Notiz zu heute", act: () => setNotesOpen(true) },
                  ...(ex.exerciseId ? [{ icon: Settings2, label: "Mein Gewicht & Maschine", act: () => setMachineOpen(true) }] : []),
                  { icon: ArrowUp, label: "Nach oben", act: () => dispatch({ type: "moveExercise", exId: ex.id, dir: -1 }), disabled: index === 0 },
                  { icon: ArrowDown, label: "Nach unten", act: () => dispatch({ type: "moveExercise", exId: ex.id, dir: 1 }), disabled: index === count - 1 },
                  { icon: Trash2, label: "Übung entfernen", act: () => dispatch({ type: "removeExercise", exId: ex.id }), danger: true },
                ].map((i) => (
                  <button
                    key={i.label}
                    type="button"
                    disabled={i.disabled}
                    onClick={() => {
                      i.act();
                      setMenu(false);
                    }}
                    className={cn("flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-3 disabled:opacity-40", i.danger && "text-red-300")}
                  >
                    <i.icon className="h-4 w-4" /> {i.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </header>

      {/* Letztes Training & persönliche Maschinen-Infos */}
      <div className="mx-4 mb-3 space-y-1.5 text-sm">
        <p className="flex items-center gap-2 text-muted">
          <History className="h-4 w-4 shrink-0 text-accent" />
          {last.length && lastTop ? (
            <span className="min-w-0 truncate">
              Letztes Mal: <span className="font-semibold text-fg">{fmtNum(lastTop.weight, 2)} kg × {lastTop.reps}</span>
              {last.length > 1 && (
                <span className="text-subtle">
                  {" "}
                  · letzter Satz {fmtNum(last[last.length - 1].weight, 2)} × {last[last.length - 1].reps}
                </span>
              )}
            </span>
          ) : (
            <span>Erstes Mal{ex.targetReps ? ` · Ziel ${ex.targetSets} × ${ex.targetReps}` : ""}</span>
          )}
        </p>
        {todayTop && (
          <p className="flex items-center gap-2 text-muted">
            <TrendingUp className="h-4 w-4 shrink-0 text-accent" />
            <span className="min-w-0 truncate">
              Heute: <span className="font-semibold text-fg">{fmtNum(todayTop.weight, 2)} kg × {todayTop.reps}</span>
              {todayDelta !== null && todayDelta !== 0 && (
                <span className={cn("ml-1.5 font-semibold", todayDelta > 0 ? "text-accent" : "text-sky-300")}>
                  {todayDelta > 0 ? "+" : ""}
                  {fmtNum(todayDelta, 2)} kg
                </span>
              )}
            </span>
          </p>
        )}
        {ex.exerciseId &&
          (machine ? (
            <button type="button" onClick={() => setMachineOpen(true)} className="flex w-full items-center gap-2 text-left text-muted hover:text-fg">
              <Settings2 className="h-4 w-4 shrink-0 text-accent" />
              <span className="min-w-0 truncate">
                Mein Gewicht: <span className="font-semibold text-fg">{machine}</span>
              </span>
              <Pencil className="h-3.5 w-3.5 shrink-0 text-subtle" />
            </button>
          ) : (
            <button type="button" onClick={() => setMachineOpen(true)} className="flex items-center gap-2 text-subtle hover:text-fg">
              <Plus className="h-4 w-4 shrink-0" /> Mein Gewicht / Maschine notieren
            </button>
          ))}
      </div>

      {notesOpen && (
        <div className="mx-4 mb-3">
          <input
            value={ex.notes}
            maxLength={500}
            onChange={(e) => dispatch({ type: "setExerciseNotes", exId: ex.id, notes: e.target.value })}
            placeholder="Notiz zu dieser Übung …"
            className="h-10 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm placeholder:text-subtle focus:border-accent/60 focus:outline-none"
          />
        </div>
      )}

      {/* Sätze */}
      <div className="px-2 pb-2">
        <div className="grid grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,1fr)_3rem] items-center gap-2 px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-subtle">
          <span className="text-center">Satz</span>
          <span className="text-center">kg</span>
          <span className="text-center">Wdh.</span>
          <span />
        </div>
        {ex.sets.map((s, i) => {
          const sug = suggestedValues(ex, i);
          let workNo = 0;
          for (let j = 0; j <= i; j++) if (!ex.sets[j].isWarmup) workNo++;
          return (
            <div
              key={s.id}
              className={cn(
                "group grid grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,1fr)_3rem] items-center gap-2 rounded-xl px-2 py-1 transition-colors",
                s.completed && "bg-accent/[0.07]",
              )}
            >
              <button
                type="button"
                onClick={() => dispatch({ type: "updateSet", exId: ex.id, setId: s.id, patch: { isWarmup: !s.isWarmup } })}
                className={cn("h-8 rounded-lg text-sm font-bold", s.isWarmup ? "bg-amber-400/15 text-amber-300" : "text-muted hover:bg-surface-2")}
                title="Tippen: Aufwärmsatz umschalten"
                aria-label={s.isWarmup ? "Aufwärmsatz" : `Satz ${workNo}`}
              >
                {s.isWarmup ? "W" : workNo}
              </button>
              <NumInput label={`Gewicht Satz ${i + 1}`} decimal value={s.weight} placeholder={sug.weight !== null ? fmtNum(sug.weight, 2) : "0"} onChange={(v) => dispatch({ type: "updateSet", exId: ex.id, setId: s.id, patch: { weight: v } })} />
              <NumInput label={`Wiederholungen Satz ${i + 1}`} value={s.reps} placeholder={sug.reps !== null ? String(sug.reps) : "0"} onChange={(v) => dispatch({ type: "updateSet", exId: ex.id, setId: s.id, patch: { reps: v } })} />
              <button
                type="button"
                onClick={() => dispatch({ type: "toggleSet", exId: ex.id, setId: s.id })}
                className={cn(
                  "grid h-12 w-12 place-items-center rounded-xl transition active:scale-90",
                  s.completed ? "bg-accent text-accent-fg animate-pop" : "bg-surface-3 text-subtle hover:text-fg",
                )}
                aria-label={s.completed ? "Satz nicht erledigt" : "Satz erledigt"}
                aria-pressed={s.completed}
              >
                <Check className="h-5 w-5" strokeWidth={3} />
              </button>
            </div>
          );
        })}
        <div className="mt-1 flex gap-2 px-2 pb-2">
          <button type="button" onClick={() => dispatch({ type: "addSet", exId: ex.id })} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-surface-2 text-sm font-medium text-muted hover:text-fg">
            <Plus className="h-4 w-4" /> Satz hinzufügen
          </button>
          {ex.sets.length > 0 && (
            <button
              type="button"
              onClick={() => dispatch({ type: "removeSet", exId: ex.id, setId: ex.sets[ex.sets.length - 1].id })}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-surface-2 px-3 text-sm font-medium text-muted hover:text-red-300"
              aria-label="Letzten Satz entfernen"
            >
              <X className="h-4 w-4" /> Satz
            </button>
          )}
        </div>
      </div>
      {machineOpen && ex.exerciseId && (
        <MachineNoteSheet
          open
          onClose={() => setMachineOpen(false)}
          exerciseId={ex.exerciseId}
          exerciseName={ex.name}
          initial={{ weight: ex.myWeight ?? null, note: ex.machineNote ?? null }}
          onSaved={(info) => dispatch({ type: "setMachineInfo", exerciseId: ex.exerciseId!, weight: info.weight, note: info.note })}
        />
      )}
    </section>
  );
});
