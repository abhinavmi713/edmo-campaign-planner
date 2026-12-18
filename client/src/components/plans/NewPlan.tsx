import { ArrowLeft, Sparkles } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { mutate } from "swr";
import { api } from "@/lib/api";
import type { Brief, PlanDetail } from "@shared/domain";
import { useToast } from "../toast";
import { Card, PageHeader } from "../ui";
import { BriefForm } from "./BriefForm";

export function NewPlan() {
  const navigate = useNavigate();
  const toast = useToast();

  async function create(brief: Brief) {
    try {
      const detail = await api<PlanDetail>("/api/plans", { method: "POST", body: brief });
      await mutate("/api/plans");
      toast("success", `${detail.options.length} channels recommended.`);
      navigate(`/plans/${detail.plan.id}`);
    } catch (error) {
      toast("error", (error as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> All plans
      </Link>
      <PageHeader
        eyebrow="Step 1 of 5"
        title="New event brief"
        description="Describe the event. You'll get 4–6 recommended channels with budgets and estimated registrations."
      />
      <Card className="p-6">
        <BriefForm submitLabel="Get recommendations" onSubmit={create} onCancel={() => navigate("/")} />
      </Card>
      <p className="flex items-center gap-2 text-xs text-slate-500">
        <Sparkles className="size-3.5 text-sand-500" /> Prefer plain language? Open the assistant and describe the
        event.
      </p>
    </div>
  );
}
