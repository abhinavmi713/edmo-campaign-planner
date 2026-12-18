import { PROGRAM_SUGGESTIONS, type Audience, type Brief, type Channel, type EventType } from "@shared/domain";

export type AssetTarget = { kind: "ad_copy"; channel: Channel } | { kind: "landing_page" | "registration_form" };

type Intent =
  | { type: "create_plan"; brief: Brief; assumed: string[] }
  | { type: "incomplete_plan"; missing: string[] }
  | { type: "approve_plan" }
  | { type: "approve_assets"; target?: AssetTarget }
  | { type: "regenerate"; target: AssetTarget }
  | { type: "launch" }
  | { type: "reopen" }
  | { type: "select"; channel: Channel; selected: boolean }
  | { type: "set_budget"; channel: Channel; amount: number }
  | { type: "set_goal"; goal: number }
  | { type: "status" }
  | { type: "help" };

const EVENT_KEYWORDS: [RegExp, EventType][] = [
  [/\bwebinars?\b/i, "webinar"],
  [/\binfo(rmation(al)?)?[ -]sessions?\b/i, "info_session"],
  [/\bopen[ -]houses?\b/i, "open_house"],
  [/\bcampus (tours?|visits?)\b/i, "campus_tour"],
  [/\bvirtual (fairs?|events?)\b/i, "virtual_fair"],
];

const EVENT_TITLE: Record<EventType, string> = {
  webinar: "Webinar",
  info_session: "Info Session",
  open_house: "Open House",
  campus_tour: "Campus Tour",
  virtual_fair: "Virtual Fair",
};

const CHANNEL_KEYWORDS: [RegExp, Channel][] = [
  [/\b(google( search)?|search ads?|sem|adwords)\b/i, "google_search"],
  [/\b(meta|facebook|instagram|fb|ig)\b/i, "meta"],
  [/\blinked ?in\b/i, "linkedin"],
  [/\b(retarget(ing)?|remarketing|display)\b/i, "retargeting"],
  [/\b(e-?mail|newsletter)\b/i, "email"],
  [/\b(organic|social posts?)\b/i, "organic_social"],
];

const AUDIENCE_KEYWORDS: [RegExp, Audience][] = [
  [/\b(working )?professionals?\b|\bworking adults\b/i, "working_professionals"],
  [/\bhigh[ -]school|\b(juniors|seniors|teens)\b/i, "high_school_students"],
  [/\b(parents|families)\b/i, "parents"],
  [/\btransfer(s| students)?\b/i, "transfer_students"],
  [/\brecent (college )?grad(uate)?s\b/i, "recent_graduates"],
  [/\binternational\b/i, "international_students"],
];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function findChannel(text: string): Channel | null {
  return CHANNEL_KEYWORDS.find(([re]) => re.test(text))?.[1] ?? null;
}

function findAssetTarget(text: string): AssetTarget | null {
  if (/\blanding( page)?\b/i.test(text)) return { kind: "landing_page" };
  if (/\b(registration )?form\b/i.test(text)) return { kind: "registration_form" };
  const channel = findChannel(text);
  return channel ? { kind: "ad_copy", channel } : null;
}

function parseAmount(raw: string, thousands?: string): number {
  const value = Number(raw.replace(/,/g, ""));
  return Math.round(thousands ? value * 1000 : value);
}

function parseMoney(text: string): number | null {
  const match =
    text.match(/\$\s?(\d[\d,]*(?:\.\d+)?)\s*(k)?\b/i) ??
    text.match(/\b(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:dollars|usd)\b/i) ??
    text.match(/\bbudget (?:of |is |to |at )?\$?(\d[\d,]*(?:\.\d+)?)\s*(k)?\b/i);
  return match ? parseAmount(match[1], match[2]) : null;
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function nextOccurrence(month: number, day: number, today: string): string {
  const year = Number(today.slice(0, 4));
  const candidate = `${year}-${pad(month)}-${pad(day)}`;
  return candidate >= today ? candidate : `${year + 1}-${pad(month)}-${pad(day)}`;
}

function parseDate(text: string, today: string): string | null {
  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[0];
  const named = text.match(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?\b/i,
  );
  if (named) {
    const month = MONTHS.indexOf(named[1].toLowerCase()) + 1;
    const day = Number(named[2]);
    return named[3] ? `${named[3]}-${pad(month)}-${pad(day)}` : nextOccurrence(month, day, today);
  }
  const numeric = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?\b/);
  if (numeric) {
    const month = Number(numeric[1]);
    const day = Number(numeric[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return numeric[3] ? `${numeric[3]}-${pad(month)}-${pad(day)}` : nextOccurrence(month, day, today);
    }
  }
  return null;
}

function parseTime(text: string): string | null {
  const match =
    text.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) ?? text.match(/\bat\s+(\d{1,2}):(\d{2})\b/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return `${pad(hour)}:${pad(minute)}`;
}

function parseGoal(text: string): number | null {
  const match =
    text.match(/\b(\d[\d,]*)\s*(?:registrations|registrants|sign-?ups|attendees|people|leads)\b/i) ??
    text.match(/\bgoal (?:of |is |to |at )?(\d[\d,]*)\b/i);
  return match ? Number(match[1].replace(/,/g, "")) : null;
}

function parseProgram(text: string): string | null {
  const known = PROGRAM_SUGGESTIONS.find((p) => text.toLowerCase().includes(p.toLowerCase()));
  if (known) return known;
  const match = text.match(
    /\bfor (?:the |our )?([A-Z][\w&.'-]*(?:\s+(?:in|of|and|&)?\s*[A-Z][\w&.'-]*)*)(?=\s+(?:program\s+)?(?:on|with|at|for|targeting|aimed|to|in|next)\b|[,.!?]|$)/,
  );
  return match ? match[1].trim() : null;
}

