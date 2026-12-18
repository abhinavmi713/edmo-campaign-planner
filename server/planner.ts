import { randomUUID } from "node:crypto";
import type { Knex } from "knex";
import { checkAsset, planApprovalIssues } from "@shared/checks";
import {
  AD_COPY_SPECS,
  CHANNELS,
  LANDING_PAGE_SPEC,
  assetLabel,
  estimatedRegistrations,
  hasFixedEstimate,
  isFormContent,
  planTotals,
  type Asset,
  type AssetContent,
  type AssetKind,
  type Brief,
  type Channel,
  type LaunchedItem,
  type Plan,
  type PlanDetail,
  type PlanSummary,
  type User,
} from "@shared/domain";
import { slugify } from "@shared/format";
import { logAudit } from "./audit";
import { assertPlanner } from "./auth";
import { config } from "./config";
import { db, now } from "./db";
import { badRequest, conflict, notFound } from "./errors";
import { createGenerator, generateAsset, type TextGenerator } from "./generation";
import { recommend } from "./recommendations";
import { findAssets, findOptions, findPlan, toPlan } from "./repository";
import { briefSchema, copyContentSchema, formContentSchema, optionUpdateSchema, parse } from "./validation";

let current: TextGenerator | null = null;

function generator(): TextGenerator {
  current ??= createGenerator(config().llm);
  return current;
}

const CHANGED_ELSEWHERE = "This plan changed in another tab or session. Refresh and try again.";

const CHANNEL_PREFIX: Record<Channel, string> = {
  google_search: "GADS",
  meta: "META",
  linkedin: "LI",
  retargeting: "RTG",
  email: "EML",
  organic_social: "SOC",
};

async function loadPlan(id: string): Promise<Plan> {
  const plan = await findPlan(id);
  if (!plan) throw notFound("Plan");
  return plan;
}

async function claim(query: Promise<number>, message: string) {
  if ((await query) === 0) throw conflict(message);
}

function lockBrief(trx: Knex.Transaction, planId: string, status: Plan["status"], message: string) {
  return claim(trx("event_briefs").where({ id: planId, status }).update({ updated_at: now() }), message);
}

function pageUrl(plan: Pick<Plan, "title">) {
  return `${config().launchBaseUrl}/${slugify(plan.title)}`;
}

function recommendationRows(planId: string, brief: Brief) {
  return recommend(brief).map((r, position) => ({
    id: randomUUID(),
    brief_id: planId,
    channel: r.channel,
    audience: r.audience,
    reason: r.reason,
    budget: r.budget,
    cost_per_registration: r.costPerRegistration,
    estimated_registrations: r.estimatedRegistrations,
    selected: r.selected,
    position,
  }));
}

function launchedItems(plan: Plan, assets: Asset[], budgets: Map<Channel, number>): LaunchedItem[] {
  if (plan.status !== "launched" || !plan.launchedAt) return [];
  return assets
    .filter((a) => a.externalRef)
    .map((a) => ({
      id: a.id,
      planId: plan.id,
      kind: a.kind === "ad_copy" ? "campaign" : a.kind,
      channel: a.channel,
      name:
        a.kind === "ad_copy" && a.channel
          ? `${plan.title} · ${CHANNELS[a.channel].label}`
          : a.kind === "landing_page"
            ? "Event landing page"
            : "Registration form",
      externalRef: a.externalRef!,
      budget: a.channel ? (budgets.get(a.channel) ?? 0) : 0,
      url: a.liveUrl,
      launchedAt: plan.launchedAt!,
    }));
}

export async function getPlanDetail(id: string): Promise<PlanDetail> {
  const plan = await loadPlan(id);
  const [options, assets] = await Promise.all([findOptions(id), findAssets(id)]);
  const budgets = new Map(options.filter((o) => o.selected).map((o) => [o.channel, o.budget]));
  return {
    plan,
    options,
    assets,
    launches: launchedItems(plan, assets, budgets),
    issues: Object.fromEntries(assets.map((a) => [a.id, checkAsset(a)])),
    generator: generator().name,
    pageUrl: pageUrl(plan),
  };
}

