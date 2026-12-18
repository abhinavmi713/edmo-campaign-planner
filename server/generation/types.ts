import type { Brief, Channel, CopyContent, FormContent } from "@shared/domain";

export interface GenerationContext {
  brief: Brief;
  variant: number;
}

export interface TextGenerator {
  readonly name: string;
  adCopy(ctx: GenerationContext, channel: Channel): Promise<CopyContent>;
  landingPage(ctx: GenerationContext): Promise<CopyContent>;
  registrationForm(ctx: GenerationContext): Promise<FormContent>;
}
