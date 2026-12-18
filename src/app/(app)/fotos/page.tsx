"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Columns2, ImagePlus, Lock, Trash2, X } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { Segmented } from "@/components/ui/segmented";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { PHOTO_POSES } from "@/lib/constants";
import { cn, errorMessage, fmtDate, fmtMonth, todayISO } from "@/lib/utils";

/** Bild im Browser verkleinern (spart Speicher & Upload-Zeit). */
async function compressImage(file: File, maxSize = 1600): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file; // z. B. HEIC in Browsern ohne Unterstützung
  }
}

export default function PhotosPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, error, loading, reload } = useAsync(async () => {
    const photos = await api.listPhotos();
    const urls = await api.signedUrls("progress-photos", photos.map((p) => p.storage_path));
    return { photos, urls };
  }, []);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [viewer, setViewer] = useState<api.Photo | null>(null);
  const [mode, setMode] = useState<"galerie" | "vergleich">("galerie");

  const groups = useMemo(() => {
    const m = new Map<string, api.Photo[]>();
    for (const p of data?.photos ?? []) m.set(p.taken_on.slice(0, 7), [...(m.get(p.taken_on.slice(0, 7)) ?? []), p]);
    return [...m.entries()];
  }, [data]);

  async function remove(p: api.Photo) {
    if (!(await confirm({ title: "Bild löschen?", message: "Das Bild wird dauerhaft aus deinem privaten Speicher entfernt.", confirmLabel: "Löschen", danger: true }))) return;
    try {
      await api.deletePhoto(p);
      setViewer(null);
      toast.success("Bild gelöscht");
      reload();
    } catch (e) {
      toast.error("Löschen fehlgeschlagen", errorMessage(e));
    }
  }

  return (
    <div>
      <PageHeader
        back="/profil"
        title="Fortschrittsbilder"
        subtitle={
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3 w-3" /> Privat gespeichert – nur du siehst sie
          </span>
        }
        action={
          <Button size="sm" onClick={() => setUploadOpen(true)}>
            <ImagePlus className="h-4 w-4" /> Hochladen
          </Button>
        }
      />
      {data && data.photos.length >= 2 && (
        <Segmented
          className="mb-5"
          value={mode}
          onChange={setMode}
          options={[
            { value: "galerie", label: "Galerie" },
            { value: "vergleich", label: "Vorher / Nachher" },
          ]}
        />
      )}
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <PageLoader rows={2} />}
      {data && data.photos.length === 0 && (
        <EmptyState
          icon={<Camera className="h-5 w-5" />}
          title="Noch keine Bilder"
          text="Fotografiere dich regelmäßig unter gleichen Bedingungen (Licht, Pose, Uhrzeit) – so werden Veränderungen sichtbar."
          action={<Button onClick={() => setUploadOpen(true)}>Erstes Bild hochladen</Button>}
        />
      )}

      {data && mode === "vergleich" && data.photos.length >= 2 ? (
        <Compare photos={data.photos} urls={data.urls} />
      ) : (
        <div className="space-y-6">
          {groups.map(([month, list]) => (
            <section key={month}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">{fmtMonth(`${month}-01`)}</h2>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                {list.map((p) => (
                  <button key={p.id} type="button" onClick={() => setViewer(p)} className="group relative aspect-[3/4] overflow-hidden rounded-2xl bg-surface-2">
                    {data?.urls[p.storage_path] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={data?.urls[p.storage_path]} alt={`Fortschrittsbild ${fmtDate(p.taken_on)}`} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                    )}
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 text-left text-[11px] font-medium">
                      {fmtDate(p.taken_on)} · {PHOTO_POSES[p.pose as keyof typeof PHOTO_POSES]}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {uploadOpen && (
        <UploadSheet
          onClose={() => setUploadOpen(false)}
          onDone={() => {
            setUploadOpen(false);
            toast.success("Bild gespeichert");
            reload();
          }}
        />
      )}

      {viewer && data && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/95 animate-fade-in" role="dialog" aria-modal>
          <div className="flex items-center justify-between p-4 pt-[calc(var(--safe-top)+1rem)]">
            <div>
              <p className="font-semibold">{fmtDate(viewer.taken_on)}</p>
              <p className="text-xs text-muted">
                {PHOTO_POSES[viewer.pose as keyof typeof PHOTO_POSES]}
                {viewer.note ? ` · ${viewer.note}` : ""}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="danger" size="icon" onClick={() => remove(viewer)} aria-label="Löschen">
                <Trash2 className="h-4 w-4" />
              </Button>
              <Button variant="secondary" size="icon" onClick={() => setViewer(null)} aria-label="Schließen">
                <X className="h-5 w-5" />
              </Button>
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center p-4 pb-[calc(var(--safe-bottom)+1rem)]" onClick={() => setViewer(null)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={data.urls[viewer.storage_path]} alt="" className="max-h-full max-w-full rounded-2xl object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}

function UploadSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [date, setDate] = useState(todayISO());
  const [pose, setPose] = useState("front");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Objekt-URL ist eine externe Ressource mit Cleanup
    if (!file) return setPreview(null);
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  async function upload() {
    if (!file) return setError("Bitte ein Bild auswählen.");
    if (!file.type.startsWith("image/")) return setError("Nur Bilddateien sind erlaubt.");
    setBusy(true);
    setError(null);
    try {
      const blob = await compressImage(file);
      if (blob.size > 10 * 1024 * 1024) throw new Error("Das Bild ist zu groß (max. 10 MB).");
      await api.uploadPhoto(blob, { taken_on: date, pose, note: note.trim() || null });
      onDone();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Fortschrittsbild hochladen"
      footer={
        <Button size="lg" className="w-full" loading={busy} onClick={upload} disabled={!file}>
          Speichern
        </Button>
      }
    >
      <div className="space-y-4">
        <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border border-dashed border-line bg-surface-2 text-sm text-muted">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Vorschau" className="h-full w-full object-contain" />
          ) : (
            <>
              <Camera className="h-8 w-8 text-accent" /> Foto aufnehmen oder auswählen
            </>
          )}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Datum" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
          <Select label="Ansicht" value={pose} onChange={(e) => setPose(e.target.value)}>
            {Object.entries(PHOTO_POSES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <Input label="Notiz" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="optional" />
        {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
      </div>
    </Sheet>
  );
}

function Compare({ photos, urls }: { photos: api.Photo[]; urls: Record<string, string> }) {
  const sorted = [...photos].sort((a, b) => a.taken_on.localeCompare(b.taken_on));
  const [beforeId, setBeforeId] = useState(sorted[0].id);
  const [afterId, setAfterId] = useState(sorted[sorted.length - 1].id);
  const [split, setSplit] = useState(50);
  const [style, setStyle] = useState<"slider" | "nebeneinander">("slider");
  const ref = useRef<HTMLDivElement>(null);
  const before = photos.find((p) => p.id === beforeId)!;
  const after = photos.find((p) => p.id === afterId)!;

  function onMove(clientX: number) {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    setSplit(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)));
  }

  const option = (p: api.Photo) => (
    <option key={p.id} value={p.id}>
      {fmtDate(p.taken_on)} · {PHOTO_POSES[p.pose as keyof typeof PHOTO_POSES]}
    </option>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Select label="Vorher" value={beforeId} onChange={(e) => setBeforeId(e.target.value)}>
          {sorted.map(option)}
        </Select>
        <Select label="Nachher" value={afterId} onChange={(e) => setAfterId(e.target.value)}>
          {sorted.map(option)}
        </Select>
      </div>
      <Segmented
        value={style}
        onChange={setStyle}
        options={[
          { value: "slider", label: "Schieberegler" },
          { value: "nebeneinander", label: "Nebeneinander" },
        ]}
      />
      {style === "slider" ? (
        <div
          ref={ref}
          className="relative mx-auto aspect-[3/4] max-h-[75dvh] w-full max-w-lg touch-none select-none overflow-hidden rounded-[var(--radius-card)] bg-surface-2"
          onPointerDown={(e) => {
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            onMove(e.clientX);
          }}
          onPointerMove={(e) => e.buttons && onMove(e.clientX)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={urls[after.storage_path]} alt="Nachher" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
          <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={urls[before.storage_path]} alt="Vorher" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
          </div>
          <div className="absolute inset-y-0 w-0.5 bg-accent" style={{ left: `${split}%` }}>
            <div className="absolute top-1/2 left-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-accent text-accent-fg shadow-glow">
              <Columns2 className="h-5 w-5" />
            </div>
          </div>
          <span className="absolute left-3 top-3 rounded-lg bg-black/60 px-2 py-1 text-xs">Vorher · {fmtDate(before.taken_on)}</span>
          <span className="absolute right-3 top-3 rounded-lg bg-black/60 px-2 py-1 text-xs">Nachher · {fmtDate(after.taken_on)}</span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {[before, after].map((p, i) => (
            <figure key={p.id + i} className="overflow-hidden rounded-2xl bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={urls[p.storage_path]} alt="" className="aspect-[3/4] w-full object-cover" />
              <figcaption className={cn("p-2 text-center text-xs", i === 1 && "text-accent")}>
                {i === 0 ? "Vorher" : "Nachher"} · {fmtDate(p.taken_on)}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      <p className="text-center text-xs text-muted">
        Zeitraum: {Math.round((new Date(after.taken_on).getTime() - new Date(before.taken_on).getTime()) / 86400000)} Tage
      </p>
    </div>
  );
}
