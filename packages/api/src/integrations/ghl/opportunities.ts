import { ghlClient } from "./client.js";

/**
 * Buyer/Seller pipeline stage moves. Most pipeline automation should live as
 * native GHL Workflows — this is only for stage changes triggered by EXTERNAL
 * events this app observes (transaction milestone, receptionist qualified a seller).
 */
export async function moveOpportunityStage(
  locationId: string,
  opportunityId: string,
  pipelineStageId: string,
): Promise<void> {
  await ghlClient.request({
    method: "PUT",
    path: `/opportunities/${opportunityId}`,
    locationId,
    body: { pipelineStageId },
  });
}

export async function createOpportunity(
  locationId: string,
  data: {
    contactId: string;
    pipelineId: string;
    pipelineStageId: string;
    name: string;
    monetaryValue?: number;
    source?: string;
  },
): Promise<{ id: string }> {
  const res = await ghlClient.request<{ opportunity: { id: string } }>({
    method: "POST",
    path: `/opportunities/`,
    locationId,
    body: { locationId, status: "open", ...data },
  });
  return res.opportunity;
}
