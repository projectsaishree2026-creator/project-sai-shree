# Security Audit: Sai Shree Polyclinic website (admin editor focus)

- **Site:** saishreepolyclinic.com · **Repo:** projectsaishree2026-creator/project-sai-shree
- **Date:** 2026-11-30 · **Audited commit:** `fc466dd` · **Fix branch:** `security-audit/2026-11-30`
- **Stack:** Next.js 16 (App Router, `proxy.ts`), React 19, zod, no database. The admin editor saves content as GitHub commits; Vercel redeploys.

## Summary

| Severity | Found | Fixed | Needs Arsh |
|---|---|---|---|
| Critical | 1 | 1 | – |
| High | 1 | 1 (code) | set Upstash env vars |
| Medium | 3 | 3 | – |
| Low | 4 | 3 | 1 |
| Info | 4 | – | review |

**Verdict:** the admin panel's core design was already sound: every admin API checks the session itself, not just `proxy.ts`. The serious risk was the **outdated Next.js version**, which allowed unauthenticated remote code execution on the whole server whether or not anyone could log in. That and the weaker spots below are now fixed. No audit can promise "unhackable": see *Not covered*.

## Findings

| ID | Sev | Category | Location | Status |
|---|---|---|---|---|
| F1 | Critical | Dependencies | `package.json` (next 16.2.4) | Fixed |
| F2 | High | Brute force | `app/api/admin/login/route.ts` | Fixed in code; Upstash pending (in-memory limit + secret `ADMIN_PATH` meanwhile) |
| F3 | Medium | Headers / clickjacking | `next.config.js` | Fixed |
| F4 | Medium | Dependencies | zod < 4.6.6 + 16 transitive advisories | Fixed |
| F5 | Medium | Sessions | `lib/admin/session.ts` | Fixed |
| F6 | Low | File upload | `app/api/admin/upload/route.ts` | Fixed |
| F7 | Low | CSRF (defense in depth) | `lib/admin/require-admin.ts`, login route | Fixed |
| F8 | Low | Input handling | `lib/admin/collections.ts` | Fixed |
| F9 | Low | Auth model | single shared password, no 2FA | Accepted risk / future |
| I1 | Info | Functionality | `/api/contact` (unused) | Fixed (removed) |
| I2 | Info | Dead code | `/api/appointment`, `/api/whatsapp` | Fixed (removed) |
| I3 | Info | Repo visibility | public GitHub repo | Needs Arsh |
| I4 | Info | Config | duplicate `next.config.ts` stub (ignored by Next) | Cosmetic |
| F10 | Low | Exposure | `/admin` publicly discoverable | Fixed (needs `ADMIN_PATH` env var) |

### F1 · Critical · Next.js 16.2.4 had known remote-code-execution bugs
- **What:** 16.2.4 predates the Aug–Nov 2026 Next.js security releases. These include an unauthenticated RCE in AVIF image optimization (this site enables `formats: ["image/avif", …]`), an RCE in SVG processing via sharp, an image-optimizer SSRF and cache-poisoning bugs. `npm audit` rated it critical.
- **Exploit:** an attacker sends a crafted image request to `/_next/image` and runs code on the server. Admin login is irrelevant to this attack.
- **Fix:** `next` / `eslint-config-next` / `@next/third-parties` → **16.4.6**; `react` / `react-dom` → **19.2.9** (same major versions); `npm audit fix` for transitive packages.
- **Verified:** `npm audit` → **0 vulnerabilities** (was 18: 1 critical, 8 high). Typecheck and build pass.

