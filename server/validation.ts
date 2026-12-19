import { z } from "zod";
import { AUDIENCES, EVENT_TYPES, FORM_FIELD_TYPES, type Audience, type EventType } from "@shared/domain";
import { isPastInEventZone, todayInEventZone } from "@shared/format";
import { badRequest } from "./errors";

const eventTypes = Object.keys(EVENT_TYPES) as [EventType, ...EventType[]];
const audiences = Object.keys(AUDIENCES) as [Audience, ...Audience[]];

function isRealDate(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const MIN_PAID_BUDGET = 100;

export const briefSchema = z
  .object({
    title: z.string().trim().min(3, "Title needs at least 3 characters").max(120),
    eventType: z.enum(eventTypes),
    program: z.string().trim().min(2, "Program is required").max(80),
    eventDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
      .refine(isRealDate, "Use a valid date")
      .refine((d) => d >= todayInEventZone(), "The event date can't be in the past"),
    eventTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a valid time"),
    audience: z.enum(audiences),
    registrationGoal: z.number().int().min(1, "Goal must be at least 1").max(100_000),
    paidBudget: z
      .number()
      .int()
      .min(MIN_PAID_BUDGET, `Paid budget must be at least $${MIN_PAID_BUDGET}`)
      .max(1_000_000),
  })
  .refine((b) => !isPastInEventZone(b.eventDate, b.eventTime), {
    message: "The event time has already passed",
    path: ["eventTime"],
  });

export const optionUpdateSchema = z
  .object({
    selected: z.boolean().optional(),
    budget: z.number().int().min(0, "Budget can't be negative").max(1_000_000).optional(),
  })
  .refine((v) => v.selected !== undefined || v.budget !== undefined, "Nothing to update");

export const copyContentSchema = z.record(z.string(), z.array(z.string().max(5000)).max(10));

export const formContentSchema = z.object({
  title: z.string().max(200),
  submitLabel: z.string().max(60),
  fields: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        label: z.string().max(300),
        type: z.enum(FORM_FIELD_TYPES),
        required: z.boolean(),
        options: z.array(z.string().max(100)).max(30).optional(),
      }),
    )
    .max(20)
    .refine((fields) => new Set(fields.map((f) => f.id)).size === fields.length, "Field IDs must be unique"),
});

export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue.path.length ? `${issue.path.join(".")}: ` : "";
    throw badRequest(`${where}${issue.message}`);
  }
  return result.data;
}

export const loginSchema = z.object({ userId: z.string().min(1) });

export const chatMessageSchema = z.object({
  text: z.string().trim().min(1, "Type a message").max(1000),
  planId: z.string().nullable().optional(),
});

export const chatActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("approve_plan"), planId: z.string().min(1) }),
  z.object({
    type: z.literal("approve_assets"),
    planId: z.string().min(1),
    assetIds: z.array(z.string()).min(1).max(20),
  }),
  z.object({ type: z.literal("launch"), planId: z.string().min(1) }),
  z.object({ type: z.literal("reopen"), planId: z.string().min(1) }),
]);
