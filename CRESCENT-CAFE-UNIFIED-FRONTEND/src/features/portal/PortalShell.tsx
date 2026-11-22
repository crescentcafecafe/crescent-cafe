"use client";
import { ASSETS } from "@/lib/assets";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, Banknote, Bell, ClipboardList, CreditCard, LayoutDashboard, LogOut, MoreHorizontal, QrCode, X, ShieldCheck, MessageSquare, Package, Settings, Truck, Users, Utensils, Wallet } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { PushSetupButton } from "@/components/PushSetupButton";
import { SafeImage } from "@/components/ui/SafeImage";
import { NewOrderAlarm } from "@/features/portal/NewOrderAlarm";
import { RiderOfferAlarm } from "@/features/rider/RiderOfferAlarm";
import { Badge } from "@/components/ui/Badge";
import { useChatUnread, useUnreadCount } from "@/lib/use-badges";

export type PortalRole = "admin" | "rider";
type NavItem = { id: string; label: string; icon: React.ReactNode; href: string };
const icon = (Icon: typeof Activity) => <Icon size={18} aria-hidden="true" />;

const NAV: Record<PortalRole, NavItem[]> = {
  admin: [
    { id: "dashboard", label: "Overview", icon: icon(LayoutDashboard), href: "/admin/dashboard" },
    { id: "orders", label: "Orders & kitchen", icon: icon(ClipboardList), href: "/admin/orders" },
    { id: "menu", label: "Menu catalogue", icon: icon(Utensils), href: "/admin/menu" },
    { id: "tables", label: "Tables & QR", icon: icon(QrCode), href: "/admin/tables" },
    { id: "riders", label: "Riders & delivery", icon: icon(Truck), href: "/admin/riders" },
    { id: "cash", label: "Rider cash", icon: icon(Banknote), href: "/admin/cash" },
    { id: "offers", label: "Offers & coupons", icon: icon(Wallet), href: "/admin/offers" },
    { id: "invoices", label: "Invoices", icon: icon(CreditCard), href: "/admin/invoices" },
    { id: "customers", label: "Customers", icon: icon(Users), href: "/admin/customers" },
    { id: "payments", label: "Payments & refunds", icon: icon(CreditCard), href: "/admin/payments" },
    { id: "reports", label: "Reports", icon: icon(Activity), href: "/admin/reports" },
    { id: "notifications", label: "Notifications", icon: icon(Bell), href: "/admin/notifications" },
    { id: "chat", label: "Chat inbox", icon: icon(MessageSquare), href: "/admin/chat" },
    { id: "settings", label: "Cafe settings", icon: icon(Settings), href: "/admin/settings" },
    { id: "system", label: "System & audit", icon: icon(ShieldCheck), href: "/admin/system" },
  ],
  rider: [
    { id: "dashboard", label: "My day", icon: icon(LayoutDashboard), href: "/rider/dashboard" },
    { id: "assignments", label: "Deliveries", icon: icon(Package), href: "/rider/assignments" },
    { id: "history", label: "History", icon: icon(ClipboardList), href: "/rider/history" },
    { id: "notifications", label: "Alerts", icon: icon(Bell), href: "/rider/notifications" },
    { id: "chat", label: "Chat", icon: icon(MessageSquare), href: "/rider/chat" },
  ],
};

const MOBILE_PRIMARY: Record<PortalRole, string[]> = { admin: ["dashboard", "orders", "chat", "notifications"], rider: ["dashboard", "assignments", "notifications", "chat"] };

