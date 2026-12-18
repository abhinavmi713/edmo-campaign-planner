import clsx from "clsx";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useRef, useState } from "react";
import { planApprovalIssues } from "@shared/checks";
import {
  CHANNELS,
  estimatedRegistrations,
  hasFixedEstimate,
  planTotals,
  type CampaignOption,
  type PlanDetail,
} from "@shared/domain";
import { api } from "@/lib/api";
import { money } from "@shared/format";
import { useToast } from "../toast";
import { Button, Modal, ProgressBar } from "../ui";
import { ChannelIcon } from "./ChannelIcon";
import { planKey, type Act } from "./usePlan";

function parseBudget(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 1_000_000 ? n : null;
}

function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={clsx(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50",
        checked ? "bg-brand-700" : "bg-slate-300",
      )}
    >
      <span
        className={clsx(
          "inline-block size-5 rounded-full bg-white shadow transition-transform",
          checked ? "translate-x-5.5" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

function OptionCard({
  option,
  draft,
  share,
  busy,
  onDraft,
  onCommit,
  onToggle,
}: {
  option: CampaignOption;
  draft: string | undefined;
  share: number;
  busy: boolean;
  onDraft: (value: string) => void;
  onCommit: () => void;
  onToggle: (selected: boolean) => void;
}) {
  const shown = draft ?? String(option.budget);
  const parsed = parseBudget(shown);
  const preview = parsed ?? option.budget;
  const label = CHANNELS[option.channel].label;
  const fixed = hasFixedEstimate(option.channel);

  return (
    <div
      className={clsx(
        "rounded-xl border bg-white transition",
        option.selected ? "border-brand-300" : "border-slate-200 bg-white/60",
      )}
    >
      <div className="flex items-start gap-4 p-5">
        <ChannelIcon channel={option.channel} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={clsx("font-medium", option.selected ? "text-slate-900" : "text-slate-600")}>{label}</h3>
            <Toggle checked={option.selected} onChange={onToggle} label={`Include ${label}`} disabled={busy} />
          </div>
          <p className="mt-1 text-sm text-slate-700">{option.audience}</p>
          <p className="mt-1 text-sm text-slate-500">{option.reason}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3 sm:pl-[4.75rem]">
        {fixed ? (
          <span className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Budget</span>
            <span className="tabular text-sm font-medium text-slate-900">$0</span>
            <span className="text-xs text-slate-500">no media cost</span>
          </span>
        ) : (
          <label className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Budget</span>
            <span className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-slate-400">
                $
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step={50}
                aria-label={`${label} budget`}
                aria-invalid={parsed === null}
                value={shown}
                disabled={busy}
                onChange={(e) => onDraft(e.target.value)}
                onBlur={onCommit}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                className={clsx(
                  "tabular h-8 w-28 rounded-md border bg-white pr-2 pl-6 text-sm focus:ring-3 focus:outline-none",
                  parsed === null
                    ? "border-rose-400 focus:ring-rose-500/15"
                    : "border-slate-300 focus:border-brand-600 focus:ring-brand-600/15",
                )}
              />
            </span>
          </label>
        )}
        <span className="text-xs text-slate-500">
          <span className="tabular text-sm font-medium text-slate-900">
            ~{estimatedRegistrations({ ...option, budget: preview })}
          </span>{" "}
          registrations
        </span>
        <span className="text-xs text-slate-500">
          {fixed ? "Fixed estimate" : `${money(option.costPerRegistration)} per registration`}
        </span>
        {option.selected && !fixed && (
          <span className="ml-auto hidden items-center gap-2 text-xs text-slate-500 sm:flex">
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
              <span className="block h-full bg-brand-600" style={{ width: `${Math.min(100, share)}%` }} />
            </span>
            {Math.round(share)}% of spend
          </span>
        )}
      </div>
      {parsed === null && (
        <p className="px-5 pb-3 text-xs text-rose-700 sm:pl-[4.75rem]">Enter a whole dollar amount.</p>
      )}
    </div>
  );
}

export function Recommendations({ detail, act }: { detail: PlanDetail; act: Act }) {
  const { plan, options } = detail;
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [approving, setApproving] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const inflight = useRef(new Set<Promise<unknown>>());
  const saving = useRef(new Map<string, Promise<unknown>>());
  const toast = useToast();

  const effective = options.map((o) => ({ ...o, budget: parseBudget(drafts[o.id]) ?? o.budget }));
  const totals = planTotals(effective);
  const invalidDraft = options.some((o) => drafts[o.id] !== undefined && parseBudget(drafts[o.id]) === null);
  const issues = [
    ...planApprovalIssues(plan.paidBudget, effective),
    ...(invalidDraft ? ["Fix the highlighted budget before approving."] : []),
  ];
  const overBudget = totals.budget > plan.paidBudget;
  const shortfall = plan.registrationGoal - totals.registrations;
  const remaining = plan.paidBudget - totals.budget;

  function track(promise: Promise<unknown>) {
    inflight.current.add(promise);
    promise.finally(() => inflight.current.delete(promise));
    return promise;
  }

  function commit(option: CampaignOption) {
    const raw = drafts[option.id];
    const value = parseBudget(raw);
    if (raw === undefined || value === null) return Promise.resolve();
    const existing = saving.current.get(option.id);
    if (existing) return existing;
    const request = (
      value === option.budget
        ? Promise.resolve()
        : track(act(`/options/${option.id}`, { method: "PATCH", body: { budget: value } }))
    ).finally(() => {
      saving.current.delete(option.id);
      setDrafts((current) => {
        if (current[option.id] !== raw) return current;
        const next = { ...current };
        delete next[option.id];
        return next;
      });
    });
    saving.current.set(option.id, request);
    return request;
  }

  async function openConfirm() {
    if (issues.length) return;
    setPreparing(true);
    try {
      await Promise.all([...options.map(commit), ...inflight.current]);
      const latest = await api<PlanDetail>(planKey(plan.id));
      const blocking = planApprovalIssues(latest.plan.paidBudget, latest.options);
      if (blocking.length) toast("error", blocking.join(" "));
      else setConfirming(true);
    } catch (error) {
      toast("error", (error as Error).message);
    } finally {
      setPreparing(false);
    }
  }

  async function approve() {
    setApproving(true);
    const result = await act("/approve", { success: "Plan approved. Drafts are ready for review." });
    setApproving(false);
    if (result) setConfirming(false);
  }

  return (
    <>
      <div className="sticky top-14 z-10 -mx-1 rounded-xl border border-slate-200 bg-white/95 p-5 backdrop-blur lg:top-4">
        <div className="grid gap-5 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
          <div className="space-y-1.5">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">Allocated</span>
              <span className={clsx("tabular font-medium", overBudget ? "text-rose-700" : "text-slate-900")}>
                {money(totals.budget)} <span className="font-normal text-slate-400">of {money(plan.paidBudget)}</span>
              </span>
            </div>
            <ProgressBar value={totals.budget} max={plan.paidBudget} tone={overBudget ? "red" : "brand"} />
            <p className={clsx("text-xs", overBudget ? "text-rose-700" : "text-slate-500")}>
              {overBudget ? `${money(-remaining)} over budget` : `${money(remaining)} unallocated`}
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">Est. registrations</span>
              <span className="tabular font-medium text-slate-900">
                ~{totals.registrations} <span className="font-normal text-slate-400">of {plan.registrationGoal}</span>
              </span>
            </div>
            <ProgressBar value={totals.registrations} max={plan.registrationGoal} />
            <p className={clsx("text-xs", shortfall > 0 ? "text-sand-700" : "text-brand-700")}>
              {shortfall > 0 ? `~${shortfall} short of goal` : "On track for the goal"}
            </p>
          </div>
          <Button onClick={openConfirm} disabled={issues.length > 0} loading={preparing}>
            {!preparing && <CheckCircle2 className="size-4" />} Approve plan
          </Button>
        </div>
        {issues.length > 0 && (
          <ul className="mt-4 space-y-1 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {issues.map((issue) => (
              <li key={issue} className="flex items-center gap-1.5">
                <AlertTriangle className="size-3.5 shrink-0" /> {issue}
              </li>
            ))}
          </ul>
        )}
        {issues.length === 0 && shortfall > 0 && (
          <p className="mt-4 flex items-center gap-1.5 rounded-lg bg-sand-50 px-3 py-2 text-xs text-sand-700">
            <Info className="size-3.5 shrink-0" /> You can still approve, or shift budget toward lower-cost channels.
          </p>
        )}
      </div>

      <div>
        <h2 className="font-serif text-xl font-medium text-slate-900">Recommended channels</h2>
        <p className="text-sm text-slate-500">
          Switch options on or off and adjust budgets. Totals update as you type.
        </p>
      </div>

      <div className="space-y-3">
        {options.map((option, i) => (
          <OptionCard
            key={option.id}
            option={option}
            draft={drafts[option.id]}
            share={totals.budget > 0 ? (effective[i].budget / totals.budget) * 100 : 0}
            busy={approving || preparing}
            onDraft={(value) => setDrafts((d) => ({ ...d, [option.id]: value }))}
            onCommit={() => commit(option)}
            onToggle={(selected) => track(act(`/options/${option.id}`, { method: "PATCH", body: { selected } }))}
          />
        ))}
      </div>

      <Modal
        open={confirming}
        title="Approve this plan?"
        onClose={() => setConfirming(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button onClick={approve} loading={approving}>
              Approve and draft assets
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Approving locks the brief and budgets, then drafts ad copy for each selected channel, a landing page and a
          registration form.
        </p>
        <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
          {options
            .filter((o) => o.selected)
            .map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span className="flex items-center gap-2.5">
                  <ChannelIcon channel={o.channel} size="sm" />
                  {CHANNELS[o.channel].label}
                </span>
                <span className="tabular text-slate-600">
                  {money(o.budget)} · ~{o.estimatedRegistrations}
                </span>
              </li>
            ))}
          <li className="tabular flex justify-between rounded-b-xl bg-slate-50 px-4 py-2.5 font-medium">
            <span>Total</span>
            <span>
              {money(planTotals(options).budget)} · ~{planTotals(options).registrations} of {plan.registrationGoal}
            </span>
          </li>
        </ul>
      </Modal>
    </>
  );
}
