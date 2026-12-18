"use client";

import { useParams, useRouter } from "next/navigation";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState, PageLoader } from "@/components/ui/feedback";
import { PlanEditor } from "@/components/plans/plan-editor";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { errorMessage } from "@/lib/utils";

export default function EditPlanPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { data, error, reload } = useAsync(async () => {
    const [plan, exercises, profile] = await Promise.all([api.getPlan(id), api.listExercises(), api.getProfile()]);
    return { plan, exercises, profile };
  }, [id]);
  const confirm = useConfirm();

  async function remove() {
    if (!data) return;
    const ok = await confirm({ title: `„${data.plan.name}“ löschen?`, message: "Das Training wird gelöscht. Bereits absolvierte Trainings bleiben im Verlauf und in deinen Gewichten erhalten.", confirmLabel: "Löschen", danger: true });
    if (!ok) return;
    try {
      await api.deletePlan(id);
      toast.success("Training gelöscht");
      router.replace("/");
    } catch (e) {
      toast.error("Löschen fehlgeschlagen", errorMessage(e));
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Training bearbeiten" back="/" />
      {error && <ErrorState message={error} onRetry={reload} />}
      {!data && !error && <PageLoader rows={3} />}
      {data && (
        <PlanEditor
          initial={data.plan}
          exercises={data.exercises}
          defaultRest={data.profile.default_rest_seconds}
          onSaved={() => {
            toast.success("Gespeichert");
            router.replace("/");
          }}
        />
      )}
      {data && (
        <div className="mt-8 flex flex-col items-center gap-2 border-t border-line/60 pt-6">
          <Link href={`/plaene/${id}`} className="text-[15px] font-semibold text-muted hover:text-fg">
            Verlauf & Details dieses Trainings
          </Link>
          <button type="button" onClick={remove} className="inline-flex items-center gap-2 py-2 text-[15px] font-semibold text-red-300 hover:text-red-200">
            <Trash2 className="h-4 w-4" /> Training löschen
          </button>
        </div>
      )}
    </div>
  );
}