export async function listPlans(): Promise<PlanSummary[]> {
  const [briefs, options, assets] = await Promise.all([
    db()("event_briefs").orderBy("updated_at", "desc"),
    db()("recommendations").where({ selected: true }).orderBy("position"),
    db()("assets").select("brief_id", "status"),
  ]);
  return briefs.map((row) => {
    const plan = toPlan(row);
    const chosen = options.filter((o) => o.brief_id === plan.id);
    const mine = assets.filter((a) => a.brief_id === plan.id);
    return {
      ...plan,
      selectedBudget: chosen.reduce((sum, o) => sum + Number(o.budget), 0),
      estimatedRegistrations: chosen.reduce((sum, o) => sum + Number(o.estimated_registrations), 0),
      channels: chosen.map((o) => o.channel as Channel),
      assetsTotal: mine.length,
      assetsApproved: mine.filter((a) => a.status === "approved").length,
    };
  });
}

export async function createPlan(actor: User, input: unknown): Promise<PlanDetail> {
  assertPlanner(actor);
  const brief = parse(briefSchema, input);
  const id = randomUUID();
  const at = now();
  await db().transaction(async (trx) => {
    await trx("event_briefs").insert({
      id,
      title: brief.title,
      event_type: brief.eventType,
      program: brief.program,
      event_date: brief.eventDate,
      event_time: brief.eventTime,
      audience: brief.audience,
      registration_goal: brief.registrationGoal,
      paid_budget: brief.paidBudget,
      status: "planning",
      created_by: actor.id,
      created_at: at,
      updated_at: at,
    });
    await trx("recommendations").insert(recommendationRows(id, brief));
    await logAudit(
      {
        userId: actor.id,
        action: "plan.created",
        planId: id,
        item: brief.title,
        changes: { budget: brief.paidBudget },
      },
      trx,
    );
  });
  return getPlanDetail(id);
}

export async function updateBrief(actor: User, planId: string, input: unknown): Promise<PlanDetail> {
  assertPlanner(actor);
  const plan = await loadPlan(planId);
  if (plan.status === "launched") throw conflict("This plan has launched, so its brief can't change.");
  if (plan.status !== "planning") {
    throw conflict("The brief is locked once the plan is approved. Reopen the plan to change it.");
  }
  const brief = parse(briefSchema, input);
  const changed = (Object.keys(brief) as (keyof Brief)[]).filter((k) => brief[k] !== plan[k]);
  if (changed.length === 0) return getPlanDetail(planId);

  await db().transaction(async (trx) => {
    await claim(
      trx("event_briefs").where({ id: planId, status: "planning" }).update({
        title: brief.title,
        event_type: brief.eventType,
        program: brief.program,
        event_date: brief.eventDate,
        event_time: brief.eventTime,
        audience: brief.audience,
        registration_goal: brief.registrationGoal,
        paid_budget: brief.paidBudget,
        updated_at: now(),
      }),
      "The plan was approved before your brief changes were saved.",
    );
    await trx("recommendations").where({ brief_id: planId }).delete();
    await trx("recommendations").insert(recommendationRows(planId, brief));
    await logAudit(
      {
        userId: actor.id,
        action: "brief.edited",
        planId,
        item: "Event brief",
        changes: Object.fromEntries(changed.map((k) => [k, { from: plan[k], to: brief[k] }])),
      },
      trx,
    );
  });
  return getPlanDetail(planId);
}

