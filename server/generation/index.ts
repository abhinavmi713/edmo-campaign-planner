import type { AssetContent, AssetKind, Channel } from "@shared/domain";
import { LlmGenerator, type LlmConfig } from "./llm";
import { TemplateGenerator } from "./template";
import type { GenerationContext, TextGenerator } from "./types";

export type { GenerationContext, TextGenerator };

const template = new TemplateGenerator();

export function createGenerator(llm: LlmConfig | null): TextGenerator {
  return llm ? new LlmGenerator(llm) : template;
}

function produce(generator: TextGenerator, kind: AssetKind, channel: Channel | null, ctx: GenerationContext) {
  if (kind === "landing_page") return generator.landingPage(ctx);
  if (kind === "registration_form") return generator.registrationForm(ctx);
  if (!channel) throw new Error("Ad copy needs a channel");
  return generator.adCopy(ctx, channel);
}

export async function generateAsset(
  generator: TextGenerator,
  kind: AssetKind,
  channel: Channel | null,
  ctx: GenerationContext,
): Promise<{ content: AssetContent; generator: string }> {
  try {
    return { content: await produce(generator, kind, channel, ctx), generator: generator.name };
  } catch (error) {
    if (generator === template) throw error;
    console.warn(`[generation] ${generator.name} failed, falling back to template: ${(error as Error).message}`);
    return { content: await produce(template, kind, channel, ctx), generator: template.name };
  }
}
