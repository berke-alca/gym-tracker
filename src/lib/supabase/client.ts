"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export type TypedClient = SupabaseClient<Database>;

let client: TypedClient | null = null;

/**
 * Supabase-Client für den Browser (Singleton).
 * Die Sitzung wird in Cookies gespeichert, damit auch der Server
 * (proxy.ts) erkennt, ob jemand angemeldet ist.
 */
export function getSupabase(): TypedClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      throw new Error(
        "Supabase ist nicht konfiguriert: NEXT_PUBLIC_SUPABASE_URL und NEXT_PUBLIC_SUPABASE_ANON_KEY fehlen (siehe README).",
      );
    }
    client = createBrowserClient<Database>(url, key);
  }
  return client;
}
