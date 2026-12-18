import { CalendarDays, Dumbbell, NotebookPen, User, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Weitere Pfade, bei denen der Bereich als aktiv gilt */
  match: string[];
}

/**
 * Die App hat genau vier Bereiche – alles Wichtige ist mit einem Tipp
 * erreichbar, es gibt kein „Mehr“-Menü.
 */
export const NAV: NavItem[] = [
  { href: "/", label: "Training", icon: Dumbbell, match: ["/training", "/plaene", "/verlauf"] },
  { href: "/gewichte", label: "Gewichte", icon: NotebookPen, match: ["/uebungen"] },
  { href: "/kalender", label: "Kalender", icon: CalendarDays, match: [] },
  { href: "/profil", label: "Profil", icon: User, match: ["/koerper", "/fotos", "/statistiken", "/muskeln", "/ziele"] },
];

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isNavActive(pathname: string, item: NavItem) {
  return [item.href, ...item.match].some((h) => isActive(pathname, h));
}
