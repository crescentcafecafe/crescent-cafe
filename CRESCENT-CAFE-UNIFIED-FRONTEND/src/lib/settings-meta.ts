/**
 * Human labels, help text and grouping for the settings the server returns.
 * Keys that are not listed here still work: they get a generated label and land in "Other".
 */
export type SettingGroup = "profile" | "ordering" | "hours" | "delivery" | "invoice" | "alerts" | "advanced";
export type SettingMeta = { label: string; help?: string; group: SettingGroup; order: number; hidden?: boolean; list?: boolean };

export const GROUPS: Array<{ id: SettingGroup; title: string; blurb: string }> = [
  { id: "profile", title: "Cafe profile", blurb: "Shown to customers and on invoices." },
  { id: "ordering", title: "Ways to order", blurb: "Switch services on or off. Changes apply to live orders at once." },
  { id: "hours", title: "Opening hours", blurb: "When the cafe takes orders." },
  { id: "delivery", title: "Delivery", blurb: "Fees, minimum order and where you deliver." },
  { id: "invoice", title: "Invoices and tax", blurb: "How bills are numbered and how tax is treated." },
  { id: "alerts", title: "Alerts", blurb: "What the cafe is told and what customers may receive." },
  { id: "advanced", title: "Advanced", blurb: "Rarely changed. Leave these alone unless you know why." },
];

export const CAFE_META: Record<string, SettingMeta> = {
  name: { label: "Cafe name", group: "profile", order: 1 },
  phone: { label: "Cafe phone", group: "profile", order: 2 },
  email: { label: "Cafe email", group: "profile", order: 3 },
  address: { label: "Address", group: "profile", order: 4 },
  gstin: { label: "GST number", help: "Printed on invoices.", group: "profile", order: 5 },
  timezone: { label: "Time zone", help: "For example Asia/Kolkata.", group: "profile", order: 6 },
  accepting_orders: { label: "Accepting orders", help: "Turn off to stop new orders.", group: "ordering", order: 1 },
  temporarily_closed: { label: "Temporarily closed", help: "Shows a closed message to customers.", group: "ordering", order: 2 },
  temporary_closure_message: { label: "Message when closed", group: "ordering", order: 3 },
  dine_in_enabled: { label: "Dine in", group: "ordering", order: 4 },
  pickup_enabled: { label: "Pickup", group: "ordering", order: 5 },
  delivery_enabled: { label: "Delivery", group: "ordering", order: 6 },
  guest_checkout_enabled: { label: "Let guests order without an account", group: "ordering", order: 7 },
  enforce_opening_hours: { label: "Only take orders during opening hours", group: "hours", order: 1 },
  opening_hours: { label: "Opening hours (advanced)", help: "Edit as JSON, one entry per day.", group: "hours", order: 2 },
  closures: { label: "Holidays and closures (advanced)", help: "Edit as JSON.", group: "hours", order: 3 },
  prices_include_tax: { label: "Menu prices already include tax", group: "invoice", order: 1 },
  invoice_prefix: { label: "Invoice number prefix", group: "invoice", order: 2 },
  invoice_next_number: { label: "Next invoice number", group: "invoice", order: 3 },
  invoice_footer: { label: "Invoice footer note", group: "invoice", order: 4 },
  notify_admin_new_orders: { label: "Alert me about new orders", group: "alerts", order: 1 },
  notify_customers_promotions: { label: "Allow offer messages to customers", group: "alerts", order: 2 },
  currency: { label: "Currency code", help: "Three letters, for example INR.", group: "advanced", order: 1 },
  rider_single_active_assignment: { label: "One delivery at a time per rider", group: "advanced", order: 2 },
  otp_ttl_minutes: { label: "Delivery code valid for (minutes)", group: "advanced", order: 3 },
  otp_max_attempts: { label: "Wrong delivery code attempts allowed", group: "advanced", order: 4 },
  coupon_reservation_minutes: { label: "Hold a coupon while paying (minutes)", group: "advanced", order: 5 },
  location_min_interval_seconds: { label: "Rider location: fastest update (seconds)", group: "advanced", order: 6 },
  location_update_interval_seconds: { label: "Rider location: normal update (seconds)", group: "advanced", order: 7 },
  location_stale_after_seconds: { label: "Rider location counts as old after (seconds)", group: "advanced", order: 8 },
  location_retention_days: { label: "Keep rider locations for (days)", group: "advanced", order: 9 },
  // Payment switches are managed in the Payments block of the page.
  razorpay_enabled: { label: "Razorpay", group: "advanced", order: 90, hidden: true },
  cashfree_enabled: { label: "Cashfree", group: "advanced", order: 91, hidden: true },
  cash_enabled: { label: "Cash", group: "advanced", order: 92, hidden: true },
  cash_on_delivery_enabled: { label: "Cash on delivery", group: "advanced", order: 93, hidden: true },
};

export const DELIVERY_META: Record<string, SettingMeta> = {
  base_charge_paise: { label: "Delivery fee (₹)", group: "delivery", order: 1 },
  free_delivery_above_paise: { label: "Free delivery above (₹)", help: "Leave empty to always charge the fee.", group: "delivery", order: 2 },
  min_order_paise: { label: "Minimum order for delivery (₹)", group: "delivery", order: 3 },
  allowed_postal_codes: { label: "PIN codes you deliver to", help: "Separate with commas. Leave empty to deliver everywhere.", group: "delivery", order: 4, list: true },
  tax_rate_bps: { label: "Tax on the delivery fee (%)", group: "invoice", order: 10 },
};
