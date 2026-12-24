import { getState, listSubmissions } from "@/lib/game";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const [state, submissions] = await Promise.all([getState(), listSubmissions()]);
  const testCount = submissions.filter((item) => item.is_test).length;
  return json({ state, submissions, count: submissions.length - testCount, testCount });
}
