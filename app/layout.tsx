import type { ReactNode } from "react";
import { Instrument_Sans, Instrument_Serif, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { getCurrentUser } from "@/lib/session";
import SiteHeader from "./SiteHeader";

const sans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});
const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-serif",
});
const mono = IBM_Plex_Mono({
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
  // (where the header is intentionally hidden).
  const user = await getCurrentUser();

  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body>
        {user && <SiteHeader isAdmin={user.role === "admin"} />}
        {children}
      </body>
    </html>
  );
}
