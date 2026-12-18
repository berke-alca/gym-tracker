import { Suspense } from "react";
import { StartTraining } from "./start-training";

export const metadata = { title: "Training" };

export default function TrainingPage() {
  return (
    <Suspense>
      <StartTraining />
    </Suspense>
  );
}
