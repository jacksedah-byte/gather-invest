import { closeInstant } from "../close";
import { getJson, need, pos } from "../http";
import { ProviderError, US_EXCHANGES, type Bar, type MarketDataProvider, type SecurityRef } from "../types";
import { edgar } from "./edgar";
const env = (k: string) => process.env[k] ?? "", q = encodeURIComponent;
const us = (s: SecurityRef) => US_EXCHANGES.includes(s.exchange) && s.assetClass !== "INDEX";
const sym = (s: SecurityRef, p: string, fallback = s.ticker) => s.symbols[p] ?? fallback;
const mapped = (s: SecurityRef, p: string) => us(s) || !!s.symbols[p];

export const finnhub: MarketDataProvider = {
  id: "finnhub", name: "Finnhub", site: "https://finnhub.io", envKey: "FINNHUB_API_KEY",
  coverage: "US quotes and company news on the free tier. No NSE Kenya coverage documented.", limits: "Free tier is rate limited per minute; candles need a paid plan.", licence: "Free tier is for personal use; check terms before sharing data.",
  supports: (s, c) => (c === "quote" || c === "news") && us(s),
  async quote(s, rt) {
    const r = await getJson<{ c: number; pc: number; o: number; h: number; l: number; t: number }>("finnhub", `https://finnhub.io/api/v1/quote?symbol=${q(sym(s, "finnhub"))}&token=${env("FINNHUB_API_KEY")}`);
    if (!r.t) throw new ProviderError("finnhub", "Symbol not found", "not_found");
    return { price: need("finnhub", pos(r.c), "price"), previousClose: pos(r.pc), open: pos(r.o), high: pos(r.h), low: pos(r.l), currency: s.currency, dataTs: new Date(r.t * 1000), dataType: rt ? "REALTIME" : "DELAYED" };
  },
  async news(s, from, to) {
    const r = await getJson<{ headline: string; url: string; summary: string; source: string; datetime: number }[]>("finnhub", `https://finnhub.io/api/v1/company-news?symbol=${q(sym(s, "finnhub"))}&from=${from}&to=${to}&token=${env("FINNHUB_API_KEY")}`);
    return r.filter((n) => n.url && n.headline && n.datetime).map((n) => ({ title: n.headline, url: n.url, summary: n.summary, source: n.source, publishedAt: new Date(n.datetime * 1000) }));
  },
};
export const twelvedata: MarketDataProvider = {
  id: "twelvedata", name: "Twelve Data", site: "https://twelvedata.com", envKey: "TWELVEDATA_API_KEY",
  coverage: "US and many international exchanges. XNAI (Nairobi) appears in its reference data, but price coverage is unconfirmed: test before relying on it.", limits: "Free tier has per-minute and daily credit limits; many exchanges need a paid plan.", licence: "Display and redistribution depend on plan.",
  supports: (s, c) => (c === "quote" || c === "history") && mapped(s, "twelvedata"),
  async quote(s, rt) {
    const r = await getJson<Record<string, string> & { timestamp?: number; code?: number; message?: string }>("twelvedata", `https://api.twelvedata.com/quote?symbol=${q(sym(s, "twelvedata"))}&apikey=${env("TWELVEDATA_API_KEY")}`);
    tdErr(r);
    if (!r.timestamp) throw new ProviderError("twelvedata", "Quote has no timestamp");
    return { price: need("twelvedata", pos(r.close), "price"), previousClose: pos(r.previous_close), open: pos(r.open), high: pos(r.high), low: pos(r.low), volume: pos(r.volume), currency: r.currency || s.currency, dataTs: new Date(r.timestamp * 1000), dataType: rt ? "REALTIME" : "DELAYED" };
  },
  async history(s, from, to) {
    const r = await getJson<{ code?: number; message?: string; values?: Record<string, string>[] }>("twelvedata", `https://api.twelvedata.com/time_series?symbol=${q(sym(s, "twelvedata"))}&interval=1day&start_date=${from}&end_date=${to}&outputsize=5000&order=ASC&apikey=${env("TWELVEDATA_API_KEY")}`);
    tdErr(r);
    return bars((r.values ?? []).map((v) => ({ ...v, date: v.datetime })), true);
  },
};
function tdErr(r: { code?: number; message?: string }) { if (r.code && r.code >= 400) throw new ProviderError("twelvedata", r.message ?? "Request failed", r.code === 429 ? "rate_limit" : r.code === 401 ? "auth" : r.code === 404 ? "not_found" : "invalid"); }
const bars = (rows: Record<string, unknown>[], splitAdjusted: boolean): Bar[] => rows.flatMap((v) => { const close = pos(v.close), date = String(v.date ?? "").slice(0, 10); return close && /^\d{4}-\d\d-\d\d$/.test(date) ? [{ date, open: pos(v.open), high: pos(v.high), low: pos(v.low), close, volume: pos(v.volume), splitAdjusted }] : []; }).sort((a, b) => a.date.localeCompare(b.date));

