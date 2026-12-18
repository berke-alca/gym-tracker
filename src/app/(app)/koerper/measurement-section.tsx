"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Ruler, Trash2, X } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { TrendChart } from "@/components/charts";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { MEASUREMENT_FIELDS, type MeasurementKey } from "@/lib/constants";
import { errorMessage, fmtDate, fmtDateShort, fmtNum, parseDecimal, todayISO } from "@/lib/utils";

interface CustomValue {
  label: string;
  value: number;
}

function customOf(m: api.Measurement): CustomValue[] {
  return Array.isArray(m.custom) ? (m.custom as unknown as CustomValue[]).filter((c) => c && typeof c.label === "string") : [];
}

export function MeasurementSection() {
  const { data, error, loading, reload } = useAsync(api.listMeasurements, []);
  const confirm = useConfirm();
  const toast = useToast();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<api.Measurement | null>(null);
  const [metric, setMetric] = useState<string>("waist");

  const customLabels = useMemo(() => Array.from(new Set((data ?? []).flatMap((m) => customOf(m).map((c) => c.label)))), [data]);

  const chart = useMemo(() => {
    const list = [...(data ?? [])].reverse();
    return list
      .map((m) => {
        const v = metric.startsWith("custom:") ? customOf(m).find((c) => c.label === metric.slice(7))?.value : (m[metric as MeasurementKey] as number | null);
        return { label: fmtDateShort(m.date), value: v === undefined || v === null ? null : Number(v) };
      })
      .filter((p) => p.value !== null);
  }, [data, metric]);

  async function remove(m: api.Measurement) {
    if (!(await confirm({ title: "Messung löschen?", message: fmtDate(m.date), confirmLabel: "Löschen", danger: true }))) return;
    try {
      await api.deleteMeasurement(m.id);
      reload();
    } catch (e) {
      toast.error("Löschen fehlgeschlagen", errorMessage(e));
    }
  }

  const latest = data?.[0];
  const previous = data?.[1];

  return (
    <div className="space-y-5">
      <Button
        size="lg"
        className="w-full sm:w-auto"
        onClick={() => {
          setEditing(null);
          setFormOpen(true);
        }}
      >
        <Plus className="h-5 w-5" /> Neue Messung
      </Button>

      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <PageLoader rows={3} />}
      {data && data.length === 0 && <EmptyState icon={<Ruler className="h-5 w-5" />} title="Noch keine Körpermaße" text="Miss regelmäßig (z. B. alle 2–4 Wochen) mit einem Maßband – immer an derselben Stelle." />}

      {latest && (
        <Card>
          <CardHeader title="Aktuelle Maße" subtitle={`Stand ${fmtDate(latest.date)}`} icon={<Ruler className="h-4 w-4" />} />
          <div className="grid grid-cols-2 gap-2 p-5 pt-4 sm:grid-cols-3 lg:grid-cols-4">
            {MEASUREMENT_FIELDS.filter((f) => latest[f.key] !== null).map((f) => {
              const v = Number(latest[f.key]);
              const p = previous?.[f.key];
              const diff = p !== null && p !== undefined ? v - Number(p) : null;
              return (
                <div key={f.key} className="rounded-2xl bg-surface-2 p-3">
                  <p className="text-[11px] text-muted">{f.label}</p>
                  <p className="text-lg font-bold tabular-nums">
                    {fmtNum(v, 1)} <span className="text-xs font-normal text-muted">cm</span>
                  </p>
                  {diff !== null && diff !== 0 && <p className="text-[11px] text-subtle">{`${diff > 0 ? "+" : ""}${fmtNum(diff, 1)} cm`}</p>}
                </div>
              );
            })}
            {customOf(latest).map((c) => (
              <div key={c.label} className="rounded-2xl bg-surface-2 p-3">
                <p className="text-[11px] text-muted">{c.label}</p>
                <p className="text-lg font-bold tabular-nums">
                  {fmtNum(c.value, 1)} <span className="text-xs font-normal text-muted">cm</span>
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {data && data.length > 0 && (
        <Card>
          <CardHeader title="Entwicklung" />
          <div className="px-5 pt-4">
            <Select value={metric} onChange={(e) => setMetric(e.target.value)} className="h-10 max-w-xs text-sm">
              {MEASUREMENT_FIELDS.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
              {customLabels.map((l) => (
                <option key={l} value={`custom:${l}`}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
          <div className="p-5 pt-3">{chart.length >= 1 ? <TrendChart data={chart} unit="cm" valueLabel="Umfang" /> : <p className="py-10 text-center text-sm text-muted">Für dieses Maß gibt es noch keine Werte.</p>}</div>
        </Card>
      )}

      {data && data.length > 0 && (
        <Card>
          <CardHeader title="Alle Messungen" />
          <ul className="divide-y divide-line/60 px-5 pb-2 pt-2">
            {data.map((m) => {
              const filled = MEASUREMENT_FIELDS.filter((f) => m[f.key] !== null).length + customOf(m).length;
              return (
                <li key={m.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{fmtDate(m.date)}</p>
                    <p className="text-xs text-muted">
                      {filled} Werte{m.note ? ` · ${m.note}` : ""}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Bearbeiten"
                    onClick={() => {
                      setEditing(m);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-danger" aria-label="Löschen" onClick={() => remove(m)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {formOpen && (
        <MeasurementForm
          initial={editing}
          suggestions={customLabels}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false);
            toast.success("Messung gespeichert");
            reload();
          }}
        />
      )}
    </div>
  );
}

function MeasurementForm({ initial, suggestions, onClose, onSaved }: { initial: api.Measurement | null; suggestions: string[]; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(initial?.date ?? todayISO());
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {};
    for (const f of MEASUREMENT_FIELDS) {
      const x = initial?.[f.key];
      v[f.key] = x === null || x === undefined ? "" : String(x).replace(".", ",");
    }
    return v;
  });
  const [custom, setCustom] = useState<{ label: string; value: string }[]>(() =>
    initial ? customOf(initial).map((c) => ({ label: c.label, value: String(c.value).replace(".", ",") })) : suggestions.map((l) => ({ label: l, value: "" })),
  );
  const [note, setNote] = useState(initial?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    const row: Record<string, number | null> = {};
    for (const f of MEASUREMENT_FIELDS) {
      const raw = values[f.key];
      const n = raw ? parseDecimal(raw) : null;
      if (raw && (n === null || n < 1 || n > 300)) return setError(`${f.label}: Bitte einen Wert zwischen 1 und 300 cm eingeben.`);
      row[f.key] = n;
    }
    const customClean: CustomValue[] = [];
    for (const c of custom) {
      if (!c.label.trim() || !c.value) continue;
      const n = parseDecimal(c.value);
      if (n === null || n < 1 || n > 300) return setError(`${c.label}: Ungültiger Wert.`);
      customClean.push({ label: c.label.trim().slice(0, 40), value: n });
    }
    if (Object.values(row).every((v) => v === null) && customClean.length === 0) return setError("Bitte mindestens einen Wert eintragen.");
    setSaving(true);
    try {
      await api.saveMeasurement({ date, ...row, custom: customClean as unknown as api.Measurement["custom"], note: note.trim() || null }, initial?.id);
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
      title={initial ? "Messung bearbeiten" : "Neue Messung"}
      footer={
        <Button size="lg" className="w-full" onClick={save} loading={saving}>
          Speichern
        </Button>
      }
    >
      <div className="space-y-4">
        <Input label="Datum" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          {MEASUREMENT_FIELDS.map((f) => (
            <Input key={f.key} label={f.label} inputMode="decimal" suffix="cm" value={values[f.key]} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} />
          ))}
        </div>
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Weitere Maße</p>
          <div className="space-y-2">
            {custom.map((c, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={c.label}
                  maxLength={40}
                  placeholder="Bezeichnung, z. B. Unterarm"
                  onChange={(e) => setCustom((cs) => cs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                  className="h-11 flex-1 rounded-xl border border-line bg-surface-2 px-3 text-sm focus:border-accent/60 focus:outline-none"
                />
                <input
                  value={c.value}
                  inputMode="decimal"
                  placeholder="cm"
                  onChange={(e) => setCustom((cs) => cs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                  className="h-11 w-24 rounded-xl border border-line bg-surface-2 px-3 text-center text-sm focus:border-accent/60 focus:outline-none"
                />
                <Button variant="ghost" size="icon" className="h-11" aria-label="Entfernen" onClick={() => setCustom((cs) => cs.filter((_, j) => j !== i))}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
            {custom.length < 20 && (
              <Button variant="secondary" size="sm" onClick={() => setCustom((cs) => [...cs, { label: "", value: "" }])}>
                <Plus className="h-4 w-4" /> Maß hinzufügen
              </Button>
            )}
          </div>
        </div>
        <Input label="Notiz" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
      </div>
    </Sheet>
  );
}
