import { describe, expect, it } from "vitest";
import { filtersFor, inboxLink, parseOfferQuery, timeAgo } from "@/lib/inbox";

const ID = "123e4567-e89b-12d3-a456-426614174000";
describe("inbox helpers", () => {
  it("routes each role to the right screen", () => {
    expect(inboxLink("customer", { type: "order.delivered", data: { order_id: "o1" } })).toBe("/orders/o1");
    expect(inboxLink("customer", { type: "chat.message", data: {} })).toBe("/support");
    expect(inboxLink("admin", { type: "chat.message", data: {} })).toBe("/admin/chat");
    expect(inboxLink("admin", { type: "cash.handover_due", data: {} })).toBe("/admin/cash");
    expect(inboxLink("rider", { type: "assignment.offered", data: { assignment_id: ID } })).toBe(`/rider/assignments?offer=${ID}`);
    expect(inboxLink("rider", { type: "chat.message", data: {} })).toBe("/rider/chat");
  });
  it("hides filters a rider does not need", () => {
    expect(filtersFor("rider").map((f) => f.id)).not.toContain("payments");
    expect(filtersFor("customer").map((f) => f.id)).toContain("system");
  });
  it("formats ages", () => {
    const now = Date.parse("2026-11-22T10:00:00Z");
    expect(timeAgo("2026-11-22T09:59:40Z", now)).toBe("Just now");
    expect(timeAgo("2026-11-22T09:30:00Z", now)).toBe("30 min ago");
    expect(timeAgo("2026-11-22T07:00:00Z", now)).toBe("3 hr ago");
    expect(timeAgo("2026-11-21T07:00:00Z", now)).toBe("Yesterday");
  });
  it("accepts only well-formed offer queries", () => {
    expect(parseOfferQuery(`?offer=${ID}&do=accept`)).toEqual({ id: ID, action: "accept" });
    expect(parseOfferQuery(`?offer=${ID}&do=steal`)).toEqual({ id: ID, action: null });
    expect(parseOfferQuery("?offer=../../x")).toBeNull();
    expect(parseOfferQuery("")).toBeNull();
  });
});
