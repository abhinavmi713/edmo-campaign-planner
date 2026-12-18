export const ROLES = ["marketing", "advisor"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  marketing: "Marketing",
  advisor: "Admissions Advisor",
};

export const EVENT_TYPES = {
  webinar: "Webinar",
  info_session: "Information session",
  open_house: "Open house",
  campus_tour: "Campus tour",
  virtual_fair: "Virtual fair",
} as const;
export type EventType = keyof typeof EVENT_TYPES;
export const IN_PERSON_EVENTS: EventType[] = ["open_house", "campus_tour"];

export const AUDIENCES = {
  working_professionals: "Working professionals",
  high_school_students: "High school juniors & seniors",
  parents: "Parents & families",
  transfer_students: "Transfer students",
  recent_graduates: "Recent college graduates",
  international_students: "International students",
} as const;
export type Audience = keyof typeof AUDIENCES;

export const PROGRAM_SUGGESTIONS = [
  "Online MBA",
  "MS in Data Science",
  "MS in Cybersecurity",
  "BS in Nursing",
  "BS in Computer Science",
  "MEd in Educational Leadership",
  "Undergraduate Admissions",
];

interface ChannelInfo {
  label: string;
  costPerRegistration: number;
  fixedEstimate?: number;
  why: string;
}

export const CHANNEL_KEYS = ["google_search", "linkedin", "meta", "retargeting", "email", "organic_social"] as const;
export type Channel = (typeof CHANNEL_KEYS)[number];

export const CHANNELS: Record<Channel, ChannelInfo> = {
  google_search: {
    label: "Google Search",
    costPerRegistration: 45,
    why: "High-intent searchers looking for the degree",
  },
  linkedin: {
    label: "LinkedIn",
    costPerRegistration: 55,
    why: "Best for working professionals",
  },
  meta: {
    label: "Meta (FB/IG)",
    costPerRegistration: 28,
    why: "Broad awareness at a lower cost",
  },
  retargeting: {
    label: "Retargeting",
    costPerRegistration: 18,
    why: "Re-engages past visitors who did not register",
  },
  email: {
    label: "Email",
    costPerRegistration: 2,
    why: "Existing inquiry list at minimal cost",
  },
  organic_social: {
    label: "Organic Social",
    costPerRegistration: 0,
    fixedEstimate: 15,
    why: "Free university posts",
  },
};

export function hasFixedEstimate(channel: Channel): boolean {
  return CHANNELS[channel].costPerRegistration === 0;
}

export type PlanStatus = "planning" | "drafting" | "launched";
export type AssetKind = "ad_copy" | "landing_page" | "registration_form";
export type AssetStatus = "draft" | "approved";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface Brief {
  title: string;
  eventType: EventType;
  program: string;
  eventDate: string;
  eventTime: string;
  audience: Audience;
  registrationGoal: number;
  paidBudget: number;
}

export interface Plan extends Brief {
  id: string;
  status: PlanStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  launchedAt: string | null;
}

export interface CampaignOption {
  id: string;
  planId: string;
  channel: Channel;
  audience: string;
  reason: string;
  budget: number;
  costPerRegistration: number;
  estimatedRegistrations: number;
  selected: boolean;
  position: number;
}

export interface CopyFieldSpec {
  key: string;
  label: string;
  limit: number;
  count: number;
  multiline?: boolean;
}

export type CopyContent = Record<string, string[]>;

export const FORM_FIELD_TYPES = ["text", "email", "tel", "select", "checkbox", "email_consent"] as const;
export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export interface FormField {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options?: string[];
}

export interface FormContent {
  title: string;
  submitLabel: string;
  fields: FormField[];
}

export type AssetContent = CopyContent | FormContent;

export interface Asset {
  id: string;
  planId: string;
  kind: AssetKind;
  channel: Channel | null;
  content: AssetContent;
  status: AssetStatus;
  version: number;
  generator: string;
  errors: CheckIssue[];
  updatedAt: string;
  approvedBy: string | null;
  approvedAt: string | null;
  externalRef: string | null;
  liveUrl: string | null;
}

