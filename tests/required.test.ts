import request from "supertest";
import { describe, expect, it } from "vitest";
import { checkAsset, checkForm } from "@shared/checks";
import type { CopyContent, FormContent, PlanDetail } from "@shared/domain";
import { createApp } from "../server/app";
import { templateForm } from "../server/generation/template";
import { approveAsset, approvePlan, createPlan, editAsset } from "../server/planner";
import { advisor, brief, marketer } from "./helpers";

const app = createApp();

const googleAd = (headlines: string[], descriptions: string[]) => ({
  kind: "ad_copy" as const,
  channel: "google_search" as const,
  content: { headlines, descriptions },
});

const codes = (issues: { code: string }[]) => issues.map((i) => i.code);

async function login(userId: string) {
  const agent = request.agent(app);
  await agent.post("/api/auth/login").send({ userId }).expect(200);
  return agent;
}

async function approvedPlan(): Promise<PlanDetail> {
  const created = await createPlan(marketer, brief());
  return approvePlan(marketer, created.plan.id);
}

describe("required tests from the reference guide", () => {
  it("1. blocks a Google headline over 30 characters and passes one at exactly 30", () => {
    const descriptions = ["Short description", "Another one"];
    expect(codes(checkAsset(googleAd(["a".repeat(31), "Two", "Three"], descriptions)))).toContain("length");
    expect(checkAsset(googleAd(["a".repeat(30), "Two", "Three"], descriptions))).toEqual([]);
  });

  it("2. blocks a Google description over 90 characters", () => {
    const issues = checkAsset(googleAd(["One", "Two", "Three"], ["d".repeat(91), "Fine"]));
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain("limit is 90");
  });

  it('3. blocks "guaranteed admission" and "100% placement"', () => {
    for (const phrase of ["Guaranteed admission for every attendee", "Our grads see 100% placement"]) {
      const issues = checkAsset(googleAd(["One", "Two", "Three"], [phrase.slice(0, 90), "Fine"]));
      expect(codes(issues)).toContain("promise");
    }
  });

  it("4. blocks a form missing email consent and passes one with a required consent field", () => {
    const form = templateForm(brief(), 0);
    expect(checkForm(form)).toEqual([]);

    const withoutConsent: FormContent = { ...form, fields: form.fields.filter((f) => f.type !== "email_consent") };
    expect(codes(checkForm(withoutConsent))).toContain("consent");

    const optionalConsent: FormContent = {
      ...form,
      fields: form.fields.map((f) => (f.type === "email_consent" ? { ...f, required: false } : f)),
    };
    expect(codes(checkForm(optionalConsent))).toContain("consent");
  });

  it("5. recalculates estimated registrations when a channel budget is edited", async () => {
    const maya = await login(marketer.id);
    const plan = (await maya.post("/api/plans").send(brief()).expect(201)).body as PlanDetail;
    const google = plan.options.find((o) => o.channel === "google_search")!;

    const updated = (await maya.patch(`/api/plans/${plan.plan.id}/options/${google.id}`).send({ budget: 900 }))
      .body as PlanDetail;
    expect(updated.options.find((o) => o.id === google.id)!.estimatedRegistrations).toBe(Math.floor(900 / 45));

    const organic = plan.options.find((o) => o.channel === "organic_social");
    if (organic) {
      await maya.patch(`/api/plans/${plan.plan.id}/options/${organic.id}`).send({ budget: 100 }).expect(400);
    }
  });

  it("6. rejects approving a rule-breaking asset through the API", async () => {
    const detail = await approvedPlan();
    const ad = detail.assets.find((a) => a.channel === "google_search")!;
    const content = ad.content as CopyContent;
    await editAsset(marketer, detail.plan.id, ad.id, {
      ...content,
      descriptions: ["Guaranteed admission to every attendee.", ...content.descriptions.slice(1)],
    });

    const maya = await login(marketer.id);
    const res = await maya.post(`/api/plans/${detail.plan.id}/assets/${ad.id}/approve`).expect(409);
    expect(codes(res.body.issues)).toContain("promise");

    const after = (await maya.get(`/api/plans/${detail.plan.id}`)).body as PlanDetail;
    const stored = after.assets.find((a) => a.id === ad.id)!;
    expect(stored.status).toBe("draft");
    expect(codes(stored.errors)).toContain("promise");
  });

  it("7. rejects launching while any asset is unapproved", async () => {
    const detail = await approvedPlan();
    for (const asset of detail.assets.slice(1)) await approveAsset(marketer, detail.plan.id, asset.id);

    const maya = await login(marketer.id);
    const res = await maya.post(`/api/plans/${detail.plan.id}/launch`).send({ confirm: true }).expect(409);
    expect(res.body.error).toContain("Every asset must be approved");
    expect((await maya.get(`/api/plans/${detail.plan.id}`)).body.plan.status).toBe("drafting");
  });

  it("8. returns 403 when the Admissions Advisor calls planner APIs", async () => {
    const detail = await approvedPlan();
    const sam = await login(advisor.id);
    const id = detail.plan.id;
    const asset = detail.assets[0].id;
    const responses = await Promise.all([
      sam.get("/api/plans"),
      sam.post("/api/plans").send(brief()),
      sam.patch(`/api/plans/${id}/options/${detail.options[0].id}`).send({ budget: 10 }),
      sam.patch(`/api/plans/${id}/assets/${asset}`).send({ content: detail.assets[0].content }),
      sam.post(`/api/plans/${id}/assets/${asset}/approve`),
      sam.post(`/api/plans/${id}/launch`).send({ confirm: true }),
    ]);
    expect(responses.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403]);
    expect(responses[0].body.error).toBeTruthy();
  });
});
