// Sources the site really loads: Google Analytics (next/third-parties), Google Maps iframe.
const GA = "https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com";

// Enforced now: directives that cannot break page rendering.
const cspEnforced = ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"].join("; ");

// Full policy in report-only mode first: browsers log violations to the console instead of blocking.
// Once it has run clean in production for a week or two, switch the header name to Content-Security-Policy.
const cspReportOnly = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${GA}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${GA}`,
  "frame-src https://www.google.com https://maps.google.com",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Content-Security-Policy", value: cspEnforced },
  { key: "Content-Security-Policy-Report-Only", value: cspReportOnly },
];

// The editor and its APIs: never cached by the CDN or browser, never indexed.
const adminHeaders = [
  { key: "Cache-Control", value: "no-store, max-age=0" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/admin", headers: adminHeaders },
      { source: "/admin/:path*", headers: adminHeaders },
      { source: "/api/admin/:path*", headers: adminHeaders },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  async redirects() {
    return [
      // Case-only changes (dr-manasi-Das, dr-Asutosh-Rout) are redirected by proxy.ts:
      // Next.js matches redirects case-insensitively, so listing them here would loop.
      { source: "/doctors/dr-abhash-dash", destination: "/doctors/dr-abhas-dash", permanent: true },
      // Doctors who no longer consult here → their department page
      { source: "/doctors/dr-pratha-apramita", destination: "/services/gynecology", permanent: true },
      { source: "/doctors/dr-niramaya-madhual", destination: "/services/gynecology", permanent: true },
    ];
  },
  compiler: {
    // Strip console.log etc. in production, but keep console.error so server failures
    // (e.g. GitHub errors from the website editor) still show up in Vercel's logs.
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error"] } : false,
  },
};

module.exports = nextConfig;
