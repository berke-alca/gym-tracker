"use client";

import { useRouter } from "next/navigation";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState, PageLoader } from "@/components/ui/feedback";
import { PlanEditor } from "@/components/plans/plan-editor";
import { useToast } from "@/components/ui/toast";

export default function NewPlanPage() {
  const router = useRouter();
  const toast = useToast();
  const { data, error, reload } = useAsync(async () => {
    const [exercises, profile] = await Promise.all([api.listExercises(), api.getProfile()]);
    return { exercises, profile };
  }, []);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Neues Training anlegen" subtitle="Name geben, Übungen hinzufügen, speichern – fertig." back="/" />
      {error && <ErrorState message={error} onRetry={reload} />}
      {!data && !error && <PageLoader rows={3} />}
      {data && (
        <PlanEditor
          exercises={data.exercises}
          defaultRest={data.profile.default_rest_seconds}
          onSaved={() => {
            toast.success("Training angelegt", "Tippe es an, um loszulegen.");
            router.replace("/");
          }}
        />
      )}
    </div>
  );
}
