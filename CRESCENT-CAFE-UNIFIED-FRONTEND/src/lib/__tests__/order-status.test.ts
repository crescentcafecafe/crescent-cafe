import { describe, expect, it } from "vitest";
import { customerCanCancel, customerStatusLabel, describeOrder, isActiveOrder, riderNextStep, stepsFor } from "@/lib/order-status";

describe("describeOrder", () => {
  it("gives each order type its own short step list", () => {
    expect(stepsFor("delivery")).toEqual(["Placed", "Confirmed", "Preparing", "On the way", "Delivered"]);
    expect(stepsFor("pickup")).toHaveLength(4);
    expect(stepsFor("dine_in")[3]).toBe("Served");
  });
  it("does not mark preparing as done for a cash order that was just accepted (old off-by-one)", () => {
    expect(describeOrder("delivery", "accepted", "cash").stepIndex).toBe(1);
    expect(describeOrder("delivery", "preparing", "cash").stepIndex).toBe(2);
  });
  it("never shows rider steps to pickup or dine-in customers", () => {
    expect(describeOrder("pickup", "ready").steps).not.toContain("On the way");
    expect(describeOrder("pickup", "ready").stepIndex).toBe(3);
    expect(describeOrder("dine_in", "completed").label).toBe("Served");
  });
  it("collapses rider statuses into plain delivery steps", () => {
    expect(describeOrder("delivery", "rider_assigned").stepIndex).toBe(2);
    expect(describeOrder("delivery", "picked_up").stepIndex).toBe(3);
    expect(describeOrder("delivery", "out_for_delivery").headline).toBe("Arriving soon");
    expect(describeOrder("delivery", "delivered").tone).toBe("done");
  });
  it("covers the statuses the old screen left blank", () => {
    for (const s of ["cancelled", "rejected", "refund_pending", "refunded"]) {
      const d = describeOrder("delivery", s);
      expect(d.tone).toBe("problem");
      expect(d.steps).toEqual([]);
    }
    expect(describeOrder("delivery", "payment_pending").tone).toBe("waiting");
  });
  it("falls back safely for an unknown status", () => {
    expect(describeOrder("delivery", "something_new").label).toBe("In progress");
  });
  it("labels and groups statuses", () => {
    expect(customerStatusLabel("delivery", "payment_verified")).toBe("Order placed");
    expect(isActiveOrder("preparing")).toBe(true);
    expect(isActiveOrder("completed")).toBe(false);
    expect(customerCanCancel("placed")).toBe(true);
    expect(customerCanCancel("preparing")).toBe(false);
  });
});

describe("riderNextStep", () => {
  it("tells the rider the single next thing to do", () => {
    expect(riderNextStep("offered").label).toBe("New delivery");
    expect(riderNextStep("accepted").label).toBe("Go to the cafe");
    expect(riderNextStep("picked_up", "picked_up").label).toBe("Head to the customer");
    expect(riderNextStep("picked_up", "out_for_delivery").label).toBe("At the customer");
  });
});
