import { Suspense } from "react";
import { BodyView } from "./body-view";

export const metadata = { title: "Körper" };

export default function BodyPage() {
  return (
    <Suspense>
      <BodyView />
    </Suspense>
  );
}
