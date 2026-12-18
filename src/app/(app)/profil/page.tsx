"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, LogOut, Save, Trash2, User } from "lucide-react";
import * as api from "@/lib/api";
import { getSupabase } from "@/lib/supabase/client";
import { useAsync } from "@/lib/hooks/use-async";
import { useAuth } from "@/components/providers/auth-provider";
import { useSync } from "@/components/providers/sync-provider";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { ErrorState, PageLoader } from "@/components/ui/feedback";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { errorMessage, parseDecimal, todayISO } from "@/lib/utils";

export default function ProfilePage() {
  const router = useRouter();
  const { user } = useAuth();
  const { pending, syncNow } = useSync();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, error, reload } = useAsync(api.getProfile, []);
  const [form, setForm] = useState({ display_name: "", height_cm: "", birth_date: "", gender: "", weekly_workout_goal: "3", default_rest_seconds: "90" });
  const [saving, setSaving] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    if (!data) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Formular wird einmalig aus geladenen Daten befüllt
    setForm({
      display_name: data.display_name ?? "",
      height_cm: data.height_cm?.toString().replace(".", ",") ?? "",
      birth_date: data.birth_date ?? "",
      gender: data.gender ?? "",
      weekly_workout_goal: String(data.weekly_workout_goal),
      default_rest_seconds: String(data.default_rest_seconds),
    });
  }, [data]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const height = form.height_cm ? parseDecimal(form.height_cm) : null;
    if (height !== null && (height < 50 || height > 260)) return toast.error("Ungültige Körpergröße");
    const weekly = Number(form.weekly_workout_goal);
    const rest = Number(form.default_rest_seconds);
    if (!(weekly >= 0 && weekly <= 14)) return toast.error("Wochenziel muss zwischen 0 und 14 liegen");
    if (!(rest >= 0 && rest <= 900)) return toast.error("Pause muss zwischen 0 und 900 Sekunden liegen");
    setSaving(true);
    try {
      await api.updateProfile({
        display_name: form.display_name.trim() || null,
        height_cm: height,
        birth_date: form.birth_date || null,
        gender: form.gender || null,
        weekly_workout_goal: weekly,
        default_rest_seconds: rest,
      });
      toast.success("Profil gespeichert");
      reload();
    } catch (err) {
      toast.error("Speichern fehlgeschlagen", errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    if (pending > 0) {
      await syncNow();
    }
    const stillPending = pending > 0 && !navigator.onLine;
    const ok = await confirm({
      title: "Abmelden?",
      message: stillPending ? `Achtung: ${pending} Training(s) sind noch nicht synchronisiert und gehen beim Abmelden verloren. Verbinde dich zuerst mit dem Internet.` : "Lokale Daten auf diesem Gerät werden entfernt.",
      confirmLabel: "Abmelden",
      danger: stillPending,
    });
    if (!ok) return;
    await getSupabase().auth.signOut();
    router.replace("/login");
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Profil" subtitle={user?.email} />
      {error && <ErrorState message={error} onRetry={reload} />}
      {!data && !error && <PageLoader rows={3} />}
      {data && (
        <Card>
          <CardHeader title="Persönliche Daten" icon={<User className="h-4 w-4" />} />
          <form onSubmit={save} className="space-y-4 p-5">
            <Input label="Name" maxLength={60} value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Körpergröße" inputMode="decimal" suffix="cm" value={form.height_cm} onChange={(e) => setForm({ ...form, height_cm: e.target.value })} />
              <Input label="Geburtsdatum" type="date" max={todayISO()} value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} />
            </div>
            <Select label="Geschlecht" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
              <option value="">Keine Angabe</option>
              <option value="maennlich">Männlich</option>
              <option value="weiblich">Weiblich</option>
              <option value="divers">Divers</option>
            </Select>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Trainings pro Woche (Ziel)" type="number" min={0} max={14} value={form.weekly_workout_goal} onChange={(e) => setForm({ ...form, weekly_workout_goal: e.target.value })} />
              <Input label="Standard-Pause" type="number" min={0} max={900} step={15} suffix="Sek." value={form.default_rest_seconds} onChange={(e) => setForm({ ...form, default_rest_seconds: e.target.value })} />
            </div>
            <Button type="submit" size="lg" className="w-full" loading={saving}>
              <Save className="h-4 w-4" /> Speichern
            </Button>
          </form>
        </Card>
      )}

      <Card className="divide-y divide-line/60">
        <button type="button" onClick={() => setPwOpen(true)} className="flex w-full items-center gap-3 p-4 text-left text-sm font-medium hover:bg-surface-2">
          <KeyRound className="h-4 w-4 text-muted" /> Passwort ändern
        </button>
        <button type="button" onClick={logout} className="flex w-full items-center gap-3 p-4 text-left text-sm font-medium hover:bg-surface-2">
          <LogOut className="h-4 w-4 text-muted" /> Abmelden
        </button>
        <button type="button" onClick={() => setDeleteOpen(true)} className="flex w-full items-center gap-3 p-4 text-left text-sm font-medium text-red-300 hover:bg-surface-2">
          <Trash2 className="h-4 w-4" /> Konto löschen
        </button>
      </Card>

      {pwOpen && <PasswordSheet onClose={() => setPwOpen(false)} />}
      {deleteOpen && <DeleteSheet onClose={() => setDeleteOpen(false)} />}
    </div>
  );
}

function PasswordSheet({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (pw.length < 8) return setError("Mindestens 8 Zeichen.");
    if (pw !== pw2) return setError("Die Passwörter stimmen nicht überein.");
    setBusy(true);
    const { error } = await getSupabase().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    toast.success("Passwort geändert");
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title="Passwort ändern" footer={<Button size="lg" className="w-full" loading={busy} onClick={save}>Speichern</Button>}>
      <div className="space-y-4">
        <Input label="Neues Passwort" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <Input label="Wiederholen" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
      </div>
    </Sheet>
  );
}

function DeleteSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    try {
      await api.deleteAccount();
      toast.success("Konto gelöscht");
      router.replace("/login");
    } catch (e) {
      toast.error("Löschen fehlgeschlagen", errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Konto endgültig löschen"
      footer={
        <Button variant="danger" size="lg" className="w-full" disabled={text !== "LÖSCHEN"} loading={busy} onClick={remove}>
          Konto und alle Daten löschen
        </Button>
      }
    >
      <p className="text-sm text-muted">Alle Trainings, Pläne, Körperdaten, Bilder und Ziele werden unwiderruflich gelöscht.</p>
      <Input className="mt-4" label='Zur Bestätigung "LÖSCHEN" eingeben' value={text} onChange={(e) => setText(e.target.value)} />
    </Sheet>
  );
}
