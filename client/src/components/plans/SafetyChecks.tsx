import clsx from "clsx";
import { AlertTriangle, CheckCircle2, CircleDashed, ShieldCheck } from "lucide-react";
import { assetLabel, type PlanDetail } from "@shared/domain";
import { Card } from "../ui";
import { ChannelIcon } from "./ChannelIcon";

const RULES = [
  "Google Search headlines are 30 characters or fewer and descriptions 90 or fewer",
  "No promises of guaranteed admission, acceptance, jobs, placement or salary",
  "The registration form has a required email-consent field",
];

export function SafetyChecks({ detail }: { detail: PlanDetail }) {
  const failing = detail.assets.filter((a) => (detail.issues[a.id] ?? []).length > 0);
  const approved = detail.assets.filter((a) => a.status === "approved").length;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4">
        <span
          className={clsx(
            "flex size-9 items-center justify-center rounded-lg",
            failing.length ? "bg-rose-50 text-rose-700" : "bg-brand-50 text-brand-700",
          )}
        >
          <ShieldCheck className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-lg font-medium text-slate-900">Safety checks</h2>
          <p className="text-sm text-slate-500">
            {failing.length
              ? `${failing.length} of ${detail.assets.length} assets are blocked until they pass.`
              : `All ${detail.assets.length} assets pass. ${approved} approved so far.`}
          </p>
        </div>
      </div>
      <ul className="divide-y divide-slate-100">
        {detail.assets.map((asset) => {
          const issues = detail.issues[asset.id] ?? [];
          return (
            <li key={asset.id} className="flex gap-3 px-5 py-3">
              <ChannelIcon channel={asset.channel} kind={asset.kind} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <a href={`#asset-${asset.id}`} className="text-sm font-medium text-slate-900 hover:underline">
                    {assetLabel(asset)}
                  </a>
                  <span
                    className={clsx(
                      "flex items-center gap-1 text-xs font-medium",
                      issues.length
                        ? "text-rose-700"
                        : asset.status === "approved"
                          ? "text-brand-700"
                          : "text-slate-500",
                    )}
                  >
                    {issues.length ? (
                      <AlertTriangle className="size-3.5" />
                    ) : asset.status === "approved" ? (
                      <CheckCircle2 className="size-3.5" />
                    ) : (
                      <CircleDashed className="size-3.5" />
                    )}
                    {issues.length
                      ? "Blocked"
                      : asset.status === "approved"
                        ? "Passed · approved"
                        : "Passed · awaiting approval"}
                  </span>
                </div>
                {issues.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-rose-700">
                    {issues.map((issue, i) => (
                      <li key={i}>{issue.message}</li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-3">
        <p className="text-xs font-medium text-slate-600">Checked on the server before any approval</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-500">
          {RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
