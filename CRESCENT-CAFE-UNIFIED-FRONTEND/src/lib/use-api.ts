"use client";
import { useCallback, useEffect, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { AUTH_EXPIRED, AUTH_UPDATED } from "@/lib/session";

/**
 * Small data hook: loading / error / data / reload, a stale-while-revalidate memory cache,
 * ignores out-of-order responses, and (with live: true) refetches when a realtime event arrives.
 */
const cache = new Map<string, unknown>();

export function clearApiCache() { cache.clear(); }

if (typeof window !== "undefined") {
  // Never show one account's cached data to the next person who signs in on this device.
  window.addEventListener(AUTH_EXPIRED, clearApiCache);
  window.addEventListener(AUTH_UPDATED, clearApiCache);
}

type Settled<T> = { path: string; key: string; data?: T; error?: string };

export function useApi<T>(path: string | null, options: { live?: boolean } = {}) {
  const live = options.live ?? false;
  const [tick, setTick] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const key = path === null ? null : `${path}#${tick}`;

  useEffect(() => {
    if (path === null || key === null) return;
    let active = true;
    api<T>(path).then(
      (data) => { cache.set(path, data); if (active) setSettled({ path, key, data }); },
      (e) => { if (active) setSettled({ path, key, error: messageOf(e) }); },
    );
    return () => { active = false; };
  }, [path, key]);

  useEffect(() => {
    if (!live) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => setTick((t) => t + 1), 400); };
    window.addEventListener("crescent:event", refresh);
    return () => { clearTimeout(timer); window.removeEventListener("crescent:event", refresh); };
  }, [live]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const current = settled && settled.path === path ? settled : null;
  const data = current?.data ?? (path !== null ? ((cache.get(path) as T | undefined) ?? null) : null);
  const loading = key !== null && current?.key !== key;
  const error = current && current.key === key ? current.error ?? "" : "";
  return { data, error, loading, reload };
}
