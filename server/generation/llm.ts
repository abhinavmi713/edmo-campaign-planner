import { z } from "zod";
import {
  AD_COPY_SPECS,
  AUDIENCES,
  CHANNELS,
  EVENT_TYPES,
  FORM_FIELD_TYPES,
  LANDING_PAGE_SPEC,
  type Channel,
  type CopyContent,
  type CopyFieldSpec,
  type FormContent,
} from "@shared/domain";
import { eventWhen } from "@shared/format";
import type { GenerationContext, TextGenerator } from "./types";

export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

const RULES = [
  "You write marketing copy for Connected University, a fictional US university.",
  "Never promise admission, acceptance, jobs, salary gains or other outcomes. Never use the word 'guarantee'.",
  "Respect every character limit exactly. Plain text only, no markdown.",
  "Respond with a single JSON object and nothing else.",
].join(" ");

const formSchema = z.object({
  title: z.string().min(1),
  submitLabel: z.string().min(1),
  fields: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        type: z.enum(FORM_FIELD_TYPES),
        required: z.boolean(),
        options: z.array(z.string()).optional(),
      }),
    )
    .min(1)
    .refine((fields) => fields.some((f) => f.type === "email"), "Form needs an email field")
    .refine(
      (fields) => fields.some((f) => f.type === "email_consent" && f.required),
      "Form needs a required email-consent field",
    ),
});

function copySchema(specs: CopyFieldSpec[]) {
  return z.object(
    Object.fromEntries(specs.map((s) => [s.key, z.array(z.string().min(1)).length(s.count)])),
  ) as z.ZodType<CopyContent>;
}

function describeSpecs(specs: CopyFieldSpec[]): string {
  return specs
    .map((s) => `"${s.key}": array of exactly ${s.count} string(s), each at most ${s.limit} characters`)
    .join("; ");
}

function describeBrief({ brief, variant }: GenerationContext): string {
  return [
    `Event: ${brief.title} (${EVENT_TYPES[brief.eventType]})`,
    `Program: ${brief.program}`,
    `When: ${eventWhen(brief.eventDate, brief.eventTime)}`,
    `Audience: ${AUDIENCES[brief.audience]}`,
    `Variation number: ${variant} (write a fresh angle for each variation)`,
  ].join("\n");
}

export class LlmGenerator implements TextGenerator {
  readonly name = "llm";

  constructor(
    private config: LlmConfig,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  private async complete<T>(prompt: string, schema: z.ZodType<T>): Promise<T> {
    const response = await this.fetchImpl(`${this.config.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.config.apiKey}` },
      body: JSON.stringify({
        model: this.config.model,
        temperature: 0.8,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: RULES },
          { role: "user", content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`LLM request failed with status ${response.status}`);
    const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const text = body.choices?.[0]?.message?.content;
    if (!text) throw new Error("LLM returned no content");
    return schema.parse(JSON.parse(text));
  }

  adCopy(ctx: GenerationContext, channel: Channel) {
    const specs = AD_COPY_SPECS[channel];
    return this.complete(
      `${describeBrief(ctx)}\n\nWrite ${CHANNELS[channel].label} ad copy that drives event registrations. JSON keys: ${describeSpecs(specs)}.`,
      copySchema(specs),
    );
  }

  landingPage(ctx: GenerationContext) {
    return this.complete(
      `${describeBrief(ctx)}\n\nWrite the event landing page. JSON keys: ${describeSpecs(LANDING_PAGE_SPEC)}.`,
      copySchema(LANDING_PAGE_SPEC),
    );
  }

  registrationForm(ctx: GenerationContext): Promise<FormContent> {
    return this.complete(
      `${describeBrief(ctx)}\n\nDesign a short registration form. JSON: {"title": string, "submitLabel": string, "fields": [{"id": string, "label": string, "type": one of ${FORM_FIELD_TYPES.join("|")}, "required": boolean, "options"?: string[]}]}. You must include exactly one field of type "email" and one required field of type "email_consent" asking permission to send emails about the event.`,
      formSchema,
    );
  }
}
