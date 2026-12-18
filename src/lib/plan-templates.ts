/** Vorlagen für neue Trainingspläne – verweisen per Name auf Standardübungen. */
export interface PlanTemplate {
  key: string;
  name: string;
  description: string;
  color: string;
  exercises: { name: string; sets: number; reps: number; rest: number }[];
}

export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    key: "push",
    name: "Push",
    description: "Brust, Schultern, Trizeps",
    color: "lime",
    exercises: [
      { name: "Bankdrücken", sets: 4, reps: 8, rest: 150 },
      { name: "Schrägbankdrücken (Kurzhantel)", sets: 3, reps: 10, rest: 120 },
      { name: "Schulterdrücken (Kurzhantel)", sets: 3, reps: 10, rest: 120 },
      { name: "Seitheben", sets: 3, reps: 15, rest: 60 },
      { name: "Trizepsdrücken am Kabel", sets: 3, reps: 12, rest: 60 },
    ],
  },
  {
    key: "pull",
    name: "Pull",
    description: "Rücken, Bizeps, hintere Schulter",
    color: "sky",
    exercises: [
      { name: "Klimmzüge", sets: 4, reps: 8, rest: 150 },
      { name: "Langhantelrudern", sets: 3, reps: 10, rest: 120 },
      { name: "Latziehen", sets: 3, reps: 12, rest: 90 },
      { name: "Face Pulls", sets: 3, reps: 15, rest: 60 },
      { name: "Langhantel-Curls", sets: 3, reps: 10, rest: 60 },
    ],
  },
  {
    key: "legs",
    name: "Legs",
    description: "Beine & Gesäß",
    color: "orange",
    exercises: [
      { name: "Kniebeugen", sets: 4, reps: 6, rest: 180 },
      { name: "Rumänisches Kreuzheben (RDL)", sets: 3, reps: 10, rest: 120 },
      { name: "Beinpresse", sets: 3, reps: 12, rest: 90 },
      { name: "Beinbeuger liegend", sets: 3, reps: 12, rest: 60 },
      { name: "Wadenheben stehend", sets: 4, reps: 15, rest: 60 },
    ],
  },
  {
    key: "upper",
    name: "Upper Body",
    description: "Oberkörper komplett",
    color: "violet",
    exercises: [
      { name: "Bankdrücken", sets: 4, reps: 8, rest: 150 },
      { name: "Langhantelrudern", sets: 4, reps: 8, rest: 150 },
      { name: "Schulterdrücken (Kurzhantel)", sets: 3, reps: 10, rest: 90 },
      { name: "Latziehen", sets: 3, reps: 10, rest: 90 },
      { name: "Hammer-Curls", sets: 2, reps: 12, rest: 60 },
      { name: "Trizepsdrücken am Kabel", sets: 2, reps: 12, rest: 60 },
    ],
  },
  {
    key: "lower",
    name: "Lower Body",
    description: "Unterkörper & Rumpf",
    color: "amber",
    exercises: [
      { name: "Kreuzheben", sets: 3, reps: 5, rest: 180 },
      { name: "Bulgarian Split Squats", sets: 3, reps: 10, rest: 90 },
      { name: "Beinstrecker", sets: 3, reps: 12, rest: 60 },
      { name: "Hip Thrust", sets: 3, reps: 10, rest: 90 },
      { name: "Beinheben hängend", sets: 3, reps: 12, rest: 60 },
    ],
  },
  {
    key: "full",
    name: "Full Body",
    description: "Ganzkörper – ideal 2–3× pro Woche",
    color: "emerald",
    exercises: [
      { name: "Kniebeugen", sets: 3, reps: 8, rest: 150 },
      { name: "Bankdrücken", sets: 3, reps: 8, rest: 150 },
      { name: "Rudern am Kabel (sitzend)", sets: 3, reps: 10, rest: 90 },
      { name: "Schulterdrücken (Kurzhantel)", sets: 3, reps: 10, rest: 90 },
      { name: "Plank", sets: 3, reps: 45, rest: 60 },
    ],
  },
];
