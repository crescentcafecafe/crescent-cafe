# Backend integration contract

## API root and authentication

- API base: `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`)
- Version prefix: `/api/v1`
- Auth header: `Authorization: Bearer <access_token>`
- Branch header: `X-Branch-Code: main` by default
- Guest order header: `X-Guest-Token: <one-time token>`
- Order creation: `Idempotency-Key: <unique key>`

`src/lib/api.ts` implements the shared fetch client, error normalization, session token refresh and guest token header. Do not call private backend secrets from the browser.

## Primary contract map

| UI | Existing backend endpoints |
|---|---|
| Public menu | `GET /menu`, `GET /menu/items/{item_id}`, `GET /settings/public` |
| Customer auth | `POST /auth/customer/login`, `/auth/customer/register` (phone required), `/auth/customer/google`, `POST /auth/refresh`, `/auth/logout` |
| Forgot password | `POST /auth/password/forgot`, `/auth/password/verify-otp`, `/auth/password/reset` |
| Customer profile | `GET/PATCH /customers/me`, `PUT /customers/me/phone` |
| Saved addresses | `GET/POST /customers/me/addresses`, `PATCH/DELETE /customers/me/addresses/{id}` |
| Checkout quote | `POST /orders/quote` |
| Order creation and history | `POST /orders`, `GET /orders`, `GET /orders/{order_id}`, `POST /orders/{order_id}/cancel` |
| Payment | `GET /payments/methods`, `POST /payments/orders/{id}/initiate`, `/verify/razorpay`, `/sync` |
| QR dine-in | `POST /qr/resolve` |
| Customer delivery OTP | `POST /deliveries/orders/{order_id}/otp` |
| Tracking | `GET /tracking/orders/{order_id}`, `POST /tracking/location` |
| Chat | `/chat/conversations/*` |
| Browser push | `/notifications/devices`, `/notifications/events` |
| Admin | `/admin/dashboard`, `/admin/orders/*`, `/admin/menu/*`, `/admin/riders`, `/admin/payments/*`, `/admin/offers`, `/admin/settings/*`, `/admin/reports/*` |
| Rider | `/riders/me`, `/riders/me/availability`, `/deliveries/mine`, `/deliveries/{assignment_id}/*` |
| Rider payment at door | `POST /deliveries/{id}/collect/cash`, `POST /deliveries/{id}/collect/upi-qr`, `GET /deliveries/{id}/collect/status` |
| Admin customers | `GET /admin/customers?q=`, `GET /admin/customers/{id}`, `PATCH /admin/customers/{id}/active` |
| Admin rider cash | `GET /admin/cash/summary`, `GET /admin/riders/{id}/cash-ledger`, `POST /admin/riders/{id}/cash-handover` |
| Invoice | `/invoices/order/{order_id}`, `/invoices/order/{order_id}/pdf` |

The backend ZIP's `docs/API.md` and `docs/FRONTEND_INTEGRATION.md` are the canonical source for exact fields and state transitions.

## Trust boundaries

- Display the server quote returned by `POST /orders/quote`; the server recalculates during order creation.
- A Razorpay callback is submitted to the server for signature validation and provider-side status fetch.
- Cashfree return page calls `/payments/orders/{id}/sync`; the redirect itself is not proof of payment.
- Rider delivery completion is only through `/deliveries/{assignment_id}/verify-otp`.
- Frontend role checks are UX only. Backend authorization decides access.
- Guest tokens are scoped to the individual order and are returned only at initial order creation.

## Unsupported in this API version

The backend does not expose customer phone OTP verification, admin 2FA, per-customer/rider push targeting, notification delivery history, guest chat or guest FCM (see the backend's `docs/UPGRADES.md`).

## Payment at the door (backend v2)

- The rider screen never marks anything paid. Cash is recorded by the server; a UPI QR turns paid only when the server learns of the payment from Razorpay (webhook or its own fetch). The screen polls `/collect/status` every 4 seconds while a QR is open.
- With `REQUIRE_PAYMENT_BEFORE_DELIVERY=true` (backend default) `verify-otp` answers `payment_not_collected` until the order is paid. That attempt does not use up an OTP try, and the message is shown to the rider as returned. The frontend labels these areas accordingly rather than calling guessed endpoints.
