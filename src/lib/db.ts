import { Pool, types, type PoolClient, type QueryResultRow } from "pg";
types.setTypeParser(1082, (v) => v); // DATE stays 'YYYY-MM-DD'; NUMERIC stays a string to keep precision
export const DEMO = process.env.DEMO_MODE === "true";
/** Demo and real data live in different schemas; one process can only ever reach one of them. */
export const SCHEMA = DEMO ? "gather_demo" : (process.env.DB_SCHEMA ?? "gather");
if (!/^[a-z_][a-z0-9_]*$/.test(SCHEMA)) throw new Error("Invalid DB_SCHEMA");
if (!DEMO && SCHEMA === "gather_demo") throw new Error("gather_demo is reserved for DEMO_MODE");
const g = globalThis as unknown as { __pool?: Pool };
export function pool(): Pool {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  if (!g.__pool) { g.__pool = new Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DB_POOL_MAX ?? 10), idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 }); g.__pool.on("error", (e) => console.error("db pool", e.message)); }
  return g.__pool;
}
export interface Db { q<T extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]): Promise<T[]>; one<T extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]): Promise<T | undefined> }
const wrap = (c: PoolClient): Db => ({ q: async (s, p) => (await c.query(s, p)).rows as never, one: async (s, p) => (await c.query(s, p)).rows[0] as never });
async function run<R>(userId: string | null, fn: (db: Db) => Promise<R>): Promise<R> {
  const c = await pool().connect(); let broken: Error | undefined;
  try {
    await c.query("begin"); await c.query(`set local search_path to ${SCHEMA}`);
    if (userId) { await c.query("select set_config('app.user_id', $1, true)", [userId]); await c.query("set local role gather_app"); }
    const r = await fn(wrap(c)); await c.query("commit"); return r;
  } catch (e) { await c.query("rollback").catch((x) => { broken = x; }); throw e; } finally { c.release(broken); }
}
/** Runs as the restricted role: row-level security limits every query to this user's rows. Use for all user requests. */
export const asUser = <R>(userId: string, fn: (db: Db) => Promise<R>) => { if (!/^[0-9a-f-]{36}$/.test(userId)) throw new Error("Invalid user id"); return run(userId, fn); };
/** Runs as table owner. Only for authentication, ingestion and code that has already checked for an administrator. */
export const asSystem = <R>(fn: (db: Db) => Promise<R>) => run(null, fn);
