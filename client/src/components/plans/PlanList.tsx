import clsx from "clsx";
import { ArrowUpRight, CalendarDays, Megaphone, Plus, Search, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { EVENT_TYPES, type PlanStatus, type PlanSummary } from "@shared/domain";
import { longDate, money, timestamp } from "@shared/format";
import { EmptyState, PageHeader, ProgressBar, Spinner, Stat } from "../ui";
import { ChannelIcon } from "./ChannelIcon";
import { StatusBadge } from "./StatusBadge";

const FILTERS: { key: PlanStatus | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "planning", label: "Planning" },
  { key: "drafting", label: "In review" },
  { key: "launched", label: "Launched" },
];

const newPlanClass =
  "inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-900 px-4 text-sm font-medium text-white transition hover:bg-brand-800";

export function PlanList() {
  const { data, error, isLoading } = useSWR<{ plans: PlanSummary[] }>("/api/plans", fetcher);
  const [filter, setFilter] = useState<PlanStatus | "all">("all");
  const [search, setSearch] = useState("");
  const plans = useMemo(() => data?.plans ?? [], [data]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plans.filter(
      (p) => (filter === "all" || p.status === filter) && (!q || `${p.title} ${p.program}`.toLowerCase().includes(q)),
    );
  }, [plans, filter, search]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: plans.length };
    for (const p of plans) c[p.status] = (c[p.status] ?? 0) + 1;
    return c;
  }, [plans]);

  const live = plans.filter((p) => p.status === "launched");

  return (
    <div>
      <PageHeader
        eyebrow="Connected University · Admissions marketing"
        title="Campaign plans"
        description="Turn an event brief into approved, ready-to-launch campaigns."
        actions={
          <Link to="/plans/new" className={newPlanClass}>
            <Plus className="size-4" /> New plan
          </Link>
        }
      />

      {isLoading && <Spinner label="Loading plans" />}
      {error && <p className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error.message}</p>}

      {data && plans.length === 0 && (
        <EmptyState
          icon={<Megaphone className="size-6" />}
          title="Plan your first event campaign"
          body="Start from a brief, or open the assistant and say “Plan a webinar for the Online MBA on Jan 14 with $4,000”."
          action={
            <Link to="/plans/new" className={newPlanClass}>
              <Plus className="size-4" /> Create a plan
            </Link>
          }
        />
      )}

      {plans.length > 0 && (
        <>
          <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Plans in progress" value={(counts.planning ?? 0) + (counts.drafting ?? 0)} />
            <Stat label="Awaiting review" value={counts.drafting ?? 0} sub="Drafts to approve" />
            <Stat label="Live campaigns" value={live.length} tone={live.length ? "good" : "plain"} />
            <Stat
              label="Budget launched"
              value={money(live.reduce((s, p) => s + p.selectedBudget, 0))}
              sub={`Est. ${live.reduce((s, p) => s + p.estimatedRegistrations, 0)} registrations`}
            />
          </div>

          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div
              className="flex max-w-full overflow-x-auto rounded-lg border border-slate-200 bg-white p-0.5 [scrollbar-width:none]"
              role="tablist"
              aria-label="Filter plans"
            >
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  role="tab"
                  aria-selected={filter === f.key}
                  onClick={() => setFilter(f.key)}
                  className={clsx(
                    "rounded-md px-3 py-1.5 text-sm whitespace-nowrap transition",
                    filter === f.key ? "bg-brand-900 font-medium text-white" : "text-slate-600 hover:text-slate-900",
                  )}
                >
                  {f.label}
                  <span className={clsx("ml-1.5 text-xs", filter === f.key ? "text-brand-300" : "text-slate-400")}>
                    {counts[f.key] ?? 0}
                  </span>
                </button>
              ))}
            </div>
            <label className="relative ml-auto w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search plans"
                aria-label="Search plans"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm placeholder:text-slate-400 focus:border-brand-600 focus:ring-3 focus:ring-brand-600/15 focus:outline-none"
              />
            </label>
          </div>

          {visible.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
              No plans match this view.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((plan) => (
                <PlanCard key={plan.id} plan={plan} />
              ))}
            </div>
          )}
        </>
      )}

      {plans.length > 0 && (
        <p className="mt-8 flex items-center gap-2 text-xs text-slate-500">
          <Sparkles className="size-3.5 text-sand-500" />
          Tip: the assistant can create, approve and launch plans from plain language.
        </p>
      )}
    </div>
  );
}

function progressFor(plan: PlanSummary) {
  if (plan.status === "planning") {
    return {
      label: "Budget allocated",
      value: plan.selectedBudget,
      max: plan.paidBudget,
      text: `${money(plan.selectedBudget)} of ${money(plan.paidBudget)}`,
      tone: plan.selectedBudget > plan.paidBudget ? ("red" as const) : ("brand" as const),
    };
  }
  if (plan.status === "drafting") {
    return {
      label: "Assets approved",
      value: plan.assetsApproved,
      max: plan.assetsTotal,
      text: `${plan.assetsApproved} of ${plan.assetsTotal}`,
      tone: "brand" as const,
    };
  }
  return {
    label: "Estimated vs goal",
    value: plan.estimatedRegistrations,
    max: plan.registrationGoal,
    text: `~${plan.estimatedRegistrations} of ${plan.registrationGoal}`,
    tone: "brand" as const,
  };
}

function PlanCard({ plan }: { plan: PlanSummary }) {
  const progress = progressFor(plan);
  return (
    <Link
      to={`/plans/${plan.id}`}
      className="group flex flex-col rounded-xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg hover:shadow-brand-900/5 focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:outline-none"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-brand-700">{EVENT_TYPES[plan.eventType]}</span>
        <StatusBadge status={plan.status} />
      </div>
      <h2 className="mt-2 font-serif text-lg leading-snug font-medium text-slate-900">{plan.title}</h2>
      <p className="text-sm text-slate-500">{plan.program}</p>

      <div className="mt-4 flex items-center gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <CalendarDays className="size-3.5 text-slate-400" /> {longDate(plan.eventDate).replace(/^\w+, /, "")}
        </span>
        <span className="tabular">{money(plan.paidBudget)} budget</span>
      </div>

      <div className="mt-auto pt-5">
        <div className="mb-1.5 flex justify-between text-xs">
          <span className="text-slate-500">{progress.label}</span>
          <span className="tabular font-medium text-slate-800">{progress.text}</span>
        </div>
        <ProgressBar value={progress.value} max={progress.max} tone={progress.tone} />
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
          <div className="flex -space-x-1">
            {plan.channels.map((c) => (
              <span key={c} className="rounded-full ring-2 ring-white">
                <ChannelIcon channel={c} size="sm" />
              </span>
            ))}
          </div>
          <span className="flex items-center gap-1 text-xs text-slate-400 group-hover:text-brand-700">
            {plan.status === "launched" && plan.launchedAt ? `Launched ${timestamp(plan.launchedAt)}` : "Open"}
            <ArrowUpRight className="size-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
