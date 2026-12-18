"use client";

import { useParams, useRouter } from "next/navigation";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ErrorState, PageLoader } from "@/components/ui/feedback";
import { ExerciseForm } from "@/components/exercises/exercise-form";
import { useToast } from "@/components/ui/toast";

export default function EditExercisePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { data, error, reload } = useAsync(() => api.getExercise(id), [id]);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Übung bearbeiten" back={`/uebungen/${id}`} />
      {error && <ErrorState message={error} onRetry={reload} />}
      {!data && !error && <PageLoader rows={2} />}
      {data && !data.user_id && <ErrorState message="Standardübungen können nicht bearbeitet werden. Lege stattdessen eine eigene Übung an." />}
      {data?.user_id && (
        <Card className="p-5">
          <ExerciseForm
            initial={data}
            onSaved={() => {
              toast.success("Übung gespeichert");
              router.replace(`/uebungen/${id}`);
            }}
          />
        </Card>
      )}
    </div>
  );
}