export async function updateOption(actor: User, planId: string, optionId: string, input: unknown): Promise<PlanDetail> {
  assertPlanner(actor);
  const plan = await loadPlan(planId);
  if (plan.status !== "planning") throw conflict("Recommendations are locked once the plan is approved.");
  const update = parse(optionUpdateSchema, input);
  const option = (await findOptions(planId)).find((o) => o.id === optionId);
  if (!option) throw notFound("Recommendation");
  if (update.budget !== undefined && update.budget > 0 && hasFixedEstimate(option.channel)) {
    throw badRequest(`${CHANNELS[option.channel].label} has no media cost, so its budget stays at $0.`);
  }

  const selected = update.selected ?? option.selected;
  const budget = update.budget ?? option.budget;
  const changes: Record<string, unknown> = {};
  if (selected !== option.selected) changes.selected = { from: option.selected, to: selected };
  if (budget !== option.budget) changes.budget = { from: option.budget, to: budget };
  if (Object.keys(changes).length === 0) return getPlanDetail(planId);

  await db().transaction(async (trx) => {
    await lockBrief(trx, planId, "planning", "Recommendations are locked once the plan is approved.");
    await trx("recommendations")
      .where({ id: optionId, brief_id: planId })
      .update({ selected, budget, estimated_registrations: estimatedRegistrations({ ...option, budget }) });
    await logAudit(
      { userId: actor.id, action: "option.edited", planId, item: CHANNELS[option.channel].label, changes },
      trx,
    );
  });
  return getPlanDetail(planId);
}

export async function approvePlan(actor: User, planId: string): Promise<PlanDetail> {
  assertPlanner(actor);
  const plan = await loadPlan(planId);
  if (plan.status !== "planning") throw conflict("This plan has already been approved.");
  const options = await findOptions(planId);
  const problems = planApprovalIssues(plan.paidBudget, options);
  if (problems.length) throw conflict(problems.join(" "));

  const chosen = options.filter((o) => o.selected);
  const drafts: { kind: AssetKind; channel: Channel | null }[] = [
    ...chosen.map((o) => ({ kind: "ad_copy" as const, channel: o.channel })),
    { kind: "landing_page", channel: null },
    { kind: "registration_form", channel: null },
  ];
  const generated = await Promise.all(
    drafts.map((d) => generateAsset(generator(), d.kind, d.channel, { brief: plan, variant: 0 })),
  );

  await db().transaction(async (trx) => {
    await claim(
      trx("event_briefs")
        .where({ id: planId, status: "planning", updated_at: plan.updatedAt })
        .update({ status: "drafting", approved_at: now(), updated_at: now() }),
      "The plan changed while it was being approved. Review the latest budgets and approve again.",
    );
    await trx("assets").insert(
      drafts.map((d, i) => ({
        id: randomUUID(),
        brief_id: planId,
        kind: d.kind,
        channel: d.channel,
        content: JSON.stringify(generated[i].content),
        status: "draft",
        errors: JSON.stringify(checkAsset({ ...d, content: generated[i].content })),
        version: 1,
        generator: generated[i].generator,
        updated_at: now(),
      })),
    );
    const totals = planTotals(chosen);
    await logAudit(
      {
        userId: actor.id,
        action: "plan.approved",
        planId,
        item: plan.title,
        changes: {
          channels: chosen.map((o) => CHANNELS[o.channel].label),
          budget: totals.budget,
          estimatedRegistrations: totals.registrations,
          goal: plan.registrationGoal,
        },
      },
      trx,
    );
  });
  return getPlanDetail(planId);
}

export async function reopenPlan(actor: User, planId: string): Promise<PlanDetail> {
  assertPlanner(actor);
  const plan = await loadPlan(planId);
  if (plan.status !== "drafting") throw conflict("Only an approved, unlaunched plan can be reopened.");
  await db().transaction(async (trx) => {
    await claim(
      trx("event_briefs")
        .where({ id: planId, status: "drafting" })
        .update({ status: "planning", approved_at: null, updated_at: now() }),
      "Only an approved, unlaunched plan can be reopened.",
    );
    const discarded = await trx("assets").where({ brief_id: planId }).delete();
    await logAudit(
      { userId: actor.id, action: "plan.reopened", planId, item: plan.title, changes: { discardedAssets: discarded } },
      trx,
    );
  });
  return getPlanDetail(planId);
}

