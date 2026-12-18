import {
  AUDIENCES,
  CHANNEL_KEYS,
  CHANNELS,
  EVENT_TYPES,
  estimatedRegistrations,
  hasFixedEstimate,
  IN_PERSON_EVENTS,
  type Audience,
  type Brief,
  type Channel,
  type EventType,
} from "@shared/domain";

export interface Recommendation {
  channel: Channel;
  audience: string;
  reason: string;
  budget: number;
  costPerRegistration: number;
  estimatedRegistrations: number;
  selected: boolean;
  score: number;
}

const AUDIENCE_FIT: Record<Audience, Record<Channel, number>> = {
  working_professionals: { linkedin: 5, google_search: 5, retargeting: 4, email: 4, meta: 3, organic_social: 2 },
  high_school_students: { meta: 5, organic_social: 5, google_search: 4, retargeting: 3, email: 3, linkedin: 0 },
  parents: { meta: 5, google_search: 4, email: 4, retargeting: 3, organic_social: 2, linkedin: 1 },
  transfer_students: { google_search: 5, meta: 4, email: 4, retargeting: 3, organic_social: 3, linkedin: 1 },
  recent_graduates: { linkedin: 4, google_search: 4, meta: 4, organic_social: 3, retargeting: 3, email: 3 },
  international_students: { google_search: 5, meta: 4, organic_social: 3, retargeting: 3, email: 3, linkedin: 3 },
};

const EVENT_ADJUSTMENT: Record<EventType, Partial<Record<Channel, number>>> = {
  webinar: { email: 1, retargeting: 1 },
  virtual_fair: { email: 1, organic_social: 1 },
  info_session: { email: 1, google_search: 1 },
  open_house: { meta: 1, google_search: 1, linkedin: -1 },
  campus_tour: { meta: 1, organic_social: 1, linkedin: -2 },
};

const TARGETING: Record<Channel, Record<Audience, string>> = {
  google_search: {
    working_professionals: "Searches for part-time, online and executive degree programs",
    high_school_students: "Searches for colleges, majors and campus visits",
    parents: "Searches for college visits, costs and financial aid",
    transfer_students: "Searches for transfer credit and transfer admissions",
    recent_graduates: "Searches for master's programs and graduate school",
    international_students: "Searches for US universities, visas and English requirements",
  },
  meta: {
    working_professionals: "Adults 25–45 interested in career growth and online learning",
    high_school_students: "Instagram users 16–18 interested in college life and majors",
    parents: "Parents 40–60 of teens, interested in college planning",
    transfer_students: "Adults 19–26 enrolled at community colleges",
    recent_graduates: "Adults 21–27 with a bachelor's degree",
    international_students: "Students 17–25 interested in studying in the US",
  },
  linkedin: {
    working_professionals: "Managers and individual contributors with 3–12 years of experience",
    high_school_students: "Not a fit for this audience",
    parents: "Parents in professional roles (broad match)",
    transfer_students: "Members currently in associate degree programs",
    recent_graduates: "Members who graduated in the last 3 years",
    international_students: "Members outside the US with a bachelor's degree",
  },
  retargeting: {
    working_professionals: "Visitors to program and tuition pages in the last 30 days",
    high_school_students: "Visitors to admissions and majors pages in the last 30 days",
    parents: "Visitors to cost, aid and visit pages in the last 30 days",
    transfer_students: "Visitors to transfer pages in the last 30 days",
    recent_graduates: "Visitors to graduate program pages in the last 30 days",
    international_students: "Visitors to international admissions pages in the last 30 days",
  },
  email: {
    working_professionals: "CRM inquiries and past applicants for graduate programs",
    high_school_students: "Inquiry list and search-name purchases for the next entry term",
    parents: "Parent contacts captured at fairs and visits",
    transfer_students: "Transfer inquiries and partner community-college lists",
    recent_graduates: "Alumni and senior-year students opted in to graduate updates",
    international_students: "International inquiries and agent-referred leads",
  },
  organic_social: {
    working_professionals: "University LinkedIn page and alumni groups",
    high_school_students: "University Instagram and TikTok followers",
    parents: "University Facebook page and parent groups",
    transfer_students: "University Instagram and community-college partner pages",
    recent_graduates: "University Instagram, LinkedIn and alumni channels",
    international_students: "University Instagram and international student ambassadors",
  },
};

