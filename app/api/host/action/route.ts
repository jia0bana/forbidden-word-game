import { sameOriginOk } from "@/lib/auth";
import {
  addTestSubmission,
  clearGuessImage,
  clearTestSubmissions,
  clearWinner,
  deleteSubmission,
  drawWinner,
  selectSubmission,
  setDone,
  setExcluded,
  setGuess,
  setLimit,
  setOpen,
  setRevealed,
} from "@/lib/game";
import { json } from "@/lib/http";
import { validateAnswer, validateGuess, validateLimit, validateNickname, validateZhuyin } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOriginOk(request)) return json({ error: "請從主辦頁操作" }, 403);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "操作格式不正確" }, 400);
  }

  const action = typeof body.action === "string" ? body.action : "";
  const id = typeof body.id === "string" ? body.id : "";

  try {
    if (action === "open") {
      await setOpen(Boolean(body.open));
    } else if (action === "limit") {
      const limit = validateLimit(body.limit);
      if (!limit) return json({ error: "上限請填 1 到 200 的整數" }, 400);
      await setLimit(limit);
    } else if (action === "select") {
      await selectSubmission(id || null);
    } else if (action === "done") {
      if (!id) return json({ error: "缺少投稿" }, 400);
      await setDone(id, Boolean(body.done));
    } else if (action === "exclude") {
      if (!id) return json({ error: "缺少投稿" }, 400);
      await setExcluded(id, Boolean(body.excluded));
    } else if (action === "delete") {
      if (!id) return json({ error: "缺少投稿" }, 400);
      await deleteSubmission(id);
    } else if (action === "testSubmit") {
      const nickname = validateNickname(body.nickname);
      const zhuyin = validateZhuyin(body.zhuyin);
      const answer = validateAnswer(body.answer);
      if (!nickname) return json({ error: "請填寫暱稱（最多 16 字）" }, 400);
      if (!zhuyin) return json({ error: "請填寫注音投稿（最多 40 字）" }, 400);
      if (!answer) return json({ error: "請填寫正確答案（最多 30 字）" }, 400);
      await addTestSubmission({ nickname, zhuyin, answer });
    } else if (action === "clearTests") {
      await clearTestSubmissions();
    } else if (action === "guess") {
      await setGuess(validateGuess(body.guess));
    } else if (action === "clearGuessImage") {
      await clearGuessImage();
    } else if (action === "reveal") {
      await setRevealed(Boolean(body.revealed));
    } else if (action === "draw") {
      const winner = await drawWinner();
      return json({ ok: true, winner: { id: winner.id, nickname: winner.nickname } });
    } else if (action === "clearWinner") {
      await clearWinner();
    } else {
      return json({ error: "不支援的操作" }, 400);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "操作失敗";
    return json({ error: message }, 400);
  }

  return json({ ok: true });
}
