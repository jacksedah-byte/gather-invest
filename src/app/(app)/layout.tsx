import { logoutAction, setTheme } from "@/app/actions";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { asUser, DEMO } from "@/lib/db";
export default async function AppLayout({ children }: { children: React.ReactNode }) { const u = await requireUser(), n = await asUser(u.id, (db) => db.one("select count(*)::int c from notifications where read_at is null")); return <Shell user={{ name: u.displayName, admin: u.role === "admin", theme: u.theme }} unread={n!.c} demo={DEMO} setTheme={setTheme} logout={logoutAction}>{children}</Shell>; }
