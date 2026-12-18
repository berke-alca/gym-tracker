import {
  Activity,
  BarChart3,
  CalendarDays,
  Camera,
  ClipboardList,
  Dumbbell,
  History,
  Home,
  Library,
  NotebookPen,
  Scale,
  Target,
  User,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_MAIN: NavItem[] = [
  { href: "/", label: "Start", icon: Home },
  { href: "/kalender", label: "Kalender", icon: CalendarDays },
  { href: "/training", label: "Training", icon: Dumbbell },
  { href: "/gewichte", label: "Meine Gewichte", icon: NotebookPen },
  { href: "/plaene", label: "Trainingspläne", icon: ClipboardList },
  { href: "/uebungen", label: "Übungen", icon: Library },
  { href: "/verlauf", label: "Verlauf", icon: History },
];

export const NAV_PROGRESS: NavItem[] = [
  { href: "/statistiken", label: "Statistiken", icon: BarChart3 },
  { href: "/muskeln", label: "Muskelgruppen", icon: Activity },
  { href: "/koerper", label: "Körper", icon: Scale },
  { href: "/ziele", label: "Ziele & Rekorde", icon: Target },
  { href: "/fotos", label: "Fortschrittsbilder", icon: Camera },
];

export const NAV_ACCOUNT: NavItem[] = [{ href: "/profil", label: "Profil", icon: User }];

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
