# Notification map (taken from the real backend code)
| Backend event | Sent as | Audience | Android channel | App behaviour | Opens |
|---|---|---|---|---|---|
| order.new | data-only, high | admin | new_orders | adds to pending registry, notification + bounded repeating sound | /admin/orders |
| order.reminder (alarm=start, every minute up to 10) | data-only, high | admin | new_orders | re-alerts that order | /admin/orders |
| order.alarm_stop (accepted / rejected / cancelled) | data-only, high | admin | none | removes ONLY that order id, stops sound when none left | n/a |
| order.cancelled_by_customer, payment.mismatch/late, refund.failed | notification | admin | order_updates | shown | /admin/orders or /admin/payments |
| order.created, order.status_changed, payment.*, refund.* | notification | customer | order_updates | shown | /orders/{order_id} |
| assignment.offered | notification | rider | new_orders | shown | /rider/assignments |
| assignment.cancelled / delivery.* | notification | rider / customer | delivery_updates | shown | /rider/assignments or /orders/{id} |
| chat.message | notification | any | messages | grouped per conversation, private on lock screen, hidden if chat page open | /admin/chat, /rider/chat, /support |
| promotion | notification | opted-in customers | promotions | shown | /offers |
Payload note: every FCM data value is a string (backend does `str(v)`), so `data.message` for chat is a Python-repr string. The app never parses it.
Never trusted: URLs, role, or user ids from the payload.
