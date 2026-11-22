# Notifications and chat (v7.2)

## Who gets what
**Customer**: order updates, nearby rider, delivered, cancelled, payment success/failed, refund updates, new chat message. Offers/announcements are optional: Profile > Notifications > "Send me offers and announcements" (turn off any time; order/payment/delivery alerts are unaffected).

**Rider**: new assignment (loud alarm + Accept/Reject), assignment cancelled, order ready, delivery reminder (unanswered offers are re-alerted by a background job), cash collection confirmed, cash handover confirmed, delivery completed, chat messages.

**Admin**: new-order alarm (existing), payments, rider activity, cash handover due, chat messages.

## Android channels
new_orders, order_updates, delivery_updates, payments, messages, general, promotions (names/importance in `NotificationChannels.kt`).

## In-app notification centre
Customer: bell in header -> `/notifications`. Rider: "Alerts" tab. Admin: Notifications page.
Filters All / Unread / Orders / Payments / Delivery / Messages / System alerts, Mark as read, Mark all as read, Clear (one / all). Tapping opens the order, offer or conversation. Unread badges show on the bell, the Alerts tab and the Chat tab.
API: `GET /notifications/inbox`, `/inbox/unread-count`, `POST /inbox/read`, `/read-all`, `/clear`, `/clear-all`. Per-person state lives in `notification_receipts` (migration 0003: run `alembic upgrade head`).

## Chat fixes
Rider now has a "Message admin" button (previously only admin could start chats), tab renamed "Chat", unread badges on Chat tabs, Chat and Alerts are on the mobile bottom bar for admin and rider.

## Rider alarm
Backend sends a data-only high-priority FCM message -> `DeliveryAlarmManager` rings until answered, the offer expires, or the app is opened (`alarm_stop`).

## Known limits
- Accept/Reject on the alert opens the app on that offer with the answer pre-selected; the rider taps once to confirm. (No login token is stored in the native app by design.)
- "Customer updated delivery instructions" is not implemented: the backend has no such feature.
- Inbox scans a bounded window of recent events.
- Android/Gradle code could not be compiled in the build sandbox; only the Kotlin core logic (98 checks), backend (full pytest) and website (tsc, 113 tests, build) were run. Build once with Android Studio before shipping.
- You must still add your own Firebase config, Google client IDs and signing keys (see START_HERE.md / docs/THREE_APPS.md).