export const fmp: MarketDataProvider = {
  id: "fmp", name: "Financial Modeling Prep", site: "https://site.financialmodelingprep.com", envKey: "FMP_API_KEY",
  coverage: "US equities, ETFs and major indices. No NSE Kenya coverage documented.", limits: "Free tier has a daily request cap and a restricted symbol list.", licence: "Displaying data to other users may need a commercial agreement.",
  supports: (s, c) => (c === "quote" || c === "history" || c === "dividends") && (mapped(s, "fmp")) && !(c === "dividends" && s.assetClass === "INDEX"),
  async quote(s, rt) {
    const [r] = await getJson<Record<string, number>[]>("fmp", `https://financialmodelingprep.com/stable/quote?symbol=${q(sym(s, "fmp"))}&apikey=${env("FMP_API_KEY")}`);
    if (!r?.timestamp) throw new ProviderError("fmp", "Symbol not found", "not_found");
    return { price: need("fmp", pos(r.price), "price"), previousClose: pos(r.previousClose), open: pos(r.open), high: pos(r.dayHigh), low: pos(r.dayLow), volume: pos(r.volume), currency: s.currency, dataTs: new Date(r.timestamp * 1000), dataType: rt ? "REALTIME" : "DELAYED" };
  },
  async history(s, from, to) { return bars(await getJson<Record<string, unknown>[]>("fmp", `https://financialmodelingprep.com/stable/historical-price-eod/full?symbol=${q(sym(s, "fmp"))}&from=${from}&to=${to}&apikey=${env("FMP_API_KEY")}`), true); },
  async dividends(s) {
    const r = await getJson<Record<string, string>[]>("fmp", `https://financialmodelingprep.com/stable/dividends?symbol=${q(sym(s, "fmp"))}&apikey=${env("FMP_API_KEY")}`);
    return r.flatMap((x) => { const amount = pos(x.dividend); return amount ? [{ amount, currency: s.currency, exDate: x.date || undefined, recordDate: x.recordDate || undefined, paymentDate: x.paymentDate || undefined, announcedOn: x.declarationDate || undefined }] : []; });
  },
};
export const alphavantage: MarketDataProvider = {
  id: "alphavantage", name: "Alpha Vantage", site: "https://www.alphavantage.co", envKey: "ALPHAVANTAGE_API_KEY",
  coverage: "US and some international equities. No NSE Kenya coverage documented.", limits: "Very low free daily request limit; best as a fallback.", licence: "Personal use on the free tier.",
  supports: (s, c) => (c === "quote" || c === "history" || c === "dividends") && us(s),
  async quote(s) {
    const r = await av<{ "Global Quote"?: Record<string, string> }>(`function=GLOBAL_QUOTE&symbol=${q(sym(s, "alphavantage"))}`), g = r["Global Quote"] ?? {};
    const day = g["07. latest trading day"]; if (!day) throw new ProviderError("alphavantage", "Symbol not found", "not_found");
    return { price: need("alphavantage", pos(g["05. price"]), "price"), previousClose: pos(g["08. previous close"]), open: pos(g["02. open"]), high: pos(g["03. high"]), low: pos(g["04. low"]), volume: pos(g["06. volume"]), currency: s.currency, dataTs: closeInstant(s.exchange, day), dataType: "EOD" };
  },
  async history(s, from, to) {
    const r = await av<{ "Time Series (Daily)"?: Record<string, Record<string, string>> }>(`function=TIME_SERIES_DAILY&symbol=${q(sym(s, "alphavantage"))}&outputsize=compact`);
    return bars(Object.entries(r["Time Series (Daily)"] ?? {}).map(([date, v]) => ({ date, open: v["1. open"], high: v["2. high"], low: v["3. low"], close: v["4. close"], volume: v["5. volume"] })), false).filter((b) => b.date >= from && b.date <= to);
  },
  async dividends(s) {
    const r = await av<{ data?: Record<string, string>[] }>(`function=DIVIDENDS&symbol=${q(sym(s, "alphavantage"))}`), dt = (v?: string) => (v && /^\d{4}-/.test(v) ? v : undefined);
    return (r.data ?? []).flatMap((x) => { const amount = pos(x.amount); return amount ? [{ amount, currency: s.currency, exDate: dt(x.ex_dividend_date), announcedOn: dt(x.declaration_date), recordDate: dt(x.record_date), paymentDate: dt(x.payment_date) }] : []; });
  },
};
async function av<T>(qs: string): Promise<T> {
  const r = await getJson<T & { Note?: string; Information?: string; "Error Message"?: string }>("alphavantage", `https://www.alphavantage.co/query?${qs}&apikey=${env("ALPHAVANTAGE_API_KEY")}`);
  if (r.Note || r.Information) throw new ProviderError("alphavantage", "Request limit reached or plan does not include this endpoint", "rate_limit");
  if (r["Error Message"]) throw new ProviderError("alphavantage", "Symbol or request rejected", "not_found");
  return r;
}
export const eodhd: MarketDataProvider = {
  id: "eodhd", name: "EODHD", site: "https://eodhd.com", envKey: "EODHD_API_KEY",
  coverage: "End-of-day data for many exchanges, including Nairobi under the XNAI suffix. Completeness of the Nairobi list must be confirmed on your plan.", limits: "Paid plan needed for most exchanges.", licence: "Redistribution needs a commercial licence; NSE market data policies also apply.",
  supports: (s, c) => (c === "history" || (c === "dividends" && s.assetClass !== "INDEX")) && (us(s) || s.exchange === "LSE" || s.exchange === "XETRA" || (s.exchange === "NSE" && s.assetClass !== "INDEX") || !!s.symbols.eodhd),
  async history(s, from, to) { return bars(await getJson<Record<string, unknown>[]>("eodhd", `https://eodhd.com/api/eod/${q(eodSym(s))}?from=${from}&to=${to}&fmt=json&api_token=${env("EODHD_API_KEY")}`), false); },
  async dividends(s) {
    const r = await getJson<Record<string, string>[]>("eodhd", `https://eodhd.com/api/div/${q(eodSym(s))}?from=2015-01-01&fmt=json&api_token=${env("EODHD_API_KEY")}`);
    return r.flatMap((x) => { const amount = pos(x.unadjustedValue) ?? pos(x.value); return amount ? [{ amount, currency: x.currency || s.currency, exDate: x.date, announcedOn: x.declarationDate || undefined, recordDate: x.recordDate || undefined, paymentDate: x.paymentDate || undefined }] : []; });
  },
};
const eodSym = (s: SecurityRef) => sym(s, "eodhd", `${s.ticker}.${s.exchange === "NSE" ? "XNAI" : s.exchange === "LSE" ? "LSE" : s.exchange === "XETRA" ? "XETRA" : "US"}`);

