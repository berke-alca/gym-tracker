/** Anzeige-Namen für die Schlüssel aus der Datenbank. */

export const MUSCLE_GROUPS = {
  brust: "Brust",
  ruecken: "Rücken",
  unterer_ruecken: "Unterer Rücken",
  schultern: "Schultern",
  nacken: "Nacken",
  bizeps: "Bizeps",
  trizeps: "Trizeps",
  unterarme: "Unterarme",
  bauch: "Bauch",
  gesaess: "Gesäß",
  quadrizeps: "Quadrizeps",
  beinbeuger: "Beinbeuger",
  waden: "Waden",
  adduktoren: "Adduktoren",
  ganzkoerper: "Ganzkörper",
} as const;

export type MuscleGroup = keyof typeof MUSCLE_GROUPS;
export const MUSCLE_KEYS = Object.keys(MUSCLE_GROUPS) as MuscleGroup[];

export function muscleLabel(key: string | null | undefined): string {
  if (!key) return "–";
  return MUSCLE_GROUPS[key as MuscleGroup] ?? key;
}

export const EQUIPMENT = {
  langhantel: "Langhantel",
  kurzhantel: "Kurzhantel",
  maschine: "Maschine",
  kabelzug: "Kabelzug",
  koerpergewicht: "Körpergewicht",
  kettlebell: "Kettlebell",
  sz_stange: "SZ-Stange",
  smith_maschine: "Smith-Maschine",
  widerstandsband: "Widerstandsband",
  sonstiges: "Sonstiges",
} as const;

export type Equipment = keyof typeof EQUIPMENT;
export const EQUIPMENT_KEYS = Object.keys(EQUIPMENT) as Equipment[];

export function equipmentLabel(key: string | null | undefined): string {
  if (!key) return "–";
  return EQUIPMENT[key as Equipment] ?? key;
}

export const PLAN_COLORS = {
  lime: { label: "Lime", dot: "bg-lime-400", text: "text-lime-300", ring: "ring-lime-400/40", soft: "bg-lime-400/10" },
  sky: { label: "Himmelblau", dot: "bg-sky-400", text: "text-sky-300", ring: "ring-sky-400/40", soft: "bg-sky-400/10" },
  violet: { label: "Violett", dot: "bg-violet-400", text: "text-violet-300", ring: "ring-violet-400/40", soft: "bg-violet-400/10" },
  orange: { label: "Orange", dot: "bg-orange-400", text: "text-orange-300", ring: "ring-orange-400/40", soft: "bg-orange-400/10" },
  rose: { label: "Rosé", dot: "bg-rose-400", text: "text-rose-300", ring: "ring-rose-400/40", soft: "bg-rose-400/10" },
  amber: { label: "Bernstein", dot: "bg-amber-400", text: "text-amber-300", ring: "ring-amber-400/40", soft: "bg-amber-400/10" },
  emerald: { label: "Smaragd", dot: "bg-emerald-400", text: "text-emerald-300", ring: "ring-emerald-400/40", soft: "bg-emerald-400/10" },
} as const;

export type PlanColor = keyof typeof PLAN_COLORS;
export const PLAN_COLOR_KEYS = Object.keys(PLAN_COLORS) as PlanColor[];

export function planColor(key: string | null | undefined) {
  return PLAN_COLORS[(key as PlanColor) ?? "lime"] ?? PLAN_COLORS.lime;
}

export const RECORD_TYPES = {
  max_gewicht: "Höchstes Gewicht",
  max_wiederholungen: "Meiste Wiederholungen",
  geschaetztes_1rm: "Geschätztes 1RM",
} as const;
/** Rekordarten, die in der App angezeigt werden (Satzvolumen wird nur intern erfasst). */
export const VISIBLE_RECORD_TYPES = Object.keys(RECORD_TYPES) as (keyof typeof RECORD_TYPES)[];
export type RecordType = keyof typeof RECORD_TYPES;

export const GOAL_TYPES = {
  koerpergewicht: { label: "Körpergewicht", unit: "kg" },
  uebung_gewicht: { label: "Gewicht bei einer Übung", unit: "kg" },
  uebung_wiederholungen: { label: "Wiederholungen bei einer Übung", unit: "Wdh." },
  trainings_pro_monat: { label: "Trainings pro Monat", unit: "Trainings" },
  trainings_pro_woche: { label: "Trainings pro Woche", unit: "Trainings" },
  individuell: { label: "Individuelles Ziel", unit: "" },
} as const;
export type GoalType = keyof typeof GOAL_TYPES;

export const MEASUREMENT_FIELDS = [
  { key: "chest", label: "Brust" },
  { key: "waist", label: "Bauch / Taille" },
  { key: "hips", label: "Hüfte" },
  { key: "shoulders", label: "Schultern" },
  { key: "neck", label: "Nacken" },
  { key: "arm_left", label: "Oberarm links" },
  { key: "arm_right", label: "Oberarm rechts" },
  { key: "thigh_left", label: "Oberschenkel links" },
  { key: "thigh_right", label: "Oberschenkel rechts" },
  { key: "calf_left", label: "Wade links" },
  { key: "calf_right", label: "Wade rechts" },
] as const;
export type MeasurementKey = (typeof MEASUREMENT_FIELDS)[number]["key"];

export const PHOTO_POSES = {
  front: "Vorne",
  seite: "Seite",
  ruecken: "Rücken",
  sonstige: "Sonstige",
} as const;
