import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

/**
 * Login throttle: 5 attempts per IP per 15 minutes, plus 30 per 15 minutes across all IPs
 * (stops a password-guessing botnet that rotates IPs).
 *
 * Production: set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN (or Vercel KV's
 * KV_REST_API_URL + KV_REST_API_TOKEN) so the limit is shared by every serverless instance.
 * Without them it falls back to per-instance memory, which is weaker on Vercel.
 */
const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

const perIp = redis
  ? new Ratelimit({ redis, prefix: "ss-admin-login-ip", limiter: Ratelimit.fixedWindow(5, "15 m") })
  : null;
const global = redis
  ? new Ratelimit({ redis, prefix: "ss-admin-login-all", limiter: Ratelimit.fixedWindow(30, "15 m") })
  : null;

const WINDOW_MS = 15 * 60 * 1000;
const mem = new Map<string, { count: number; until: number }>();

function memHit(key: string, max: number) {
  const now = Date.now();
  const cur = mem.get(key);
  const entry = cur && cur.until > now ? cur : { count: 0, until: now + WINDOW_MS };
  entry.count += 1;
  mem.set(key, entry);
  return entry.count <= max;
}

export const rateLimitMode = redis ? "redis" : "memory";

/** Count one login attempt; returns false when the caller should get a 429. */
export async function allowLoginAttempt(ip: string): Promise<boolean> {
  if (perIp && global) {
    try {
      const [a, b] = await Promise.all([perIp.limit(ip), global.limit("all")]);
      return a.success && b.success;
    } catch (e) {
      console.error("[admin login] rate limiter unavailable, using memory", e);
    }
  }
  const okIp = memHit(`ip:${ip}`, 5);
  const okAll = memHit("all", 30);
  return okIp && okAll;
}

/** Clear the per-IP counter after a successful login. */
export async function resetLoginAttempts(ip: string) {
  mem.delete(`ip:${ip}`);
  if (perIp) await perIp.resetUsedTokens(ip).catch(() => {});
}
