import { describe, expect, it, vi } from "vitest";
import { createGenerator, generateAsset } from "../server/generation";
import { LlmGenerator } from "../server/generation/llm";
import { brief } from "./helpers";

function fakeFetch(content: string, status = 200) {
  return vi.fn(
    async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status }),
  ) as unknown as typeof fetch;
}

const config = { apiKey: "test-key", baseUrl: "https://llm.test/v1", model: "test-model" };

describe("text generation", () => {
  it("uses the template generator when no API key is configured", () => {
    expect(createGenerator(null).name).toBe("template");
    expect(createGenerator(config).name).toBe("llm");
  });

  it("parses a well-formed LLM response and sends the key only in the header", async () => {
    const fetchImpl = fakeFetch(JSON.stringify({ post: ["Join our free Online MBA webinar. #ConnectedU"] }));
    const llm = new LlmGenerator(config, fetchImpl);
    const content = await llm.adCopy({ brief: brief(), variant: 0 }, "organic_social");
    expect(content).toEqual({ post: ["Join our free Online MBA webinar. #ConnectedU"] });
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://llm.test/v1/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer test-key");
    expect(init.body).not.toContain("test-key");
  });

  it("falls back to the template generator when the LLM returns the wrong shape or fails", async () => {
    const malformed = new LlmGenerator(config, fakeFetch(JSON.stringify({ headlines: ["one"] })));
    const result = await generateAsset(malformed, "ad_copy", "google_search", { brief: brief(), variant: 0 });
    expect(result.generator).toBe("template");
    expect(result.content).toHaveProperty("headlines");

    const noConsent = new LlmGenerator(
      config,
      fakeFetch(
        JSON.stringify({
          title: "Register",
          submitLabel: "Go",
          fields: [{ id: "email", label: "Email", type: "email", required: true }],
        }),
      ),
    );
    expect((await generateAsset(noConsent, "registration_form", null, { brief: brief(), variant: 0 })).generator).toBe(
      "template",
    );

    const down = new LlmGenerator(config, fakeFetch("", 500));
    expect((await generateAsset(down, "landing_page", null, { brief: brief(), variant: 0 })).generator).toBe(
      "template",
    );
  });
});
