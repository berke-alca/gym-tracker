# IronLog – Gym Tracker

Eine vollständige Trainings-App als PWA: Trainingspläne, Live-Training mit Vorwerten und Pausentimer, Übungsbibliothek, Körpergewicht und Maße, Kraft-Tagebuch „Meine Gewichte“ pro Maschine, Statistiken, Kalender, Muskelgruppen-Übersicht, Ziele mit automatischer Rekord-Erkennung, Verlauf und private Fortschrittsfotos. Komplett auf Deutsch, Dark Mode, mobil zuerst.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage) · Recharts · Lucide · eigener Service Worker · Vercel

---

## 1. Benötigte Zugangsdaten

Die App braucht genau **zwei Werte**, beide aus dem Supabase-Dashboard unter *Project Settings → API Keys / Data API*:

| Variable | Wert | Geheim? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Projekt-URL, z. B. `https://<ref>.supabase.co` | Nein |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Publishable Key** (`sb_publishable_…`) oder der alte `anon`-Key | Nein – er ist für den Browser gedacht. Der Schutz der Daten kommt aus den RLS-Policies. |

Für das bereits eingerichtete Projekt **gym-tracker** (Region Frankfurt, Free-Plan) stehen die Werte schon in `.env.example`.

**Niemals** in die App eintragen: den `service_role`-/Secret-Key oder das Datenbank-Passwort. Die App braucht sie nicht.

---

## 2. Lokale Installation

Voraussetzungen: Node.js ≥ 20.9, npm.

```bash
git clone https://github.com/berke-alca/gym-tracker.git
cd gym-tracker
npm install
cp .env.example .env.local      # Werte prüfen bzw. eigene eintragen
npm run dev                      # http://localhost:3000
```

Weitere Skripte:

| Befehl | Zweck |
|---|---|
| `npm run build` / `npm start` | Produktions-Build lokal testen (erst hier ist der Service Worker aktiv) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript-Prüfung |
| `npm test` | Unit-Tests (Vitest): Workout-Logik, Berechnungen, Offline-Outbox, Statistiken |
| `npm run test:db` | Datenbank-Tests gegen ein lokales PostgreSQL (siehe Abschnitt 5) |
| `npm run icons` | PWA-Icons aus `scripts/generate-icons.py` neu erzeugen (Python + Pillow) |

---

## 3. Datenbank einrichten

Alle Tabellen, Funktionen, Policies und Storage-Buckets liegen als SQL-Migrationen in `supabase/migrations/`:

1. `…_schema.sql` – Tabellen, Constraints, Row Level Security
2. `…_functions.sql` – `save_workout`, `last_performance`, `current_records`, `delete_my_account`
3. `…_storage.sql` – private Buckets `progress-photos` und `exercise-images` mit Policies
4. `…_seed_exercises.sql` – 67 Standardübungen (deutsch)
5. `…_exercise_notes.sql` – „Mein Gewicht“ und Maschinen-Notiz pro Übung
6. `…_strength_log.sql` – Kraft-Tagebuch: eigene Einträge pro Übung und Tag
7. `…_weekly_schedule.sql` – feste Trainingstage pro Wochentag
8. `…_more_exercises.sql` – 99 weitere Übungen (v. a. Beine/Po und Studio-Maschinen), insgesamt 166
9. `…_rest_alarm_push.sql` – Push-Mitteilung „Pause vorbei“ (Push-Abos, Pausen-Wecker, pg_cron alle 5 s)

**Für das Projekt „gym-tracker“ sind alle Migrationen bereits angewendet.**

Für ein neues Supabase-Projekt gibt es zwei Wege:

- **SQL-Editor:** Im Dashboard *SQL Editor* öffnen und alle Dateien **in dieser Reihenfolge** ausführen.
- **Supabase CLI:**
  ```bash
  npx supabase login
  npx supabase link --project-ref <dein-ref>
  npx supabase db push
  ```

### Pausen-Mitteilung auf dem Sperrbildschirm (optional)

Ein iPhone stoppt Web-Apps im Hintergrund – der Timer in der App kann also nicht selbst klingeln, wenn der Bildschirm aus ist. Deshalb schickt der Server am Pausenende eine Push-Mitteilung:

