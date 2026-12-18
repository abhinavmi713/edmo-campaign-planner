import type { PlanStatus } from "@shared/domain";
import { Badge } from "../ui";

const LABELS: Record<PlanStatus, { label: string; tone: "amber" | "blue" | "green" }> = {
  planning: { label: "Planning", tone: "amber" },
  drafting: { label: "Drafts in review", tone: "blue" },
  launched: { label: "Launched", tone: "green" },
};

export function StatusBadge({ status }: { status: PlanStatus }) {
  const { label, tone } = LABELS[status];
  return <Badge tone={tone}>{label}</Badge>;
}
