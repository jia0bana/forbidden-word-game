import { createHash } from "node:crypto";
import { sql } from "./db";

export async function hitRateLimit(bucket: string, limit: number, windowMs: number): Promise<boolean> {
  const key = createHash("sha256").update(bucket).digest("hex");
  const rows = await sql<{ window_start: Date | string; hits: number }>(
    "select window_start, hits from rate_limits where bucket = $1",
    [key],
  );
  const now = Date.now();
  const current = rows[0];
  const started = current ? new Date(current.window_start).getTime() : 0;
  if (!current || now - started > windowMs) {
    await sql(
      `insert into rate_limits (bucket, window_start, hits)
       values ($1, now(), 1)
       on conflict (bucket) do update set window_start = now(), hits = 1`,
      [key],
    );
    return true;
  }
  if (current.hits >= limit) return false;
  await sql("update rate_limits set hits = hits + 1 where bucket = $1", [key]);
  return true;
}
