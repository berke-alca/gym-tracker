import { Suspense } from "react";
import { CalendarView } from "./calendar-view";

export const metadata = { title: "Kalender" };

export default function CalendarPage() {
  return (
    <Suspense>
      <CalendarView />
    </Suspense>
  );
}
