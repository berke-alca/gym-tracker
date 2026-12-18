"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/utils";

export default function NewPasswordPage() {
  const router = useRouter();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Das Passwort muss mindestens 8 Zeichen lang sein.");
    if (password !== password2) return setError("Die Passwörter stimmen nicht überein.");
    setLoading(true);
    const { error } = await getSupabase().auth.updateUser({ password });
    setLoading(false);
    if (error) return setError(errorMessage(error));
    toast.success("Passwort geändert");
    router.replace("/");
    router.refresh();
  }

  return (
    <Card className="p-6">
      <h1 className="text-2xl font-bold tracking-tight">Neues Passwort</h1>
      <p className="mt-1 text-sm text-muted">Lege ein neues Passwort für dein Konto fest.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <Input label="Neues Passwort" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} hint="Mindestens 8 Zeichen" />
        <Input label="Passwort wiederholen" type="password" autoComplete="new-password" required value={password2} onChange={(e) => setPassword2(e.target.value)} />
        {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Passwort speichern
        </Button>
      </form>
    </Card>
  );
}