function inferAudience(text: string, program: string | null): Audience | null {
  const direct = AUDIENCE_KEYWORDS.find(([re]) => re.test(text))?.[1];
  if (direct) return direct;
  if (!program) return null;
  if (/\b(mba|ms|m\.s\.|ma|med|m\.ed|master'?s?|phd|doctor|executive|certificate|graduate|online)\b/i.test(program)) {
    return "working_professionals";
  }
  if (/\b(bs|ba|b\.s\.|bachelor'?s?|undergrad(uate)?|freshman|first-year)\b/i.test(program))
    return "high_school_students";
  return null;
}

function parseCreate(text: string, today: string): Intent | null {
  const eventType = EVENT_KEYWORDS.find(([re]) => re.test(text))?.[1];
  if (!eventType || /\b(approve|launch|reopen|status)\b/i.test(text)) return null;
  if (!/\b(plan|create|set up|setup|organi[sz]e|run|host|promote|new|start)\b/i.test(text)) return null;

  const program = parseProgram(text);
  const eventDate = parseDate(text, today);
  const paidBudget = parseMoney(text);
  const missing = [
    !program && "the program (for example “for the Online MBA”)",
    !eventDate && "the date (for example “on Jan 14”)",
    paidBudget === null && "the paid budget (for example “with $4,000”)",
  ].filter(Boolean) as string[];
  if (missing.length || !program || !eventDate || paidBudget === null) return { type: "incomplete_plan", missing };

  const assumed: string[] = [];
  const time = parseTime(text);
  if (!time) assumed.push("time 6:00 PM ET");
  let audience = inferAudience(text, program);
  if (!audience) {
    audience = "working_professionals";
    assumed.push("audience: working professionals");
  } else if (!AUDIENCE_KEYWORDS.some(([re]) => re.test(text))) {
    assumed.push(`audience inferred from the program`);
  }
  let goal = parseGoal(text);
  if (!goal) {
    goal = Math.max(10, Math.round(paidBudget / 50 / 5) * 5);
    assumed.push(`registration goal ${goal} (about $50 per registration)`);
  }
  const quoted = text.match(/["“]([^"”]{3,120})["”]/)?.[1];
  return {
    type: "create_plan",
    assumed,
    brief: {
      title: quoted ?? `${program} ${EVENT_TITLE[eventType]}`,
      eventType,
      program,
      eventDate,
      eventTime: time ?? "18:00",
      audience,
      registrationGoal: goal,
      paidBudget,
    },
  };
}

export function parseIntent(raw: string, today: string): Intent {
  const text = raw.trim();
  if (/^(help|\?|what can you do)/i.test(text)) return { type: "help" };

  const create = parseCreate(text, today);
  if (create) return create;

  if (/\b(launch|go live|publish)\b/i.test(text)) return { type: "launch" };
  if (/\b(reopen|revise|go back to) (the )?(plan|recommendations|brief)\b/i.test(text)) return { type: "reopen" };

  if (/\bapprove\b/i.test(text)) {
    if (/\b(plan|recommendations?|options?|campaign plan)\b/i.test(text) && !/\b(assets?|drafts?|copy)\b/i.test(text)) {
      return { type: "approve_plan" };
    }
    const target = /\b(all|every|everything)\b/i.test(text) ? null : findAssetTarget(text);
    return target ? { type: "approve_assets", target } : { type: "approve_assets" };
  }

  if (/\b(regenerate|rewrite|redo|refresh|new version|another version)\b/i.test(text)) {
    const target = findAssetTarget(text);
    if (target) return { type: "regenerate", target };
  }

  const goalMatch = text.match(/\bgoal\b\D*(\d[\d,]*)/i);
  if (goalMatch) return { type: "set_goal", goal: Number(goalMatch[1].replace(/,/g, "")) };

  const channel = findChannel(text);
  if (channel) {
    const bare = text.match(/\b(\d{2,}(?:,\d{3})*)\b/)?.[1];
    const amount = parseMoney(text) ?? (bare ? Number(bare.replace(/,/g, "")) : NaN);
    if (
      Number.isFinite(amount) &&
      /\b(budget|set|give|put|allocate|spend|move|make|change|increase|decrease|raise|lower)\b|\$/i.test(text)
    ) {
      return { type: "set_budget", channel, amount };
    }
    if (/\b(drop|remove|exclude|deselect|unselect|skip|turn off|disable|without)\b/i.test(text)) {
      return { type: "select", channel, selected: false };
    }
    if (/\b(add|include|select|use|turn on|enable|keep)\b/i.test(text))
      return { type: "select", channel, selected: true };
  }

  if (/\b(status|summary|summarize|where are we|what'?s next|next step|show|progress)\b/i.test(text))
    return { type: "status" };
  return { type: "help" };
}
