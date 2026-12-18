"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { errorMessage } from "@/lib/utils";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Das Passwort muss mindestens 8 Zeichen lang sein.");
    if (password !== password2) return setError("Die Passwörter stimmen nicht überein.");
    setLoading(true);
    const { data, error } = await getSupabase().auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: name.trim() },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    setLoading(false);
    if (error) return setError(errorMessage(error));
    if (data.session) {
      // E-Mail-Bestätigung ist im Projekt deaktiviert -> direkt angemeldet
      router.replace("/");
      router.refresh();
    } else {
      setSent(true);
    }
  }

  if (sent) {
    return (
      <Card className="p-6 text-center">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-accent/15 text-accent">
          <MailCheck className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold">Fast geschafft!</h1>
        <p className="mt-2 text-sm text-muted">
          Wir haben dir eine E-Mail an <span className="text-fg">{email}</span> geschickt. Klicke auf den Link darin, um dein Konto zu bestätigen.
        </p>
        <Link href="/login" className="mt-6 inline-block text-sm font-semibold text-accent">
          Zur Anmeldung
        </Link>
      </Card>
    );
  }

  return (
    <Card className="p-6">
      <h1 className="text-2xl font-bold tracking-tight">Konto erstellen</h1>
      <p className="mt-1 text-sm text-muted">Starte jetzt mit deinem Trainingstagebuch.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <Input label="Name" autoComplete="nickname" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Wie sollen wir dich nennen?" />
        <Input label="E-Mail" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input label="Passwort" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} hint="Mindestens 8 Zeichen" />
        <Input label="Passwort wiederholen" type="password" autoComplete="new-password" required value={password2} onChange={(e) => setPassword2(e.target.value)} />
        {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Registrieren
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-muted">
        Schon ein Konto?{" "}
        <Link href="/login" className="font-semibold text-accent">
          Anmelden
        </Link>
      </p>
    </Card>
  );
}
