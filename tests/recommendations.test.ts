import { describe, expect, it } from "vitest";
import {
  AUDIENCES,
  CHANNELS,
  EVENT_TYPES,
  estimatedRegistrations,
  type Audience,
  type EventType,
} from "@shared/domain";
import { recommend } from "../server/recommendations";
import { planApprovalIssues } from "@shared/checks";

describe("recommend", () => {
  const combos = (Object.keys(AUDIENCES) as Audience[]).flatMap((audience) =>
    (Object.keys(EVENT_TYPES) as EventType[]).map((eventType) => [audience, eventType] as const),
  );

  it.each(combos)(
    "returns 4–6 options whose selected budgets equal the paid budget (%s, %s)",
    (audience, eventType) => {
      const options = recommend({ audience, eventType, paidBudget: 4000 });
      expect(options.length).toBeGreaterThanOrEqual(4);
      expect(options.length).toBeLessThanOrEqual(6);
      expect(new Set(options.map((o) => o.channel)).size).toBe(options.length);
      const selectedTotal = options.filter((o) => o.selected).reduce((s, o) => s + o.budget, 0);
      expect(selectedTotal).toBe(4000);
      expect(options.every((o) => o.budget >= 0 && o.reason && o.audience)).toBe(true);
      expect(options.every((o) => o.estimatedRegistrations === estimatedRegistrations(o))).toBe(true);
    },
  );

  it("leads with LinkedIn and Google for working professionals and skips LinkedIn for high schoolers", () => {
    const pros = recommend({ audience: "working_professionals", eventType: "webinar", paidBudget: 4000 });
    expect(
      pros
        .slice(0, 2)
        .map((o) => o.channel)
        .sort(),
    ).toEqual(["google_search", "linkedin"]);
    const teens = recommend({ audience: "high_school_students", eventType: "open_house", paidBudget: 4000 });
    expect(teens.map((o) => o.channel)).not.toContain("linkedin");
  });

  it("estimates registrations as budget divided by cost per registration, rounded down", () => {
    expect(estimatedRegistrations({ channel: "google_search", budget: 1000, costPerRegistration: 45 })).toBe(22);
    expect(estimatedRegistrations({ channel: "meta", budget: 0, costPerRegistration: 28 })).toBe(0);
  });

  it("uses the doc's cost per registration for every channel", () => {
    expect(Object.fromEntries(Object.entries(CHANNELS).map(([k, c]) => [k, c.costPerRegistration]))).toEqual({
      google_search: 45,
      linkedin: 55,
      meta: 28,
      retargeting: 18,
      email: 2,
      organic_social: 0,
    });
  });

  it("gives organic social a $0 budget and a fixed estimate of 15", () => {
    const teens = recommend({ audience: "high_school_students", eventType: "campus_tour", paidBudget: 1500 });
    const organic = teens.find((o) => o.channel === "organic_social")!;
    expect(organic.budget).toBe(0);
    expect(organic.estimatedRegistrations).toBe(15);
  });

  it("keeps email to a small share of the budget", () => {
    const email = recommend({ audience: "working_professionals", eventType: "webinar", paidBudget: 4000 }).find(
      (o) => o.channel === "email",
    )!;
    expect(email.selected).toBe(true);
    expect(email.budget).toBeLessThanOrEqual(200);
  });
});

describe("plan approval gate", () => {
  it("requires at least one selected option", () => {
    expect(planApprovalIssues(1000, [{ channel: "meta", budget: 500, selected: false }])).toEqual([
      "Select at least one channel.",
    ]);
  });

  it("blocks selected budgets above the paid budget", () => {
    const issues = planApprovalIssues(1000, [
      { channel: "meta", budget: 700, selected: true },
      { channel: "linkedin", budget: 400, selected: true },
    ]);
    expect(issues[0]).toContain("over the $1,000 paid budget");
  });

  it("blocks a selected paid option with no budget but allows organic at $0", () => {
    expect(planApprovalIssues(1000, [{ channel: "email", budget: 0, selected: true }])[0]).toContain("no budget");
    expect(
      planApprovalIssues(1000, [
        { channel: "meta", budget: 900, selected: true },
        { channel: "organic_social", budget: 0, selected: true },
      ]),
    ).toEqual([]);
  });
});
