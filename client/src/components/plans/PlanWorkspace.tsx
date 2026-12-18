import clsx from "clsx";
import { ArrowLeft, CalendarDays, Check, Pencil, Target, Users, Wallet } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { AUDIENCES, EVENT_TYPES, type Brief, type PlanDetail, type PlanStatus } from "@shared/domain";
import { eventWhen, money } from "@shared/format";
import { AuditLog } from "../AuditLog";
import { Badge, Button, Modal, Spinner } from "../ui";
import { BriefForm } from "./BriefForm";
import { Drafts } from "./Drafts";
import { LaunchPanel } from "./LaunchPanel";
import { LaunchedSummary } from "./LaunchedSummary";
import { Recommendations } from "./Recommendations";
import { SafetyChecks } from "./SafetyChecks";
import { StatusBadge } from "./StatusBadge";
import { usePlan } from "./usePlan";

const STEPS = ["Brief", "Recommendations", "Drafts", "Safety checks", "Launch"];

function currentStep(detail: PlanDetail): number {
  if (detail.plan.status === "planning") return 1;
  if (detail.plan.status === "launched") return STEPS.length;
  if (detail.assets.some((a) => (detail.issues[a.id] ?? []).length > 0)) return 2;
  return detail.assets.every((a) => a.status === "approved") ? 4 : 3;
}

function Stepper({ step, status }: { step: number; status: PlanStatus }) {
  return (
    <ol className="grid grid-cols-3 gap-2 sm:grid-cols-5" aria-label="Progress">
      {STEPS.map((label, i) => {
        const done = i < step || status === "launched";
        const active = i === step && status !== "launched";
        return (
          <li key={label} aria-current={active ? "step" : undefined}>
            <div
              className={clsx("h-1 rounded-full", done ? "bg-brand-600" : active ? "bg-sand-500" : "bg-slate-200")}
            />
            <div className="mt-2 flex items-center gap-1.5 text-xs">
              {done ? (
                <Check className="size-3.5 text-brand-700" />
              ) : (
                <span className={clsx("tabular font-medium", active ? "text-sand-700" : "text-slate-400")}>
                  {i + 1}
                </span>
              )}
              <span
                className={clsx(active ? "font-medium text-slate-900" : done ? "text-slate-700" : "text-slate-400")}
              >
                {label}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function PlanWorkspace({ planId }: { planId: string }) {
  const { data, error, isLoading, act } = usePlan(planId);
  const [editingBrief, setEditingBrief] = useState(false);

  if (isLoading) return <Spinner label="Loading plan" />;
  if (error || !data) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
        <p className="font-serif text-lg font-medium text-slate-900">
          {error?.status === 404 ? "Plan not found" : "Couldn't load this plan"}
        </p>
        <p className="mt-1 text-sm text-slate-500">{error?.message}</p>
        <Link to="/" className="mt-4 inline-block text-sm font-medium text-brand-700 hover:underline">
          Back to plans
        </Link>
      </div>
    );
  }

  const { plan } = data;

  async function saveBrief(brief: Brief) {
    const result = await act("", {
      method: "PATCH",
      body: brief,
      success: "Brief updated. Recommendations refreshed.",
    });
    if (result) setEditingBrief(false);
  }

  return (
    <div className="space-y-8">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> All plans
      </Link>

      <header>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium tracking-wide text-brand-700 uppercase">
                {EVENT_TYPES[plan.eventType]} · {plan.program}
              </span>
              <StatusBadge status={plan.status} />
              {data.generator === "llm" && <Badge tone="violet">LLM copy</Badge>}
            </div>
            <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-slate-900">{plan.title}</h1>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="size-4 text-slate-400" /> {eventWhen(plan.eventDate, plan.eventTime)}
              </span>
              <span className="flex items-center gap-1.5">
                <Users className="size-4 text-slate-400" /> {AUDIENCES[plan.audience]}
              </span>
              <span className="flex items-center gap-1.5">
                <Target className="size-4 text-slate-400" /> Goal {plan.registrationGoal} registrations
              </span>
              <span className="flex items-center gap-1.5">
                <Wallet className="size-4 text-slate-400" /> {money(plan.paidBudget)} paid budget
              </span>
            </div>
          </div>
          {plan.status === "planning" && (
            <Button variant="secondary" size="sm" onClick={() => setEditingBrief(true)}>
              <Pencil className="size-3.5" /> Edit brief
            </Button>
          )}
        </div>
        <div className="mt-6">
          <Stepper step={currentStep(data)} status={plan.status} />
        </div>
      </header>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          {plan.status === "planning" && <Recommendations detail={data} act={act} />}
          {plan.status === "drafting" && (
            <>
              <LaunchPanel detail={data} act={act} />
              <SafetyChecks detail={data} />
              <Drafts detail={data} act={act} />
            </>
          )}
          {plan.status === "launched" && (
            <>
              <LaunchedSummary detail={data} />
              <Drafts detail={data} act={act} />
            </>
          )}
        </div>
        <aside className="space-y-3 xl:sticky xl:top-4 xl:self-start">
          <h2 className="font-serif text-base font-medium text-slate-900">Activity</h2>
          <AuditLog planId={plan.id} compact />
        </aside>
      </div>

      <Modal open={editingBrief} title="Edit brief" onClose={() => setEditingBrief(false)}>
        <p className="mb-4 rounded-lg bg-sand-50 px-3 py-2 text-xs text-sand-700">
          Saving changes regenerates the recommendations and resets any budget edits.
        </p>
        <BriefForm
          initial={plan}
          submitLabel="Save brief"
          onSubmit={saveBrief}
          onCancel={() => setEditingBrief(false)}
        />
      </Modal>
    </div>
  );
}
