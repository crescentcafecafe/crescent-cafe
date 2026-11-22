import type { MenuItem } from "@/lib/types";

/** Shapes of the admin and rider API responses this UI reads. Optional fields are ones the backend may omit. */
export type Paginated<T> = { items: T[]; total?: number };

export type AdminDashboard = {
  orders_placed_today?: number; sales_today_paise?: number; pending_decisions?: number; active_deliveries?: number;
  available_riders?: number; pending_counter_payments?: number; setup_warnings?: string[]; active_orders_by_status?: Record<string, number>;
};

export type AdminOrder = {
  id: string; order_number: string; order_type: string; status: string; payment_method?: string; payment_status: string;
  total_paise: number; customer_name?: string | null; customer_phone?: string | null; created_at: string;
};

export type AdminCategory = { id: string; name: string; description?: string | null; is_active?: boolean; items: MenuItem[] };
export type AdminMenu = { categories: AdminCategory[] };

export type AdminRider = { id: string; name: string; phone: string; vehicle_info?: string | null; is_available: boolean; is_active: boolean; has_active_delivery?: boolean };

export type PaymentRow = { id: string; order_id: string; order_number?: string; method?: string; gateway?: string | null; amount_paise: number; status: string; refunded_paise?: number };
export type CounterPayment = { id: string; order_number: string; amount_paise: number };

export type OfferRow = {
  id: string; name: string; description?: string | null; discount_type: "percent" | "fixed"; value: number;
  min_order_paise?: number; max_discount_paise?: number | null; total_redemption_limit?: number | null; per_customer_limit?: number | null;
  coupons?: Array<{ id?: string; code: string; is_active?: boolean }>; redemptions_consumed?: number; status?: string;
};
export type RedemptionRow = { id: string; order_id?: string | null; customer_id?: string | null; redeemer_key?: string | null; discount_paise: number; status: string; created_at: string; consumed_at?: string | null; released_at?: string | null };

export type InvoiceRow = { id: string; invoice_number: string; order_id: string; issued_at: string; total_paise: number };
export type TaxClass = { id: string; name: string; rate_bps?: number; rate_percent?: number; is_default?: boolean; is_active?: boolean };
export type SettingsObject = Record<string, unknown>;

export type Conversation = { id: string; subject?: string | null; kind?: string; status?: string; last_message_at?: string; unread_count?: number; order_id?: string | null; participant?: { role: string; id: string; name: string; phone?: string | null } | null; last_message?: { body?: string } | null };
export type ChatMessage = { id: string; body: string; sender_role: string; created_at: string };

export type Address = { line1?: string; line2?: string; landmark?: string; city?: string; postal_code?: string; latitude?: number | null; longitude?: number | null; accuracy_m?: number | null; location_source?: string };
export type AssignmentOrder = {
  id?: string; order_number?: string; status?: string; customer_name?: string | null; customer_phone?: string | null;
  delivery_address?: Address | null; collect_cash_paise?: number; updated_at?: string;
  payment_method?: string; payment_status?: string; total_paise?: number;
};
export type Assignment = { assignment_id: string; status: string; completed_at?: string | null; order?: AssignmentOrder };
export type RiderProfile = { is_available?: boolean; must_change_password?: boolean; vehicle_info?: string | null };

export type ReportTotals = {
  orders_placed: number; orders_completed: number; orders_cancelled: number; orders_rejected: number;
  gross_sales_paise: number; discount_paise: number; tax_paise: number; delivery_charge_paise: number;
  payments_received_paise: number; cash_collected_paise: number; cash_collections: number; refunds_paise: number; net_sales_paise: number;
};
export type ReportSeriesRow = {
  period: string; orders_placed: number; orders_completed: number; gross_sales_paise: number; discount_paise: number;
  tax_paise: number; delivery_charge_paise: number; refunds_paise: number; net_sales_paise: number;
};
export type SalesReport = {
  range: { start: string; end: string; timezone: string; granularity: string };
  totals: ReportTotals;
  series: ReportSeriesRow[];
  by_order_type: Record<string, { orders: number; sales_paise: number }>;
  by_payment_method: Record<string, { orders: number; sales_paise: number }>;
  payments_by_gateway: Record<string, { payments: number; received_paise: number; refunded_paise: number }>;
  coupon_usage: Record<string, { redemptions: number; discount_paise: number }>;
  best_selling_items: Array<{ item: string; quantity: number; revenue_paise: number }>;
};

/** Live rider tracking for a customer's order (only present while the delivery is active and sharing). */
export type TrackingInfo = {
  tracking_active?: boolean;
  location?: { latitude: number; longitude: number; accuracy_m?: number | null; recorded_at?: string | null } | null;
  [key: string]: unknown;
};

/** Saved customer address (GET /customers/me/addresses). */
export type SavedAddress = {
  id: string; label: "home" | "work" | "other"; line1: string; line2?: string | null; landmark?: string | null; city?: string | null;
  postal_code: string; latitude?: number | null; longitude?: number | null; location_source?: string; is_default: boolean;
};

