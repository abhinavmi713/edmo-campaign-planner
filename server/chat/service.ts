import {
  AUDIENCES,
  CHANNELS,
  EVENT_TYPES,
  assetLabel,
  estimatedRegistrations,
  planTotals,
  type Asset,
  type PlanDetail,
  type User,
} from "@shared/domain";
import { eventWhen, money, todayInEventZone } from "@shared/format";
import { db } from "../db";
import { AppError } from "../errors";
import {
  approveAsset,
  approvePlan,
  createPlan,
  getPlanDetail,
  launchPlan,
  regenerateAsset,
  reopenPlan,
  updateBrief,
  updateOption,
} from "../planner";
import { parseIntent, type AssetTarget } from "./parser";
import type { ChatAction, ChatReply } from "@shared/chat";

interface Reply {
  content: string;
  planId?: string | null;
  action?: ChatAction & { label: string };
}

const HELP = [
  "I can run the whole planner from plain language. Try:",
  "• “Plan a webinar for the Online MBA on Jan 14 with $4,000”",
  "• “Set LinkedIn budget to $1,200” · “Drop organic” · “Set goal to 90”",
  "• “Approve the plan” → generates drafts after you confirm",
  "• “Regenerate the Google copy” · “Approve all drafts”",
  "• “Launch” → asks you to confirm first",
  "• “Status” for a summary of the current plan",
].join("\n");

function describePlan(detail: PlanDetail): string {
  const { plan, options, assets, launches } = detail;
  const totals = planTotals(options);
  const lines = [`“${plan.title}” · ${EVENT_TYPES[plan.eventType]} · ${eventWhen(plan.eventDate, plan.eventTime)}`];
  if (plan.status === "planning") {
    lines.push("", "Recommended options (✓ = selected):");
    for (const o of options) {
      lines.push(
        `${o.selected ? "✓" : "○"} ${CHANNELS[o.channel].label}: ${money(o.budget)} → ~${estimatedRegistrations(o)} registrations`,
      );
    }
    lines.push(
      "",
      `Selected: ${money(totals.budget)} of ${money(plan.paidBudget)} · ~${totals.registrations} of ${plan.registrationGoal} registrations goal.`,
      "Next: adjust options, or say “approve the plan”.",
    );
  } else if (plan.status === "drafting") {
    const approved = assets.filter((a) => a.status === "approved").length;
    lines.push("", `Drafts: ${approved} of ${assets.length} approved.`);
    for (const a of assets) {
      const issues = detail.issues[a.id] ?? [];
      lines.push(
        `${a.status === "approved" ? "✓" : issues.length ? "⚠" : "○"} ${assetLabel(a)}${issues.length ? ` (${issues.length} check issue${issues.length > 1 ? "s" : ""})` : ""}`,
      );
    }
    lines.push(
      "",
      approved === assets.length
        ? "Everything is approved. Say “launch” when ready."
        : "Next: review drafts, or say “approve all drafts”.",
    );
  } else {
    lines.push("", "Launched:");
    for (const l of launches) lines.push(`• ${l.name} (${l.externalRef})`);
  }
  return lines.join("\n");
}

async function resolvePlanId(planId: string | null | undefined): Promise<string> {
  if (planId) return planId;
  const row = await db()("event_briefs").whereNot({ status: "launched" }).orderBy("updated_at", "desc").first("id");
  if (!row) {
    throw new AppError(404, "There's no open plan yet. Try “Plan a webinar for the Online MBA on Jan 14 with $4,000”.");
  }
  return String(row.id);
}

function matchesTarget(asset: Asset, target: AssetTarget) {
  return asset.kind === target.kind && (target.kind !== "ad_copy" || asset.channel === target.channel);
}

