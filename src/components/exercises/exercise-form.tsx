"use client";

import { useEffect, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import { EQUIPMENT, EQUIPMENT_KEYS, MUSCLE_KEYS, muscleLabel } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { MusclePicker } from "./muscle-chips";
import { errorMessage } from "@/lib/utils";

/** Formular zum Anlegen/Bearbeiten einer eigenen Übung (inkl. optionalem Bild). */
export function ExerciseForm({ initial, onSaved, submitLabel = "Speichern" }: { initial?: api.Exercise; onSaved: (ex: api.Exercise) => void; submitLabel?: string }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [primary, setPrimary] = useState(initial?.primary_muscle ?? "brust");
  const [secondary, setSecondary] = useState<string[]>(initial?.secondary_muscles ?? []);
  const [equipment, setEquipment] = useState(initial?.equipment ?? "langhantel");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [imagePath, setImagePath] = useState<string | null>(initial?.image_path ?? null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (file) {
      const url = URL.createObjectURL(file);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Objekt-URL ist eine externe Ressource mit Cleanup
      setPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    if (imagePath) {
      api.signedUrls("exercise-images", [imagePath]).then((m) => setPreview(m[imagePath] ?? null)).catch(() => setPreview(null));
    } else setPreview(null);
  }, [file, imagePath]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Bitte gib einen Namen ein.");
    setSaving(true);
    setError(null);
    try {
      let path = imagePath;
      if (file) {
        if (file.size > 5 * 1024 * 1024) throw new Error("Das Bild darf höchstens 5 MB groß sein.");
        path = await api.uploadExerciseImage(file);
      }
      const payload = {
        name: name.trim(),
        primary_muscle: primary,
        secondary_muscles: secondary.filter((m) => m !== primary),
        equipment,
        description: description.trim() || null,
        image_path: path,
      };
      const saved = initial ? await api.updateExercise(initial.id, payload) : await api.createExercise(payload);
      onSaved(saved);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <Input label="Name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Schrägbank-Flys" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Hauptmuskelgruppe" value={primary} onChange={(e) => setPrimary(e.target.value)}>
          {MUSCLE_KEYS.map((m) => (
            <option key={m} value={m}>
              {muscleLabel(m)}
            </option>
          ))}
        </Select>
        <Select label="Übungstyp" value={equipment} onChange={(e) => setEquipment(e.target.value)}>
          {EQUIPMENT_KEYS.map((k) => (
            <option key={k} value={k}>
              {EQUIPMENT[k]}
            </option>
          ))}
        </Select>
      </div>
      <Field label="Sekundäre Muskeln">
        <MusclePicker value={secondary} onChange={setSecondary} exclude={primary} />
      </Field>
      <Textarea label="Beschreibung" maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ausführung, Tipps, Einstellungen am Gerät …" />
      <Field label="Bild (optional)">
        <div className="flex items-center gap-3">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Vorschau" className="h-20 w-20 rounded-2xl object-cover" />
          ) : (
            <div className="grid h-20 w-20 place-items-center rounded-2xl bg-surface-2 text-subtle">
              <ImagePlus className="h-6 w-6" />
            </div>
          )}
          <label className="cursor-pointer rounded-xl bg-surface-3 px-3 py-2 text-sm font-medium hover:bg-[#2e2e34]">
            Bild wählen
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          {(preview || imagePath) && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Bild entfernen"
              onClick={() => {
                setFile(null);
                setImagePath(null);
              }}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </Field>
      {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
      <Button type="submit" size="lg" className="w-full" loading={saving}>
        {submitLabel}
      </Button>
    </form>
  );
}