/** Admin customer directory (GET /admin/customers). */
export type CustomerRow = {
  id: string; name: string; email?: string | null; phone?: string | null; is_active: boolean; google_linked: boolean; marketing_opt_in: boolean;
  created_at: string; orders_count: number; total_spent_paise: number; last_order_at?: string | null;
};
export type CustomerOrderRow = { id: string; order_number: string; status: string; payment_status: string; order_type: string; total_paise: number; created_at: string };
export type CustomerDetail = CustomerRow & { orders: CustomerOrderRow[] };

/** Cash held by riders (GET /admin/cash/summary and /admin/riders/{id}/cash-ledger). */
export type CashSummaryRow = {
  rider_id: string; name: string; phone: string; collected_paise: number; handed_over_paise: number; reversed_paise: number;
  outstanding_paise: number; collected_in_period_paise?: number;
};
export type CashSummary = { riders: CashSummaryRow[]; total_outstanding_paise: number };
export type CashLedgerEntry = { id: number | string; entry_type: "collected" | "handover" | "reversal" | string; amount_paise: number; order_id?: string | null; payment_id?: string | null; note?: string | null; created_by_role?: string | null; created_at: string };
export type CashLedger = { total: number; outstanding_paise: number; items: CashLedgerEntry[] };

/** Rider collects payment at the door (/deliveries/{id}/collect/*). */
export type CollectQr = { payment_id: string; gateway?: string | null; status: string; amount_paise: number; qr_image_url?: string | null; expires_at?: string | null };
export type CollectStatus = { order_id: string; payment_method: string; payment_status: string; amount_due_paise: number; qr: CollectQr | null };
export type CollectCashResult = { payment_id: string; payment_status: string; amount_paise: number; tendered_paise?: number | null; change_due_paise?: number | null; already_recorded?: boolean };

/** Dine-in tables and QR codes (GET /admin/tables, /admin/table-sessions). */
export type TableRow = {
  id: string; number: string; label?: string | null; capacity?: number | null; area?: string | null; notes?: string | null;
  has_pin: boolean; is_active: boolean; is_archived: boolean; open_session_id?: string | null; has_active_qr: boolean;
};
export type QrIssue = { table_id: string; table_number: string; label?: string | null; area?: string | null; qr_token_id: string; token: string; url: string; generated_at: string };
export type TableSessionRow = { id: string; table: Omit<TableRow, "open_session_id" | "has_active_qr">; status: string; opened_at: string; closed_at?: string | null; order_count: number };

/** Admin order detail (GET /admin/orders/{id}). */
export type OrderDetail = AdminOrder & {
  source?: string; table_label?: string | null; special_instructions?: string | null; coupon_code?: string | null; customer_email?: string | null;
  subtotal_paise?: number; discount_paise?: number; tax_paise?: number; delivery_charge_paise?: number;
  rejection_reason?: string | null; cancellation_reason?: string | null; admin_alarm_acked_at?: string | null; delivery_address?: Address | null;
  items: Array<{ id: string; name: string; variant_name?: string | null; quantity: number; unit_price_paise: number; line_total_paise: number; notes?: string | null; customizations?: Array<{ kind: string; name: string; price_paise: number; quantity?: number }> }>;
  payments?: Array<{ id: string; method?: string; gateway?: string | null; status: string; amount_paise: number; refunded_paise: number; paid_at?: string | null }>;
  delivery?: { assignment_id: string; status: string; rider?: { id: string; name: string; phone: string } | null };
  history?: Array<{ from?: string | null; to: string; actor_role?: string | null; reason?: string | null; at: string }>;
};

export type RefundRow = { id: string; payment_id: string; order_id?: string | null; amount_paise: number; reason?: string | null; status: string; method?: string | null; gateway_refund_id?: string | null; failure_reason?: string | null; created_at: string; processed_at?: string | null };
export type JobRow = { id: string; kind: string; status: string; attempts: number; max_attempts: number; run_at?: string | null; last_error?: string | null; created_at: string };
export type WebhookEventRow = { id: string; gateway: string; event_id?: string | null; event_type?: string | null; status: string; error?: string | null; created_at: string };
export type AuditRow = { id: number | string; actor_role?: string | null; actor_id?: string | null; action: string; entity_type?: string | null; entity_id?: string | null; before?: unknown; after?: unknown; created_at: string };
export type DeliveryRow = { assignment_id: string; status: string; reject_reason?: string | null; offered_at?: string | null; picked_up_at?: string | null; completed_at?: string | null; order: { id?: string; order_number?: string; total_paise?: number; status?: string }; rider: { id: string; name: string; phone: string } };
export type AuthSessionRow = { id: string; device_label?: string | null; ip?: string | null; created_at: string; last_used_at?: string | null; expires_at?: string | null; current: boolean };
