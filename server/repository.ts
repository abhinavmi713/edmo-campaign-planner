import type {
  Asset,
  AssetKind,
  AssetStatus,
  Audience,
  CampaignOption,
  Channel,
  EventType,
  Plan,
  PlanStatus,
  Role,
  User,
} from "@shared/domain";
import { db } from "./db";

type Row = Record<string, unknown>;

const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

export function toUser(r: Row): User {
  return { id: String(r.id), name: String(r.name), email: String(r.email), role: r.role as Role };
}

export function toPlan(r: Row): Plan {
  return {
    id: String(r.id),
    title: String(r.title),
    eventType: r.event_type as EventType,
    program: String(r.program),
    eventDate: String(r.event_date),
    eventTime: String(r.event_time),
    audience: r.audience as Audience,
    registrationGoal: Number(r.registration_goal),
    paidBudget: Number(r.paid_budget),
    status: r.status as PlanStatus,
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    approvedAt: str(r.approved_at),
    launchedAt: str(r.launched_at),
  };
}

function toOption(r: Row): CampaignOption {
  return {
    id: String(r.id),
    planId: String(r.brief_id),
    channel: r.channel as Channel,
    audience: String(r.audience),
    reason: String(r.reason),
    budget: Number(r.budget),
    costPerRegistration: Number(r.cost_per_registration),
    estimatedRegistrations: Number(r.estimated_registrations),
    selected: Boolean(r.selected),
    position: Number(r.position),
  };
}

function toAsset(r: Row): Asset {
  return {
    id: String(r.id),
    planId: String(r.brief_id),
    kind: r.kind as AssetKind,
    channel: (r.channel as Channel) ?? null,
    content: JSON.parse(String(r.content)),
    status: r.status as AssetStatus,
    version: Number(r.version),
    generator: String(r.generator),
    errors: JSON.parse(String(r.errors)),
    updatedAt: String(r.updated_at),
    approvedBy: str(r.approved_by),
    approvedAt: str(r.approved_at),
    externalRef: str(r.external_ref),
    liveUrl: str(r.live_url),
  };
}

export async function findUser(id: string): Promise<User | null> {
  const row = await db()("users").where({ id }).first();
  return row ? toUser(row) : null;
}

export async function listUsers(): Promise<User[]> {
  const rows = await db()("users").orderBy([{ column: "role", order: "desc" }, "name"]);
  return rows.map(toUser);
}

export async function findPlan(id: string): Promise<Plan | null> {
  const row = await db()("event_briefs").where({ id }).first();
  return row ? toPlan(row) : null;
}

export async function findOptions(planId: string): Promise<CampaignOption[]> {
  const rows = await db()("recommendations").where({ brief_id: planId }).orderBy("position");
  return rows.map(toOption);
}

const KIND_ORDER: Record<AssetKind, number> = { ad_copy: 0, landing_page: 1, registration_form: 2 };

export async function findAssets(planId: string): Promise<Asset[]> {
  const [rows, options] = await Promise.all([db()("assets").where({ brief_id: planId }), findOptions(planId)]);
  const position = new Map(options.map((o) => [o.channel, o.position]));
  return rows
    .map(toAsset)
    .sort(
      (a, b) =>
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
        (position.get(a.channel as Channel) ?? 0) - (position.get(b.channel as Channel) ?? 0),
    );
}
