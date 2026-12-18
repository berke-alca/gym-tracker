"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { clearLocalData } from "@/lib/offline/store";

interface AuthState {
  user: User | null;
  ready: boolean;
}

const AuthContext = createContext<AuthState>({ user: null, ready: false });

/**
 * Hält den angemeldeten Nutzer im React-Kontext. Die Sitzung kommt aus
 * dem lokalen Speicher – funktioniert also auch offline.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<AuthState>({ user: null, ready: false });

  useEffect(() => {
    const sb = getSupabase();
    sb.auth.getSession().then(({ data }) => {
      setState({ user: data.session?.user ?? null, ready: true });
      if (!data.session && navigator.onLine) router.replace("/login");
    });
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      setState({ user: session?.user ?? null, ready: true });
      if (event === "SIGNED_OUT") {
        void clearLocalData();
        router.replace("/login");
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [router]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
