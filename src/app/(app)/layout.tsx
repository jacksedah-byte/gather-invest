import { logoutAction, setTheme } from "@/app/actions";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { asUser, DEMO } from "@/lib/db";
export default async function AppLayout({ children }: { children: React.ReactNode }) { const u = await requireUser(), n = await asUser(u.id, (db) => db.one("select count(*)::int c from notifications where read_at is null")); return <Shell user={{ name: u.displayName, admin: u.role === "admin", theme: u.theme }} unread={n!.c} demo={DEMO} setTheme={setTheme} logout={logoutAction}>{children}{!DEMO && process.env.MANSA_API_KEY && <p className="mt-8 text-[.78rem] text-muted">Nairobi closing prices: <a className="link" href="https://mansaapi.com" target="_blank" rel="noreferrer">Data by MansaAPI</a>. Many smaller shares arrive one trading day late; the date beside each price shows this.</p>}</Shell>; }