async function loadEditableAsset(planId: string, assetId: string): Promise<Asset> {
  const plan = await loadPlan(planId);
  if (plan.status === "launched") throw conflict("This plan has launched; its assets are locked.");
  if (plan.status !== "drafting") throw conflict("Approve the plan before working on drafts.");
  const asset = (await findAssets(planId)).find((a) => a.id === assetId);
  if (!asset) throw notFound("Asset");
  return asset;
}

function parseContent(asset: Asset, input: unknown): AssetContent {
  if (asset.kind === "registration_form") return parse(formContentSchema, input);
  const raw = parse(copyContentSchema, input);
  const specs = asset.kind === "landing_page" ? LANDING_PAGE_SPEC : AD_COPY_SPECS[asset.channel!];
  return Object.fromEntries(
    specs.map((spec) => [spec.key, Array.from({ length: spec.count }, (_, i) => raw[spec.key]?.[i] ?? "")]),
  );
}

function contentChanges(before: AssetContent, after: AssetContent): Record<string, { from: unknown; to: unknown }> {
  if (isFormContent(before) && isFormContent(after)) {
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    if (before.title !== after.title) changes.title = { from: before.title, to: after.title };
    if (before.submitLabel !== after.submitLabel)
      changes.submitLabel = { from: before.submitLabel, to: after.submitLabel };
    const describe = (c: typeof before) => c.fields.map((f) => `${f.label}${f.required ? " *" : ""}`);
    if (JSON.stringify(before.fields) !== JSON.stringify(after.fields)) {
      changes.fields = { from: describe(before), to: describe(after) };
    }
    return changes;
  }
  const b = before as Record<string, string[]>;
  const a = after as Record<string, string[]>;
  return Object.fromEntries(
    [...new Set([...Object.keys(b), ...Object.keys(a)])]
      .filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]))
      .map((k) => [k, { from: b[k], to: a[k] }]),
  );
}

export async function editAsset(actor: User, planId: string, assetId: string, input: unknown): Promise<PlanDetail> {
  assertPlanner(actor);
  const asset = await loadEditableAsset(planId, assetId);
  const content = parseContent(asset, input);
  const changes = contentChanges(asset.content, content);
  if (Object.keys(changes).length === 0) return getPlanDetail(planId);

  await db().transaction(async (trx) => {
    await lockBrief(trx, planId, "drafting", CHANGED_ELSEWHERE);
    await claim(
      trx("assets")
        .where({ id: assetId, updated_at: asset.updatedAt })
        .update({
          content: JSON.stringify(content),
          errors: JSON.stringify(checkAsset({ ...asset, content })),
          status: "draft",
          approved_by: null,
          approved_at: null,
          updated_at: now(),
        }),
      CHANGED_ELSEWHERE,
    );
    await logAudit(
      {
        userId: actor.id,
        action: "asset.edited",
        planId,
        item: assetLabel(asset),
        changes: { ...changes, ...(asset.status === "approved" ? { approvalReset: true } : {}) },
      },
      trx,
    );
  });
  return getPlanDetail(planId);
}

export async function regenerateAsset(actor: User, planId: string, assetId: string): Promise<PlanDetail> {
  assertPlanner(actor);
  const asset = await loadEditableAsset(planId, assetId);
  const plan = await loadPlan(planId);
  const version = asset.version + 1;
  const result = await generateAsset(generator(), asset.kind, asset.channel, { brief: plan, variant: version - 1 });

  await db().transaction(async (trx) => {
    await lockBrief(trx, planId, "drafting", CHANGED_ELSEWHERE);
    await claim(
      trx("assets")
        .where({ id: assetId, updated_at: asset.updatedAt })
        .update({
          content: JSON.stringify(result.content),
          errors: JSON.stringify(checkAsset({ ...asset, content: result.content })),
          status: "draft",
          version,
          generator: result.generator,
          approved_by: null,
          approved_at: null,
          updated_at: now(),
        }),
      CHANGED_ELSEWHERE,
    );
    await logAudit(
      {
        userId: actor.id,
        action: "asset.regenerated",
        planId,
        item: assetLabel(asset),
        changes: { version: { from: asset.version, to: version }, generator: result.generator },
      },
      trx,
    );
  });
  return getPlanDetail(planId);
}

