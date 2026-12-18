import { Suspense } from "react";
import { StartTraining } from "./training/start-training";

/** Startseite = Training: anlegen, starten, fortsetzen. */
export default function HomePage() {
  return (
    <Suspense>
      <StartTraining />
    </Suspense>
  );
}
