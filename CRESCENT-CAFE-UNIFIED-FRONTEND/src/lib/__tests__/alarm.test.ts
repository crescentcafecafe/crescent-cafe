import { describe, expect, it } from "vitest";
import { pruneMuted, ringingOrders } from "@/lib/alarm";

describe("new-order alarm rules", () => {
  const pending = [{ id: "a" }, { id: "b" }];
  it("rings for every pending order that has not been muted", () => {
    expect(ringingOrders(pending, new Set())).toHaveLength(2);
    expect(ringingOrders(pending, new Set(["a"]))).toEqual([{ id: "b" }]);
    expect(ringingOrders(pending, new Set(["a", "b"]))).toEqual([]);
  });
  it("a brand-new order always rings even after earlier ones were muted", () => {
    const muted = new Set(["a", "b"]);
    expect(ringingOrders([...pending, { id: "c" }], muted)).toEqual([{ id: "c" }]);
  });
  it("forgets mute choices for orders that are no longer pending", () => {
    expect([...pruneMuted(new Set(["a", "gone"]), pending)]).toEqual(["a"]);
  });
});
