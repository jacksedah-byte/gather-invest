/** Background jobs. Runs with system rights; writes shared market tables and per-user alerts. */
import { GLOBAL_WATCH } from "@/lib/finance/planner";
import { appUrl } from "../app-url";
import { XMLParser } from "fast-xml-parser";
import { asSystem, DEMO, type Db } from "../db";
import { shiftDate } from "../finance/returns";
import { evaluateAlert, type AlertState, type AlertType } from "./alerts";
import { localParts, CALENDARS, type Holiday } from "./calendar";
import { closeInstant } from "./close";
import { getJson, getText, pos, redact } from "./http";
import { configured, PROVIDERS } from "./providers";
import { secHeaders } from "./providers/edgar";
import { MANSA_SOURCE, nseIndices, nseStocks, type NseItem } from "./providers/mansa";
import { freshness } from "./freshness";
import { sentiment } from "./sentiment";
import { ProviderError, type Bar, type MarketDataProvider, type Quote, type SecurityRef } from "./types";

export type JobName = "quotes" | "nse" | "history" | "fx" | "fundamentals" | "dividends" | "news" | "macro" | "universe" | "alerts" | "emails" | "maintenance";
interface Result { records: number; failures: number; message?: string; provider?: string }
const today = () => new Date().toISOString().slice(0, 10);
const LIMIT = () => Number(process.env.INGEST_BATCH ?? 40);
const toRef = (r: Record<string, never>): SecurityRef => ({ id: r.id, ticker: r.ticker, exchange: r.exchange_code, currency: r.currency, assetClass: r.asset_class, cik: r.cik, symbols: r.provider_symbols ?? {} });
/** Securities someone holds, watches or has an alert on, plus indices and the planner's global list. Stalest first so limits rotate fairly. */
const TRACKED = `with t as (select security_id from portfolio_positions where quantity > 0 union select security_id from watchlist_items union select security_id from alerts where active union select id from securities where asset_class='INDEX' or (ticker in (${GLOBAL_WATCH.map((t) => `'${t}'`).join(",")}) and exchange_code in ('ARCA','NASDAQ','NYSE')))`;

export async function providerChain(db: Db): Promise<{ p: MarketDataProvider; rt: boolean }[]> {
  const rows = await db.q("select id, realtime_entitled from data_providers where enabled and (consecutive_failures < 10 or last_error_at < now() - interval '1 hour') order by priority");
  return rows.flatMap((r) => { const p = PROVIDERS.find((x) => x.id === r.id); return p && configured(p) ? [{ p, rt: r.realtime_entitled }] : []; });
}
async function health(id: string, err?: Error) {
  await asSystem((db) => err
    ? db.q("update data_providers set last_error_at=now(), last_error=$2, consecutive_failures=consecutive_failures+1 where id=$1", [id, redact(err.message)])
    : db.q("update data_providers set last_success_at=now(), consecutive_failures=0 where id=$1", [id]));
}
const outages = new WeakMap<object, number>();
/** Tries providers in priority order. "Not found" is not a provider fault. A provider that hits its limit, or fails three times in a row, is dropped for the run. */
async function firstOk<T>(chain: { p: MarketDataProvider; rt: boolean }[], s: SecurityRef, cap: "quote" | "history" | "fundamentals" | "dividends" | "news", call: (p: MarketDataProvider, rt: boolean) => Promise<T>): Promise<{ v: T; p: string } | { err: string }> {
  let err = "No configured provider covers this security";
  for (const x of [...chain]) {
    if (!x.p.supports(s, cap)) continue;
    try { const v = await call(x.p, x.rt); outages.delete(x); await health(x.p.id); return { v, p: x.p.id }; }
    catch (e) {
      err = `${x.p.id}: ${redact((e as Error).message)}`; const kind = e instanceof ProviderError ? e.kind : "invalid";
      if (kind !== "not_found") await health(x.p.id, e as Error);
      const down = kind === "network" ? (outages.get(x) ?? 0) + 1 : 0; outages.set(x, down);
      if (kind === "rate_limit" || kind === "auth" || down >= 3) chain.splice(chain.indexOf(x), 1);
    }
  }
  return { err };
}
/** Saves an observation unless a newer one is already stored. A failed fetch therefore never erases the last verified price. */
export const saveQuote = (db: Db, id: string, q: Quote, source: string) => db.q(`insert into market_data (security_id,price,previous_close,open,high,low,volume,currency,data_ts,source,data_type) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
  on conflict (security_id) do update set price=excluded.price, previous_close=coalesce(excluded.previous_close, case when market_data.data_ts::date < excluded.data_ts::date then market_data.price else market_data.previous_close end), open=excluded.open, high=excluded.high, low=excluded.low,
  volume=coalesce(excluded.volume, case when market_data.data_ts = excluded.data_ts then market_data.volume end), currency=excluded.currency, data_ts=excluded.data_ts, retrieved_at=now(), source=excluded.source, data_type=excluded.data_type where excluded.data_ts >= market_data.data_ts`,
  [id, q.price, q.previousClose ?? null, q.open ?? null, q.high ?? null, q.low ?? null, q.volume ?? null, q.currency, q.dataTs, source, q.dataType]);
