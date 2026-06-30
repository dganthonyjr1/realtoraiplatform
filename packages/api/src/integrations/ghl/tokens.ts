import { getConfig } from "../../config/env.js";
import { decrypt, encrypt } from "../../lib/crypto.js";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";

/**
 * Per-location GHL token resolution.
 *
 * Resolution order:
 *   1. If the location has an OAuth access token, use it (refresh if expiring).
 *   2. Otherwise fall back to the global private-integration token (single-tenant dev).
 */

const REFRESH_SKEW_MS = 5 * 60 * 1000; // refresh 5 min before expiry

interface GhlTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number; // seconds
  scope?: string;
  locationId?: string;
  companyId?: string;
}

/** Exchange an OAuth authorization code (or refresh token) for tokens. */
export async function requestOAuthTokens(
  params:
    | { grantType: "authorization_code"; code: string }
    | { grantType: "refresh_token"; refreshToken: string },
): Promise<GhlTokenResponse> {
  const cfg = getConfig();
  if (!cfg.GHL_OAUTH_CLIENT_ID || !cfg.GHL_OAUTH_CLIENT_SECRET) {
    throw new Error("OAuth client credentials are not configured");
  }

  const body = new URLSearchParams({
    client_id: cfg.GHL_OAUTH_CLIENT_ID,
    client_secret: cfg.GHL_OAUTH_CLIENT_SECRET,
    grant_type: params.grantType,
    ...(params.grantType === "authorization_code"
      ? { code: params.code, redirect_uri: cfg.GHL_OAUTH_REDIRECT_URI }
      : { refresh_token: params.refreshToken }),
  });

  const res = await fetch(`${cfg.GHL_BASE_URL}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
  });
  if (!res.ok) {
    throw new Error(`GHL OAuth token request failed (${res.status}): ${await res.text()}`);
  }
  return (await res.json()) as GhlTokenResponse;
}

/** Upsert a connected location from an OAuth token response (tokens encrypted). */
export async function saveOAuthTokens(tokens: GhlTokenResponse): Promise<string> {
  const locationId = tokens.locationId;
  if (!locationId) {
    throw new Error("OAuth token response did not include a locationId");
  }
  const tokenExpires = new Date(Date.now() + tokens.expires_in * 1000);
  await prisma.ghlLocation.upsert({
    where: { locationId },
    create: {
      locationId,
      companyId: tokens.companyId,
      accessToken: encrypt(tokens.access_token),
      refreshToken: encrypt(tokens.refresh_token),
      tokenExpires,
      scopes: tokens.scope,
    },
    update: {
      companyId: tokens.companyId,
      accessToken: encrypt(tokens.access_token),
      refreshToken: encrypt(tokens.refresh_token),
      tokenExpires,
      scopes: tokens.scope,
      active: true,
    },
  });
  logger.info({ locationId }, "Saved GHL OAuth tokens");
  return locationId;
}

/** Resolve a usable access token for a location, refreshing if needed. */
export async function getAccessTokenForLocation(locationId: string): Promise<string> {
  const location = await prisma.ghlLocation.findUnique({ where: { locationId } });

  if (location?.accessToken && location.refreshToken) {
    const expiringSoon =
      !location.tokenExpires || location.tokenExpires.getTime() - Date.now() < REFRESH_SKEW_MS;

    if (!expiringSoon) {
      return decrypt(location.accessToken);
    }

    // Token expiring/expired — refresh.
    try {
      const refreshed = await requestOAuthTokens({
        grantType: "refresh_token",
        refreshToken: decrypt(location.refreshToken),
      });
      await prisma.ghlLocation.update({
        where: { locationId },
        data: {
          accessToken: encrypt(refreshed.access_token),
          refreshToken: encrypt(refreshed.refresh_token),
          tokenExpires: new Date(Date.now() + refreshed.expires_in * 1000),
          scopes: refreshed.scope ?? location.scopes,
        },
      });
      return refreshed.access_token;
    } catch (err) {
      logger.error({ err, locationId }, "Failed to refresh GHL token");
      // Fall through to the private-integration token if available.
    }
  }

  const pit = getConfig().GHL_PRIVATE_INTEGRATION_TOKEN;
  if (pit) return pit;

  throw new Error(
    `No GHL token available for location ${locationId}. Install via OAuth or set GHL_PRIVATE_INTEGRATION_TOKEN.`,
  );
}
