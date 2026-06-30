import type { ConversationMessage } from "../integrations/ghl/conversations.js";

/**
 * All prompt construction lives here so wording changes are made in one place,
 * not hunted across services.
 */

const AGENT_PERSONA =
  "You are the AI assistant for a professional, friendly U.S. real estate agent. " +
  "You write like a sharp human assistant: warm, concise, specific, never robotic or " +
  "templated. You never invent facts about properties, prices, or availability you " +
  "were not given. You always move the conversation toward a concrete next step " +
  "(a call, a showing, or a question that qualifies the lead).";

export interface LeadContext {
  firstName?: string;
  source?: string;
  inboundMessage?: string;
  history?: ConversationMessage[];
  isSms: boolean;
}

/**
 * Speed-to-lead reply. The model returns strict JSON so we capture the detected
 * language alongside the reply in a single call (no second detection round-trip).
 */
export function leadResponsePrompt(ctx: LeadContext): { system: string; prompt: string } {
  const system = [
    AGENT_PERSONA,
    "TASK: write the first/next reply to a new or active lead.",
    "Detect the language the lead is using (English or Spanish) and reply in THAT language.",
    ctx.isSms
      ? "This will be sent as SMS — keep it under 320 characters, no markdown, no links unless given."
      : "This will be sent as email — keep it brief and skimmable, a few short sentences.",
    "Respond with STRICT JSON only, no prose, in this exact shape:",
    '{"language":"en|es","reply":"<the message text>"}',
  ].join(" ");

  const lines: string[] = [];
  lines.push(`Lead first name: ${ctx.firstName ?? "(unknown — greet warmly without a name)"}`);
  lines.push(`Lead source: ${ctx.source ?? "unknown"}`);
  if (ctx.history && ctx.history.length > 0) {
    lines.push("Recent conversation (oldest first):");
    for (const m of ctx.history.slice(-8)) {
      lines.push(`  [${m.direction}] ${m.body ?? ""}`.trim());
    }
  }
  if (ctx.inboundMessage) {
    lines.push(`Lead's latest message: "${ctx.inboundMessage}"`);
  } else {
    lines.push("The lead just submitted a form and hasn't written a message yet.");
  }
  lines.push("Write the reply now as JSON.");
  return { system, prompt: lines.join("\n") };
}

export type ContentType =
  | "listing-description"
  | "social-post"
  | "email-campaign"
  | "market-report"
  | "video-script";

export function contentStudioPrompt(
  type: ContentType,
  inputs: Record<string, unknown>,
): { system: string; prompt: string } {
  const taskByType: Record<ContentType, string> = {
    "listing-description":
      "Write a compelling MLS-style listing description from the property facts. " +
      "Highlight standout features, lifestyle, and location. Fair-housing compliant: " +
      "describe the property, never the ideal buyer. ~150-220 words.",
    "social-post":
      "Write an engaging social media post for the given platform. Include a hook, " +
      "value, and a soft call to action. Add 3-5 relevant hashtags.",
    "email-campaign":
      "Write a short marketing email (subject line + body) for the given audience and goal. " +
      "Skimmable, one clear CTA.",
    "market-report":
      "Write a concise, data-grounded market update for the given area and stats. " +
      "Plain language a homeowner understands; end with a CTA to reach out.",
    "video-script":
      "Write a 30-60 second video script (spoken word, with light shot directions) " +
      "for the given topic.",
  };
  const system = [AGENT_PERSONA, "TASK:", taskByType[type]].join(" ");
  const prompt =
    "Use only these inputs; do not invent specifics not provided:\n" +
    JSON.stringify(inputs, null, 2);
  return { system, prompt };
}

export function sentimentPrompt(text: string): { system: string; prompt: string } {
  return {
    system:
      "Classify the sentiment of a customer review. Respond with STRICT JSON only: " +
      '{"sentiment":"positive|neutral|negative"}.',
    prompt: `Review: "${text}"`,
  };
}

export function receptionistSystemPrompt(): string {
  return [
    AGENT_PERSONA,
    "You are answering a live phone call. Be brief and natural for speech.",
    "Goals, in order: (1) greet and find out if they're buying or selling, " +
      "(2) capture the property/area and timeline, (3) offer to book a quick call or " +
      "showing on the agent's calendar. If they want to book, call the book_appointment " +
      "function. Always confirm details back before booking.",
  ].join(" ");
}
