"use client";
import { ASSETS } from "@/lib/assets";
import { SessionsPanel } from "@/components/SessionsPanel";
import { AddressBook } from "@/components/AddressBook";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

const smooth = () => (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth") as ScrollBehavior;
import { ArrowRight, Search, Trash2, X } from "lucide-react";
import { api, formatDate, messageOf, money } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { useAuth } from "@/lib/auth";
import { BottomNav, BrandHeader } from "@/components/Brand";
import { CartBar } from "@/components/CartBar";
import { customerStatusLabel, isActiveOrder } from "@/lib/order-status";
import { phoneProblem } from "@/lib/forms";
import { PushSetupButton } from "@/components/PushSetupButton";
import { PromoToggle } from "@/components/PromoToggle";
import { FoodImage } from "@/components/menu/FoodImage";
import { FoodCard } from "@/components/menu/FoodCard";
import { ProductModal } from "@/components/menu/ProductModal";
import { CategoryChips } from "@/components/menu/CategoryChips";
import { DeliveryHeader } from "@/components/menu/DeliveryHeader";
import { MenuSkeleton, RowSkeleton, useDelayedFlag } from "@/components/ui/Skeleton";
import { estimateEta, travelMinutesFrom } from "@/lib/eta";
import { SafeImage } from "@/components/ui/SafeImage";
import type { MenuCategory, MenuItem, OrderSummary } from "@/lib/types";

export function CustomerExperience({ view }: { view: "home" | "menu" | "cart" | "orders" | "offers" | "profile" }) {
  const { lines, count, estimatedTotal, add, setQuantity, remove } = useCart();
  const { role, ready, logout } = useAuth();
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");
  const [search, setSearch] = useState("");
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [offers, setOffers] = useState<Array<Record<string, unknown>>>([]);
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [profilePhone, setProfilePhone] = useState("");
  const [phoneSaving, setPhoneSaving] = useState(false);
  const [phoneMessage, setPhoneMessage] = useState("");
  const [phoneOk, setPhoneOk] = useState(false);
  const [loadError, setLoadError] = useState("");

  const reloadMenu = async () => {
    setLoading(true); setApiError("");
    try { const result = await api<{ categories: MenuCategory[] }>("/menu"); setCategories(result.categories || []); }
    catch (e) { setApiError(messageOf(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { void reloadMenu(); api<Record<string, unknown>>("/settings/public").then(setSettings).catch(() => setSettings(null)); }, []);
  useEffect(() => {
    if (!ready) return;
    if (view === "orders" && role === "customer") { setOrdersLoading(true); api<{items: OrderSummary[]}>("/orders").then((r) => setOrders(r.items || [])).catch((e) => setLoadError(messageOf(e))).finally(() => setOrdersLoading(false)); }
    if (view === "offers" || view === "home") api<Array<Record<string, unknown>>>("/offers").then(setOffers).catch((e) => setLoadError(messageOf(e)));
    if (view === "profile" && role === "customer") api<Record<string, unknown>>("/customers/me").then((p) => { setProfile(p); setProfilePhone(String(p.phone || "")); }).catch((e) => setLoadError(messageOf(e)));
  }, [view, ready, role]);

  const allItems = useMemo(() => categories.flatMap((c) => c.items || []), [categories]);
  const searching = search.trim().length > 0;
  const grouped = useMemo(() => categories.map((c) => ({ ...c, items: (c.items || []).filter((item) => !item.is_archived && (!searching || `${item.name} ${item.description || ""}`.toLowerCase().includes(search.trim().toLowerCase()))) })).filter((c) => c.items.length > 0), [categories, search, searching]);
  const visibleItems = useMemo(() => grouped.flatMap((c) => c.items), [grouped]);
  const featured = allItems.filter((i) => i.is_available && !i.is_archived).slice(0, 3);
  const activeHref = view === "home" ? "/" : `/${view}`;
  const cafeName = typeof settings?.name === "string" ? settings.name : "Crescent Cafe";
  const deliveryEnabled = settings?.delivery_enabled !== false;
  const eta = useMemo(() => estimateEta(lines.length ? lines.map((l) => l.item) : featured, deliveryEnabled ? "delivery" : "pickup", travelMinutesFrom(process.env.NEXT_PUBLIC_DEFAULT_DELIVERY_MINUTES)), [lines, featured, deliveryEnabled]);
  const showMenuSkeleton = useDelayedFlag(loading);
  const showOrdersSkeleton = useDelayedFlag(ordersLoading || (!ready));
  const hasCres20 = offers.some((offer) => String(offer.coupon_code || "").toUpperCase() === "CRES20" && offer.eligible !== false);

  useEffect(() => {
    if (view !== "menu" || loading || searching) return;
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-cat-section]"));
    if (!sections.length) return;
    const io = new IntersectionObserver((entries) => {
      const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (top) setActiveCat((top.target as HTMLElement).dataset.catSection ?? null);
    }, { rootMargin: "-90px 0px -65% 0px", threshold: 0 });
    sections.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [view, loading, searching, grouped]);
  useEffect(() => {
    if (view !== "menu" || loading) return;
    const id = window.location.hash.replace("#cat-", "");
    if (!window.location.hash.startsWith("#cat-") || !id) return;
    window.setTimeout(() => { document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: smooth(), block: "start" }); setActiveCat(id); }, 60);
  }, [view, loading]);
  const jumpTo = (id: string) => { setActiveCat(id); document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: smooth(), block: "start" }); };
  const chipCategories = categories.filter((c) => (c.items || []).some((i) => !i.is_archived)).map((c) => ({ id: c.id, name: c.name }));

  const menuContent = <>
    <div className="searchbar"><Search size={22} aria-hidden="true" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search for your favourite food" aria-label="Search menu" type="search" enterKeyHint="search" />{search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}><X size={22} /></button>}</div>
    {!searching && <CategoryChips categories={chipCategories} activeId={activeCat} mode={view === "menu" ? "scroll" : "link"} onSelect={jumpTo} />}
    {view === "home" && !searching && <>
      {hasCres20 ? <SafeImage className="offer-image" src={ASSETS.offerBanner} alt="Flat 20 percent off on orders above ₹299. Use code CRES20." width={707} height={143} sizes="(max-width: 900px) 100vw, 900px" /> : <Link href="/offers" className="live-offer-strip"><span className="live-offer-mark">%</span><span><b>{offers.length ? String(offers[0].name || "Special offers") : "A little something for your next visit"}</b><small>{offers.length ? String(offers[0].description || "See the latest offers from Crescent Cafe.") : "Explore offers and rewards from Crescent Cafe."}</small></span><ArrowRight size={20} /></Link>}
      <div className="section-title"><h2>Our special menu</h2><Link href="/menu">View all <ArrowRight size={18} /></Link></div>
    </>}
    {view === "menu" && <div className="page-heading"><div><h1>Explore the menu</h1><p>Freshly made favourites from {cafeName}.</p></div><span className="status-pill">{allItems.length} items</span></div>}
    {loading ? (showMenuSkeleton ? <MenuSkeleton /> : <div style={{ minHeight: 320 }} />)
      : apiError ? <div className="error-box" role="alert">We could not load the menu. Check your connection and <button className="text-link" onClick={() => void reloadMenu()}>try again</button>.</div>
      : visibleItems.length === 0 ? <div className="empty-state"><strong>{searching ? `Nothing found for “${search.trim()}”` : "The menu is being prepared"}</strong>{searching ? <button type="button" className="outline-button" style={{ marginTop: 12 }} onClick={() => setSearch("")}>Clear search</button> : "Please check back in a little while."}</div>
      : view === "home" && !searching ? <div className="food-grid">{featured.map((item, i) => <FoodCard key={item.id} item={item} onOpen={setSelectedItem} add={add} priority={i === 0} />)}</div>
      : searching ? <div className="food-grid">{visibleItems.map((item) => <FoodCard key={item.id} item={item} onOpen={setSelectedItem} add={add} />)}</div>
      : grouped.map((c) => <section key={c.id} id={`cat-${c.id}`} data-cat-section={c.id} className="menu-section"><h2>{c.name}<span>{c.items.length}</span></h2><div className="food-grid">{c.items.map((item) => <FoodCard key={item.id} item={item} onOpen={setSelectedItem} add={add} />)}</div></section>)}
    {selectedItem && <ProductModal item={selectedItem} close={() => setSelectedItem(null)} add={add} />}
  </>;

  return <div className="customer-shell">
    <div className="container">
      {view === "home" || view === "menu" ? <DeliveryHeader eta={eta} deliveryEnabled={deliveryEnabled} /> : <BrandHeader />}
      {view === "home" && <div className="hero-wrap"><SafeImage className="hero-image" src={ASSETS.hero} alt="Delicious food, great mood — only at Crescent Cafe" width={710} height={333} sizes="(max-width: 900px) 100vw, 900px" priority /><Link className="hero-click" href="/menu" aria-label="Order now" /></div>}
      {(view === "home" || view === "menu") && menuContent}
      {view === "cart" && <>
        <div className="page-heading"><div><h1>Your Cart</h1><p>Check your items, then continue.</p></div><span className="status-pill">{count} items</span></div>
        <div className="panel">
          {lines.length === 0 ? <div className="empty-state"><strong>Your cart is waiting</strong>Add something delicious from the menu.<div style={{ marginTop: 15 }}><Link className="gold-button" href="/menu">Explore menu <ArrowRight size={18} /></Link></div></div> : <>
            {lines.map((line) => <div className="cart-line" key={line.key}><div className="cart-thumb"><FoodImage item={line.item} width={156} height={140} /></div><div><strong>{line.item.name}</strong><p className="muted" style={{ margin: "5px 0", fontSize: 12 }}>{money((line.item.variants?.find((v) => v.id === line.variantId)?.price_paise ?? line.item.price_paise) + (line.item.addons || []).filter((a) => line.addonIds.includes(a.id)).reduce((s,a) => s+a.price_paise,0))} each</p><button className="text-link" style={{ fontSize: 12 }} onClick={() => remove(line.key)}><Trash2 size={13} /> Remove</button></div><div className="qty-controls"><button onClick={() => setQuantity(line.key, line.quantity - 1)} aria-label="Decrease">−</button><b>{line.quantity}</b><button onClick={() => setQuantity(line.key, line.quantity + 1)} aria-label="Increase">+</button></div></div>)}
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 19, fontWeight: 800 }}><span>Estimated subtotal</span><span>{money(estimatedTotal)}</span></div>
            <p className="muted" style={{ fontSize: 12 }}>Taxes and delivery fee are added at checkout.</p>
            <Link className="gold-button" href="/checkout" style={{ width: "100%", marginTop: 12 }}>Continue to checkout <ArrowRight size={18} /></Link>
          </>}
        </div>
      </>}
      {view === "orders" && <>
        <div className="page-heading"><div><h1>My Orders</h1><p>Follow your latest Crescent Cafe orders.</p></div></div>
        {!ready || ordersLoading ? (showOrdersSkeleton ? <RowSkeleton rows={3} /> : <div style={{ minHeight: 200 }} />) : role !== "customer" ? <div className="empty-state"><strong>Sign in to view your orders</strong><Link className="gold-button" href="/login" style={{ marginTop: 12 }}>Customer sign in</Link></div> : loadError ? <div className="error-box">{loadError}</div> : orders.length === 0 ? <div className="empty-state"><strong>No orders yet</strong>Your orders will appear here after checkout.</div> : <div className="portal-list">{orders.map((o) => <Link className="panel" key={o.id} href={`/orders/${o.id}`}><div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><div><b>{o.order_number}</b><p className="muted" style={{ margin: "5px 0", fontSize: 12 }}>{formatDate(o.created_at)} · {o.order_type.replaceAll("_", " ")}</p></div><div style={{ textAlign: "right" }}><b>{money(o.total_paise)}</b><p><span className={`status-pill ${isActiveOrder(o.status) ? "info" : ""}`}>{customerStatusLabel(o.order_type, o.status)}</span></p></div></div></Link>)}</div>}
      </>}
      {view === "offers" && <>
        <div className="page-heading"><div><h1>Offers & Rewards</h1><p>Make every visit a little more delicious.</p></div></div>
        {hasCres20 ? <SafeImage className="offer-image" src={ASSETS.offerBanner} alt="Flat 20 percent off on orders above ₹299. Use code CRES20." width={707} height={143} sizes="(max-width: 900px) 100vw, 900px" /> : <Link href="/offers" className="live-offer-strip"><span className="live-offer-mark">%</span><span><b>{offers.length ? String(offers[0].name || "Special offers") : "A little something for your next visit"}</b><small>{offers.length ? String(offers[0].description || "See the latest offers from Crescent Cafe.") : "Explore offers and rewards from Crescent Cafe."}</small></span><ArrowRight size={20}/></Link>}
        {loadError && <div className="notice">{loadError}</div>}
        {offers.length ? <div className="portal-grid">{offers.map((offer, i) => <div className="panel" key={String(offer.id || i)}><span className="status-pill">{offer.eligible === false ? "Not eligible" : "Available offer"}</span><h2>{String(offer.name || "Crescent offer")}</h2><p className="muted">{String(offer.description || "Offer details from the cafe.")}</p>{Boolean(offer.coupon_code) && <b style={{ color: "var(--gold-deep)" }}>{String(offer.coupon_code)}</b>}</div>)}</div> : !loadError && <div className="empty-state"><strong>No offers right now</strong>Check back soon for new deals.</div>}
      </>}
      {view === "profile" && <>
        <div className="page-heading"><div><h1>My Profile</h1><p>Your Crescent Cafe account.</p></div></div>
        {!ready ? <RowSkeleton rows={2} /> : role !== "customer" ? <div className="panel"><p>Sign in to see your orders and saved addresses.</p><Link className="gold-button" href="/login">Sign in</Link></div> : profile ? <div className="portal-list">
          {!String(profile.phone || "").trim() && <div className="notice" role="status"><b>Add your mobile number to start ordering.</b> The cafe and your rider use it to reach you.</div>}
          <div className="panel profile-card">
            <small className="muted">Name</small><h2 style={{ margin: "2px 0 10px" }}>{String(profile.name || "Customer")}</h2>
            <small className="muted">Email</small><p style={{ margin: "2px 0 12px", fontWeight: 700 }}>{String(profile.email || "—")}</p>
            <label className="muted" htmlFor="profile-phone" style={{ fontSize: 13 }}>Mobile number</label>
            <div className="action-row" style={{ marginTop: 6, flexWrap: "nowrap" }}>
              <input id="profile-phone" className="input" value={profilePhone} onChange={(e) => { setProfilePhone(e.target.value); setPhoneMessage(""); setPhoneOk(false); }} inputMode="tel" autoComplete="tel" placeholder="98765 43210" aria-invalid={phoneMessage && !phoneOk ? true : undefined} aria-describedby="profile-phone-msg" />
              <button className="small-button primary" disabled={phoneSaving} onClick={async () => {
                const problem = phoneProblem(profilePhone);
                if (problem) { setPhoneOk(false); setPhoneMessage(problem); return; }
                setPhoneSaving(true); setPhoneMessage("");
                try { await api("/customers/me/phone", { method: "PUT", body: JSON.stringify({ phone: profilePhone.trim() }) }); const refreshed = await api<Record<string, unknown>>("/customers/me"); setProfile(refreshed); setProfilePhone(String(refreshed.phone || "")); setPhoneOk(true); setPhoneMessage("Mobile number saved."); }
                catch (e) { setPhoneOk(false); setPhoneMessage(messageOf(e)); } finally { setPhoneSaving(false); }
              }}>{phoneSaving ? "Saving…" : "Save"}</button>
            </div>
            {phoneMessage && <small id="profile-phone-msg" className={phoneOk ? "field-ok" : "field-error"} role="alert">{phoneMessage}</small>}
          </div>
          <details className="panel fold"><summary>Saved addresses</summary><AddressBook /></details>
          <details className="panel fold"><summary>Notifications</summary><div className="portal-list"><Link className="outline-button" href="/notifications">Open notification centre</Link><PushSetupButton /><PromoToggle /></div></details>
          <details className="panel fold"><summary>Security and devices</summary><SessionsPanel /></details>
          <Link className="outline-button" href="/support">Help and support</Link>
          <button className="outline-button" onClick={() => void logout()}>Sign out</button>
        </div> : loadError ? <div className="error-box" role="alert">We could not load your profile. Please try again.</div> : <RowSkeleton rows={3} />}
      </>}
    </div>
    {(view === "home" || view === "menu") && <CartBar />}
    <BottomNav active={activeHref} />
    {selectedItem && <ProductModal item={selectedItem} close={() => setSelectedItem(null)} add={add} />}
  </div>;
}
