import { ExternalLink, PartyPopper } from "lucide-react";
import type { PlanDetail } from "@shared/domain";
import { money, timestamp } from "@shared/format";
import { Badge, Card } from "../ui";
import { ChannelIcon } from "./ChannelIcon";

export function LaunchedSummary({ detail }: { detail: PlanDetail }) {
  const { launches, plan } = detail;
  const spend = launches.reduce((sum, l) => sum + l.budget, 0);
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-4 bg-brand-900 px-5 py-5 text-white">
        <span className="flex size-11 items-center justify-center rounded-full bg-sand-500 text-brand-950">
          <PartyPopper className="size-5" />
        </span>
        <div>
          <h2 className="font-serif text-lg font-medium">Live since {plan.launchedAt && timestamp(plan.launchedAt)}</h2>
          <p className="text-sm text-brand-200">
            {launches.length} items went live · {money(spend)} committed spend
          </p>
        </div>
      </div>
      <ul className="divide-y divide-slate-100">
        {launches.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <ChannelIcon channel={item.channel} kind={item.kind === "campaign" ? "ad_copy" : item.kind} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900">{item.name}</p>
              <p className="font-mono text-xs text-slate-500">{item.externalRef}</p>
            </div>
            {item.budget > 0 && <span className="text-sm text-slate-600">{money(item.budget)}</span>}
            {item.url && (
              <span className="flex items-center gap-1 text-xs text-brand-700">
                <ExternalLink className="size-3.5" /> {item.url.replace("https://", "")}
              </span>
            )}
            <Badge tone="green">Live</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}
