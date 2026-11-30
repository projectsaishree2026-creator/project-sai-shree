import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE, checkPassword, createSessionToken } from "@/lib/admin/session";
import { allowLoginAttempt, resetLoginAttempts } from "@/lib/admin/rate-limit";
import { sameOrigin } from "@/lib/admin/require-admin";
import { ADMIN_KEY_HEADER, adminKey } from "@/lib/admin/admin-path";

const cookieOpts = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};

function clientIp(req: NextRequest) {
  // On Vercel, x-real-ip / the first x-forwarded-for entry is set by the platform, not the client.
  return req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export async function POST(req: NextRequest) {
  // Only the login page at the secret URL knows the key; anything else gets a plain 404.
  const key = adminKey();
  if (!key || req.headers.get(ADMIN_KEY_HEADER) !== key) return new NextResponse(null, { status: 404 });
  if (!(await sameOrigin())) return NextResponse.json({ error: "Cross-site request blocked" }, { status: 403 });
  if (!process.env.ADMIN_PASSWORD || !process.env.ADMIN_SESSION_SECRET) {
    return NextResponse.json({ error: "Admin login is not configured on the server." }, { status: 500 });
  }

  const ip = clientIp(req);
  if (!(await allowLoginAttempt(ip))) {
    return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  }

  const body = (await req.json().catch(() => null)) as { password?: unknown } | null;
  const password = body?.password;
  if (typeof password !== "string" || password.length > 256 || !checkPassword(password)) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }

  await resetLoginAttempts(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(), { ...cookieOpts, maxAge: SESSION_MAX_AGE });
  return res;
}

export async function DELETE() {
  if (!(await sameOrigin())) return NextResponse.json({ error: "Cross-site request blocked" }, { status: 403 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { ...cookieOpts, maxAge: 0 });
  return res;
}
