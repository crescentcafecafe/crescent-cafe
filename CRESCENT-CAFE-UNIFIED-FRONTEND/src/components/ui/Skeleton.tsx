"use client";
import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

/** One grey block. Size it like the content it stands in for so nothing jumps when the real content arrives. */
export function Skeleton({ width = "100%", height = 16, radius = 8, style }: { width?: number | string; height?: number | string; radius?: number | string; style?: CSSProperties }) {
  return <span className="skeleton" aria-hidden="true" style={{ width, height, borderRadius: radius, ...style }} />;
}

/** Waits a moment before showing a skeleton, so a fast response never flashes grey blocks. */
export function useDelayedFlag(active: boolean, delayMs = 200): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) { setShown(false); return; }
    const t = window.setTimeout(() => setShown(true), delayMs);
    return () => window.clearTimeout(t);
  }, [active, delayMs]);
  return active && shown;
}

/** Wraps skeleton content with the busy semantics screen readers need. */
export function SkeletonRegion({ label = "Loading", className, children }: { label?: string; className?: string; children: ReactNode }) {
  return <div className={className} aria-busy="true" role="status"><span className="sr-only">{label}</span>{children}</div>;
}

export function FoodCardSkeleton() {
  return <div className="food-card skeleton-card" aria-hidden="true"><div className="frame-43"><Skeleton height="100%" radius={0} /></div><div className="food-card-body"><Skeleton width="75%" height={16} /><div style={{ display: "flex", justifyContent: "space-between", marginTop: 12 }}><Skeleton width={56} height={20} /><Skeleton width={72} height={40} radius={12} /></div></div></div>;
}

export function MenuSkeleton({ count = 6 }: { count?: number }) {
  return <SkeletonRegion label="Loading the menu"><div className="chip-bar-skeleton">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} width={84} height={40} radius={999} />)}</div><div className="food-grid">{Array.from({ length: count }, (_, i) => <FoodCardSkeleton key={i} />)}</div></SkeletonRegion>;
}

export function RowSkeleton({ rows = 3 }: { rows?: number }) {
  return <SkeletonRegion label="Loading">{Array.from({ length: rows }, (_, i) => <div key={i} className="panel skeleton-row" aria-hidden="true"><Skeleton width="40%" height={18} /><Skeleton width="70%" height={14} style={{ marginTop: 10 }} /><Skeleton width="30%" height={14} style={{ marginTop: 8 }} /></div>)}</SkeletonRegion>;
}

export function OrderSkeleton() {
  return <SkeletonRegion label="Loading your order"><div className="status-card" aria-hidden="true"><Skeleton width={44} height={44} radius="50%" /><div style={{ flex: 1 }}><Skeleton width="60%" height={24} /><Skeleton width="90%" height={14} style={{ marginTop: 10 }} /></div></div><div className="panel" aria-hidden="true" style={{ marginTop: 14 }}><Skeleton width="35%" height={18} /><Skeleton height={14} style={{ marginTop: 14 }} /><Skeleton height={14} style={{ marginTop: 10 }} /><Skeleton height={14} style={{ marginTop: 10 }} /></div></SkeletonRegion>;
}
