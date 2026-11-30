import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/admin/session";
import { ADMIN_KEY_HEADER, adminKey } from "@/lib/admin/admin-path";

/**
 * 1. Admin website editor lives at a secret URL: /<ADMIN_PATH> and /<ADMIN_PATH>/login.
 *    The real route files are in app/admin, but /admin itself is never reachable from outside:
 *    a direct request to /admin, /admin/login or /api/admin/* without the secret gets a normal 404,
 *    so the site gives no sign that an admin panel exists. If ADMIN_PATH is not set, the editor is off.
 *    (Route handlers still check the session themselves — this is the first gate, not the only one.)
 * 2. Permanently redirect any doctor or service URL containing capital letters to its
 *    lowercase form (e.g. /doctors/dr-manasi-Das → /doctors/dr-manasi-das).
 */

const NOT_FOUND_PATH = "/__not-found__";
const adminHeaders = { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow" };

function notFound(request: NextRequest) {
  return NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url), { status: 404 });
}

function withAdminHeaders(res: NextResponse) {
  for (const [k, v] of Object.entries(adminHeaders)) res.headers.set(k, v);
  return res;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const key = adminKey();
  const signedIn = () => verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  // Internal admin paths: never served directly.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return notFound(request);

  // Admin APIs: hidden unless signed in (login needs the secret key header sent by the login page).
  if (pathname.startsWith("/api/admin/") || pathname === "/api/admin") {
    if (!key) return notFound(request);
    if (pathname === "/api/admin/login") {
      return request.headers.get(ADMIN_KEY_HEADER) === key ? withAdminHeaders(NextResponse.next()) : notFound(request);
    }
    return (await signedIn()) ? withAdminHeaders(NextResponse.next()) : notFound(request);
  }

  // Secret admin URL → internal /admin routes.
  if (key && (pathname === `/${key}` || pathname.startsWith(`/${key}/`))) {
    const rest = pathname.slice(key.length + 1).replace(/\/$/, "");
    const url = request.nextUrl.clone();
    if (rest === "/login") {
      url.pathname = "/admin/login";
      return withAdminHeaders(NextResponse.rewrite(url));
    }
    if (rest !== "") return notFound(request);
    if (!(await signedIn())) {
      url.pathname = `/${key}/login`;
      url.search = "";
      return withAdminHeaders(NextResponse.redirect(url));
    }
    url.pathname = "/admin";
    return withAdminHeaders(NextResponse.rewrite(url));
  }

  if (pathname.startsWith("/doctors/") || pathname.startsWith("/services/")) {
    const lower = pathname.toLowerCase();
    if (pathname !== lower) {
      const url = request.nextUrl.clone();
      url.pathname = lower;
      return NextResponse.redirect(url, 308);
    }
  }
  return NextResponse.next();
}

export const config = {
  // Every page and API route (the secret admin URL can't be listed statically), but not static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|images/|.*\\.(?:png|jpg|jpeg|webp|avif|svg|ico|gif|woff2?|txt|xml|webmanifest)$).*)"],
};
