"use client";
import { usePage } from "@/features/portal/usePage";
import { Feedback } from "@/components/ui/ui";
import { DeliveryCards } from "@/features/rider/DeliveryCards";
import type { Assignment } from "@/lib/models";

export function RiderAssignments() {
  const page = usePage<Assignment[]>("/deliveries/mine?active=true");
  return <><Feedback {...page.status} /><DeliveryCards assignments={page.data ?? []} run={page.act.run} busy={page.act.busy} /></>;
}
