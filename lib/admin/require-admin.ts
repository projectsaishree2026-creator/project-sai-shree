import "server-only";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "./session";

/**
 * For state-changing requests, the browser's Origin header must match this site.
 * The session cookie is already SameSite=strict; this is a second, independent CSRF check.
 */
export async function sameOrigin() {
  const h = await headers();
  const origin = h.get("origin");
  if (!origin) return true; // non-browser clients (curl etc.) send no Origin and carry no victim's cookie
  const host = h.get("x-forwarded-host") ?? h.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Returns a 401/403 response if the request has no valid admin session (or is cross-site), otherwise null. */
export async function requireAdmin(method = "GET") {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token))) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (method !== "GET" && method !== "HEAD" && !(await sameOrigin())) {
    return NextResponse.json({ error: "Cross-site request blocked" }, { status: 403 });
  }
  return null;
}