/** Layout, navigation and access control for the admin and rider portals. Pages render only once access is confirmed. */
export function PortalShell({ role, section, children }: { role: PortalRole; section: string; children: React.ReactNode }) {
  const router = useRouter(); const auth = useAuth(); const [more, setMore] = useState(false);
  const nav = NAV[role]; const current = nav.find((n) => n.id === section);
  const loginPath = role === "admin" ? "/admin/login" : "/rider/login";

  useEffect(() => {
    if (!auth.ready) return;
    if (auth.role !== role) router.replace(loginPath);
    else if (role === "rider" && auth.mustChangePassword) router.replace("/rider/change-password");
  }, [auth.ready, auth.role, auth.mustChangePassword, role, router, loginPath]);

  const signedIn = auth.ready && auth.role === role;
  const unread = useUnreadCount(signedIn);
  const chatUnread = useChatUnread(signedIn);
  const badgeFor = (id: string) => id === "notifications" ? (unread?.unread ?? 0) : id === "chat" ? chatUnread : 0;
  const allowed = auth.ready && auth.role === role && !(role === "rider" && auth.mustChangePassword);
  if (!allowed) return <div className="container portal-checking"><div className="empty-state" role="status">Checking account permissions…</div></div>;
  const signOut = () => void auth.logout().then(() => router.replace(loginPath));

  return (
    <div className="portal-layout">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="portal-side">
        <Link href="/" className="portal-logo"><SafeImage src={ASSETS.logo} alt="" width={50} height={52} /><span><b>Crescent Cafe</b><small>{role === "admin" ? "ADMIN WORKSPACE" : "RIDER PORTAL"}</small></span></Link>
        <nav className="portal-nav" aria-label={`${role} navigation`}>{nav.map((n) => <Link key={n.id} href={n.href} className={section === n.id ? "active" : ""} aria-current={section === n.id ? "page" : undefined}>{n.icon}{n.label}<Badge n={badgeFor(n.id)} /></Link>)}</nav>
        <div className="portal-side-bottom"><div>Chats · Fast Food · Cafe</div><button onClick={signOut} className="small-button signout-button"><LogOut size={14} aria-hidden="true" /> Sign out</button></div>
      </aside>
      <main className="portal-main" id="main-content" tabIndex={-1}>
        <div className="portal-top">
          <div><h1>{current?.label ?? "Workspace"}</h1><p>{role === "admin" ? "Crescent Cafe operations at a glance." : "Your delivery work, assignments and updates."}</p></div>
          <div className="action-row"><span className="status-pill">{role === "admin" ? "Administrator" : "Rider account"}</span><PushSetupButton /></div>
        </div>
        {role === "admin" && <NewOrderAlarm />}
        {role === "rider" && <RiderOfferAlarm />}
        {children}
      </main>
      <nav className="mobile-portal-nav" aria-label={`${role} quick navigation`}>
        {nav.filter((n) => MOBILE_PRIMARY[role].includes(n.id)).map((n) => <Link key={n.id} href={n.href} className={section === n.id ? "active" : ""} aria-current={section === n.id ? "page" : undefined}>{n.icon}{n.label.split(" ")[0]}<Badge n={badgeFor(n.id)} /></Link>)}
        {<button onClick={() => setMore(true)} className={`mobile-signout${MOBILE_PRIMARY[role].includes(section) ? "" : " active"}`} aria-haspopup="dialog"><MoreHorizontal size={18} aria-hidden="true" />More<Badge n={nav.filter((n) => !MOBILE_PRIMARY[role].includes(n.id)).reduce((s, n) => s + badgeFor(n.id), 0)} /></button>}
      </nav>
      {more && <div className="dialog-backdrop" onClick={() => setMore(false)}><div className="dialog" role="dialog" aria-modal="true" aria-label="All sections" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header"><h2>All sections</h2><button className="icon-button" onClick={() => setMore(false)} aria-label="Close"><X /></button></div>
        <div className="more-grid">{nav.map((n) => <Link key={n.id} href={n.href} onClick={() => setMore(false)} className={section === n.id ? "active" : ""}>{n.icon}{n.label}<Badge n={badgeFor(n.id)} /></Link>)}</div>
        <button className="outline-button" style={{ width: "100%", marginTop: 14 }} onClick={signOut}><LogOut size={16} aria-hidden="true" /> Sign out</button>
      </div></div>}
    </div>
  );
}
