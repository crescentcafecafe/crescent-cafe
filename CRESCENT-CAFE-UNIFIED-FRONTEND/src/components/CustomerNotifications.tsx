"use client";
import Link from "next/link";
import { BottomNav, BrandHeader } from "@/components/Brand";
import { NotificationCenter } from "@/components/NotificationCenter";
import { RowSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/lib/auth";

export function CustomerNotifications() {
  const { role, ready } = useAuth();
  return <div className="customer-shell"><div className="container">
    <BrandHeader />
    <div className="page-heading"><div><h1>Notifications</h1><p>Orders, payments, messages and offers.</p></div></div>
    {!ready ? <RowSkeleton rows={3} /> : role !== "customer"
      ? <div className="panel"><p>Sign in to see your notifications.</p><Link className="gold-button" href="/login">Sign in</Link></div>
      : <NotificationCenter role="customer" />}
  </div><BottomNav active="/profile" /></div>;
}
