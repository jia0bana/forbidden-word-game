import { cookies } from "next/headers";
import {
  VIEWER_TOKEN_COOKIE,
  VIEWER_TOKEN_HEADER,
  createViewerToken,
  hashViewerToken,
  hasSubmittedFlag,
  normalizeViewerToken,
  readViewerToken,
  viewerCookieOptions,
} from "@/lib/auth";
import { hasSubmitted, submissionsAreOpen } from "@/lib/game";
import { publicJson } from "@/lib/http";

export const dynamic = "force-dynamic";

async function submittedToken(request: Request): Promise<string | null> {
  const jar = await cookies();
  const candidates = [
    normalizeViewerToken(jar.get(VIEWER_TOKEN_COOKIE)?.value),
    normalizeViewerToken(request.headers.get(VIEWER_TOKEN_HEADER)),
  ];
  for (const token of candidates) {
    if (token && (await hasSubmitted(await hashViewerToken(token)))) return token;
  }
  return null;
}

export async function GET(request: Request) {
  const status = await submissionsAreOpen();
  const used = await submittedToken(request);
  const existing = used ?? (await readViewerToken(request));
  const viewerToken = existing ?? createViewerToken();
  const jar = await cookies();
  jar.set(VIEWER_TOKEN_COOKIE, viewerToken, viewerCookieOptions());

  return publicJson({
    open: status.open,
    count: status.count,
    limit: status.limit,
    viewerToken,
    alreadySubmitted: Boolean(used) || (await hasSubmittedFlag(request)),
  });
}