### F2 · High · Login throttle didn't work on Vercel
- **What:** the 5-tries-per-15-minutes limit lived in server memory. On Vercel each serverless instance has its own memory, which resets on cold starts, so an attacker could keep guessing the single admin password.
- **Fix:** new `lib/admin/rate-limit.ts` using `@upstash/ratelimit`: 5 attempts per IP per 15 minutes, plus 30 per 15 minutes across all IPs (stops IP-rotating botnets). Wrong passwords also wait 600 ms, and passwords over 256 chars are rejected. Without Upstash env vars it falls back to the in-memory limiter, so nothing breaks before setup.
- **Verified:** 7 wrong attempts from one IP → `401 ×5, 429 ×2`.
- **Arsh:** add an Upstash Redis store (Vercel → Storage / Marketplace → Upstash) so `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_*`) exist in Production.

### F3 · Medium · No security headers (clickjacking possible)
- **What:** no HSTS, nosniff, frame protection or CSP. `X-Powered-By: Next.js` was advertised.
- **Exploit:** another site could load `/admin` in an invisible iframe and trick a logged-in admin into clicking "Save".
- **Fix (`next.config.js`):** HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`. An enforced CSP with `frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`. A **full CSP in Report-Only mode**, covering Google Analytics and the Maps iframe. `/admin*` and `/api/admin/*` get `Cache-Control: no-store` and `X-Robots-Tag: noindex`. `poweredByHeader: false`.
- **Verified:** `curl -I` before showed none of these; after, all are present.
- **Next step:** after 1–2 weeks without CSP console warnings in production, rename `Content-Security-Policy-Report-Only` to `Content-Security-Policy`.

### F4 · Medium · zod and transitive advisories
zod < 4.6.6 could exhaust memory on oversized collections (GHSA-mrhx-c7xc-m3w5). Also flagged: postcss, sharp, nanoid, brace-expansion, js-yaml and others. Fixed by the upgrades in F1. Audit is clean.

### F5 · Medium · Sessions survived a password change
- **What:** a stolen session cookie stayed valid for up to 12 h, and changing `ADMIN_PASSWORD` didn't revoke it.
- **Fix:** the signing key is now derived from `ADMIN_SESSION_SECRET` plus a hash of `ADMIN_PASSWORD`. Changing the password logs out every session.
- **Verified:** session → authorized; restart with new password → same cookie gets **401**.

### F6 · Low · Upload trusted the browser's file type
- **What:** the upload route accepted any file whose *declared* type was PNG/JPEG/WebP and committed it to the repo.
- **Fix:** checks the real file signature (magic bytes) and rejects mismatches.
- **Verified:** HTML disguised as `image/png` → **400**.

### F7 · Low · CSRF defense in depth
The cookie was already `SameSite=strict`, which blocks this. Now admin PUT/POST/DELETE and login/logout also reject a cross-site `Origin`. Logout clears the cookie with matching attributes. **Verified:** PUT with `Origin: https://evil.example` → **403**.

### F8 · Low · Prototype keys accepted as section names
`"constructor" in COLLECTIONS` is `true`, so `/api/admin/content/constructor` crashed with a 500 for a logged-in user. Switched to `Object.hasOwn`. **Verified:** now 404.

### F9 · Low · Single shared password, no 2FA (accepted for now)
Anyone with the password is a full admin, and there is no per-person audit trail beyond commits. Fine for a one-clinic editor if the password is long and random. Future upgrade: Auth.js with Google sign-in limited to named emails.

### F10 · Low · Admin panel was easy to find
- **What:** `/admin` showed a login page to anyone, `robots.txt` listed `/admin`, and `/api/admin/*` answered "Not signed in". This told attackers exactly where to aim password guessing. (The panel itself was never open: everything behind the login required the password.)
- **Fix:** the editor now lives at a secret URL set by the `ADMIN_PATH` env var (`/<ADMIN_PATH>` and `/<ADMIN_PATH>/login`). `proxy.ts` returns the site's normal 404 for `/admin`, `/admin/*`, all `/api/admin/*` without a session, and the login API without the secret key header. `/admin` was removed from robots.txt. Admin responses get `no-store` + `noindex`. The navbar/footer are now hidden on the editor via a CSS marker instead of a URL check. If `ADMIN_PATH` is missing or invalid, the editor is switched off entirely.
- **Verified:** without the secret, `/admin`, `/admin/login`, `/api/admin/content/*`, `/api/admin/upload` and `POST /api/admin/login` → 404. The secret URL redirects to its login page; login → editor works; public pages are unchanged.
- **Note:** a secret URL hides the door; the password is still the lock. Keep both strong.

### Also added
`import "server-only"` in `lib/admin/store.ts` (holds `GITHUB_TOKEN`) and `require-admin.ts`. A client component importing them now fails the build.

## Action items for Arsh
1. **Set `ADMIN_PATH`** in Vercel (Production + Preview) *before* merging, e.g. `ss-` + 8–12 random lowercase letters/digits. Without it the editor is switched off. Bookmark `https://www.saishreepolyclinic.com/<ADMIN_PATH>/login`.
1. **Deploy this branch** (merge → Vercel redeploys). F1 is live on production until then.
2. **Upstash Redis** env vars in Vercel Production (F2). *Pending, add later.* Until then the login uses the per-instance memory limit, and the secret `ADMIN_PATH` (F10) hides the login API.
3. **Check env values in Vercel:** `ADMIN_PASSWORD` ≥ 16 random characters (not a clinic name or phone number). `ADMIN_SESSION_SECRET` = 64 hex chars (`openssl rand -hex 32`). After deploying, existing admin sessions are logged out once, which is expected.
4. **`GITHUB_TOKEN`:** fine-grained, this repo only, Contents read/write only, with an expiry date. Set a reminder to renew it.
5. **2FA** on the GitHub account, Vercel and Hostinger. The GitHub account can edit the live site.
6. **I1:** ~~contact form drops messages.~~ Correction (2026-11-30): the `ContactForm` component was never rendered on any page (every page uses the WhatsApp appointment form), so no patient messages were lost. The unused form, `/api/contact` and `contactSchema` were removed. Production now keeps `console.error` so server errors reach Vercel logs.
7. **I2:** ~~`/api/appointment` and `/api/whatsapp` aren't used by any page.~~ Removed on 2026-11-30.
8. **I3:** the repo is public, so admin code and all edit history are readable. No secrets were found, but making it private costs nothing on Vercel.

## Checked and clean
- **Secrets:** no hardcoded keys in code or any of the 23 commits; no `.env` ever committed; `.gitignore` covers `.env*`; no `NEXT_PUBLIC_` secrets (only the GA ID).
- **Access control:** `proxy.ts` and each admin route handler and `/admin` page check the session separately. A CVE-2025-29927-style `x-middleware-subrequest` header → still 401. A forged cookie → 401.
- **Session crypto:** HMAC-SHA256 via Web Crypto, constant-time compare, expiry enforced. Cookie is `httpOnly`, `secure` in prod, `SameSite=strict`, 12 h.
- **Input validation:** every admin save is zod-validated per section. URLs are restricted to `https://` (no `javascript:` links). Slugs and hex colours use regexes. Commit messages are trimmed. Upload folder/name are sanitized (no path traversal) with a 1.5 MB cap.
- **XSS:** no user HTML rendering. JSON-LD escapes `<`. React escapes all editor content.
- **Errors:** GitHub errors are shown only to the logged-in admin and never include the token.
- **Exposure:** `/admin` has `noindex`, is disallowed in robots.txt and absent from the sitemap. Production source maps off. No debug/seed routes. Nothing sensitive in `public/`.
- **No database, no server actions:** no SQL injection or server-action attack surface.

## Not covered
Vercel/GitHub/Hostinger account settings and env values (not visible from code). Real browser testing of the CSP (shipped as Report-Only for this reason). Penetration testing of the live domain. DDoS protection beyond Vercel's defaults. Build verification used stubbed Google Fonts because the audit sandbox has no internet access to them.