function eventNote(eventType: EventType): string {
  if (IN_PERSON_EVENTS.includes(eventType))
    return "Geo-targeted to a 150-mile radius of campus for an in-person event.";
  return `Works nationally because the ${EVENT_TYPES[eventType].toLowerCase()} is online.`;
}

function roundTo(value: number, step: number) {
  return Math.round(value / step) * step;
}

function allocate(total: number, weights: number[], step: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || sum === 0) return weights.map(() => 0);
  const parts = weights.map((w) => roundTo((total * w) / sum, step));
  const drift = total - parts.reduce((a, b) => a + b, 0);
  parts[weights.findIndex((w) => w > 0)] += drift;
  return parts;
}

const EMAIL_SHARE = 0.02;
const OWNED_CHANNELS: Channel[] = ["email", "organic_social"];

function stepFor(total: number) {
  return total >= 2000 ? 50 : 10;
}

function emailBudget(total: number) {
  return Math.max(10, roundTo(total * EMAIL_SHARE, 10));
}

function splitBudget(total: number, picked: { channel: Channel; score: number }[], selected: boolean[]): number[] {
  const paidSelected = picked.some((p, i) => selected[i] && !hasFixedEstimate(p.channel) && p.channel !== "email");
  const budgets = picked.map((p, i) => {
    if (!selected[i] || hasFixedEstimate(p.channel)) return 0;
    if (p.channel === "email") return paidSelected ? emailBudget(total) : total;
    return 0;
  });
  const remaining = total - budgets.reduce((a, b) => a + b, 0);
  const weights = picked.map((p, i) =>
    selected[i] && !hasFixedEstimate(p.channel) && p.channel !== "email" ? p.score * p.score : 0,
  );
  const paid = allocate(remaining, weights, stepFor(total));
  return budgets.map((b, i) => b + paid[i]);
}

function suggestedBudget(channel: Channel, total: number) {
  if (hasFixedEstimate(channel)) return 0;
  if (channel === "email") return emailBudget(total);
  return roundTo(total * 0.1, 10);
}

function reasonFor(channel: Channel, brief: Pick<Brief, "audience" | "eventType">, score: number) {
  const info = CHANNELS[channel];
  const cost = hasFixedEstimate(channel)
    ? `No media cost, with a fixed estimate of ${info.fixedEstimate} registrations.`
    : `Benchmark cost is $${info.costPerRegistration} per registration.`;
  const targeting = OWNED_CHANNELS.includes(channel) ? "" : ` ${eventNote(brief.eventType)}`;
  return `${info.why}. Fit for ${AUDIENCES[brief.audience].toLowerCase()}: ${score}/6.${targeting} ${cost}`;
}

export function recommend(brief: Pick<Brief, "audience" | "eventType" | "paidBudget">): Recommendation[] {
  const adjust = EVENT_ADJUSTMENT[brief.eventType];
  const scored = CHANNEL_KEYS.map((channel) => ({
    channel,
    score: AUDIENCE_FIT[brief.audience][channel] + (adjust[channel] ?? 0),
  })).sort((a, b) => b.score - a.score);

  const picked = scored.filter((s) => s.score >= 3).slice(0, 6);
  for (const s of scored) {
    if (picked.length >= 4) break;
    if (!picked.includes(s) && s.score > 0) picked.push(s);
  }

  const selected = picked.map((p) => p.score >= 4);
  if (!selected.some((on, i) => on && !hasFixedEstimate(picked[i].channel))) {
    selected[picked.findIndex((p) => !hasFixedEstimate(p.channel))] = true;
  }
  const budgets = splitBudget(brief.paidBudget, picked, selected);

  return picked.map((p, i) => {
    const costPerRegistration = CHANNELS[p.channel].costPerRegistration;
    const budget = selected[i] ? budgets[i] : suggestedBudget(p.channel, brief.paidBudget);
    return {
      channel: p.channel,
      score: p.score,
      audience: TARGETING[p.channel][brief.audience],
      reason: reasonFor(p.channel, brief, p.score),
      budget,
      costPerRegistration,
      estimatedRegistrations: estimatedRegistrations({ channel: p.channel, budget, costPerRegistration }),
      selected: selected[i],
    };
  });
}
