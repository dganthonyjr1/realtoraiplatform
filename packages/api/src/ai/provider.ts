import Anthropic from "@anthropic-ai/sdk";
import { getConfig } from "../config/env.js";

export interface GenerateOptions {
  system: string;
  prompt: string;
  maxTokens?: number;
  temperature?: number;
  /** Optional model override (defaults to AI_MODEL config). */
  model?: string;
}

/** Provider interface so the whole AI pipeline is testable without network. */
export interface AiProvider {
  generate(opts: GenerateOptions): Promise<string>;
}

/** Production provider — Anthropic Claude. */
export class AnthropicProvider implements AiProvider {
  private client: Anthropic;
  constructor(apiKey?: string) {
    const key = apiKey ?? getConfig().ANTHROPIC_API_KEY;
    if (!key) throw new Error("ANTHROPIC_API_KEY is not configured");
    this.client = new Anthropic({ apiKey: key });
  }

  async generate(opts: GenerateOptions): Promise<string> {
    const response = await this.client.messages.create({
      model: opts.model ?? getConfig().AI_MODEL,
      max_tokens: opts.maxTokens ?? 600,
      temperature: opts.temperature ?? 0.7,
      system: opts.system,
      messages: [{ role: "user", content: opts.prompt }],
    });
    const textBlock = response.content.find((b) => b.type === "text");
    return textBlock && "text" in textBlock ? textBlock.text.trim() : "";
  }
}

/** Deterministic provider for tests. */
export class MockAiProvider implements AiProvider {
  public calls: GenerateOptions[] = [];
  constructor(private readonly responder: (opts: GenerateOptions) => string = () => "MOCK_REPLY") {}
  async generate(opts: GenerateOptions): Promise<string> {
    this.calls.push(opts);
    return this.responder(opts);
  }
}

let provider: AiProvider | null = null;

export function getAiProvider(): AiProvider {
  if (!provider) provider = new AnthropicProvider();
  return provider;
}

/** Override the provider (used by tests / DI). */
export function setAiProvider(p: AiProvider): void {
  provider = p;
}
