import { cookies } from "next/headers";
import {
  VIEWER_SUBMITTED_COOKIE,
  VIEWER_TOKEN_COOKIE,
  hashViewerToken,
  normalizeViewerToken,
} from "./auth";
import { hasSubmitted, submissionsAreOpen } from "./game";
import type { PublicSubmitState } from "./public-state";

export async function loadPublicSubmitState(): Promise<PublicSubmitState> {
  const jar = await cookies();
  const token = normalizeViewerToken(jar.get(VIEWER_TOKEN_COOKIE)?.value);
  const submittedFlag = jar.get(VIEWER_SUBMITTED_COOKIE)?.value === "1";
  const status = await submissionsAreOpen();
  const alreadySubmitted =
    submittedFlag || (token ? await hasSubmitted(await hashViewerToken(token)) : false);
  return {
    open: status.open,
    count: status.count,
    limit: status.limit,
    alreadySubmitted,
  };
}
