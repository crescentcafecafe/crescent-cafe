import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const apiUrl = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
const wsUrl = apiUrl.replace(/^http/, "ws");

/**
 * Content-Security-Policy. It ships in REPORT-ONLY mode so a missed third-party host can never break
 * checkout or sign-in; watch the browser console while testing, then set CSP_ENFORCE=true to enforce it.
 * 'unsafe-inline' scripts remain because Next.js inlines bootstrap scripts; moving to nonces needs middleware.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"} https://accounts.google.com https://checkout.razorpay.com https://sdk.cashfree.com https://www.gstatic.com`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${apiUrl} ${wsUrl} https://*.googleapis.com https://*.google.com https://api.razorpay.com https://lumberjack.razorpay.com https://*.cashfree.com`,
  "frame-src https://accounts.google.com https://api.razorpay.com https://checkout.razorpay.com https://*.cashfree.com https://www.openstreetmap.org",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.cashfree.com https://api.razorpay.com",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: process.env.CSP_ENFORCE === "true" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(), payment=(self)" },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Bundled /assets images use the optimizer. Remote (uploaded) images are rendered unoptimized by SafeImage,
  // so no wildcard remotePatterns are needed and the server is never an open image proxy.
  images: { formats: ["image/avif", "image/webp"] },
  // Lets the dev server be opened through Cloudflare quick tunnels (e.g. from a phone or the Android app). No effect in production builds.
  allowedDevOrigins: ["*.trycloudflare.com"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
