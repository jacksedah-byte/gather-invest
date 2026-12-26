import "./env";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Pool } from "pg";
import { pgConfig } from "../src/lib/pg-config";
export async function migrate(log = console.log) {
  const { SCHEMA, DEMO } = await import("../src/lib/db"); const S = await import("../db/reference/seed");
  const direct = new Pool({ ...pgConfig(undefined, true), max: 1, connectionTimeoutMillis: 15000 }), c = await direct.connect();
  try {
    await c.query("select pg_advisory_lock(727001)");
    await c.query(`create schema if not exists ${SCHEMA}`); await c.query(`set search_path to ${SCHEMA}`);
    await c.query("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
    const done = new Set((await c.query("select name from schema_migrations")).rows.map((r) => r.name)), dir = join(process.cwd(), "db/migrations");
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
      if (done.has(f)) continue;
      await c.query("begin");
      try { await c.query(readFileSync(join(dir, f), "utf8")); await c.query("insert into schema_migrations (name) values ($1)", [f]); await c.query("commit"); log(`applied ${f} to ${SCHEMA}`); } catch (e) { await c.query("rollback"); throw e; }
    }
    // Reference rows: insert only, so administrator edits are never overwritten.
    await c.query("begin");
    for (const r of S.EXCHANGES) await c.query("insert into exchanges values ($1,$2,$3,$4,$5) on conflict do nothing", r);
    for (const r of S.PROVIDER_ROWS) await c.query("insert into data_providers (id,name,priority) values ($1,$2,$3) on conflict do nothing", [...r]);
    if (!DEMO) {
      const sec = (t: string, x: string, n: string, a: string, s: string | null, ctry: string, cur: string, st: string, note: string | null, o: { cik?: string; sym?: object; fund?: object; src: string; url?: string }) =>
        c.query("insert into securities (ticker,exchange_code,name,asset_class,sector,country,currency,listing_status,status_note,cik,provider_symbols,fund,source,source_url) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) on conflict (exchange_code,ticker) do nothing", [t, x, n, a, s, ctry, cur, st, note, o.cik ?? null, o.sym ?? {}, o.fund ?? null, o.src, o.url ?? null]);
      const nseUrl = "https://www.nse.co.ke/listed-companies/";
      for (const [sector, list] of Object.entries(S.NSE_EQUITIES)) for (const e of list.split(";")) { const bad = e.startsWith("!"), [t, n] = e.replace("!", "").split("="); await sec(t, "NSE", n, "EQUITY", sector, "Kenya", "KES", "unverified", bad ? `Reported as suspended, delisted or inactive in recent years. ${S.NSE_NOTE}` : S.NSE_NOTE, { src: "Public listings", url: nseUrl }); }
      for (const [t, n, a, s] of S.NSE_OTHER) await sec(t, "NSE", n, a, s, "Kenya", "KES", "unverified", S.NSE_NOTE, { src: "Public listings", url: nseUrl });
      for (const [t, n, x, cur, sym] of S.INDICES) await sec(t, x, n, "INDEX", null, String(S.EXCHANGES.find((e) => e[0] === x)![2]), cur, "listed", null, { sym, src: "Index provider" });
      for (const [t, x, n, s, cik] of S.US_EQUITIES) await sec(t, x, n, "EQUITY", s, "United States", "USD", "listed", null, { cik, src: "SEC company directory", url: `https://www.sec.gov/edgar/browse/?CIK=${cik}` });
      for (const [t, x, n, cat, dom, dist, cur] of S.ETFS) await sec(t, x, n, "ETF", cat, dom, cur, "listed", null, { fund: { category: cat, domicile: dom, distribution: dist }, src: "Fund issuer name" });
      for (const r of S.NEWS_SOURCES) await c.query("insert into news_sources (id,name,url,country,category) values ($1,$2,$3,$4,$5) on conflict do nothing", r);
      if (!(await c.query("select 1 from fee_schedules limit 1")).rowCount) for (const [comp, rate, app, from, to, url, note] of S.FEES) await c.query("insert into fee_schedules (exchange_code,component,rate_pct,applies_to,effective_from,effective_to,source_url,note) values ('NSE',$1,$2,$3,$4,$5,$6,$7)", [comp, rate, app, from, to, url, note]);
      for (const [n, w, r, m, k, u, note] of S.BROKERS) await c.query("insert into brokers (name,website,regulator,markets,accepts_kenya,source_url,notes) values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing", [n, w, r, m, k, u, note]);
    }
    await c.query("commit"); log("reference data ready");
  } finally { await c.query("select pg_advisory_unlock(727001)").catch(() => {}); await c.query("reset search_path").catch(() => {}); c.release(); await direct.end(); }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) migrate().then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
