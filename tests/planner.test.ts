import { describe, expect, it } from "vitest";
import type { CopyContent, FormContent, PlanDetail } from "@shared/domain";
import { listAudit } from "../server/audit";
import { AppError } from "../server/errors";
import {
  approveAsset,
  approvePlan,
  createPlan,
  editAsset,
  getPlanDetail,
  launchPlan,
  regenerateAsset,
  reopenPlan,
  updateBrief,
  updateOption,
} from "../server/planner";
import { advisor, brief, marketer } from "./helpers";

async function expectError(promise: Promise<unknown>, status: number, text?: string) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).status).toBe(status);
  if (text) expect((error as AppError).message).toContain(text);
  return error as AppError;
}

async function approveAll(detail: PlanDetail) {
  let latest = detail;
  for (const asset of detail.assets) latest = await approveAsset(marketer, detail.plan.id, asset.id);
  return latest;
}

describe("brief validation", () => {
  it("rejects a past date, a budget under $100 and zero goal on the server", async () => {
    await expectError(createPlan(marketer, brief({ eventDate: "2020-01-01" })), 400, "past");
    await expectError(createPlan(marketer, brief({ paidBudget: -5 })), 400, "at least $100");
    await expectError(createPlan(marketer, brief({ paidBudget: 0 })), 400, "at least $100");
    await expectError(createPlan(marketer, brief({ registrationGoal: 0 })), 400);
    await expectError(createPlan(marketer, { ...brief(), eventType: "party" }), 400);
  });
});

describe("approval gates", () => {
  it("creates recommendations and blocks plan approval when selected budgets exceed the paid budget", async () => {
    const detail = await createPlan(marketer, brief({ paidBudget: 2000 }));
    expect(detail.options.length).toBeGreaterThanOrEqual(4);
    const option = detail.options[0];
    await updateOption(marketer, detail.plan.id, option.id, { budget: 5000 });
    await expectError(approvePlan(marketer, detail.plan.id), 409, "over the $2,000 paid budget");
  });

  it("generates one ad per selected channel plus a landing page and form on approval, then locks the plan", async () => {
    const created = await createPlan(marketer, brief());
    const selected = created.options.filter((o) => o.selected).length;
    const approved = await approvePlan(marketer, created.plan.id);
    expect(approved.plan.status).toBe("drafting");
    expect(approved.assets.filter((a) => a.kind === "ad_copy")).toHaveLength(selected);
    expect(approved.assets.map((a) => a.kind)).toEqual(expect.arrayContaining(["landing_page", "registration_form"]));
    expect(approved.assets.every((a) => a.status === "draft")).toBe(true);

    await expectError(approvePlan(marketer, created.plan.id), 409, "already been approved");
    await expectError(updateOption(marketer, created.plan.id, created.options[0].id, { budget: 1 }), 409);
    await expectError(updateBrief(marketer, created.plan.id, brief({ paidBudget: 9000 })), 409);
  });

  it("blocks approving copy that breaks the Google limit, and logs the blocked attempt", async () => {
    const detail = await approvePlan(marketer, (await createPlan(marketer, brief())).plan.id);
    const google = detail.assets.find((a) => a.channel === "google_search")!;
    const content = structuredClone(google.content) as CopyContent;
    content.headlines[0] = "This headline is far too long for Google";
    await editAsset(marketer, detail.plan.id, google.id, content);

    const error = await expectError(approveAsset(marketer, detail.plan.id, google.id), 409);
    expect(error.issues?.[0]).toMatchObject({ code: "length", field: "Headline 1" });
    const audit = await listAudit(detail.plan.id);
    expect(audit[0]).toMatchObject({ action: "asset.approval_blocked", user: { email: marketer.email } });
  });

  it("blocks approving a form whose email-consent field was removed", async () => {
    const detail = await approvePlan(marketer, (await createPlan(marketer, brief())).plan.id);
    const form = detail.assets.find((a) => a.kind === "registration_form")!;
    const content = structuredClone(form.content) as FormContent;
    content.fields = content.fields.filter((f) => f.type !== "email_consent");
    await editAsset(marketer, detail.plan.id, form.id, content);
    const error = await expectError(approveAsset(marketer, detail.plan.id, form.id), 409);
    expect(error.issues?.map((i) => i.code)).toContain("consent");
  });

  it("resets an approved asset to draft when it is edited or regenerated", async () => {
    const detail = await approvePlan(marketer, (await createPlan(marketer, brief())).plan.id);
    const page = detail.assets.find((a) => a.kind === "landing_page")!;
    await approveAsset(marketer, detail.plan.id, page.id);

    const content = structuredClone(page.content) as CopyContent;
    content.headline = ["Meet the Online MBA team"];
    const edited = await editAsset(marketer, detail.plan.id, page.id, content);
    expect(edited.assets.find((a) => a.id === page.id)?.status).toBe("draft");

    await approveAsset(marketer, detail.plan.id, page.id);
    const regenerated = await regenerateAsset(marketer, detail.plan.id, page.id);
    const after = regenerated.assets.find((a) => a.id === page.id)!;
    expect(after.status).toBe("draft");
    expect(after.version).toBe(2);
  });
});

