import type { Knex } from "knex";
import type { AuditEntry, Role } from "@shared/domain";
import { db, now } from "./db";

interface AuditRecord {
  userId: string;
  action: string;
  planId?: string | null;
  item?: string | null;
  changes?: Record<string, unknown>;
}

export async function logAudit(record: AuditRecord, conn: Knex | Knex.Transaction = db()) {
  await conn("audit_logs").insert({
    user_id: record.userId,
    brief_id: record.planId ?? null,
    action: record.action,
    item: record.item ?? null,
    changes: record.changes ? JSON.stringify(record.changes) : null,
    created_at: now(),
  });
}

export async function listAudit(planId?: string, limit = 100): Promise<AuditEntry[]> {
  const query = db()("audit_logs as a")
    .join("users as u", "u.id", "a.user_id")
    .leftJoin("event_briefs as b", "b.id", "a.brief_id")
    .select(
      "a.id",
      "a.brief_id",
      "b.title as plan_title",
      "a.action",
      "a.item",
      "a.changes",
      "a.created_at",
      "u.id as user_id",
      "u.name",
      "u.email",
      "u.role",
    )
    .orderBy("a.id", "desc")
    .limit(limit);
  if (planId) query.where("a.brief_id", planId);
  const rows = await query;
  return rows.map((r) => ({
    id: Number(r.id),
    planId: r.brief_id ?? null,
    planTitle: r.plan_title ?? null,
    action: r.action,
    item: r.item ?? null,
    detail: r.changes ? JSON.parse(r.changes) : null,
    createdAt: r.created_at,
    user: { id: r.user_id, name: r.name, email: r.email, role: r.role as Role },
  }));
}
