"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { errorMessage } from "@/lib/utils";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(params.get("fehler") ? "Der Link ist ungültig oder abgelaufen." : null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError(errorMessage(error));
      setLoading(false);
      return;
    }
    const next = params.get("weiter");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
    router.refresh();
  }

  return (
    <Card className="p-6">
      <h1 className="text-2xl font-bold tracking-tight">Willkommen zurück</h1>
      <p className="mt-1 text-sm text-muted">Melde dich an, um weiterzutrainieren.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <Input label="E-Mail" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input label="Passwort" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Anmelden
        </Button>
      </form>
      <div className="mt-5 flex items-center justify-between text-sm">
        <Link href="/passwort-vergessen" className="text-muted hover:text-fg">
          Passwort vergessen?
        </Link>
        <Link href="/registrieren" className="font-semibold text-accent">
          Konto erstellen
        </Link>
      </div>
    </Card>
  );
}
