"use client";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";

/** One data source plus one action runner for a portal page; actions refresh the data when they succeed. */
export function usePage<T>(path: string | null) {
  const query = useApi<T>(path, { live: true });
  const act = useAction(query.reload);
  return {
    data: query.data,
    reload: query.reload,
    act,
    status: { loading: query.loading, busy: act.busy, error: query.error || act.error, success: act.success },
  };
}