1. Die App speichert beim Pausenstart einen Wecker (`set_rest_alarm`).
2. `pg_cron` prüft alle 5 Sekunden und ruft nur bei fälligen Weckern die Edge Function `supabase/functions/rest-alarm` auf.
3. Die Function verschickt die Web-Push-Nachricht (VAPID).

Für ein neues Projekt: Edge Function deployen (`npx supabase functions deploy rest-alarm --no-verify-jwt`), VAPID-Schlüssel erzeugen (`npx web-push generate-vapid-keys`) und im SQL-Editor in den Vault legen:

```sql
select vault.create_secret('<public key>', 'vapid_public');
select vault.create_secret('<private key>', 'vapid_private');
select vault.create_secret('<zufälliges Token>', 'rest_alarm_token');
select vault.create_secret('https://<ref>.supabase.co', 'project_url');
```

Den öffentlichen Schlüssel als `NEXT_PUBLIC_VAPID_PUBLIC_KEY` in Vercel eintragen (ohne Eintrag wird der Schlüssel des Projekts „gym-tracker“ verwendet). Auf dem iPhone funktioniert Push nur, wenn IronLog über *Teilen → Zum Home-Bildschirm* installiert ist (iOS 16.4+); eingeschaltet wird es im Pausentimer oder unter *Profil*.

### Auth-Einstellungen (wichtig)

Unter *Authentication → URL Configuration*:

- **Site URL:** deine Produktions-URL, z. B. `https://ironlog.vercel.app`
- **Redirect URLs:** hinzufügen
  - `http://localhost:3000/auth/callback`
  - `https://<deine-domain>/auth/callback`
  - optional für Vercel-Previews: `https://*-<dein-vercel-team>.vercel.app/auth/callback`

Diese URLs werden für die Bestätigungsmail bei der Registrierung und für „Passwort vergessen“ gebraucht.

Unter *Authentication → Sign In / Providers → Email*: „Confirm email“ kann an bleiben (empfohlen). Hinweis: Der eingebaute Mail-Versand von Supabase ist im Free-Plan stark limitiert (wenige Mails pro Stunde). Für echten Betrieb unter *Authentication → Emails → SMTP Settings* einen eigenen SMTP-Anbieter eintragen.

---

## 4. Deployment auf Vercel