async function interpret(actor: User, text: string, currentPlanId: string | null): Promise<Reply> {
  const intent = parseIntent(text, todayInEventZone());

  switch (intent.type) {
    case "help":
      return { content: HELP };
    case "incomplete_plan":
      return { content: `I can set that up. I still need ${intent.missing.join(", ")}.` };
    case "create_plan": {
      const detail = await createPlan(actor, intent.brief);
      const assumed = intent.assumed.length
        ? `\nAssumed: ${intent.assumed.join("; ")}. Edit the brief to change these.`
        : "";
      return {
        planId: detail.plan.id,
        content: `Created the plan for ${AUDIENCES[detail.plan.audience].toLowerCase()}.${assumed}\n\n${describePlan(detail)}`,
      };
    }
  }

  const planId = await resolvePlanId(currentPlanId);
  const detail = await getPlanDetail(planId);
  const { plan } = detail;

  switch (intent.type) {
    case "status":
      return { planId, content: describePlan(detail) };
    case "set_goal": {
      const updated = await updateBrief(actor, planId, { ...pickBrief(plan), registrationGoal: intent.goal });
      return {
        planId,
        content: `Goal set to ${intent.goal} registrations. Recommendations were refreshed.\n\n${describePlan(updated)}`,
      };
    }
    case "select":
    case "set_budget": {
      const option = detail.options.find((o) => o.channel === intent.channel);
      if (!option)
        return {
          planId,
          content: `${CHANNELS[intent.channel].label} isn't one of the recommended options for this plan.`,
        };
      const update =
        intent.type === "select" ? { selected: intent.selected } : { budget: intent.amount, selected: true };
      const updated = await updateOption(actor, planId, option.id, update);
      return { planId, content: `Updated ${CHANNELS[intent.channel].label}.\n\n${describePlan(updated)}` };
    }
    case "approve_plan": {
      if (plan.status !== "planning") return { planId, content: "This plan is already approved." };
      const totals = planTotals(detail.options);
      return {
        planId,
        content: `Ready to approve the plan: ${detail.options.filter((o) => o.selected).length} channels, ${money(totals.budget)} of ${money(plan.paidBudget)}, ~${totals.registrations} registrations against a goal of ${plan.registrationGoal}. Approving generates ad copy, a landing page and a registration form.`,
        action: { type: "approve_plan", planId, label: "Approve plan" },
      };
    }
    case "approve_assets": {
      if (plan.status !== "drafting")
        return {
          planId,
          content:
            plan.status === "planning"
              ? "Approve the plan first; drafts are generated from it."
              : "This plan has already launched.",
        };
      const targets = detail.assets.filter(
        (a) => a.status === "draft" && (!intent.target || matchesTarget(a, intent.target)),
      );
      if (targets.length === 0) return { planId, content: "There's nothing left to approve for that." };
      const blocked = targets.filter((a) => (detail.issues[a.id] ?? []).length > 0);
      const warning = blocked.length
        ? `\nThese will be blocked by safety checks: ${blocked.map(assetLabel).join(", ")}.`
        : "";
      return {
        planId,
        content: `Approve ${targets.map(assetLabel).join(", ")}?${warning}`,
        action: {
          type: "approve_assets",
          planId,
          assetIds: targets.map((a) => a.id),
          label: `Approve ${targets.length} asset${targets.length > 1 ? "s" : ""}`,
        },
      };
    }
    case "regenerate": {
      const asset = detail.assets.find((a) => matchesTarget(a, intent.target));
      if (!asset) return { planId, content: "I couldn't find that draft on the current plan." };
      const updated = await regenerateAsset(actor, planId, asset.id);
      const fresh = updated.assets.find((a) => a.id === asset.id)!;
      return {
        planId,
        content: `Regenerated ${assetLabel(asset)} (version ${fresh.version}). It needs approval again.`,
      };
    }
    case "launch": {
      if (plan.status === "launched") return { planId, content: describePlan(detail) };
      const pending = detail.assets.filter((a) => a.status !== "approved");
      if (plan.status !== "drafting" || pending.length) {
        return {
          planId,
          content:
            plan.status === "planning"
              ? "Not yet: approve the plan and its drafts first."
              : `Not yet: these still need approval: ${pending.map(assetLabel).join(", ")}.`,
        };
      }
      const totals = planTotals(detail.options);
      return {
        planId,
        content: `Everything is approved. Launching will start ${detail.options.filter((o) => o.selected).length} channel campaigns with ${money(totals.budget)} of spend and publish the landing page and form.`,
        action: { type: "launch", planId, label: "Launch campaigns" },
      };
    }
    case "reopen":
      if (plan.status !== "drafting") {
        return {
          planId,
          content:
            plan.status === "launched"
              ? "This plan has launched, so it can't be reopened."
              : "This plan is already open for planning.",
        };
      }
      return {
        planId,
        content: "Reopening the plan unlocks the brief and recommendations and discards the current drafts.",
        action: { type: "reopen", planId, label: "Reopen plan" },
      };
  }
}

function pickBrief(plan: PlanDetail["plan"]) {
  const { title, eventType, program, eventDate, eventTime, audience, registrationGoal, paidBudget } = plan;
  return { title, eventType, program, eventDate, eventTime, audience, registrationGoal, paidBudget };
}

export async function sendMessage(actor: User, text: string, planId: string | null): Promise<ChatReply> {
  try {
    const reply = await interpret(actor, text, planId);
    return { content: reply.content, planId: reply.planId ?? planId, action: reply.action ?? null };
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    return { content: error.message, planId, action: null };
  }
}

async function execute(actor: User, action: ChatAction): Promise<string> {
  switch (action.type) {
    case "approve_plan": {
      const detail = await approvePlan(actor, action.planId);
      return `Plan approved. I drafted ${detail.assets.length} assets.\n\n${describePlan(detail)}`;
    }
    case "approve_assets": {
      const approved: string[] = [];
      const blocked: string[] = [];
      for (const assetId of action.assetIds) {
        try {
          const detail = await approveAsset(actor, action.planId, assetId);
          approved.push(assetLabel(detail.assets.find((a) => a.id === assetId)!));
        } catch (error) {
          if (!(error instanceof AppError)) throw error;
          blocked.push(`${error.message}${error.issues ? ` ${error.issues.map((i) => i.message).join(" ")}` : ""}`);
        }
      }
      return [
        approved.length ? `Approved: ${approved.join(", ")}.` : "",
        blocked.length ? `Blocked:\n${blocked.map((b) => `• ${b}`).join("\n")}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    }
    case "launch": {
      const detail = await launchPlan(actor, action.planId, true);
      return `Launched.\n\n${describePlan(detail)}`;
    }
    case "reopen": {
      const detail = await reopenPlan(actor, action.planId);
      return `Plan reopened.\n\n${describePlan(detail)}`;
    }
  }
}

export async function confirmAction(actor: User, action: ChatAction): Promise<ChatReply> {
  try {
    return { content: await execute(actor, action), planId: action.planId, action: null };
  } catch (error) {
    if (!(error instanceof AppError) || error.status === 403) throw error;
    return { content: `That didn't go through: ${error.message}`, planId: action.planId, action: null, failed: true };
  }
}