export async function approveAsset(actor: User, planId: string, assetId: string): Promise<PlanDetail> {
  assertPlanner(actor);
  const asset = await loadEditableAsset(planId, assetId);
  if (asset.status === "approved") return getPlanDetail(planId);
  const issues = checkAsset(asset);
  if (issues.length) {
    await db().transaction(async (trx) => {
      await trx("assets")
        .where({ id: assetId })
        .update({ errors: JSON.stringify(issues) });
      await logAudit(
        {
          userId: actor.id,
          action: "asset.approval_blocked",
          planId,
          item: assetLabel(asset),
          changes: { issues: issues.map((i) => i.message) },
        },
        trx,
      );
    });
    throw conflict(`${assetLabel(asset)} can't be approved until its safety checks pass.`, issues);
  }

  await db().transaction(async (trx) => {
    await lockBrief(trx, planId, "drafting", CHANGED_ELSEWHERE);
    await claim(
      trx("assets")
        .where({ id: assetId, status: "draft", updated_at: asset.updatedAt })
        .update({ status: "approved", errors: "[]", approved_by: actor.id, approved_at: now(), updated_at: now() }),
      CHANGED_ELSEWHERE,
    );
    await logAudit(
      {
        userId: actor.id,
        action: "asset.approved",
        planId,
        item: assetLabel(asset),
        changes: { status: { from: "draft", to: "approved" }, version: asset.version },
      },
      trx,
    );
  });
  return getPlanDetail(planId);
}

function externalRef(prefix: string) {
  return `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

export async function launchPlan(actor: User, planId: string, confirmed: boolean): Promise<PlanDetail> {
  assertPlanner(actor);
  if (!confirmed) throw conflict("Launch needs explicit confirmation.");
  const plan = await loadPlan(planId);
  if (plan.status === "launched") throw conflict("This plan has already launched.");
  if (plan.status !== "drafting") throw conflict("Approve the plan and its drafts before launching.");
  const assets = await findAssets(planId);
  const pending = assets.filter((a) => a.status !== "approved");
  if (assets.length === 0 || pending.length) {
    throw conflict(
      `Every asset must be approved before launch. Still in draft: ${pending.map(assetLabel).join(", ")}.`,
    );
  }
  const failing = assets.filter((a) => checkAsset(a).length > 0);
  if (failing.length) throw conflict(`Safety checks fail for: ${failing.map(assetLabel).join(", ")}.`);

  const options = (await findOptions(planId)).filter((o) => o.selected);
  const url = pageUrl(plan);
  const at = now();
  const refs = assets.map((a) => ({
    asset: a,
    ref: externalRef(a.channel ? CHANNEL_PREFIX[a.channel] : a.kind === "landing_page" ? "LP" : "FORM"),
    url: a.kind === "landing_page" ? url : a.kind === "registration_form" ? `${url}#register` : null,
  }));

  await db().transaction(async (trx) => {
    const changed = "This plan has already launched, or an asset changed. Refresh and check.";
    await lockBrief(trx, planId, "drafting", changed);
    const unapproved = await trx("assets").where({ brief_id: planId }).whereNot({ status: "approved" }).first("id");
    if (unapproved) throw conflict(changed);
    await trx("event_briefs").where({ id: planId }).update({ status: "launched", launched_at: at, updated_at: at });
    for (const r of refs) {
      await trx("assets").where({ id: r.asset.id }).update({ external_ref: r.ref, live_url: r.url });
    }
    await logAudit(
      {
        userId: actor.id,
        action: "plan.launched",
        planId,
        item: plan.title,
        changes: {
          items: refs.map((r) => `${assetLabel(r.asset)} (${r.ref})`),
          budget: options.reduce((sum, o) => sum + o.budget, 0),
        },
      },
      trx,
    );
  });
  return getPlanDetail(planId);
}