1. Auf [vercel.com](https://vercel.com) *Add New → Project* und das Repo `gym-tracker` importieren. Framework wird automatisch als Next.js erkannt.
2. Unter *Environment Variables* die beiden Variablen aus Abschnitt 1 für *Production* und *Preview* eintragen.
3. *Deploy* klicken.
4. Die erhaltene Domain in Supabase als **Site URL** und **Redirect URL** eintragen (Abschnitt 3).
5. Auf dem Handy die Seite öffnen und „Zum Startbildschirm hinzufügen“ wählen – die App läuft dann wie eine native App im Vollbild.

---

## 5. Tests

- **Unit-Tests:** `npm test`
- **Datenbank-Tests:** `supabase/tests/rls_and_functions.test.sql` prüft RLS-Isolation zwischen zwei Nutzern, Idempotenz von `save_workout`, Rekord-Erkennung, Storage-Policies, den Schutz gegen Fremd-IDs in Kind-Tabellen, das Löschen eines Kontos und die Sperre für nicht angemeldete Zugriffe. Ausführen gegen eine leere lokale Postgres-Instanz (≥ 15):
  ```bash
  PGHOST=localhost PGPORT=5432 PGUSER=postgres npm run test:db
  ```
  Das Skript legt eine Wegwerf-Datenbank an, simuliert `auth`/`storage` mit Stubs und spielt alle Migrationen ein. Erfolg: `ALLE DB-TESTS BESTANDEN`.

---

## 6. Architektur-Entscheidungen

**Vier Bereiche, nichts versteckt.** Die App hat genau vier Tabs: *Training* (Startseite: anlegen, starten, fortsetzen, letzte Trainings), *Gewichte* (Kraft-Tagebuch pro Maschine), *Kalender* (feste Trainingstage, Tag antippen → starten/nachtragen/ändern) und *Profil* (Körpergewicht, Fotos, Statistik, Ziele, Einstellungen). Es gibt kein „Mehr“-Menü.

**Feste Trainingstage.** `weekly_schedule` speichert pro Wochentag einen Plan oder Ruhetag. Der Kalender blendet das für heute und kommende Tage ein; einzelne Einträge in `calendar_events` gehen für ihr Datum vor (`src/lib/schedule.ts`).

**Client-Rendering + RLS statt API-Schicht.** Alle Seiten im geschützten Bereich sind Client-Komponenten, die direkt mit Supabase sprechen (`src/lib/api.ts`). Sicherheit entsteht nicht im Frontend, sondern in der Datenbank: Jede Tabelle hat RLS-Policies auf `auth.uid()`. Das hält die App einfach, schnell und offline-fähig. `src/proxy.ts` (Nachfolger der Middleware in Next.js 16) erneuert nur die Session und leitet nicht angemeldete Nutzer zum Login.

**Zusammengesetzte Fremdschlüssel.** Kind-Tabellen (z. B. `workout_sets`) referenzieren ihre Eltern über `(parent_id, user_id)`. So kann niemand eigene Zeilen an fremde Trainings oder Pläne hängen, selbst wenn er eine fremde ID kennt.

**Offline-Training ohne Datenverlust.** Ein laufendes Training liegt in `localStorage` und übersteht Reload, Absturz und Funkloch. Alle IDs (Session, Übungen, Sätze) erzeugt der Client. Beim Beenden landet das Training in einer Outbox in IndexedDB und wird über die RPC `save_workout` gesendet. Die Funktion ist **idempotent** (`ON CONFLICT (id) DO NOTHING`): Wird dasselbe Training durch Retry oder zwei Tabs doppelt gesendet, entsteht kein Duplikat. Die Outbox versucht es automatisch erneut bei „online“, beim Zurückkehren in die App und alle 30 Sekunden. Pläne, Übungen und letzte Werte werden gecacht, damit man auch offline ein Training starten kann.

**Rekorde in SQL.** `save_workout` prüft beim Speichern vier Rekordarten pro Übung: Höchstgewicht, meiste Wiederholungen, geschätztes 1RM (Epley, nur bis 12 Wdh.) und bestes Satzvolumen. Jede Verbesserung wird als eigene Zeile gespeichert (Historie); die View `current_records` liefert den aktuellen Bestwert. Neue Rekorde gibt die Funktion direkt zurück und die App zeigt pro Übung die wichtigste als Toast. Das Satzvolumen wird nur intern erfasst und in der App nicht angezeigt.

**Private Fotos.** Fortschrittsfotos liegen im privaten Bucket `progress-photos` unter `<user-id>/…`. Storage-Policies erlauben Zugriff nur, wenn der erste Ordner der eigenen User-ID entspricht. Angezeigt wird über kurzlebige Signed URLs.

**Konto löschen.** `delete_my_account()` ist bewusst `SECURITY DEFINER`, weil ein Nutzer seinen Eintrag in `auth.users` sonst nicht löschen darf. Sie löscht ausschließlich die Zeile mit `id = auth.uid()` (alle Daten hängen per `ON DELETE CASCADE` daran). Der Supabase Security Advisor meldet das als Warnung – das ist beabsichtigt.

**Service Worker** (`public/sw.js`, nur im Produktions-Build): Network-first für Seiten mit Offline-Fallback, Cache-first für die unveränderlichen `/_next/static`-Dateien, Supabase-Anfragen werden nie gecacht.

**Next.js 16 mit Cache Components.** Der geschützte Bereich rendert seine Inhalte erst im Browser (`useHydrated`), weil sie von lokaler Zeitzone, `localStorage` und Nutzerdaten abhängen. Vorgerendert wird nur die App-Hülle.

### Ordnerstruktur

```
src/
  app/(auth)/        Login, Registrierung, Passwort vergessen/neu
  app/(app)/         Geschützter Bereich (Dashboard, Pläne, Training, …)
  components/        UI-Bausteine, Layout, Workout-, Plan-, Übungs-Komponenten
  lib/api.ts         Datenzugriff (Repository-Schicht)
  lib/workout/       Live-Training: Zustand, Reducer, Berechnungen
  lib/offline/       Outbox & IndexedDB-Cache
  proxy.ts           Session-Refresh & Routenschutz
supabase/
  migrations/        SQL-Migrationen
  tests/             Datenbank-Integrationstests
public/sw.js         Service Worker
```
