import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { getAiProvider } from "../../ai/provider.js";
import { contentStudioPrompt, type ContentType } from "../../ai/prompts.js";
import { createSocialDraft } from "../../integrations/ghl/social.js";

/**
 * AI Content Studio — generates marketing assets and stores them as drafts.
 * Social posts can optionally be pushed to the GHL Social Planner for the agent
 * to review/schedule (GHL owns the actual posting).
 */
export async function generateContent(params: {
  locationId: string;
  type: ContentType;
  title?: string;
  inputs: Record<string, unknown>;
  pushToSocialPlanner?: boolean;
}): Promise<{ id: string; content: string; ghlAssetId?: string }> {
  const { system, prompt } = contentStudioPrompt(params.type, params.inputs);
  const content = await getAiProvider().generate({ system, prompt, maxTokens: 800, temperature: 0.8 });

  let ghlAssetId: string | undefined;
  if (params.pushToSocialPlanner && params.type === "social-post") {
    const draft = await createSocialDraft(params.locationId, { summary: content });
    ghlAssetId = draft.id;
  }

  const asset = await prisma.contentAsset.create({
    data: {
      locationId: params.locationId,
      type: params.type,
      title: params.title,
      content,
      meta: params.inputs as Prisma.InputJsonValue,
      status: ghlAssetId ? "published" : "draft",
      ghlAssetId,
    },
  });

  return { id: asset.id, content, ghlAssetId };
}
