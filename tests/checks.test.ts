import { describe, expect, it } from "vitest";
import { checkAsset, checkForm, findPromise } from "@shared/checks";
import { AD_COPY_SPECS, CHANNELS, LANDING_PAGE_SPEC, type Channel, type FormContent } from "@shared/domain";
import { todayInEventZone } from "@shared/format";
import { TemplateGenerator, templateForm } from "../server/generation/template";
import { brief } from "./helpers";

const googleAd = (headlines: string[], descriptions: string[]) => ({
  kind: "ad_copy" as const,
  channel: "google_search" as const,
  content: { headlines, descriptions },
});

describe("event dates", () => {
  it("uses the Eastern date, so a US evening is still today", () => {
    expect(todayInEventZone(new Date("2026-12-18T03:30:00Z"))).toBe("2026-12-17");
    expect(todayInEventZone(new Date("2026-12-18T06:00:00Z"))).toBe("2026-12-18");
  });
});

describe("channel character limits", () => {
  it("accepts Google copy exactly at the 30/90 limits", () => {
    const issues = checkAsset(
      googleAd(["a".repeat(30), "Headline two", "Headline three"], ["d".repeat(90), "Second description"]),
    );
    expect(issues).toEqual([]);
  });

  it("blocks a 31-character Google headline and a 91-character description", () => {
    const issues = checkAsset(
      googleAd(["a".repeat(31), "Headline two", "Headline three"], ["d".repeat(91), "Second description"]),
    );
    expect(issues.map((i) => i.code)).toEqual(["length", "length"]);
    expect(issues[0].message).toContain("limit is 30");
    expect(issues[1].message).toContain("limit is 90");
  });

  it("flags missing copy slots as empty", () => {
    const issues = checkAsset(googleAd(["Only one"], ["One description"]));
    expect(issues.filter((i) => i.code === "empty")).toHaveLength(3);
  });
});

describe("admission and outcome promises", () => {
  it.each([
    "Guaranteed admission for every attendee",
    "You will be admitted if you attend",
    "Land your dream job after graduation",
    "Double your salary with an MBA",
    "100% placement rate",
    "Acceptance is assured",
  ])("flags %j", (text) => {
    expect(findPromise(text)).not.toBeNull();
  });

  it.each([
    "Meet faculty and learn about admissions requirements",
    "Hear how graduates describe their career paths",
    "Learn about job placement support services",
  ])("allows %j", (text) => {
    expect(findPromise(text)).toBeNull();
  });

  it("blocks a promise anywhere in the landing page", () => {
    const content = Object.fromEntries(LANDING_PAGE_SPEC.map((s) => [s.key, Array(s.count).fill("Neutral text")]));
    content.highlights[1] = "Graduates are guaranteed a job offer";
    const issues = checkAsset({ kind: "landing_page", channel: null, content });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: "promise", field: "Highlight 2" });
  });
});

describe("registration form checks", () => {
  const form = (): FormContent => templateForm(brief(), 0);

  it("passes the generated form", () => {
    expect(checkForm(form())).toEqual([]);
  });

  it("blocks a form without an email-consent field", () => {
    const f = form();
    f.fields = f.fields.filter((field) => field.type !== "email_consent");
    expect(checkForm(f).map((i) => i.code)).toContain("consent");
  });

  it("blocks a form without an email field", () => {
    const f = form();
    f.fields = f.fields.filter((field) => field.type !== "email");
    expect(checkForm(f).map((i) => i.code)).toContain("missing_field");
  });
});

describe("template generator output", () => {
  const generator = new TemplateGenerator();
  const briefs = [
    brief(),
    brief({
      program: "MS in Applied Business Analytics and Data Engineering",
      eventType: "open_house",
      audience: "parents",
    }),
    brief({
      title: "A Very Long Event Title For The Undergraduate Spring Open House Weekend",
      eventType: "campus_tour",
    }),
  ];

  it.each(briefs.map((b, i) => [i, b]))("passes every check for brief %i across variants", async (_, b) => {
    for (let variant = 0; variant < 3; variant++) {
      for (const channel of Object.keys(CHANNELS) as Channel[]) {
        const content = await generator.adCopy({ brief: b, variant }, channel);
        expect(Object.keys(content).sort()).toEqual(AD_COPY_SPECS[channel].map((s) => s.key).sort());
        expect(checkAsset({ kind: "ad_copy", channel, content })).toEqual([]);
      }
      const page = await generator.landingPage({ brief: b, variant });
      expect(checkAsset({ kind: "landing_page", channel: null, content: page })).toEqual([]);
    }
  });

  it("produces different copy when regenerated", async () => {
    const first = await generator.adCopy({ brief: brief(), variant: 0 }, "meta");
    const second = await generator.adCopy({ brief: brief(), variant: 1 }, "meta");
    expect(second).not.toEqual(first);
  });
});
