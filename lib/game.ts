import { randomInt, randomUUID } from "node:crypto";
import { sql } from "./db";

export type Submission = {
  id: string;
  nickname: string;
  zhuyin: string;
  hint: string;
  correct_answer: string;
  done: boolean;
  excluded_from_draw: boolean;
  created_at: string;
  is_test: boolean;
};

export type GameState = {
  submissions_open: boolean;
  selected_id: string | null;
  final_guess: string;
  answer_revealed: boolean;
  winner_id: string | null;
  draw_nonce: number;
  has_guess_image: boolean;
  guess_rev: number;
  submission_limit: number;
};

type StateRow = {
  submissions_open: boolean;
  selected_id: string | null;
  final_guess: string;
  answer_revealed: boolean;
  winner_id: string | null;
  draw_nonce: number;
  has_guess_image: boolean;
  guess_rev: number;
  submission_limit: number;
};

const STATE_SELECT = `select submissions_open, selected_id, final_guess, answer_revealed, winner_id, draw_nonce,
  guess_rev, submission_limit, (final_guess_image is not null) as has_guess_image
  from game_state where id = 1`;

const SUBMISSION_COLUMNS = `id, nickname, zhuyin, hint, correct_answer, done, excluded_from_draw, created_at, is_test`;

function asSubmission(row: Submission): Submission {
  return {
    ...row,
    hint: row.hint ?? "",
    done: Boolean(row.done),
    excluded_from_draw: Boolean(row.excluded_from_draw),
    is_test: Boolean(row.is_test),
  };
}

export async function getState(): Promise<GameState> {
  const rows = await sql<StateRow>(STATE_SELECT);
  const row = rows[0];
  if (!row) {
    await sql("insert into game_state (id) values (1) on conflict (id) do nothing");
    return {
      submissions_open: true,
      selected_id: null,
      final_guess: "",
      answer_revealed: false,
      winner_id: null,
      draw_nonce: 0,
      has_guess_image: false,
      guess_rev: 0,
      submission_limit: 20,
    };
  }
  return {
    ...row,
    has_guess_image: Boolean(row.has_guess_image),
    guess_rev: Number(row.guess_rev ?? 0),
    submission_limit: Number(row.submission_limit ?? 20),
  };
}

export async function listSubmissions(): Promise<Submission[]> {
  const rows = await sql<Submission>(
    `select ${SUBMISSION_COLUMNS}
     from submissions
     order by created_at asc, id asc`,
  );
  return rows.map(asSubmission);
}

export async function countSubmissions(): Promise<number> {
  const rows = await sql<{ n: string | number }>("select count(*)::int as n from submissions where is_test = false");
  return Number(rows[0]?.n ?? 0);
}

export async function hasSubmitted(viewerToken: string): Promise<boolean> {
  const rows = await sql<{ id: string }>("select id from submissions where viewer_token = $1", [viewerToken]);
  return rows.length > 0;
}

export async function submissionsAreOpen(): Promise<{ open: boolean; count: number; limit: number }> {
  const [state, count] = await Promise.all([getState(), countSubmissions()]);
  if (state.submissions_open && count >= state.submission_limit) {
    await setOpen(false);
    return { open: false, count, limit: state.submission_limit };
  }
  return { open: state.submissions_open && count < state.submission_limit, count, limit: state.submission_limit };
}

export async function addSubmission(input: {
  nickname: string;
  zhuyin: string;
  hint: string;
  answer: string;
  viewerToken: string;
}): Promise<void> {
  const status = await submissionsAreOpen();
  if (!status.open) throw new Error("投稿已截止");
  if (await hasSubmitted(input.viewerToken)) throw new Error("你已經投稿過囉");

  try {
    await sql(
      `insert into submissions (id, nickname, zhuyin, hint, correct_answer, viewer_token)
       values ($1, $2, $3, $4, $5, $6)`,
      [randomUUID(), input.nickname, input.zhuyin, input.hint, input.answer, input.viewerToken],
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("submissions_viewer_token_uidx") || message.includes("duplicate key")) {
      throw new Error("你已經投稿過囉");
    }
    throw error;
  }

  const count = await countSubmissions();
  const state = await getState();
  if (count >= state.submission_limit) await setOpen(false);
  else await touch();
}

export async function addTestSubmission(input: {
  nickname: string;
  zhuyin: string;
  answer: string;
}): Promise<void> {
  await sql(
    `insert into submissions (id, nickname, zhuyin, correct_answer, google_sub, is_test)
     values ($1, $2, $3, $4, null, true)`,
    [randomUUID(), input.nickname, input.zhuyin, input.answer],
  );
  await touch();
}

export async function clearTestSubmissions(): Promise<number> {
  const tests = await sql<{ id: string }>("select id from submissions where is_test = true");
  if (tests.length === 0) return 0;
  const ids = new Set(tests.map((row) => row.id));
  const state = await getState();
  if (state.selected_id && ids.has(state.selected_id)) await selectSubmission(null);
  if (state.winner_id && ids.has(state.winner_id)) await clearWinner();
  await sql("delete from submissions where is_test = true");
  await touch();
  return tests.length;
}

