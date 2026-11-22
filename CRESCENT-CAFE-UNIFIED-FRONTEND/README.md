# Crescent Cafe Unified Website

A single Next.js application with three role-separated interfaces:

- Customer: `/`, `/menu`, `/cart`, `/checkout`, `/orders`, `/offers`, `/profile`, `/support`, `/scan`, `/t/{token}` (printed table QR), `/kiosk` (cafe scanner)
- Admin: `/admin` (redirects to `/admin/dashboard`) and the `/admin/*` workspace pages
- Rider: `/rider` (redirects to `/rider/dashboard`) and the `/rider/*` delivery pages

The customer home screen follows the supplied Crescent Cafe reference: warm cream surfaces, gold/brown branding, food hero, category tiles, offer banner, menu cards, cart summary and mobile bottom navigation. The included image assets are local to the project and are not fetched from third-party image hosts.

## Requirements

- Node.js 22 LTS or newer
- npm 10 or newer
- Crescent Cafe FastAPI backend running at `http://localhost:8000`

## Windows PowerShell setup

```powershell
cd path\to\CRESCENT-CAFE-UNIFIED
Copy-Item .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

Useful commands:

```powershell
npm run typecheck
npm run lint
npm run build
npm run start
```

## Environment

The `.env.example` file contains only public browser configuration placeholders. Set `NEXT_PUBLIC_API_URL=http://localhost:8000` and `NEXT_PUBLIC_BRANCH_CODE=main` for local development.

Optional integrations:

- `NEXT_PUBLIC_GOOGLE_CLIENT_ID`: Google Identity Services Web client ID. The backend must also have the corresponding audience in `GOOGLE_CLIENT_IDS`.
- `NEXT_PUBLIC_FIREBASE_*` and `NEXT_PUBLIC_FIREBASE_VAPID_KEY`: browser FCM settings. Browser push remains unavailable when these values are blank; menu ordering still works.
- `NEXT_PUBLIC_CAFE_WHATSAPP`: optional public international cafe phone/WhatsApp number in digits-only format (for example `919876543210`). It appears on the customer support page only when configured; publish only a number owned/approved by the cafe.

Never add Razorpay secrets, Cashfree secrets, Firebase service-account JSON, database credentials, JWT secrets or Google client secrets to this frontend project. Payment SDK payloads are returned by the backend, and payment verification happens on the backend.

## Backend connection

The API prefix is `/api/v1`. The frontend `src/lib/api.ts` adds that prefix, adds the branch code and authenticated access token, refreshes rotating refresh tokens after an expired access token, and supports the one-time `X-Guest-Token` order flow.

Use the backend `docs/FRONTEND_INTEGRATION.md`, `docs/API.md` and `docs/WEBSOCKETS.md` as the contract. Do not build UI assumptions against undocumented endpoints.

## Real limitations in the supplied backend

The frontend displays unavailable states for capabilities that this backend does not provide:

- Individual customer/rider push targeting and notification delivery history; current admin endpoint broadcasts to opted-in marketing customers.
- Guest chat and guest FCM push.
- Customer phone OTP verification.

Do not interpret these as implemented features. If the backend is expanded later, add the matching API contract and tests before enabling the UI.

## Cashfree return flow

Set the backend variable `CASHFREE_RETURN_URL` to:

```text
http://localhost:3000/payments/cashfree-return
```

The backend appends the local order UUID as `order_id`. The return page then calls the backend payment-sync endpoint and opens the order detail page. A browser redirect is not accepted as proof of payment.

## Security and deployment notes

- Admin and rider route visibility is role-gated in the frontend, but all authorization is still enforced by the backend.
- Tokens live in `sessionStorage`, owned by one module (`src/lib/session.ts`). That is JavaScript-readable, so keep third-party scripts minimal and use HTTPS. Moving to HttpOnly cookies needs a backend change (cookie-based auth plus CSRF protection); when that is done only `session.ts` and `api.ts` change.
- Token refresh is single-flight: parallel requests that hit a 401 share one refresh, so rotating refresh tokens cannot log the person out.
- Security headers are set in `next.config.ts` (frame blocking, nosniff, referrer and permissions policy, HSTS in production). The Content-Security-Policy ships in **report-only** mode. Test sign-in, checkout (Razorpay and Cashfree), Google sign-in and push in the browser with the console open, fix any reported host, then set `CSP_ENFORCE=true`.
- Menu photos uploaded to storage are shown without Next's image optimizer, so there is no wildcard `remotePatterns` and the server is never an open image proxy. Bundled `/assets` images are optimized.
- WebSocket updates reconnect with backoff; screens re-fetch authoritative REST state after updates or payment sync.
- Location collection requires a rider to explicitly start sharing, only for an active delivery, and stops when sharing is stopped or the assignment ceases to be active.
- The website is WebView-friendly at the layout/navigation level, but it is not a native Android app. Camera/geolocation/payment behavior must be re-tested in the eventual Android WebView wrapper.

## Quality checks

```powershell
npm run check      # lint + typecheck + unit tests
npm run build
```

`src/lib/__tests__` covers money and date parsing, validation, settings-to-PATCH conversion, the session store and the API client (error mapping and single-flight token refresh). CI (`.github/workflows/ci.yml`) runs lint, typecheck, tests and build. See `docs/FRONTEND_ARCHITECTURE.md` for how the code is organised.

## Validation status

In the authoring environment (no package-registry access) the new code was type-checked under `strict` against stub type declarations for React/Next, and the unit tests were executed with a small Node-based runner that emulates the Vitest API. `npm install`, `npm run lint`, the real Vitest run, `next build` and a visual check in a browser were **not** possible there. Run `npm install && npm run check && npm run build` first and fix anything environment-specific before relying on this build.

Known gaps: no browser (Playwright) end-to-end tests yet; the customer-facing pages still use many inline styles; the bundled demo photos are low resolution (hero 710x333, category icons about 109x99, food photos about 225x145) and look soft on phones, so replace them with at least 2x versions.

## Staff sign-in links (v1.5)
The customer menu no longer shows the staff portals. Staff open them directly:
`/admin/login` for the owner and managers, `/rider/login` for riders. Bookmark them on staff phones.
