import { describe, expect, it } from "vitest";
import { parseIntent } from "../server/chat/parser";
import { confirmAction, sendMessage } from "../server/chat/service";
import { getPlanDetail } from "../server/planner";
import { advisor, marketer } from "./helpers";

describe("chat parser", () => {
  it("turns the example request into a complete brief", () => {
    const intent = parseIntent("Plan a webinar for the Online MBA on Jan 14 with $4,000", "2026-12-17");
    expect(intent).toMatchObject({
      type: "create_plan",
      brief: {
        eventType: "webinar",
        program: "Online MBA",
        eventDate: "2027-01-14",
        eventTime: "18:00",
        paidBudget: 4000,
        audience: "working_professionals",
        title: "Online MBA Webinar",
      },
    });
  });

  it("reads times, goals, audiences and k-suffixed budgets", () => {
    const intent = parseIntent(
      "Set up an open house for BS in Nursing for parents on March 3 at 10am, $2.5k budget, goal 60 registrations",
      "2026-12-17",
    );
    expect(intent).toMatchObject({
      type: "create_plan",
      brief: {
        eventType: "open_house",
        eventDate: "2027-03-03",
        eventTime: "10:00",
        paidBudget: 2500,
        registrationGoal: 60,
        audience: "parents",
      },
    });
  });

  it("asks for what is missing instead of guessing", () => {
    expect(parseIntent("Plan a webinar for the Online MBA", "2026-12-17")).toMatchObject({ type: "incomplete_plan" });
  });

  it("understands looser phrasing", () => {
    expect(parseIntent("give LinkedIn 800", "2026-12-17")).toEqual({
      type: "set_budget",
      channel: "linkedin",
      amount: 800,
    });
    expect(parseIntent("approve the webinar plan", "2026-12-17")).toEqual({ type: "approve_plan" });
  });

  it("recognises edits and gated commands", () => {
    expect(parseIntent("Set LinkedIn budget to $1,200", "2026-12-17")).toEqual({
      type: "set_budget",
      channel: "linkedin",
      amount: 1200,
    });
    expect(parseIntent("drop organic", "2026-12-17")).toEqual({
      type: "select",
      channel: "organic_social",
      selected: false,
    });
    expect(parseIntent("approve the plan", "2026-12-17")).toEqual({ type: "approve_plan" });
    expect(parseIntent("approve the google copy", "2026-12-17")).toEqual({
      type: "approve_assets",
      target: { kind: "ad_copy", channel: "google_search" },
    });
    expect(parseIntent("launch it", "2026-12-17")).toEqual({ type: "launch" });
  });
});

describe("chat flow", () => {
  it("runs the whole flow, never approving or launching without a confirm", async () => {
    const created = await sendMessage(marketer, "Plan a webinar for the Online MBA on Jan 14 with $4,000", null);
    const planId = created.planId!;
    expect((await getPlanDetail(planId)).plan.status).toBe("planning");

    const ask = await sendMessage(marketer, "approve the plan", planId);
    expect(ask.action?.type).toBe("approve_plan");
    expect((await getPlanDetail(planId)).plan.status).toBe("planning");

    await confirmAction(marketer, ask.action!);
    expect((await getPlanDetail(planId)).plan.status).toBe("drafting");

    const earlyLaunch = await sendMessage(marketer, "launch", planId);
    expect(earlyLaunch.action).toBeNull();

    const approveDrafts = await sendMessage(marketer, "approve all drafts", planId);
    await confirmAction(marketer, approveDrafts.action!);
    const launch = await sendMessage(marketer, "launch", planId);
    expect(launch.action?.type).toBe("launch");
    expect((await getPlanDetail(planId)).plan.status).toBe("drafting");

    const launched = await confirmAction(marketer, launch.action!);
    expect(launched.failed).toBeUndefined();
    const detail = await getPlanDetail(planId);
    expect(detail.plan.status).toBe("launched");
    expect(detail.launches.length).toBeGreaterThan(2);
  });

  it("reports a failed confirm instead of applying it twice", async () => {
    const created = await sendMessage(marketer, "Plan a webinar for the Online MBA on Jan 14 with $4,000", null);
    const ask = await sendMessage(marketer, "approve the plan", created.planId);
    await confirmAction(marketer, ask.action!);
    const again = await confirmAction(marketer, ask.action!);
    expect(again.failed).toBe(true);
    expect(again.content).toContain("already been approved");
  });

  it("refuses to confirm actions for an admissions advisor", async () => {
    const created = await sendMessage(marketer, "Plan a webinar for the Online MBA on Jan 14 with $4,000", null);
    await expect(confirmAction(advisor, { type: "approve_plan", planId: created.planId! })).rejects.toThrow();
    expect((await getPlanDetail(created.planId!)).plan.status).toBe("planning");
  });
});
