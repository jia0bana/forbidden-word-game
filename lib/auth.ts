import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "./db";

export const VIEWER_TOKEN_COOKIE = "bana_viewer_token";
export const VIEWER_SUBMITTED_COOKIE = "bana_submitted";
export const VIEWER_TOKEN_HEADER = "x-viewer-token";

const VIEWER_TOKEN_RE = /^[a-f0-9]{64}$/;

function published(): boolean {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
}

async function sessionSecret(): Promise<string> {
  const rows = await sql<{ value: string }>("select value from app_kv where key = $1", ["session_secret"]);
  if (rows[0]?.value) return rows[0].value;
  const value = randomBytes(32).toString("hex");
  await sql("insert into app_kv (key, value) values ($1, $2) on conflict (key) do nothing", [
    "session_secret",
    value,
  ]);
  const again = await sql<{ value: string }>("select value from app_kv where key = $1", ["session_secret"]);
  return again[0]?.value ?? value;
}

function hashToken(token: string, secret: string): string {
  return createHash("sha256").update(`${secret}:${token}`).digest("hex");
}

export function normalizeViewerToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim().toLowerCase();
  return VIEWER_TOKEN_RE.test(token) ? token : null;
}

export function createViewerToken(): string {
  return randomBytes(32).toString("hex");
}

export async function hashViewerToken(token: string): Promise<string> {
  const secret = await sessionSecret();
  return hashToken(token, secret);
}

export async function readViewerToken(request: Request, bodyToken?: unknown): Promise<string | null> {
  const jar = await cookies();
  return (
    normalizeViewerToken(jar.get(VIEWER_TOKEN_COOKIE)?.value) ||
    normalizeViewerToken(request.headers.get(VIEWER_TOKEN_HEADER)) ||
    normalizeViewerToken(bodyToken)
  );
}

export async function hasSubmittedFlag(request: Request, bodyFlag?: unknown): Promise<boolean> {
  const jar = await cookies();
  if (jar.get(VIEWER_SUBMITTED_COOKIE)?.value === "1") return true;
  return bodyFlag === true || bodyFlag === "1";
}

export function viewerCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: cookieSecure(),
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  };
}

export function cookieSecure(): boolean {
  return published() || process.env.NODE_ENV === "production";
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim().slice(0, 80) || "unknown";
  return request.headers.get("x-real-ip")?.trim().slice(0, 80) || "unknown";
}

export function sameOriginOk(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return true;
  if (site) return false;
  const origin = request.headers.get("origin");
  return Boolean(origin);
}
