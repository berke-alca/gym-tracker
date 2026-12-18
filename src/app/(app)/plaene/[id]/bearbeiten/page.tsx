"use client";

import { useParams, useRouter } from "next/navigation";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState, PageLoader } from "@/components/ui/feedback";
import { PlanEditor } from "@/components/plans/plan-editor";
import { useToast } from "@/components/ui/toast";

export default function EditPlanPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { data, error, reload } = useAsync(async () => {
    const [plan, exercises, profile] = await Promise.all([api.getPlan(id), api.listExercises(), api.getProfile()]);
    return { plan, exercises, profile };
  }, [id]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Plan bearbeiten" back={`/plaene/${id}`} />
      {error && <ErrorState message={error} onRetry={reload} />}
      {!data && !error && <PageLoader rows={3} />}
      {data && (
        <PlanEditor
          initial={data.plan}
          exercises={data.exercises}
          defaultRest={data.profile.default_rest_seconds}
          onSaved={() => {
            toast.success("Plan gespeichert");
            router.replace(`/plaene/${id}`);
          }}
        />
      )}
    </div>
  );
}
