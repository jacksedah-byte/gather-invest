import { Pool } from "pg";
import { appUrl } from "../src/lib/app-url"; import { pgConfig } from "../src/lib/pg-config";
/** Times are UTC. Each entry calls /api/cron/<jobs>. */
export const SCHEDULE: [name: string, cron: string, jobs: string][] = [
  ["gather-quotes", "*/15 6-21 * * 1-5", "quotes+alerts+emails"], ["gather-nse", "20 5,15,18 * * *", "nse+alerts+emails"], ["gather-history", "35 13,22 * * 1-5", "history+alerts+emails"],
  ["gather-news", "10 * * * *", "news+alerts+emails"], ["gather-daily", "20 5 * * *", "fx+dividends+macro"],
  ["gather-statements", "40 3 * * *", "fundamentals+maintenance"], ["gather-universe", "15 2 * * 0", "universe"],
];
/** Schedules the jobs inside the database with pg_cron and pg_net (both available on Supabase). The secret is kept in Supabase Vault. Safe to repeat. */
export async function schedule(log = console.log) {
  const base = appUrl(), secret = process.env.CRON_SECRET ?? "";
  if (!base.startsWith("https://")) throw new Error("Scheduling needs a public https address in APP_URL");
  if (secret.length < 24) throw new Error("CRON_SECRET must be at least 24 characters");
  const p = new Pool({ ...pgConfig(undefined, true), max: 1, connectionTimeoutMillis: 15000 }), c = await p.connect();
  try {
    const have = (await c.query("select name from pg_available_extensions where name in ('pg_cron','pg_net','supabase_vault')")).rows.length;
    if (have < 3) { log("pg_cron, pg_net or Vault is not available here: run `npm run worker` or another scheduler instead"); return false; }
    // With a restricted database login, the project owner sets the schedule up once instead (docs/DEPLOYMENT.md).
    const ok = (await c.query("select bool_and(has_schema_privilege(oid, 'usage')) ok from pg_namespace where nspname in ('cron','vault')")).rows[0].ok;
    if (!ok) { log("this database login may not change the schedule: left as it is"); return false; }
    await c.query("begin");
    await c.query("create extension if not exists pg_cron"); await c.query("create extension if not exists pg_net with schema extensions");
    const id = (await c.query("select id from vault.secrets where name='gather_cron_secret'")).rows[0]?.id;
    if (id) await c.query("select vault.update_secret($1::uuid, $2)", [id, secret]); else await c.query("select vault.create_secret($1, 'gather_cron_secret')", [secret]);
    await c.query("select cron.unschedule(jobid) from cron.job where jobname like 'gather-%' and not (jobname = any($1))", [SCHEDULE.map((s) => s[0])]);
    for (const [name, cron, jobs] of SCHEDULE) await c.query("select cron.schedule($1, $2, $3)", [name, cron, command(base, jobs)]);
    await c.query("commit"); log(`scheduled ${SCHEDULE.length} jobs for ${base}`); return true;
  } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); await p.end(); }
}
// The call returns after 10 seconds; the job carries on, and its result is recorded in the app's own job log.
export const command = (base: string, jobs: string) => `select net.http_get(url := '${`${base}/api/cron/${jobs}`.replaceAll("'", "''")}', headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'gather_cron_secret')), timeout_milliseconds := 10000)`;
