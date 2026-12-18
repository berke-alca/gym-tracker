// Edge Function „rest-alarm“
// Wird von pg_cron (public.dispatch_rest_alarms) aufgerufen, sobald eine
// Satzpause abgelaufen ist, und schickt eine Push-Nachricht an alle Geräte
// des Nutzers. Fällige Wecker werden beim Abholen gelöscht → keine Dubletten.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

let config: { vapid_public: string; vapid_private: string; token: string } | null = null;

async function loadConfig() {
  if (config) return config;
  const { data, error } = await supabase.rpc("rest_alarm_config");
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.vapid_public || !row?.vapid_private || !row?.token) throw new Error("Push-Konfiguration fehlt im Vault");
  webpush.setVapidDetails("https://gym-tracker-three-xi.vercel.app", row.vapid_public, row.vapid_private);
  config = row;
  return row;
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  try {
    const cfg = await loadConfig();
    if (!safeEqual(req.headers.get("x-rest-alarm-token") ?? "", cfg.token)) {
      return new Response("Forbidden", { status: 403 });
    }

    const { data: alarms, error } = await supabase.rpc("claim_due_rest_alarms");
    if (error) throw error;
    if (!alarms?.length) return Response.json({ sent: 0 });

    const userIds = [...new Set((alarms as { user_id: string }[]).map((a) => a.user_id))];
    const { data: subs, error: subErr } = await supabase.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").in("user_id", userIds);
    if (subErr) throw subErr;

    let sent = 0;
    const stale: string[] = [];
    await Promise.all(
      (alarms as { user_id: string; label: string }[]).flatMap((alarm) =>
        (subs ?? [])
          .filter((s) => s.user_id === alarm.user_id)
          .map(async (s) => {
            const payload = JSON.stringify({
              title: "Pause vorbei 💪",
              body: alarm.label ? `Weiter geht's: ${alarm.label}` : "Weiter geht's mit dem nächsten Satz.",
              tag: "rest-timer",
              url: "/training/live",
            });
            try {
              await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60, urgency: "high" });
              sent++;
            } catch (e) {
              const code = (e as { statusCode?: number }).statusCode;
              if (code === 404 || code === 410) stale.push(s.id);
              else console.error("Push fehlgeschlagen", code, (e as Error).message);
            }
          }),
      ),
    );
    if (stale.length) await supabase.from("push_subscriptions").delete().in("id", stale);
    return Response.json({ sent, removed: stale.length });
  } catch (e) {
    console.error(e);
    return new Response("Fehler", { status: 500 });
  }
});
