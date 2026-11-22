/**
 * Customer-friendly order progress.
 *
 * The backend keeps its detailed state machine (15 statuses). Customers should never see
 * "payment verified" or "rider assigned" as raw text, so this file turns every backend status
 * into a short headline, a one-line explanation and a small number of steps for the order type.
 * Pure functions only: no React, no browser APIs, safe to unit test.
 */

export type OrderKind = "delivery" | "pickup" | "dine_in" | "walk_in" | string;
export type StatusTone = "progress" | "done" | "waiting" | "problem";

export type CustomerStatus = {
  /** Short label for list pills, e.g. "On the way". */
  label: string;
  /** Big line on the order page. */
  headline: string;
  /** One sentence telling the customer what happens next. */
  detail: string;
  tone: StatusTone;
  /** All steps for this order type. Empty for problem states, where a banner replaces the tracker. */
  steps: string[];
  /** Index of the step the order is on. -1 means no step is reached yet. */
  stepIndex: number;
};

const DELIVERY_STEPS = ["Placed", "Confirmed", "Preparing", "On the way", "Delivered"];
const PICKUP_STEPS = ["Placed", "Confirmed", "Preparing", "Ready for pickup"];
const DINE_STEPS = ["Placed", "Confirmed", "Preparing", "Served"];

export function stepsFor(orderType: OrderKind): string[] {
  if (orderType === "delivery") return DELIVERY_STEPS;
  if (orderType === "pickup") return PICKUP_STEPS;
  return DINE_STEPS;
}

type Core = { label: string; headline: string; detail: string; tone: StatusTone; stepIndex: number };

function problem(label: string, headline: string, detail: string): Core {
  return { label, headline, detail, tone: "problem", stepIndex: -1 };
}

/** Maps a backend status to what the customer sees. Unknown statuses fall back to a neutral "In progress". */
export function describeOrder(orderType: OrderKind, status: string, paymentMethod?: string | null): CustomerStatus {
  const steps = stepsFor(orderType);
  const last = steps.length - 1;
  const delivery = orderType === "delivery";
  const dineIn = orderType === "dine_in" || orderType === "walk_in";

  let core: Core;
  switch (status) {
    case "payment_pending":
      core = { label: "Waiting for payment", headline: "Waiting for your payment", detail: "Finish paying to send your order to the kitchen. If you already paid, tap “Check payment”.", tone: "waiting", stepIndex: -1 };
      break;
    case "placed":
    case "payment_verified":
      core = { label: "Order placed", headline: "Order placed", detail: status === "payment_verified" || paymentMethod !== "cash" ? "Payment received. Waiting for the cafe to confirm." : "Waiting for the cafe to confirm your order.", tone: "progress", stepIndex: 0 };
      break;
    case "accepted":
      core = { label: "Confirmed", headline: "Order confirmed", detail: "The kitchen has your order and will start soon.", tone: "progress", stepIndex: 1 };
      break;
    case "preparing":
      core = { label: "Preparing", headline: "Preparing your food", detail: "Your order is being freshly made.", tone: "progress", stepIndex: 2 };
      break;
    case "ready":
      core = delivery
        ? { label: "Finding a rider", headline: "Packed and ready", detail: "We are finding a rider to bring your order.", tone: "progress", stepIndex: 2 }
        : { label: dineIn ? "Ready to serve" : "Ready for pickup", headline: dineIn ? "Coming to your table" : "Ready for pickup", detail: dineIn ? "Your order is ready and will reach your table shortly." : "Your order is ready at the counter. Show your order number.", tone: "progress", stepIndex: last };
      break;
    case "rider_assigned":
      core = { label: "Rider assigned", headline: "Rider is on the way to the cafe", detail: "Your rider will pick up your order shortly.", tone: "progress", stepIndex: 2 };
      break;
    case "picked_up":
      core = { label: "On the way", headline: "Your order is on the way", detail: "Your rider has picked up your food.", tone: "progress", stepIndex: 3 };
      break;
    case "out_for_delivery":
      core = { label: "Arriving soon", headline: "Arriving soon", detail: "Keep your delivery code ready. Share it with the rider only when you get your food.", tone: "progress", stepIndex: 3 };
      break;
    case "delivered":
      core = { label: "Delivered", headline: "Delivered. Enjoy!", detail: "Thank you for ordering from Crescent Cafe.", tone: "done", stepIndex: last };
      break;
    case "completed":
      core = { label: dineIn ? "Served" : delivery ? "Delivered" : "Collected", headline: dineIn ? "Served. Enjoy!" : delivery ? "Delivered. Enjoy!" : "Collected. Enjoy!", detail: "Thank you for ordering from Crescent Cafe.", tone: "done", stepIndex: last };
      break;
    case "cancelled":
      core = problem("Cancelled", "Order cancelled", "This order was cancelled. If you paid online, your money is returned to you.");
      break;
    case "rejected":
      core = problem("Declined", "The cafe could not accept this order", "You have not been charged for it. If you paid online, a refund is on its way.");
      break;
    case "refund_pending":
      core = problem("Refund in progress", "Refund in progress", "Your refund has started. It usually reaches your account in a few working days.");
      break;
    case "refunded":
      core = problem("Refunded", "Refund completed", "Your refund has been sent to your original payment method.");
      break;
    default:
      core = { label: "In progress", headline: "Order in progress", detail: "We are working on your order.", tone: "progress", stepIndex: 0 };
  }
  return { ...core, steps: core.tone === "problem" ? [] : steps };
}

/** Short pill text for the My Orders list. */
export function customerStatusLabel(orderType: OrderKind, status: string): string {
  return describeOrder(orderType, status).label;
}

/** True while the order still needs something from the cafe, rider or customer. */
export function isActiveOrder(status: string): boolean {
  return ["payment_pending", "placed", "payment_verified", "accepted", "preparing", "ready", "rider_assigned", "picked_up", "out_for_delivery"].includes(status);
}

/** Statuses the backend lets a customer cancel from (mirrors CUSTOMER_CANCELLABLE on the server). */
export function customerCanCancel(status: string): boolean {
  return ["payment_pending", "placed", "payment_verified"].includes(status);
}

export type RiderStep = { label: string; hint: string };

/** What a rider should do next, in plain words. Combines the assignment status and the order status. */
export function riderNextStep(assignmentStatus: string, orderStatus?: string | null): RiderStep {
  if (assignmentStatus === "offered") return { label: "New delivery", hint: "Accept it to start." };
  if (assignmentStatus === "accepted") return { label: "Go to the cafe", hint: "Collect the order, then tap “I have the order”." };
  if (assignmentStatus === "picked_up" && orderStatus === "picked_up") return { label: "Head to the customer", hint: "Tap “Start delivery” when you leave the cafe." };
  if (assignmentStatus === "picked_up" && orderStatus === "out_for_delivery") return { label: "At the customer", hint: "Collect payment if needed, then enter the customer’s code." };
  if (assignmentStatus === "delivered" || assignmentStatus === "completed") return { label: "Delivered", hint: "" };
  if (assignmentStatus === "rejected" || assignmentStatus === "cancelled") return { label: "Not active", hint: "" };
  return { label: assignmentStatus.replaceAll("_", " "), hint: "" };
}
