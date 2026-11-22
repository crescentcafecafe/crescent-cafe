import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "Crescent Cafe | Chats · Fast Food · Cafe",
  description: "Order your Crescent Cafe favourites, track your order and discover today's offers.",
  applicationName: "Crescent Cafe",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Crescent Cafe" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#fff8ec" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><Providers>{children}</Providers></body></html>;
}