/** Federal Reserve Bank of St. Louis: daily index closes, published after the session. */
export const fred: MarketDataProvider = {
  id: "fred", name: "FRED (St. Louis Fed)", site: "https://fred.stlouisfed.org/docs/api/fred/", envKey: "FRED_API_KEY",
  coverage: "Daily closes for S&P 500, NASDAQ Composite and Dow Jones, plus US economic series.", limits: "Free key.", licence: "Index series are copyrighted by their owners; personal use.",
  supports: (s, c) => c === "history" && !!s.symbols.fred,
  async history(s, from, to) {
    const r = await getJson<{ observations?: { date: string; value: string }[] }>("fred", `https://api.stlouisfed.org/fred/series/observations?series_id=${q(s.symbols.fred)}&observation_start=${from}&observation_end=${to}&file_type=json&api_key=${env("FRED_API_KEY")}`);
    return bars((r.observations ?? []).map((o) => ({ date: o.date, close: o.value })), true);
  },
};
export const PROVIDERS: MarketDataProvider[] = [finnhub, twelvedata, fmp, eodhd, alphavantage, fred, edgar];
export const configured = (p: MarketDataProvider) => (p.envKey ? !!process.env[p.envKey] : p.id === "edgar" ? !!process.env.SEC_USER_AGENT : true);
