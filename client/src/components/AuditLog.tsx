import clsx from "clsx";
import { History } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { ROLE_LABELS, type AuditEntry } from "@shared/domain";
import { money, timestamp } from "@shared/format";
import { Badge, Button, Card, EmptyState, Spinner } from "./ui";

const ACTIONS: Record<string, { label: string; tone: "slate" | "blue" | "green" | "amber" | "red" | "violet" }> = {
  "plan.created": { label: "Created plan", tone: "slate" },
  "brief.edited": { label: "Edited brief", tone: "slate" },
  "option.edited": { label: "Edited option", tone: "slate" },
  "plan.approved": { label: "Approved plan", tone: "blue" },
  "plan.reopened": { label: "Reopened plan", tone: "amber" },
  "asset.edited": { label: "Edited asset", tone: "slate" },
  "asset.regenerated": { label: "Regenerated asset", tone: "violet" },
  "asset.approved": { label: "Approved asset", tone: "green" },
  "asset.approval_blocked": { label: "Approval blocked", tone: "red" },
  "plan.launched": { label: "Launched", tone: "green" },
  "access.denied": { label: "Access denied", tone: "red" },
};

const FIELD_LABELS: Record<string, string> = {
  title: "Title",
  eventType: "Event type",
  program: "Program",
  eventDate: "Date",
  eventTime: "Time",
  audience: "Audience",
  registrationGoal: "Goal",
  paidBudget: "Paid budget",
  budget: "Budget",
  selected: "Selected",
  submitLabel: "Submit label",
  fields: "Fields",
  status: "Status",
  version: "Version",
};

const MONEY_FIELDS = new Set(["budget", "paidBudget"]);

