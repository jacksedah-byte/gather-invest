import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { asSystem, DEMO } from "./db";
import { decrypt, checkTotp, hashPassword, newToken, sha256, verifyPassword } from "./crypto";
const COOKIE = DEMO ? "gi_demo_session" : "gi_session", DAYS = 14, IDLE_DAYS = 3;
export interface User { id: string; email: string; role: "admin" | "member"; sessionId: string; displayName: string; baseCurrency: string; theme: "dark" | "light"; totpEnabled: boolean; aiConsent: boolean }
export async function clientIp() { const h = await headers(); return (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").at(-1))?.trim() ?? "unknown"; }
/** Fixed-window counter in Postgres. Returns false once the limit is passed. */
export const rateLimit = (key: string, max: number, seconds: number) => asSystem(async (db) => {
  const r = await db.one<{ count: number }>(`insert into rate_limits as r (key, window_start, count) values ($1, now(), 1) on conflict (key) do update set
    count = case when r.window_start < now() - make_interval(secs => $2) then 1 else r.count + 1 end, window_start = case when r.window_start < now() - make_interval(secs => $2) then now() else r.window_start end returning count`, [key, seconds]);
  return r!.count <= max;
});
export async function audit(userId: string | null, action: string, target?: string, meta?: object) { const ip = await clientIp().catch(() => null); await asSystem((db) => db.q("insert into audit_logs (user_id, action, target, meta, ip) values ($1,$2,$3,$4,$5)", [userId, action, target ?? null, meta ?? null, ip])); }
async function createSession(userId: string) {
  const token = newToken(), ua = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  await asSystem(async (db) => { await db.q("delete from sessions where expires_at < now()"); await db.q("insert into sessions (token_hash, user_id, user_agent, expires_at) values ($1,$2,$3, now() + make_interval(days => $4))", [sha256(token), userId, ua, DAYS]); });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true", path: "/", maxAge: DAYS * 86400 });
}
export const getUser = cache(async (): Promise<User | null> => {
  const t = (await cookies()).get(COOKIE)?.value; if (!t) return null;
  const r = await asSystem((db) => db.one(`update sessions s set last_seen_at = now() from users u join profiles p on p.user_id = u.id
    where s.token_hash = $1 and s.user_id = u.id and u.status = 'active' and s.expires_at > now() and s.last_seen_at > now() - make_interval(days => $2)
    returning u.id, u.email, u.role, s.id as sid, p.display_name, p.base_currency, p.theme, u.totp_enabled, p.ai_consent`, [sha256(t), IDLE_DAYS]));
  return r ? { id: r.id, email: r.email, role: r.role, sessionId: r.sid, displayName: r.display_name, baseCurrency: r.base_currency, theme: r.theme, totpEnabled: r.totp_enabled, aiConsent: r.ai_consent } : null;
});
export async function requireUser() { const u = await getUser(); if (!u) redirect("/login"); return u; }
export async function requireAdmin() { const u = await requireUser(); if (u.role !== "admin") redirect("/"); return u; }

const DUMMY = hashPassword(newToken());
export type LoginResult = { ok: true } | { ok: false; error: string; needTotp?: boolean };
export async function login(email: string, password: string, code: string): Promise<LoginResult> {
  const ip = await clientIp(), bad = { ok: false as const, error: "Email or password is incorrect" };
  if (!(await rateLimit(`login:ip:${ip}`, 30, 900)) || !(await rateLimit(`login:em:${sha256(email.toLowerCase())}`, 10, 900))) return { ok: false, error: "Too many attempts. Try again in 15 minutes." };
  const u = await asSystem((db) => db.one("select * from users where lower(email) = lower($1)", [email]));
  const good = await verifyPassword(password, u?.password_hash ?? (await DUMMY)); // same work whether or not the account exists
  if (!u || !good || u.status !== "active") { await audit(u?.id ?? null, "login.failed"); return bad; }
  if (u.totp_enabled) {
    if (!code) return { ok: false, needTotp: true, error: "Enter the 6-digit code from your authenticator app" };
    const step = checkTotp(decrypt(u.totp_secret_enc), code, Number(u.totp_last_step));
    if (!step) { await audit(u.id, "login.totp_failed"); return { ok: false, needTotp: true, error: "That code is not valid" }; }
    await asSystem((db) => db.q("update users set totp_last_step = $2 where id = $1", [u.id, step]));
  }
  await asSystem((db) => db.q("update users set last_login_at = now() where id = $1", [u.id]));
  await createSession(u.id); await audit(u.id, "login.success"); return { ok: true };
}
export async function logout() { const t = (await cookies()).get(COOKIE)?.value; if (t) await asSystem((db) => db.q("delete from sessions where token_hash = $1", [sha256(t)])); (await cookies()).delete(COOKIE); }
export const passwordProblem = (p: string) => (p.length < 12 ? "Use at least 12 characters" : p.length > 200 ? "Password is too long" : new Set(p).size < 6 ? "Use a less repetitive password" : null);
export async function register(token: string, name: string, password: string): Promise<string | null> {
  if (!(await rateLimit(`register:${await clientIp()}`, 10, 3600))) return "Too many attempts. Try again later.";
  const p = passwordProblem(password); if (p) return p;
  const hash = await hashPassword(password);
  const id = await asSystem(async (db) => {
    const inv = await db.one("update invitations set accepted_at = now() where token_hash = $1 and accepted_at is null and revoked_at is null and expires_at > now() returning email, role", [sha256(token)]);
    if (!inv || (await db.one("select 1 from users where lower(email) = lower($1)", [inv.email]))) return null;
    return createUser(db, inv.email, name, hash, inv.role);
  });
  if (!id) return "This invitation is invalid, used or expired";
  await createSession(id); await audit(id, "user.registered"); return null;
}
import type { Db } from "./db";
export async function createUser(db: Db, email: string, name: string, hash: string, role: string): Promise<string> {
  const u = await db.one<{ id: string }>("insert into users (email, password_hash, role) values ($1,$2,$3) returning id", [email, hash, role]);
  await db.q("insert into profiles (user_id, display_name) values ($1,$2)", [u!.id, name]);
  await db.q("insert into portfolios (user_id, name) values ($1, 'My portfolio')", [u!.id]);
  return u!.id;
}
