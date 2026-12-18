import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import { listAudit } from "../server/audit";
import { advisor, brief, marketer } from "./helpers";

const app = createApp();

async function agentFor(userId: string) {
  const agent = request.agent(app);
  await agent.post("/api/auth/login").send({ userId }).expect(200);
  return agent;
}

describe("API", () => {
  it("returns 401 without a session", async () => {
    await request(app).get("/api/plans").expect(401);
  });

  it("rejects a forged session cookie", async () => {
    await request(app).get("/api/plans").set("Cookie", `planner_session=${marketer.id}`).expect(401);
  });

  it("lists the seeded users for the role switcher", async () => {
    const res = await request(app).get("/api/users").expect(200);
    expect(res.body.users.map((u: { email: string }) => u.email).sort()).toEqual([
      "maya@connected.example.edu",
      "sam@connected.example.edu",
    ]);
  });

  it("lets a marketing user create and list plans", async () => {
    const maya = await agentFor(marketer.id);
    const created = await maya.post("/api/plans").send(brief()).expect(201);
    expect(created.body.pageUrl).toBe("https://connected.example.edu/events/online-mba-webinar");
    const list = await maya.get("/api/plans").expect(200);
    expect(list.body.plans.length).toBeGreaterThan(0);
  });

  it("returns 403 for an admissions advisor on every planner endpoint and logs the attempt", async () => {
    const maya = await agentFor(marketer.id);
    const planId = (await maya.post("/api/plans").send(brief())).body.plan.id;
    const sam = await agentFor(advisor.id);

    const me = await sam.get("/api/auth/me").expect(200);
    expect(me.body.canUsePlanner).toBe(false);

    const statuses = await Promise.all([
      sam.get("/api/plans"),
      sam.post("/api/plans").send(brief()),
      sam.get(`/api/plans/${planId}`),
      sam.post(`/api/plans/${planId}/approve`),
      sam.post(`/api/plans/${planId}/launch`).send({ confirm: true }),
      sam.get("/api/audit"),
      sam.post("/api/chat").send({ text: "approve the plan" }),
      sam.get("/api/auth/planner-access"),
    ]).then((responses) => responses.map((r) => r.status));
    expect(statuses).toEqual([403, 403, 403, 403, 403, 403, 403, 403]);

    const denied = (await listAudit()).filter((e) => e.action === "access.denied" && e.user.id === advisor.id);
    expect(denied.length).toBeGreaterThanOrEqual(8);
    expect(denied.map((e) => e.item)).toContain(`POST /api/plans/${planId}/approve`);
  });

  it("returns 409 with a clear message when a gate fails", async () => {
    const maya = await agentFor(marketer.id);
    const planId = (await maya.post("/api/plans").send(brief())).body.plan.id;
    const res = await maya.post(`/api/plans/${planId}/launch`).send({ confirm: true }).expect(409);
    expect(res.body.error).toMatch(/Approve the plan/);
  });

  it("rejects a malformed brief and malformed JSON with 400", async () => {
    const maya = await agentFor(marketer.id);
    await maya.post("/api/plans").send({ title: "x" }).expect(400);
    await maya.post("/api/plans").set("Content-Type", "application/json").send("{bad").expect(400);
  });

  it("returns 404 for unknown plans and routes", async () => {
    const maya = await agentFor(marketer.id);
    await maya.get("/api/plans/does-not-exist").expect(404);
    await maya.get("/api/nope").expect(404);
  });
});
