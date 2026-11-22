import { describe, expect, it } from "vitest";
import { moreActions, orderNumberByPayment, primaryAction, refundBlockedReason, refundOrderLabel, statusGroup } from "@/lib/payment-actions";

const base = { id: "p1", order_id: "abcdef1234", order_number: "CC-100", amount_paise: 50000, status: "paid", refunded_paise: 0 };

describe("payment actions", () => {
  it("groups statuses", () => {
    expect(statusGroup("partially_refunded")).toBe("paid"); expect(statusGroup("refunded")).toBe("refunded");
    expect(statusGroup("failed")).toBe("failed"); expect(statusGroup("created")).toBe("waiting");
  });
  it("offers Refund on a paid payment and explains why not otherwise", () => {
    expect(primaryAction(base).kind).toBe("refund");
    expect(refundBlockedReason({ ...base, status: "pending" })).toBe("Only paid orders can be refunded.");
    expect(refundBlockedReason({ ...base, refunded_paise: 50000, status: "partially_refunded" })).toBe("Already refunded in full.");
    expect(primaryAction({ ...base, refunded_paise: 50000 }).note).toBe("Already refunded in full.");
  });
  it("offers Check status while waiting on a gateway payment", () => {
    expect(primaryAction({ ...base, status: "pending", gateway: "razorpay" }).kind).toBe("check");
    expect(primaryAction({ ...base, status: "pending", gateway: null }).note).toMatch(/Waiting/);
  });
  it("keeps risky actions under More", () => {
    expect(moreActions({ ...base, method: "cash" })).toEqual([{ id: "reverse-cash", label: "Reverse cash payment", danger: true }]);
    expect(moreActions({ ...base, method: "online", gateway: "razorpay" }).map((a) => a.id)).toEqual(["check"]);
    expect(moreActions({ ...base, status: "pending", gateway: "razorpay" })).toEqual([]);
  });
  it("shows a real order number on refunds", () => {
    const map = orderNumberByPayment([base]);
    expect(refundOrderLabel({ id: "r1", payment_id: "p1", order_id: "abcdef1234" }, map)).toEqual({ label: "CC-100", fallback: false });
    expect(refundOrderLabel({ id: "r2", payment_id: "zz", order_id: "abcdef1234" }, map)).toEqual({ label: "Order abcdef12", fallback: true });
  });
});