describe("launch", () => {
  it("refuses to launch until every asset is approved, and requires explicit confirmation", async () => {
    const detail = await approvePlan(marketer, (await createPlan(marketer, brief())).plan.id);
    await expectError(launchPlan(marketer, detail.plan.id, true), 409, "Still in draft");
    const ready = await approveAll(detail);
    await expectError(launchPlan(marketer, detail.plan.id, false), 409, "confirmation");
    expect(ready.plan.status).toBe("drafting");
  });

  it("launches once, lists what went live and locks everything afterwards", async () => {
    const detail = await approvePlan(marketer, (await createPlan(marketer, brief())).plan.id);
    await approveAll(detail);
    const launched = await launchPlan(marketer, detail.plan.id, true);

    const campaigns = launched.launches.filter((l) => l.kind === "campaign");
    expect(launched.plan.status).toBe("launched");
    expect(campaigns).toHaveLength(detail.assets.filter((a) => a.kind === "ad_copy").length);
    expect(launched.launches.map((l) => l.kind)).toEqual(expect.arrayContaining(["landing_page", "registration_form"]));

    await expectError(launchPlan(marketer, detail.plan.id, true), 409, "already launched");
    await expectError(regenerateAsset(marketer, detail.plan.id, detail.assets[0].id), 409, "locked");
    await expectError(reopenPlan(marketer, detail.plan.id), 409);
  });

  it("does not double-launch when two launches race", async () => {
    const detail = await approvePlan(marketer, (await createPlan(marketer, brief())).plan.id);
    await approveAll(detail);
    const results = await Promise.allSettled([
      launchPlan(marketer, detail.plan.id, true),
      launchPlan(marketer, detail.plan.id, true),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

describe("concurrent changes", () => {
  it("lets only one of two simultaneous edits to the same asset through", async () => {
    const detail = await approvePlan(marketer, (await createPlan(marketer, brief())).plan.id);
    const page = detail.assets.find((a) => a.kind === "landing_page")!;
    const edit = (headline: string) =>
      editAsset(marketer, detail.plan.id, page.id, { ...(page.content as CopyContent), headline: [headline] });
    const results = await Promise.allSettled([edit("Meet the faculty"), edit("Meet the students")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason.status).toBe(409);
  });

  it("never applies a budget edit and a plan approval that race each other", async () => {
    const created = await createPlan(marketer, brief());
    const results = await Promise.allSettled([
      approvePlan(marketer, created.plan.id),
      updateOption(marketer, created.plan.id, created.options[0].id, { budget: 9999 }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBeLessThanOrEqual(1);
    const latest = await getPlanDetail(created.plan.id);
    if (latest.plan.status === "drafting") expect(latest.options[0].budget).toBe(created.options[0].budget);
  });

  it("refuses to approve an asset whose content changed after it was checked", async () => {
    const detail = await approvePlan(marketer, (await createPlan(marketer, brief())).plan.id);
    const google = detail.assets.find((a) => a.channel === "google_search")!;
    const bad = structuredClone(google.content) as CopyContent;
    bad.headlines[0] = "Guaranteed admission for all applicants";
    const results = await Promise.allSettled([
      approveAsset(marketer, detail.plan.id, google.id),
      editAsset(marketer, detail.plan.id, google.id, bad),
    ]);
    const after = (await getPlanDetail(detail.plan.id)).assets.find((a) => a.id === google.id)!;
    expect(after.status === "approved" && (after.content as CopyContent).headlines[0].includes("Guaranteed")).toBe(
      false,
    );
    expect(results.some((r) => r.status === "fulfilled")).toBe(true);
  });

  it("does not launch if an asset was moved back to draft just before launch", async () => {
    const detail = await approvePlan(marketer, (await createPlan(marketer, brief())).plan.id);
    const approved = await approveAll(detail);
    const page = approved.assets.find((a) => a.kind === "landing_page")!;
    await Promise.allSettled([
      editAsset(marketer, detail.plan.id, page.id, { ...(page.content as CopyContent), headline: ["New headline"] }),
      launchPlan(marketer, detail.plan.id, true),
    ]);
    const after = await getPlanDetail(detail.plan.id);
    if (after.plan.status === "launched") expect(after.assets.every((a) => a.status === "approved")).toBe(true);
    else expect(after.assets.find((a) => a.id === page.id)?.status).toBe("draft");
  });
});

describe("content sanitising", () => {
  it("keeps only the channel's own fields when copy is edited", async () => {
    const detail = await approvePlan(marketer, (await createPlan(marketer, brief())).plan.id);
    const google = detail.assets.find((a) => a.channel === "google_search")!;
    const edited = await editAsset(marketer, detail.plan.id, google.id, {
      ...(google.content as CopyContent),
      headlines: ["Only one"],
      injected: ["<script>"],
    });
    const content = edited.assets.find((a) => a.id === google.id)!.content as CopyContent;
    expect(Object.keys(content).sort()).toEqual(["descriptions", "headlines"]);
    expect(content.headlines).toEqual(["Only one", "", ""]);
  });

  it("rejects a form with duplicate field IDs", async () => {
    const detail = await approvePlan(marketer, (await createPlan(marketer, brief())).plan.id);
    const form = detail.assets.find((a) => a.kind === "registration_form")!;
    const content = structuredClone(form.content) as FormContent;
    content.fields.push({ ...content.fields[0] });
    await expectError(editAsset(marketer, detail.plan.id, form.id, content), 400, "unique");
  });
});

describe("roles and audit", () => {
  it("refuses every planner action for an admissions advisor", async () => {
    const detail = await createPlan(marketer, brief());
    await expectError(createPlan(advisor, brief()), 403);
    await expectError(updateOption(advisor, detail.plan.id, detail.options[0].id, { selected: false }), 403);
    await expectError(approvePlan(advisor, detail.plan.id), 403);
    await expectError(launchPlan(advisor, detail.plan.id, true), 403);
  });

  it("records who did each edit, approval and launch, in order", async () => {
    const created = await createPlan(marketer, brief());
    await updateOption(marketer, created.plan.id, created.options[0].id, { budget: 1000 });
    const detail = await approvePlan(marketer, created.plan.id);
    await approveAll(detail);
    await launchPlan(marketer, detail.plan.id, true);

    const actions = (await listAudit(created.plan.id)).map((e) => e.action).reverse();
    expect(actions).toEqual([
      "plan.created",
      "option.edited",
      "plan.approved",
      ...detail.assets.map(() => "asset.approved"),
      "plan.launched",
    ]);
    const entry = (await listAudit(created.plan.id))[0];
    expect(entry.user).toMatchObject({ id: marketer.id, role: "marketing" });
    expect(new Date(entry.createdAt).getTime()).not.toBeNaN();
  });
});
