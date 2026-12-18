"use client";

import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ExerciseForm } from "@/components/exercises/exercise-form";
import { useToast } from "@/components/ui/toast";

export default function NewExercisePage() {
  const router = useRouter();
  const toast = useToast();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Neue Übung" back="/uebungen" />
      <Card className="p-5">
        <ExerciseForm
          submitLabel="Übung anlegen"
          onSaved={(ex) => {
            toast.success("Übung angelegt", ex.name);
            router.replace(`/uebungen/${ex.id}`);
          }}
        />
      </Card>
    </div>
  );
}
