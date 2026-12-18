import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Proxy (früher "Middleware"): läuft vor jeder Seitenanfrage.
 * 1. Erneuert die Supabase-Sitzung (Cookies), falls das Token abläuft.
 * 2. Leitet nicht angemeldete Nutzer auf /login um.
 *
 * Wichtig: Das ist nur eine "optimistische" Prüfung für die Navigation.
 * Die eigentliche Datensicherheit garantiert Row Level Security in der DB.
 */
const PUBLIC_PATHS = ["/login", "/registrieren", "/passwort-vergessen", "/auth", "/offline"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  let isLoggedIn = false;
  try {
    const { data } = await supabase.auth.getClaims();
    isLoggedIn = Boolean(data?.claims?.sub);
  } catch {
    // Netzwerkfehler: im Zweifel durchlassen, der Client prüft erneut.
    isLoggedIn = request.cookies.getAll().some((c) => c.name.startsWith("sb-"));
  }

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!isLoggedIn && !isPublic) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/login";
    redirect.search = pathname === "/" ? "" : `?weiter=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(redirect);
  }

  if (isLoggedIn && (pathname === "/login" || pathname === "/registrieren")) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/";
    redirect.search = "";
    return NextResponse.redirect(redirect);
  }

  return response;
}

export const config = {
  // Statische Dateien, Icons, Manifest und Service Worker auslassen
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|sw.js|manifest.webmanifest|robots.txt|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
