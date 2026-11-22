export type Role = "customer" | "admin" | "rider";
export type Session = { access_token: string; refresh_token: string; role: Role; expires_in?: number; session_id?: string; phone_required?: boolean; must_change_password?: boolean };

export type Variant = { id: string; name: string; price_paise: number; is_available: boolean; is_archived?: boolean };
export type Addon = { id: string; name: string; price_paise: number; max_quantity: number; is_available: boolean; is_archived?: boolean };
export type MenuItem = {
  id: string; category_id: string; name: string; description?: string | null; price_paise: number;
  image_url?: string | null; prep_minutes?: number | null; is_veg?: boolean | null; is_available: boolean;
  variants?: Variant[]; addons?: Addon[]; is_archived?: boolean;
};
export type MenuCategory = { id: string; name: string; description?: string | null; sort_order?: number; is_active?: boolean; items: MenuItem[] };
export type CartLine = { key: string; item: MenuItem; quantity: number; variantId?: string; addonIds: string[] };
export type OrderSummary = {
  id: string; order_number: string; order_type: string; status: string; payment_method: string; payment_status: string;
  total_paise: number; customer_name?: string; customer_phone?: string; created_at: string; items?: Array<Record<string, unknown>>;
  delivery_address?: Record<string, unknown> | null; delivery?: { assignment_id: string; status: string; rider?: { name: string; phone: string } | null };
};
export type ApiErrorPayload = { error?: { code?: string; message?: string; details?: unknown }; detail?: string };