function fieldLabel(key: string) {
  return FIELD_LABELS[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
}

function show(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "empty";
  if (Array.isArray(value)) return value.filter(Boolean).join(" | ") || "empty";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (MONEY_FIELDS.has(key) && typeof value === "number") return money(value);
  return String(value);
}

function isChange(value: unknown): value is { from: unknown; to: unknown } {
  return typeof value === "object" && value !== null && "from" in value && "to" in value;
}

function describe(entry: AuditEntry): string[] {
  const d = entry.detail ?? {};
  switch (entry.action) {
    case "plan.created":
      return [`Paid budget ${money(Number(d.budget))}`];
    case "plan.approved":
      return [
        `${(d.channels as string[]).join(", ")}`,
        `${money(Number(d.budget))} · ~${d.estimatedRegistrations} of ${d.goal} registrations`,
      ];
    case "plan.reopened":
      return [`Discarded ${d.discardedAssets} drafts`];
    case "asset.regenerated":
      return [`Version ${(d.version as { from: number; to: number }).from} → ${(d.version as { to: number }).to}`];
    case "asset.approval_blocked":
      return d.issues as string[];
    case "plan.launched":
      return [
        `${(d.items as string[]).length} items live · ${money(Number(d.budget))}`,
        (d.items as string[]).join(", "),
      ];
    case "access.denied":
      return [`Tried ${entry.item ?? "the planner"}`];
    default:
      return Object.entries(d).map(([key, value]) =>
        isChange(value)
          ? `${fieldLabel(key)}: ${show(key, value.from)} → ${show(key, value.to)}`
          : key === "approvalReset"
            ? "Approval reset"
            : `${fieldLabel(key)}: ${show(key, value)}`,
      );
  }
}

function itemLabel(entry: AuditEntry) {
  if (entry.action === "access.denied") return "Planner";
  if (entry.item && entry.item === entry.planTitle) return "Plan";
  return entry.item;
}

const FILTERS = [
  { key: "all", label: "All activity" },
  { key: "approvals", label: "Approvals", match: (a: string) => /approved|approval_blocked|launched|reopened/.test(a) },
  { key: "edits", label: "Edits", match: (a: string) => /edited|regenerated|created/.test(a) },
  { key: "access", label: "Access", match: (a: string) => a === "access.denied" },
] as const;

const DOT: Record<string, string> = {
  slate: "bg-slate-400",
  blue: "bg-sky-600",
  green: "bg-brand-600",
  amber: "bg-sand-500",
  red: "bg-rose-600",
  violet: "bg-violet-600",
};

export function AuditLog({ planId, compact }: { planId?: string; compact?: boolean }) {
  const [limit, setLimit] = useState(compact ? 50 : 100);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const query = new URLSearchParams({ limit: String(limit), ...(planId ? { planId } : {}) });
  const { data, error, isLoading } = useSWR<{ entries: AuditEntry[]; hasMore: boolean }>(
    `/api/audit?${query}`,
    fetcher,
    { keepPreviousData: true },
  );

  if (isLoading && !data) return <Spinner label="Loading activity" />;
  if (error) return <p className="text-sm text-rose-700">{error.message}</p>;
  if (!data?.entries.length) {
    return compact ? (
      <p className="text-sm text-slate-500">No activity yet.</p>
    ) : (
      <EmptyState
        icon={<History className="size-6" />}
        title="Nothing logged yet"
        body="Actions on plans show up here."
      />
    );
  }

  const more = data.hasMore && (
    <div className="flex justify-center p-3">
      <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + 100)} loading={isLoading}>
        Load older activity
      </Button>
    </div>
  );

  if (compact) {
    return (
      <div className="max-h-[70vh] overflow-y-auto pr-1">
        <ol className="relative ml-1.5 border-l border-slate-200">
          {data.entries.map((entry) => {
            const action = ACTIONS[entry.action] ?? { label: entry.action, tone: "slate" as const };
            return (
              <li key={entry.id} className="relative pb-4 pl-4">
                <span
                  className={clsx(
                    "absolute top-1.5 -left-[4.5px] size-2 rounded-full ring-4 ring-slate-50",
                    DOT[action.tone],
                  )}
                />
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-slate-800">{action.label}</span>
                  <time className="shrink-0 text-[11px] text-slate-400">{timestamp(entry.createdAt)}</time>
                </div>
                {itemLabel(entry) && <p className="mt-0.5 text-xs text-slate-700">{itemLabel(entry)}</p>}
                {describe(entry)
                  .slice(0, 2)
                  .map((line, i) => (
                    <p key={i} className="mt-0.5 line-clamp-2 text-xs break-words text-slate-500">
                      {line}
                    </p>
                  ))}
                <p className="mt-0.5 text-[11px] text-slate-400">{entry.user.name}</p>
              </li>
            );
          })}
        </ol>
        {more}
      </div>
    );
  }

  const active = FILTERS.find((f) => f.key === filter)!;
  const entries = "match" in active ? data.entries.filter((e) => active.match(e.action)) : data.entries;

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className={clsx(
              "rounded-full border px-3 py-1 text-xs transition",
              filter === f.key
                ? "border-brand-900 bg-brand-900 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Time</th>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Item</th>
              <th className="px-4 py-3 font-medium">What changed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entries.map((entry) => {
              const action = ACTIONS[entry.action] ?? { label: entry.action, tone: "slate" as const };
              return (
                <tr key={entry.id} className="align-top transition hover:bg-slate-50/70">
                  <td className="px-4 py-3 whitespace-nowrap text-slate-500">{timestamp(entry.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">{entry.user.name}</div>
                    <div className="text-xs whitespace-nowrap text-slate-500">{ROLE_LABELS[entry.user.role]}</div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={action.tone}>{action.label}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="min-w-32 text-slate-800">{itemLabel(entry) ?? "—"}</div>
                    {entry.planId && entry.planTitle && (
                      <Link to={`/plans/${entry.planId}`} className="text-xs text-brand-700 hover:underline">
                        {entry.planTitle}
                      </Link>
                    )}
                  </td>
                  <td className="min-w-56 px-4 py-3 text-slate-600">
                    {describe(entry).map((line, i) => (
                      <p key={i} className="line-clamp-3 break-words">
                        {line}
                      </p>
                    ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {entries.length === 0 && <p className="py-10 text-center text-sm text-slate-500">No entries of this type.</p>}
        {more}
      </Card>
    </>
  );
}
