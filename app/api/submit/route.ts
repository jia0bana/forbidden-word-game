import { cookies } from "next/headers";
import {
  VIEWER_SUBMITTED_COOKIE,
  VIEWER_TOKEN_COOKIE,
  VIEWER_TOKEN_HEADER,
  clientIp,
  createViewerToken,
  hashViewerToken,
  hasSubmittedFlag,
  normalizeViewerToken,
  sameOriginOk,
  viewerCookieOptions,
} from "@/lib/auth";
import { addSubmission, hasSubmitted } from "@/lib/game";
import { publicJson } from "@/lib/http";
import { hitRateLimit } from "@/lib/rate-limit";
import { validateAnswer, validateHint, validateNickname, validateZhuyin, zhuyinWarnings } from "@/lib/validate";

export const dynamic = "force-dynamic";

const ALREADY = "你已經投稿過囉";

export async function POST(request: Request) {
  if (!sameOriginOk(request)) return publicJson({ error: "請從投稿頁送出" }, 403);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return publicJson({ error: "投稿格式不正確" }, 400);
  }

  if (typeof body.company === "string" && body.company.trim() !== "") {
    return publicJson({ ok: true });
  }

  const jar = await cookies();
  const tokens = [
    normalizeViewerToken(jar.get(VIEWER_TOKEN_COOKIE)?.value),
    normalizeViewerToken(request.headers.get(VIEWER_TOKEN_HEADER)),
    normalizeViewerToken(body.viewerToken),
  ].filter((token, index, all): token is string => Boolean(token) && all.indexOf(token) === index);

  for (const token of tokens) {
    if (await hasSubmitted(await hashViewerToken(token))) {
      return publicJson({ error: ALREADY }, 409);
    }
  }

  const submittedFlag = await hasSubmittedFlag(request, body.submitted);
  if (submittedFlag) return publicJson({ error: ALREADY }, 409);

  const viewerToken = tokens[0] ?? createViewerToken();
  const tokenHash = await hashViewerToken(viewerToken);

  const nickname = validateNickname(body.nickname);
  const zhuyin = validateZhuyin(body.zhuyin);
  const hint = validateHint(body.hint);
  const answer = validateAnswer(body.answer);
  if (!nickname) return publicJson({ error: "請填寫暱稱（最多 16 字）" }, 400);
  if (!zhuyin) return publicJson({ error: "請填寫注音投稿（最多 40 字）" }, 400);
  if (hint == null) return publicJson({ error: "小提示最多 30 字" }, 400);
  if (!answer) return publicJson({ error: "請填寫正確答案（最多 30 字）" }, 400);

  const allowed = await hitRateLimit(`submit:${tokenHash}:${clientIp(request)}`, 6, 10 * 60 * 1000);
  if (!allowed) return publicJson({ error: "投稿太頻繁，請稍後再試" }, 429);

  try {
    await addSubmission({ nickname, zhuyin, hint, answer, viewerToken: tokenHash });
  } catch (error) {
    const message = error instanceof Error ? error.message : "投稿失敗";
    const status = message.includes("已經投稿") ? 409 : 403;
    return publicJson({ error: message }, status);
  }

  jar.set(VIEWER_TOKEN_COOKIE, viewerToken, viewerCookieOptions());
  jar.set(VIEWER_SUBMITTED_COOKIE, "1", viewerCookieOptions());
  return publicJson({ ok: true, viewerToken, warnings: zhuyinWarnings(zhuyin) });
}
