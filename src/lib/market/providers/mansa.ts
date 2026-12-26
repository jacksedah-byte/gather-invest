import { closeInstant } from "../close";
import { lastCompletedSession, type Holiday } from "../calendar";
import { getJson, pos } from "../http";
import { ProviderError, type MarketDataProvider, type Quote } from "../types";
/** Stored beside every figure. The free plan requires this credit wherever the data appears. */
export const MANSA_SOURCE = "MansaAPI (mansaapi.com)";
/** Mansa's Nairobi pages state that NSE prices are published once daily after the close, so they are never labelled delayed or live. */
export const mansa: MarketDataProvider = {
  id: "mansa", name: "Mansa Markets", site: "https://mansaapi.com", envKey: "MANSA_API_KEY",
  coverage: "Nairobi closing prices and the NASI index, once a day after the close. Many smaller shares arrive one trading day late and are dated so. History needs a paid plan.", limits: "Free plan: 100 requests a day and 1,500 a month. One request returns the whole exchange.", licence: "Free plan: credit MansaAPI wherever the data appears and keep it for up to 24 hours. Financial data products need a licence.",
  supports: () => false, // served by the "nse" job, which reads the whole exchange in one request
};
/**
 * Compared with the NSE daily price lists for 21 to 24 December 2026, these shares carried the same day's official price on all four days.
 * Nearly all others carried the previous session's price, so they are dated one session back and never look newer than they are.
 */
export const SAME_DAY = new Set("ABSA BAT BRIT CIC COOP EABL EQTY EVRD HAFR KCB KEGN KNRE KPC KPLC KQ NCBA NSE SCOM UCHM".split(" "));
type Row = Record<string, unknown>;
export interface NseItem { ticker: string; index: boolean; session: string; quote: Quote }
const TIMES = ["last_updated", "updated_at", "last_updated_at", "price_updated_at", "last_traded_update", "as_of", "timestamp"];
const stampOf = (...from: (Row | undefined)[]) => { for (const o of from) for (const k of TIMES) { const v = o?.[k]; if (typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) && !isNaN(Date.parse(v))) return new Date(v); } };
const num = (v: unknown) => (v == null || v === "" || !Number.isFinite(Number(v)) ? undefined : Number(v));
/** The app's index tickers. Matching uses the published name, and anything ambiguous is left out. */
export const indexTicker = (code: string, name: string) => { const s = `${code} ${name}`.toUpperCase(); return /\bNASI\b|ALL[ -]?SHARE/.test(s) ? "NASI" : (/\b(?:NSE|N)[ -]?(10|20|25)\b/.exec(s) ?? []).slice(1).map((n) => `NSE${n}`)[0]; };
function item(r: Row, index: boolean, updated: Date | undefined, holidays: Holiday[], now: Date): NseItem | null {
  const ticker = index ? indexTicker(String(r.code ?? ""), String(r.name ?? "")) : String(r.ticker ?? r.symbol ?? "").toUpperCase().replace(/^NSE:/, ""), price = pos(index ? r.value ?? r.price : r.price);
  if (!ticker || !price) return null;
  if (!updated) throw new ProviderError("mansa", `No update time returned. Fields: ${Object.keys(r).join(", ")}`);
  if (updated.getTime() > now.getTime() + 6e5) throw new ProviderError("mansa", "Update time is in the future");
  // No change and no volume means no trading information, as for suspended shares: the price cannot be dated.
  if (!index && num(r.volume) == null && num(r.change) == null && num(r.change_pct) == null) return null;
  const latest = lastCompletedSession("NSE", updated, holidays), late = !index && !SAME_DAY.has(ticker), session = latest && late ? lastCompletedSession("NSE", new Date(closeInstant("NSE", latest).getTime() - 6e4), holidays) : latest; if (!session) return null;
  const pct = num(r.change_pct), prev = num(r.change) != null ? price - num(r.change)! : pct != null && pct > -100 ? price / (1 + pct / 100) : undefined;
  return { ticker, index, session, quote: { price, previousClose: prev && prev > 0 ? Number(prev.toFixed(4)) : undefined, volume: index || late ? undefined : num(r.volume), currency: String(r.currency ?? "KES"), dataTs: closeInstant("NSE", session), dataType: "EOD" } };
}
async function get(path: string) {
  const r = await getJson<{ success?: boolean; data?: unknown; meta?: Row; pagination?: Row; error?: { message?: string } } & Row>("mansa", `https://mansaapi.com/api/v1/markets/exchanges/NSE/${path}`, { Authorization: `Bearer ${process.env.MANSA_API_KEY ?? ""}` });
  if (r.success === false) throw new ProviderError("mansa", r.error?.message ?? "Request failed");
  const d = r.data as Row | Row[] | undefined, rows = Array.isArray(d) ? d : (Object.values(d ?? {}).find(Array.isArray) as Row[] | undefined);
  if (!rows?.length) throw new ProviderError("mansa", `No rows returned from ${path.split("?")[0]}`, "not_found");
  return { rows, meta: r.meta, top: r as Row };
}
export async function nseStocks(holidays: Holiday[], now = new Date()): Promise<NseItem[]> { const r = await get("stocks?limit=200"); return r.rows.flatMap((x) => item(x, false, stampOf(x, r.meta, r.top), holidays, now) ?? []); }
export async function nseIndices(holidays: Holiday[], now = new Date()): Promise<NseItem[]> { const r = await get("indices"); return r.rows.flatMap((x) => item(x, true, stampOf(x, r.meta, r.top), holidays, now) ?? []); }
