"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, messageOf } from "@/lib/api";

export function CashfreeReturnExperience() {
  const router = useRouter();
  const [message, setMessage] = useState("Checking your payment securely with Crescent Cafe…");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("order_id");
    if (!orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) {
      setMessage("The return link did not contain a valid order reference. Open My Orders to check the latest status.");
      return;
    }
    const guestToken = window.sessionStorage.getItem(`cc_guest_${orderId}`) || undefined;
    void api(`/payments/orders/${orderId}/sync`, { method: "POST", guestToken })
      .catch((error) => {
        if (active) window.sessionStorage.setItem("cc_cashfree_return_error", messageOf(error));
      })
      .finally(() => {
        if (active) router.replace(`/orders/${orderId}`);
      });
    return () => { active = false; };
  }, [router]);

  return <main className="container" style={{ maxWidth: 560, paddingTop: 70, paddingBottom: 60 }}>
    <div className="panel" style={{ textAlign: "center", padding: 30 }}>
      <div className="status-pill" style={{ display: "inline-flex", marginBottom: 14 }}>Secure payment return</div>
      <h1 style={{ fontFamily: "Georgia,serif" }}>Thank you</h1>
      <p className="muted">{message}</p>
      <p className="muted" style={{ fontSize: 12 }}>We are confirming your payment. This can take a few seconds.</p>
    </div>
  </main>;
}
