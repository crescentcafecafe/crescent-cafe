"use client";
import { ASSETS } from "@/lib/assets";
import { SafeImage } from "@/components/ui/SafeImage";
import Link from "next/link";
import { Bell, ClipboardList, Home, LifeBuoy, Menu, QrCode, Tag, UserRound, UtensilsCrossed, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/Badge";
import { useUnreadCount } from "@/lib/use-badges";

/** Menu button and its small dialog (Offers, Help). Customers never see staff links here. */
export function HeaderMenu() {
  const [open, setOpen] = useState(false);
  return <>
    <button className="icon-button" aria-label="Open menu" aria-haspopup="dialog" onClick={() => setOpen((v) => !v)}><Menu size={28} strokeWidth={2.4} /></button>
    {open && <div className="dialog-backdrop" onClick={() => setOpen(false)}><div className="dialog" role="dialog" aria-modal="true" aria-label="Crescent Cafe menu" onClick={(e) => e.stopPropagation()}>
      <div className="dialog-header"><h2>Crescent Cafe</h2><button className="icon-button" onClick={() => setOpen(false)} aria-label="Close"><X /></button></div>
      <div className="portal-list">
        <Link className="outline-button" href="/offers" onClick={() => setOpen(false)}><Tag size={16} aria-hidden="true" /> Offers</Link>
        <Link className="outline-button" href="/support" onClick={() => setOpen(false)}><LifeBuoy size={16} aria-hidden="true" /> Help and support</Link>
      </div>
    </div></div>}
  </>;
}

export function BrandHeader() {
  const { role } = useAuth();
  const unread = useUnreadCount(role === "customer");
  return <header className="brandbar">
    <HeaderMenu />
    <Link href="/" className="brandmark" aria-label="Crescent Cafe home">
      <SafeImage src={ASSETS.logo} alt="Crescent Cafe chef moon logo" width={78} height={81} priority />
      <span className="brandname"><strong>Crescent</strong><em>Cafe</em><small>CHATS&nbsp; · &nbsp;FAST FOOD&nbsp; · &nbsp;CAFE</small></span>
    </Link>
    {role === "customer"
      ? <Link href="/notifications" className="icon-button bell-link" aria-label={unread?.unread ? `Notifications, ${unread.unread} unread` : "Notifications"}><Bell size={26} /><Badge n={unread?.unread ?? 0} /></Link>
      : <Link href="/support" className="icon-button" aria-label="Help and support"><LifeBuoy size={26} /></Link>}
  </header>;
}

/** Shown only when the cafe takes dine-in orders. Remembered for the session so the bar does not jump on every page. */
let dineInCache: boolean | null = null;
function useDineInEnabled() {
  const [enabled, setEnabled] = useState<boolean>(dineInCache ?? false);
  useEffect(() => {
    if (dineInCache !== null) return;
    api<Record<string, unknown>>("/settings/public").then((s) => { dineInCache = s.dine_in_enabled !== false; setEnabled(dineInCache); }).catch(() => undefined);
  }, []);
  return enabled;
}

export function BottomNav({ active }: { active: string }) {
  const dineIn = useDineInEnabled();
  const links = [
    { href: "/", label: "Home", icon: <Home size={24} strokeWidth={2.1} /> },
    { href: "/menu", label: "Menu", icon: <UtensilsCrossed size={24} strokeWidth={2.1} /> },
    ...(dineIn ? [{ href: "/scan", label: "Dine in", icon: <QrCode size={24} strokeWidth={2.1} /> }] : []),
    { href: "/orders", label: "Orders", icon: <ClipboardList size={24} strokeWidth={2.1} /> },
    { href: "/profile", label: "Profile", icon: <UserRound size={24} strokeWidth={2.1} /> },
  ];
  return <nav className="bottom-nav" aria-label="Customer navigation" style={{ gridTemplateColumns: `repeat(${links.length}, 1fr)` }}>
    {links.map((link) => <Link key={link.href} className={active === link.href ? "active" : ""} href={link.href} aria-current={active === link.href ? "page" : undefined}>
      <span style={{ lineHeight: 1 }}>{link.icon}</span>
      <span>{link.label}</span>
    </Link>)}
  </nav>;
}