export async function saveBars(db: Db, s: { id: string; exchange: string; currency: string }, bars: Bar[], source: string, type: "EOD" | "MANUAL" | "DEMO" = "EOD") {
  if (!bars.length) return;
  await db.q(`insert into historical_prices (security_id,date,open,high,low,close,volume,split_adjusted,source) select $1::uuid,* from unnest($2::date[],$3::numeric[],$4::numeric[],$5::numeric[],$6::numeric[],$7::numeric[],$8::boolean[]) as t(a,b,c,d,e,f,g), (select $9::text) x
    on conflict (security_id,date) do update set open=excluded.open,high=excluded.high,low=excluded.low,close=excluded.close,volume=excluded.volume,split_adjusted=excluded.split_adjusted,source=excluded.source,retrieved_at=now()`,
    [s.id, bars.map((b) => b.date), bars.map((b) => b.open ?? null), bars.map((b) => b.high ?? null), bars.map((b) => b.low ?? null), bars.map((b) => b.close), bars.map((b) => b.volume ?? null), bars.map((b) => b.splitAdjusted), source]);
  const sorted = [...bars].sort((a, b) => a.date.localeCompare(b.date)), l = sorted.at(-1)!;
  const before = sorted.at(-2)?.close ?? Number((await db.one("select close from historical_prices where security_id=$1 and date<$2 order by date desc limit 1", [s.id, l.date]))?.close ?? 0);
  await saveQuote(db, s.id, { price: l.close, previousClose: before || undefined, open: l.open, high: l.high, low: l.low, volume: l.volume, currency: s.currency, dataTs: closeInstant(s.exchange, l.date), dataType: type }, source);
}
async function quotes(): Promise<Result> {
  const { list, chain } = await asSystem(async (db) => ({ chain: await providerChain(db), list: await db.q(`${TRACKED} select s.* from securities s join t on t.security_id=s.id left join market_data m on m.security_id=s.id order by m.retrieved_at nulls first limit $1`, [LIMIT()]) }));
  let records = 0, failures = 0, last = "";
  for (const s of list.map((r) => toRef(r as never))) {
    if (!chain.some((x) => x.p.supports(s, "quote"))) continue; // served by the end-of-day history job
    const r = await firstOk(chain, s, "quote", (p, rt) => p.quote!(s, rt));
    if ("err" in r) { failures++; last = `${s.ticker}: ${r.err}`; continue; }
    if (r.v.currency !== s.currency && !(s.exchange === "LSE")) { failures++; last = `${s.ticker}: currency mismatch ${r.v.currency}`; continue; }
    await asSystem((db) => saveQuote(db, s.id, r.v, r.p)); records++;
  }
  return { records, failures, message: last || (chain.length ? undefined : "No market data provider is configured") };
}
/** Nairobi closing prices for the whole exchange. The provider publishes once a day after the close. */
async function nse(): Promise<Result> {
  const { on, hol, ids } = await asSystem(async (db) => ({ on: (await providerChain(db)).some((x) => x.p.id === "mansa"), hol: await loadHolidays(db, "NSE"), ids: new Map((await db.q("select s.id, s.ticker, s.currency, m.price::float8 price, m.volume::float8 volume, m.data_ts, m.source from securities s left join market_data m on m.security_id=s.id where s.exchange_code='NSE'")).map((r) => [r.ticker as string, r])) }));
  if (!on) return { records: 0, failures: 0, message: "Mansa Markets is not configured or is switched off" };
  let records = 0, failures = 0; const notes: string[] = [];
  for (const load of [nseStocks, nseIndices]) try {
    const items = await load(hol), known = items.filter((i) => ids.has(i.ticker)), missing = items.filter((i) => !ids.has(i.ticker)).map((i) => i.ticker);
    const wrong = known.filter((i) => i.quote.currency !== ids.get(i.ticker)!.currency); if (wrong.length) { failures++; notes.push(`currency mismatch: ${wrong.map((i) => i.ticker).join(", ")}`); }
    await asSystem(async (db) => { for (const i of unchanged(known, ids)) if (!wrong.some((w) => w.ticker === i.ticker)) {
      // This job may correct a date it set itself; prices from other sources are only ever replaced by newer ones.
      await db.q("delete from market_data where security_id=$1 and source=$2 and data_ts>$3", [ids.get(i.ticker)!.id, MANSA_SOURCE, i.quote.dataTs]);
      await saveQuote(db, ids.get(i.ticker)!.id, i.quote, MANSA_SOURCE); records++;
    } });
    if (missing.length) notes.push(`not in the directory: ${missing.join(", ")}`);
    if (known[0]) notes.push(`${known[0].index ? "indices" : "shares"} for ${known[0].session}`);
    await health("mansa");
  } catch (e) { failures++; notes.push(redact((e as Error).message)); await health("mansa", e as Error); }
  return { records, failures, message: notes.join("; ").slice(0, 1000) || undefined, provider: "mansa" };
}
/** A feed that repeats the previous session under a new time must not be dated as a new session, so identical prices and volumes keep their stored date. */
export function unchanged(items: NseItem[], stored: Map<string, Record<string, unknown>>): NseItem[] {
  const traded = items.filter((i) => i.quote.volume != null && stored.get(i.ticker)?.source === MANSA_SOURCE), old = traded.filter((i) => +(stored.get(i.ticker)!.data_ts as Date) < +i.quote.dataTs);
  if (old.length < 10 || old.filter((i) => { const s = stored.get(i.ticker)!; return s.price === i.quote.price && s.volume === i.quote.volume; }).length < old.length * 0.9) return items;
  return items.map((i) => { const s = stored.get(i.ticker); return s?.source === MANSA_SOURCE ? { ...i, quote: { ...i.quote, dataTs: s.data_ts as Date } } : i; });
}
/** The free plan allows prices to be kept for 24 hours. Expired ones give way to the latest stored close, if there is one. */
export async function expireNse(db: Db) {
  for (const r of await db.q("delete from market_data m using securities s where s.id=m.security_id and m.source=$1 and m.retrieved_at < now()-interval '24 hours' returning s.id, s.exchange_code, s.currency", [MANSA_SOURCE])) {
    const [h, p] = await db.q("select date, open::float8, high::float8, low::float8, close::float8, volume::float8, source from historical_prices where security_id=$1 order by date desc limit 2", [r.id]);
    if (h) await saveQuote(db, r.id, { price: h.close, previousClose: p?.close, open: h.open ?? undefined, high: h.high ?? undefined, low: h.low ?? undefined, volume: h.volume ?? undefined, currency: r.currency, dataTs: closeInstant(r.exchange_code, h.date), dataType: "EOD" }, h.source);
  }
}
async function history(): Promise<Result> {
  const { list, chain } = await asSystem(async (db) => ({ chain: await providerChain(db), list: await db.q(`${TRACKED} select s.*, h.last from securities s join t on t.security_id=s.id left join lateral (select max(date) as last, max(retrieved_at) r from historical_prices where security_id=s.id) h on true where h.last is null or h.last < current_date order by h.r nulls first limit $1`, [LIMIT()]) }));
  let records = 0, failures = 0; const notes: string[] = [];
  for (const r0 of list) {
    const s = toRef(r0 as never), from = r0.last ? shiftDate(r0.last, { days: -5 }) : shiftDate(today(), { years: -5 });
    const r = await firstOk(chain, s, "history", (p) => p.history!(s, from, today()));
    if ("err" in r) { failures++; notes.push(`${s.ticker}: ${r.err}`); continue; }
    // Today's bar is dropped until the session has closed, so an intraday value is never stored as a close.
    const now = new Date(), bars = r.v.filter((b) => closeInstant(s.exchange, b.date) <= now);
    if (bars.length) { await asSystem((db) => saveBars(db, s, bars, r.p)); records += bars.length; }
    else if (!r0.last) { failures++; notes.push(`${s.ticker}: ${r.p} returned no prices`); }
  }
  return { records, failures, message: notes.join("; ").slice(0, 1000) || undefined };
}
async function fx(): Promise<Result> {
  const r = await getJson<{ result: string; time_last_update_unix: number; rates: Record<string, number> }>("fx", "https://open.er-api.com/v6/latest/USD").catch(async (e) => { await health("fx", e); throw e; });
  const kes = pos(r.rates?.KES); if (r.result !== "success" || !kes) throw new ProviderError("fx", "No KES rate returned");
  const date = new Date(r.time_last_update_unix * 1000).toISOString().slice(0, 10); let n = 0;
  await asSystem(async (db) => { for (const c of ["USD", "GBP", "EUR", "JPY", "HKD", "UGX", "TZS", "ZAR"]) { const x = c === "USD" ? 1 : pos(r.rates[c]); if (!x) continue; await db.q("insert into currency_rates (base,quote,date,rate,source) values ($1,'KES',$2,$3,'ExchangeRate-API') on conflict (base,quote,date) do update set rate=excluded.rate, source=excluded.source, retrieved_at=now()", [c, date, kes / x]); n++; } });
  await health("fx"); return { records: n, failures: 0, provider: "fx" };
}
async function fundamentals(): Promise<Result> {
  const { list, chain } = await asSystem(async (db) => ({ chain: await providerChain(db), list: await db.q(`${TRACKED} select s.* from securities s left join t on t.security_id=s.id left join lateral (select max(retrieved_at) r from financial_statements where security_id=s.id) f on true where s.cik is not null and s.asset_class='EQUITY' and (f.r is null or f.r < now() - interval '7 days') order by (t.security_id is null), f.r nulls first limit $1`, [LIMIT()]) }));
  let records = 0, failures = 0, last = "";
  for (const s of list.map((r) => toRef(r as never))) {
    const r = await firstOk(chain, s, "fundamentals", (p) => p.fundamentals!(s)); await new Promise((x) => setTimeout(x, 150));
    if ("err" in r) { failures++; last = `${s.ticker}: ${r.err}`; continue; }
    await asSystem(async (db) => {
      for (const st of r.v.statements) await saveStatement(db, s.id, st);
      if (r.v.shares) await db.q("update securities set shares_outstanding=$2, shares_as_of=$3, updated_at=now() where id=$1", [s.id, r.v.shares.value, r.v.shares.asOf]);
    }); records += r.v.statements.length;
  }
  return { records, failures, message: last || undefined, provider: "edgar" };
}
export const saveStatement = (db: Db, id: string, { periodEnd, periodType, currency, source, sourceUrl, filedAt, ...data }: import("../finance/fundamentals").Statement) =>
  db.q(`insert into financial_statements (security_id,period_end,period_type,currency,data,source,source_url,filed_at) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (security_id,period_end,period_type) do update set currency=excluded.currency,data=excluded.data,source=excluded.source,source_url=excluded.source_url,filed_at=excluded.filed_at,retrieved_at=now()`, [id, periodEnd, periodType, currency, data, source, sourceUrl ?? null, filedAt ?? null]);
