import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

/** UUID v4 – im Browser über crypto.randomUUID, sonst Fallback. */
export function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

// ---------------------------------------------------------------------
// Zahlen
// ---------------------------------------------------------------------
const nf1 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });

export function fmtNum(n: number | null | undefined, digits: 0 | 1 | 2 = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "–";
  return (digits === 0 ? nf0 : digits === 1 ? nf1 : nf2).format(n);
}

export function fmtKg(n: number | null | undefined): string {
  return n === null || n === undefined ? "–" : `${fmtNum(n, 2)} kg`;
}

/** Volumen kompakt: 12.345 kg → "12,3 t" */
export function fmtVolume(kg: number | null | undefined): string {
  if (!kg) return "0 kg";
  if (kg >= 10000) return `${fmtNum(kg / 1000, 1)} t`;
  return `${fmtNum(kg, 0)} kg`;
}

/** Deutsche Eingaben wie "62,5" akzeptieren. */
export function parseDecimal(value: string): number | null {
  const cleaned = value.replace(/\s/g, "").replace(",", ".");
  if (cleaned === "") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

// ---------------------------------------------------------------------
// Datum & Zeit (lokale Zeitzone, Woche beginnt am Montag)
// ---------------------------------------------------------------------
export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

/** "2026-12-18" → Date (lokale Mitternacht) */
export function fromISODate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export function startOfWeek(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (r.getDay() + 6) % 7; // Montag = 0
  r.setDate(r.getDate() - day);
  return r;
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** ISO-Kalenderwoche */
export function isoWeek(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

const dfShort = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit" });
const dfMedium = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short", year: "numeric" });
const dfLong = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long" });
const dfWeekday = new Intl.DateTimeFormat("de-DE", { weekday: "short" });
const dfMonth = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" });
const dfTime = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });

const asDate = (d: Date | string) => (typeof d === "string" ? (d.length === 10 ? fromISODate(d) : new Date(d)) : d);

export const fmtDateShort = (d: Date | string) => dfShort.format(asDate(d));
export const fmtDate = (d: Date | string) => dfMedium.format(asDate(d));
export const fmtDateLong = (d: Date | string) => dfLong.format(asDate(d));
export const fmtWeekday = (d: Date | string) => dfWeekday.format(asDate(d));
export const fmtMonth = (d: Date | string) => dfMonth.format(asDate(d));
export const fmtTime = (d: Date | string) => dfTime.format(asDate(d));

/** Sekunden → "1:05:09" bzw. "05:09" */
export function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Sekunden → "1 Std. 5 Min." */
export function fmtDuration(totalSeconds: number | null | undefined): string {
  if (!totalSeconds) return "0 Min.";
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.round((totalSeconds % 3600) / 60);
  if (h === 0) return `${m} Min.`;
  return m === 0 ? `${h} Std.` : `${h} Std. ${m} Min.`;
}

/** "vor 3 Tagen", "heute", "gestern" */
export function fmtRelativeDay(d: Date | string, now = new Date()): string {
  const date = asDate(d);
  const a = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diff = Math.round((b - a) / 86400000);
  if (diff === 0) return "heute";
  if (diff === 1) return "gestern";
  if (diff === -1) return "morgen";
  if (diff > 1) return `vor ${diff} Tagen`;
  return `in ${-diff} Tagen`;
}

export function errorMessage(err: unknown): string {
  if (!err) return "Unbekannter Fehler";
  if (typeof err === "string") return err;
  if (err instanceof Error) return translateError(err.message);
  if (typeof err === "object" && "message" in err) return translateError(String((err as { message: unknown }).message));
  return "Unbekannter Fehler";
}

/** Häufige englische Fehlermeldungen von Supabase übersetzen. */
export function translateError(msg: string): string {
  const map: [RegExp, string][] = [
    [/invalid login credentials/i, "E-Mail oder Passwort ist falsch."],
    [/email not confirmed/i, "Bitte bestätige zuerst deine E-Mail-Adresse."],
    [/user already registered/i, "Für diese E-Mail existiert bereits ein Konto."],
    [/password should be at least/i, "Das Passwort ist zu kurz (mind. 8 Zeichen)."],
    [/weak.?password|password is known to be weak/i, "Dieses Passwort ist zu unsicher. Bitte wähle ein anderes."],
    [/rate limit|too many requests/i, "Zu viele Versuche. Bitte warte kurz."],
    [/failed to fetch|network ?error|load failed/i, "Keine Verbindung zum Server. Prüfe deine Internetverbindung."],
    [/duplicate key value.*exercises_user_name_uq/i, "Eine Übung mit diesem Namen existiert bereits."],
    [/duplicate key value.*body_weight_entries/i, "Für dieses Datum gibt es bereits einen Eintrag."],
    [/duplicate key value.*body_measurements/i, "Für dieses Datum gibt es bereits Messwerte."],
    [/violates check constraint/i, "Ein Wert liegt außerhalb des erlaubten Bereichs."],
    [/jwt expired|invalid jwt|not authenticated|nicht angemeldet/i, "Deine Sitzung ist abgelaufen. Bitte melde dich erneut an."],
    [/new password should be different/i, "Das neue Passwort muss sich vom alten unterscheiden."],
    [/same_password/i, "Das neue Passwort muss sich vom alten unterscheiden."],
  ];
  for (const [re, de] of map) if (re.test(msg)) return de;
  return msg;
}
