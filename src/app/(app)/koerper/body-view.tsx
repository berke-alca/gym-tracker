"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/segmented";
import { WeightSection } from "./weight-section";
import { MeasurementSection } from "./measurement-section";

export function BodyView() {
  const params = useSearchParams();
  const [tab, setTab] = useState<"gewicht" | "masse">(params.get("tab") === "masse" ? "masse" : "gewicht");
  return (
    <div>
      <PageHeader title="Körpergewicht" subtitle="Gewicht und Körpermaße" back="/profil" />
      <Segmented
        className="mb-5"
        value={tab}
        onChange={setTab}
        options={[
          { value: "gewicht", label: "Körpergewicht" },
          { value: "masse", label: "Körpermaße" },
        ]}
      />
      {tab === "gewicht" ? <WeightSection /> : <MeasurementSection />}
    </div>
  );
}