async function dividends(): Promise<Result> {
  const { list, chain } = await asSystem(async (db) => ({ chain: await providerChain(db), list: await db.q(`${TRACKED} select s.* from securities s join t on t.security_id=s.id where s.asset_class<>'INDEX' order by md5(s.id::text || current_date::text) limit $1`, [LIMIT()]) }));
  let records = 0, failures = 0, last = "";
  for (const s of list.map((r) => toRef(r as never))) {
    if (!chain.some((x) => x.p.supports(s, "dividends"))) continue;
    const r = await firstOk(chain, s, "dividends", (p) => p.dividends!(s)); if ("err" in r) { failures++; last = `${s.ticker}: ${r.err}`; continue; }
    await asSystem(async (db) => { for (const d of r.v) if (d.exDate || d.recordDate || d.paymentDate) await db.q("insert into dividends (security_id,amount,currency,announced_on,ex_date,record_date,payment_date,source) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (security_id, amount, coalesce(ex_date, record_date, payment_date)) do update set record_date=coalesce(excluded.record_date,dividends.record_date), payment_date=coalesce(excluded.payment_date,dividends.payment_date), announced_on=coalesce(excluded.announced_on,dividends.announced_on)", [s.id, d.amount, d.currency, d.announcedOn ?? null, d.exDate ?? null, d.recordDate ?? null, d.paymentDate ?? null, r.p]); }); records += r.v.length;
  }
  return { records, failures, message: last || undefined };
}
const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", processEntities: true });
const strip = (s: unknown) => String(typeof s === "object" && s ? (s as Record<string, unknown>)["#text"] ?? "" : s ?? "").replace(/<[^>]*>/g, " ").replace(/&(nbsp|#160);/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
export function parseFeed(text: string): { title: string; url: string; summary: string; publishedAt: Date }[] {
  const d = xml.parse(text), items = d?.rss?.channel?.item ?? d?.["rdf:RDF"]?.item ?? d?.feed?.entry ?? [];
  return (Array.isArray(items) ? items : [items]).flatMap((i) => {
    const link = typeof i.link === "string" ? i.link : Array.isArray(i.link) ? i.link.find((l: Record<string, string>) => l["@rel"] !== "self")?.["@href"] : i.link?.["@href"];
    const publishedAt = new Date(strip(i.pubDate ?? i.published ?? i.updated ?? i["dc:date"])), title = strip(i.title);
    return title && /^https?:\/\//.test(link ?? "") && !isNaN(+publishedAt) ? [{ title, url: String(link).trim(), summary: strip(i.description ?? i.summary).slice(0, 600), publishedAt }] : [];
  });
}
export const saveNews = (db: Db, n: { title: string; url: string; summary?: string; source: string; publishedAt: Date }, category: string, country: string | null, ids: string[]) => { const s = sentiment(`${n.title} ${n.summary ?? ""}`); return db.q("insert into news_articles (title,url,summary,source,category,country,published_at,security_ids,sentiment,sentiment_score) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict (url) do update set security_ids=array(select distinct x from unnest(news_articles.security_ids||excluded.security_ids) x)", [n.title.slice(0, 400), n.url, n.summary?.slice(0, 600) ?? null, n.source, category, country, n.publishedAt, ids, s.label, s.score]); };
async function news(): Promise<Result> {
  const { feeds, list, chain, names } = await asSystem(async (db) => ({ chain: await providerChain(db), feeds: await db.q("select * from news_sources where enabled"), names: await db.q("select id, name from securities where exchange_code='NSE' and asset_class='EQUITY'"), list: await db.q(`${TRACKED} select s.* from securities s join t on t.security_id=s.id where s.asset_class='EQUITY' limit $1`, [LIMIT()]) }));
  let records = 0, failures = 0, last = "";
  const short = names.map((n) => ({ id: n.id, k: String(n.name).replace(/\s*\(.*?\)|\b(Plc|Ltd|Limited|Group|Holdings|Kenya|Company|Corporation)\b/gi, "").trim() })).filter((x) => x.k.length > 4);
  for (const f of feeds) try {
    const items = parseFeed(await getText("rss", f.url, /sec\.gov/.test(f.url) ? secHeaders() : {}));
    await asSystem(async (db) => { for (const n of items.slice(0, 50)) await saveNews(db, { ...n, source: f.name }, f.category, f.country, short.filter((x) => n.title.includes(x.k)).map((x) => x.id)); }); records += items.length; await health("rss");
  } catch (e) { failures++; last = `${f.name}: ${redact((e as Error).message)}`; await health("rss", e as Error); }
  for (const s of list.map((r) => toRef(r as never))) {
    if (!chain.some((x) => x.p.supports(s, "news"))) continue;
    const r = await firstOk(chain, s, "news", (p) => p.news!(s, shiftDate(today(), { days: -7 }), today())); if ("err" in r) { failures++; last = r.err; continue; }
    await asSystem(async (db) => { for (const n of r.v.slice(0, 15)) if (/^https?:\/\//.test(n.url)) await saveNews(db, n, "Company", null, [s.id]); }); records += r.v.length;
  }
  return { records, failures, message: last || undefined };
}
async function macro(): Promise<Result> {
  let records = 0, failures = 0, last = "";
  const save = (db: Db, code: string, country: string, name: string, date: string, v: number, unit: string, src: string, url: string) => db.q("insert into macro_indicators (code,country,name,date,value,unit,source,source_url) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (code,country,date) do update set value=excluded.value, retrieved_at=now()", [code, country, name, date, v, unit, src, url]);
  for (const [id, name] of [["FP.CPI.TOTL.ZG", "Inflation, annual average"], ["NY.GDP.MKTP.KD.ZG", "GDP growth"], ["GC.DOD.TOTL.GD.ZS", "Central government debt (share of GDP)"]]) try {
    const [, rows] = await getJson<[unknown, { date: string; value: number | null }[]]>("worldbank", `https://api.worldbank.org/v2/country/KEN/indicator/${id}?format=json&per_page=15`);
    await asSystem(async (db) => { for (const r of rows ?? []) if (r.value != null) { await save(db, id, "Kenya", name, `${r.date}-12-31`, r.value, "%", "World Bank", `https://data.worldbank.org/indicator/${id}?locations=KE`); records++; } }); await health("worldbank");
  } catch (e) { failures++; last = redact((e as Error).message); await health("worldbank", e as Error); }
  if (process.env.FRED_API_KEY) for (const [id, name] of [["FEDFUNDS", "Federal funds rate"], ["UNRATE", "Unemployment rate"], ["DGS10", "10-year Treasury yield"]]) try {
    const r = await getJson<{ observations: { date: string; value: string }[] }>("fred", `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&sort_order=desc&limit=24&file_type=json&api_key=${process.env.FRED_API_KEY}`);
    await asSystem(async (db) => { for (const o of r.observations) if (o.value !== ".") { await save(db, id, "United States", name, o.date, Number(o.value), "%", "FRED", `https://fred.stlouisfed.org/series/${id}`); records++; } });
  } catch (e) { failures++; last = redact((e as Error).message); }
  return { records, failures, message: last || undefined };
}
/** Imports every US-listed company from the SEC directory (ticker, name, exchange, CIK). */
async function universe(): Promise<Result> {
  if (!process.env.SEC_USER_AGENT) return { records: 0, failures: 0, message: "Set SEC_USER_AGENT to import the US directory" };
  const r = await getJson<{ fields: string[]; data: (string | number)[][] }>("edgar", "https://www.sec.gov/files/company_tickers_exchange.json", secHeaders());
  const ix = (k: string) => r.fields.indexOf(k), map: Record<string, string> = { Nasdaq: "NASDAQ", NYSE: "NYSE", CBOE: "BATS" };
  const rows = r.data.flatMap((d) => { const x = map[String(d[ix("exchange")])]; return x ? [{ t: String(d[ix("ticker")]), n: String(d[ix("name")]), c: String(d[ix("cik")]), x }] : []; });
  await asSystem((db) => db.q(`insert into securities (ticker,exchange_code,name,asset_class,country,currency,cik,source,source_url) select t,x,n,'EQUITY','United States','USD',c,'SEC company directory','https://www.sec.gov/edgar/browse/?CIK='||c from unnest($1::text[],$2::text[],$3::text[],$4::text[]) u(t,x,n,c)
    where not exists (select 1 from securities s where s.ticker=u.t and s.exchange_code in ('ARCA','NYSE','NASDAQ','BATS') and s.exchange_code<>u.x) on conflict (exchange_code,ticker) do update set cik=excluded.cik where securities.asset_class='EQUITY'`, [rows.map((r) => r.t), rows.map((r) => r.x), rows.map((r) => r.n), rows.map((r) => r.c)]));
  return { records: rows.length, failures: 0, provider: "edgar" };
}
export async function loadHolidays(db: Db, ex?: string): Promise<Holiday[]> { return (await db.q("select date, name, close_time from market_holidays where $1::text is null or exchange_code=$1", [ex ?? null])).map((h) => ({ date: h.date, name: h.name, closeTime: h.close_time })); }
async function alerts(): Promise<Result> {
  let fired = 0;
  await asSystem(async (db) => {
    await expireNse(db);
    const list = await db.q("select a.*, s.ticker, s.exchange_code, s.currency, p.email_notifications from alerts a join securities s on s.id=a.security_id join profiles p on p.user_id=a.user_id join users u on u.id=a.user_id where a.active and u.status='active'");
    const states = new Map<string, { st: AlertState; source?: string; ts?: Date }>();
    for (const a of list) {
      if (!states.has(a.security_id)) {
        const m = await db.one("select * from market_data where security_id=$1", [a.security_id]), day = m && CALENDARS[a.exchange_code] ? localParts(CALENDARS[a.exchange_code].tz, m.data_ts).date : m?.data_ts.toISOString().slice(0, 10);
        // Extremes and average volume exclude the observation's own day.
        const h = await db.one("select max(coalesce(high,close)) filter (where date>=$2::date-365) hi, min(coalesce(low,close)) filter (where date>=$2::date-365) lo, count(*) filter (where date>=$2::date-365) n, (select avg(volume) from (select volume from historical_prices where security_id=$1 and date<$2 and volume is not null order by date desc limit 30) v) av from historical_prices where security_id=$1 and date<$2", [a.security_id, day ?? today()]);
        const ev = await db.q(`select 'DIVIDEND' kind, id::text, 'Dividend of '||currency||' '||trim_scale(amount)||' per share'||coalesce(', ex-dividend '||ex_date,'') txt, retrieved_at at, source from dividends where security_id=$1 and retrieved_at>now()-interval '30 days' and coalesce(ex_date,record_date,payment_date)>current_date-30
          union all select case when type in ('results','annual_report') then 'EARNINGS' else 'CORPORATE' end, id::text, title, created_at, source from corporate_actions where security_id=$1 and created_at>now()-interval '30 days'
          union all select 'EARNINGS', id::text, title||' on '||event_date, now(), source from calendar_events where security_id=$1 and kind='earnings' and event_date between current_date and current_date+7
          union all select 'NEWS', id::text, title, retrieved_at, source from news_articles where $1=any(security_ids) and retrieved_at>now()-interval '7 days'`, [a.security_id]);
        // A price that is not from the latest session must not trigger price or volume alerts.
        const cur = m && freshness({ dataType: m.data_type, dataTs: m.data_ts, exchange: a.exchange_code }, new Date(), await loadHolidays(db, a.exchange_code)) !== "HISTORICAL" ? m : null;
        const num = (v: unknown) => (v == null ? undefined : Number(v)), enough = Number(h?.n ?? 0) >= 200;
        states.set(a.security_id, { source: m?.source, ts: m?.data_ts, st: { price: num(cur?.price), previousClose: num(cur?.previous_close), volume: num(cur?.volume), avgVolume30: num(h?.av), high52: enough ? num(h?.hi) : undefined, low52: enough ? num(h?.lo) : undefined, currency: a.currency, tradingDay: day, events: ev.map((e) => ({ kind: e.kind, id: e.id, text: e.txt, at: e.at })) } });
      }
      const s = states.get(a.security_id)!, hit = evaluateAlert({ type: a.type as AlertType, threshold: a.threshold == null ? null : Number(a.threshold), lastKey: a.last_key, createdAt: a.created_at }, s.st);
      if (!hit) continue;
      await db.q("insert into notifications (user_id,alert_id,security_id,title,body,source,data_ts,email_status) values ($1,$2,$3,$4,$5,$6,$7,$8)", [a.user_id, a.id, a.security_id, `${a.ticker} · ${a.exchange_code}`, hit.text, s.source ?? null, s.ts ?? null, a.email_notifications ? "pending" : "none"]);
      await db.q("update alerts set last_key=$2, last_triggered_at=now(), active=repeat where id=$1", [a.id, hit.key]); fired++;
    }
  });
  return { records: fired, failures: 0 };
}
async function emails(): Promise<Result> {
  const { RESEND_API_KEY: key, EMAIL_FROM: from } = process.env, APP_URL = appUrl(); if (!key || !from) return { records: 0, failures: 0, message: "Email is not configured (RESEND_API_KEY, EMAIL_FROM)" };
  const list = await asSystem((db) => db.q("select n.*, u.email from notifications n join users u on u.id=n.user_id where n.email_status='pending' and n.created_at > now()-interval '1 day' order by n.created_at limit 50")); let records = 0, failures = 0;
  for (const n of list) {
    const ok = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": n.id }, body: JSON.stringify({ from, to: n.email, subject: `${n.title}: alert`, text: `${n.title}\n${n.body}\n\nSource: ${n.source ?? "not stated"}\nData time: ${n.data_ts?.toISOString() ?? "not available"}\n\n${APP_URL ?? ""}/notifications\nMarket data may be delayed. This is not investment advice.` }), signal: AbortSignal.timeout(15000) }).then((r) => r.ok, () => false);
    await asSystem((db) => db.q("update notifications set email_status=$2 where id=$1", [n.id, ok ? "sent" : "failed"])); if (ok) records++; else failures++;
  }
  return { records, failures };
}
const maintenance = (): Promise<Result> => asSystem(async (db) => { const a = await db.q("delete from sessions where expires_at<now() returning 1"); await db.q("delete from rate_limits where window_start<now()-interval '1 day'"); await db.q("delete from data_ingestion_logs where started_at<now()-interval '60 days'"); await db.q("delete from news_articles where published_at<now()-interval '180 days'"); await db.q("delete from audit_logs where created_at<now()-interval '2 years'"); return { records: a.length, failures: 0 }; });

export const JOBS: Record<JobName, { run: () => Promise<Result>; about: string }> = {
  quotes: { run: quotes, about: "Latest prices for held, watched and alerted securities" }, nse: { run: nse, about: "Nairobi closing prices and indices, for every listed share" }, history: { run: history, about: "Daily closing prices (5-year backfill, then increments)" }, fx: { run: fx, about: "Daily KES exchange rates" },
  fundamentals: { run: fundamentals, about: "Annual statements from SEC filings" }, dividends: { run: dividends, about: "Dividend records" }, news: { run: news, about: "Official feeds and company news" }, macro: { run: macro, about: "Economic indicators" },
  universe: { run: universe, about: "US company directory from the SEC" }, alerts: { run: alerts, about: "Checks alerts and creates notifications" }, emails: { run: emails, about: "Sends queued alert emails" }, maintenance: { run: maintenance, about: "Removes expired sessions and old logs" },
};
const LOCAL: JobName[] = ["alerts", "emails", "maintenance"];
export async function runJob(name: JobName): Promise<Result & { status: string }> {
  if (DEMO && !LOCAL.includes(name)) return { status: "skipped", records: 0, failures: 0, message: "External data is switched off in demo mode" };
  // One run per job at a time; a run older than 20 minutes is treated as dead.
  const id = await asSystem(async (db) => { await db.q("select pg_advisory_xact_lock(hashtext($1))", ["job:" + name]); await db.q("update data_ingestion_logs set status='failed', finished_at=now(), message='Timed out' where job=$1 and status='running' and started_at<now()-interval '20 minutes'", [name]); if (await db.one("select 1 from data_ingestion_logs where job=$1 and status='running'", [name])) return null; return (await db.one("insert into data_ingestion_logs (job,status) values ($1,'running') returning id", [name]))!.id; });
  if (!id) return { status: "skipped", records: 0, failures: 0, message: "Already running" };
  let r: Result, status: string;
  try { r = await JOBS[name].run(); status = r.failures ? (r.records ? "partial" : "failed") : "success"; } catch (e) { r = { records: 0, failures: 1, message: redact((e as Error).message) }; status = "failed"; }
  await asSystem((db) => db.q("update data_ingestion_logs set status=$2, finished_at=now(), records=$3, failures=$4, message=$5, provider=$6 where id=$1", [id, status, r.records, r.failures, r.message ?? null, r.provider ?? null]));
  return { ...r, status };
}
