import { Suspense } from "react";
import { GoalsView } from "./goals-view";

export const metadata = { title: "Ziele & Rekorde" };

export default function GoalsPage() {
  return (
    <Suspense>
      <GoalsView />
    </Suspense>
  );
}
