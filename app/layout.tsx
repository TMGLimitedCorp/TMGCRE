import type { ReactNode } from "react";
import { Inter_Tight, Geist_Mono } from "next/font/google";
import "./globals.css";
import { getCurrentUser } from "@/lib/session";
import SiteHeader from "./SiteHeader";

const sans = Inter_Tight({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});
const mono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
});

export const metadata = {
  title: "Deal Tracker",
  description: "Internal deal-tracking platform",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Middleware guarantees a user is logged in on every route except
  // /login, so this is non-null everywhere except the login page itself
  // (where the sidebar is intentionally hidden).
  const user = await getCurrentUser();

  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>{user ? <SiteHeader isAdmin={user.role === "admin"}>{children}</SiteHeader> : children}</body>
    </html>
  );
}
