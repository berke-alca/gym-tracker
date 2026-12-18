"use client";

import { getSupabase } from "@/lib/supabase/client";

/**
 * Web-Push für das Pausenende.
 * Der Server (pg_cron + Edge Function „rest-alarm“) schickt die Nachricht,
 * damit sie auch bei gesperrtem Bildschirm ankommt. Auf dem iPhone geht das
 * nur, wenn die App zum Home-Bildschirm hinzugefügt wurde (ab iOS 16.4).
 */
export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "BN4GYOLjV4unYE6lGdNYnHWa3kYSZvNY0GSYdmGhEjZHYx5SNL3OOF9LgH64Obx8fzXp48SQLIEJLfuwmIpM2Qs";

export type PushState = "unsupported" | "needs-install" | "denied" | "off" | "on";

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

function pushApis(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function getPushState(): Promise<PushState> {
  if (isIOS() && !isStandalone()) return "needs-install";
  if (!pushApis()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "off";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

function keyToBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function saveSubscription(sub: PushSubscription) {
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error("Ungültiges Push-Abo");
  const { error } = await getSupabase().rpc("save_push_subscription", { p_endpoint: json.endpoint, p_p256dh: json.keys.p256dh, p_auth: json.keys.auth });
  if (error) throw error;
}

/** Muss durch einen Tipp ausgelöst werden (iOS verlangt das). */
export async function enablePush(): Promise<PushState> {
  if (isIOS() && !isStandalone()) return "needs-install";
  if (!pushApis()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission === "denied") return "denied";
  if (permission !== "granted") return "off";
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(VAPID_PUBLIC_KEY) }));
  await saveSubscription(sub);
  return "on";
}

/** Beim App-Start: bestehendes Abo erneut melden (z. B. nach Kontowechsel). */
export async function refreshPushSubscription(): Promise<void> {
  if (!pushApis() || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await saveSubscription(sub);
}

export function pushEnabled(): boolean {
  return pushApis() && Notification.permission === "granted";
}

export async function setRestAlarm(endsAt: number, label: string): Promise<void> {
  const { error } = await getSupabase().rpc("set_rest_alarm", { p_fire_at: new Date(endsAt).toISOString(), p_label: label.slice(0, 100) });
  if (error) throw error;
}

export async function clearRestAlarm(): Promise<void> {
  const { error } = await getSupabase().rpc("clear_rest_alarm");
  if (error) throw error;
}
