import "@fontsource-variable/montserrat"; import "@fontsource-variable/open-sans"; import "./globals.css";
import type { Metadata } from "next";
import { getUser } from "@/lib/auth";
export const metadata: Metadata = { title: { default: "Gather Invest", template: "%s · Gather Invest" }, description: "Personal investment research and portfolio tracking", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function Root({ children }: { children: React.ReactNode }) { const u = await getUser(); return <html lang="en" data-theme={u?.theme ?? "dark"}><body>{children}</body></html>; }