export async function setLimit(limit: number): Promise<void> {
  await sql("update game_state set submission_limit = $1, updated_at = now() where id = 1", [limit]);
  const count = await countSubmissions();
  if (count >= limit) await setOpen(false);
}

export async function touch(): Promise<void> {
  await sql("update game_state set updated_at = now() where id = 1");
}

export async function setOpen(open: boolean): Promise<void> {
  if (open) {
    const [state, count] = await Promise.all([getState(), countSubmissions()]);
    if (count >= state.submission_limit) {
      throw new Error("已達投稿上限，請先提高上限再開放");
    }
  }
  await sql("update game_state set submissions_open = $1, updated_at = now() where id = 1", [open]);
}

export async function selectSubmission(id: string | null): Promise<void> {
  if (id) {
    const rows = await sql<{ id: string }>("select id from submissions where id = $1", [id]);
    if (!rows[0]) throw new Error("找不到這筆投稿");
  }
  await sql(
    `update game_state
     set selected_id = $1, final_guess = '', final_guess_image = null, final_guess_mime = null,
         guess_rev = guess_rev + 1, answer_revealed = false, updated_at = now()
     where id = 1`,
    [id],
  );
}

export async function setDone(id: string, done: boolean): Promise<void> {
  await sql("update submissions set done = $1 where id = $2", [done, id]);
  await touch();
}

export async function setExcluded(id: string, excluded: boolean): Promise<void> {
  await sql("update submissions set excluded_from_draw = $1 where id = $2", [excluded, id]);
  await touch();
}

export async function deleteSubmission(id: string): Promise<void> {
  await sql(
    `update game_state
     set selected_id = case when selected_id = $1 then null else selected_id end,
         winner_id = case when winner_id = $1 then null else winner_id end,
         answer_revealed = case when selected_id = $1 then false else answer_revealed end,
         final_guess = case when selected_id = $1 then '' else final_guess end,
         final_guess_image = case when selected_id = $1 then null else final_guess_image end,
         final_guess_mime = case when selected_id = $1 then null else final_guess_mime end,
         guess_rev = case when selected_id = $1 then guess_rev + 1 else guess_rev end,
         updated_at = now()
     where id = 1`,
    [id],
  );
  await sql("delete from submissions where id = $1", [id]);
}

export async function setGuess(guess: string): Promise<void> {
  await sql("update game_state set final_guess = $1, updated_at = now() where id = 1", [guess]);
}

export async function setGuessImage(bytes: Uint8Array, mime: string): Promise<void> {
  await sql(
    `update game_state
     set final_guess_image = $1, final_guess_mime = $2, guess_rev = guess_rev + 1, updated_at = now()
     where id = 1`,
    [Buffer.from(bytes), mime],
  );
}

export async function clearGuessImage(): Promise<void> {
  await sql(
    `update game_state
     set final_guess_image = null, final_guess_mime = null, guess_rev = guess_rev + 1, updated_at = now()
     where id = 1`,
  );
}

export async function getGuessImage(): Promise<{ bytes: Uint8Array; mime: string } | null> {
  const rows = await sql<{ final_guess_image: unknown; final_guess_mime: string | null }>(
    "select final_guess_image, final_guess_mime from game_state where id = 1",
  );
  const row = rows[0];
  if (!row?.final_guess_image || !row.final_guess_mime) return null;
  const { asBytes } = await import("./image");
  const bytes = asBytes(row.final_guess_image);
  if (!bytes) return null;
  return { bytes, mime: row.final_guess_mime };
}

export async function setRevealed(revealed: boolean): Promise<void> {
  await sql("update game_state set answer_revealed = $1, updated_at = now() where id = 1", [revealed]);
}

export async function clearWinner(): Promise<void> {
  await sql("update game_state set winner_id = null, updated_at = now() where id = 1");
}

export async function drawWinner(): Promise<Submission> {
  const eligible = await sql<Submission>(
    `select ${SUBMISSION_COLUMNS}
     from submissions
     where excluded_from_draw = false
     order by created_at asc, id asc`,
  );
  if (eligible.length === 0) throw new Error("沒有可以抽的投稿");
  const winner = asSubmission(eligible[randomInt(eligible.length)]);
  await sql(
    "update game_state set winner_id = $1, draw_nonce = draw_nonce + 1, updated_at = now() where id = 1",
    [winner.id],
  );
  return winner;
}

export async function findSubmission(id: string | null): Promise<Submission | null> {
  if (!id) return null;
  const rows = await sql<Submission>(`select ${SUBMISSION_COLUMNS} from submissions where id = $1`, [id]);
  return rows[0] ? asSubmission(rows[0]) : null;
}
