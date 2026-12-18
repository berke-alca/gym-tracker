"use client";

import Link from "next/link";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { errorMessage } from "@/lib/utils";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/auth/passwort-neu`,
    });
    setLoading(false);
    if (error) return setError(errorMessage(error));
    setSent(true);
  }

  return (
    <Card className="p-6">
      {sent ? (
        <div className="text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-accent/15 text-accent">
            <MailCheck className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold">E-Mail verschickt</h1>
          <p className="mt-2 text-sm text-muted">Falls ein Konto mit dieser Adresse existiert, erhältst du gleich einen Link zum Zurücksetzen deines Passworts.</p>
        </div>
      ) : (
        <>
          <h1 className="text-2xl font-bold tracking-tight">Passwort vergessen</h1>
          <p className="mt-1 text-sm text-muted">Gib deine E-Mail-Adresse ein. Wir schicken dir einen Link zum Zurücksetzen.</p>
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <Input label="E-Mail" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
            <Button type="submit" size="lg" className="w-full" loading={loading}>
              Link senden
            </Button>
          </form>
        </>
      )}
      <p className="mt-5 text-center text-sm">
        <Link href="/login" className="text-muted hover:text-fg">
          Zurück zur Anmeldung
        </Link>
      </p>
    </Card>
  );
}