export interface CheckIssue {
  code: "length" | "promise" | "consent" | "missing_field" | "empty";
  field: string;
  message: string;
}

export interface LaunchedItem {
  id: string;
  planId: string;
  kind: "campaign" | "landing_page" | "registration_form";
  channel: Channel | null;
  name: string;
  externalRef: string;
  budget: number;
  url: string | null;
  launchedAt: string;
}

export interface AuditEntry {
  id: number;
  planId: string | null;
  planTitle: string | null;
  action: string;
  item: string | null;
  detail: Record<string, unknown> | null;
  createdAt: string;
  user: Pick<User, "id" | "name" | "email" | "role">;
}

export interface PlanDetail {
  plan: Plan;
  options: CampaignOption[];
  assets: Asset[];
  launches: LaunchedItem[];
  issues: Record<string, CheckIssue[]>;
  generator: string;
  pageUrl: string;
}

export interface PlanSummary extends Plan {
  selectedBudget: number;
  estimatedRegistrations: number;
  channels: Channel[];
  assetsTotal: number;
  assetsApproved: number;
}

export const AD_COPY_SPECS: Record<Channel, CopyFieldSpec[]> = {
  google_search: [
    { key: "headlines", label: "Headline", limit: 30, count: 3 },
    { key: "descriptions", label: "Description", limit: 90, count: 2 },
  ],
  meta: [
    { key: "primaryText", label: "Primary text", limit: 125, count: 1, multiline: true },
    { key: "headline", label: "Headline", limit: 40, count: 1 },
    { key: "cta", label: "Call to action", limit: 20, count: 1 },
  ],
  linkedin: [
    { key: "introText", label: "Intro text", limit: 150, count: 1, multiline: true },
    { key: "headline", label: "Headline", limit: 70, count: 1 },
    { key: "cta", label: "Call to action", limit: 20, count: 1 },
  ],
  retargeting: [
    { key: "headline", label: "Short headline", limit: 30, count: 1 },
    { key: "longHeadline", label: "Long headline", limit: 90, count: 1 },
    { key: "description", label: "Description", limit: 90, count: 1 },
  ],
  email: [
    { key: "subject", label: "Subject line", limit: 60, count: 1 },
    { key: "preheader", label: "Preheader", limit: 100, count: 1 },
    { key: "body", label: "Body", limit: 900, count: 1, multiline: true },
  ],
  organic_social: [{ key: "post", label: "Post", limit: 280, count: 1, multiline: true }],
};

export const LANDING_PAGE_SPEC: CopyFieldSpec[] = [
  { key: "headline", label: "Headline", limit: 70, count: 1 },
  { key: "subheadline", label: "Subheadline", limit: 160, count: 1, multiline: true },
  { key: "body", label: "Body", limit: 900, count: 1, multiline: true },
  { key: "highlights", label: "Highlight", limit: 100, count: 3 },
  { key: "cta", label: "Button label", limit: 25, count: 1 },
];

type EstimateInput = Pick<CampaignOption, "channel" | "budget" | "costPerRegistration">;

export function estimatedRegistrations({ channel, budget, costPerRegistration }: EstimateInput): number {
  if (costPerRegistration > 0) return Math.floor(budget / costPerRegistration);
  return CHANNELS[channel].fixedEstimate ?? 0;
}

export function planTotals(options: (EstimateInput & { selected: boolean })[]) {
  const chosen = options.filter((o) => o.selected);
  return {
    budget: chosen.reduce((sum, o) => sum + o.budget, 0),
    registrations: chosen.reduce((sum, o) => sum + estimatedRegistrations(o), 0),
  };
}

export function assetLabel(asset: Pick<Asset, "kind" | "channel">): string {
  if (asset.kind === "landing_page") return "Landing page";
  if (asset.kind === "registration_form") return "Registration form";
  return `${asset.channel ? CHANNELS[asset.channel].label : "Ad"} copy`;
}

export function isFormContent(content: AssetContent): content is FormContent {
  return Array.isArray((content as FormContent).fields);
}
