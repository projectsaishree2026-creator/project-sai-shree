/**
 * Secret URL segment for the admin editor, from the ADMIN_PATH env var (server-only, never NEXT_PUBLIC).
 * Example: ADMIN_PATH=ss-x7k2m9q4 → editor at /ss-x7k2m9q4, login at /ss-x7k2m9q4/login.
 * Must be 8+ chars of lowercase letters, digits and dashes, and must not clash with a real page.
 * Returns null (editor disabled) if it's missing or invalid.
 */
const RESERVED = new Set(["admin", "api", "about", "blog", "contact", "doctors", "faq", "locations", "services", "or", "_next"]);

export const ADMIN_KEY_HEADER = "x-admin-key";

export function adminKey(): string | null {
  const v = (process.env.ADMIN_PATH ?? "").trim().replace(/^\/+|\/+$/g, "");
  if (!/^[a-z0-9-]{8,64}$/.test(v) || RESERVED.has(v)) return null;
  return v;
}
