"use client";
import React from "react";
import { AuthProvider } from "@/lib/auth";
import { CartProvider } from "@/lib/cart";
import { RealtimeBridge } from "@/lib/realtime";
import { DialogProvider } from "@/lib/dialogs";

export function Providers({ children }: { children: React.ReactNode }) {
  return <AuthProvider><CartProvider><DialogProvider><RealtimeBridge />{children}</DialogProvider></CartProvider></AuthProvider>;
}
