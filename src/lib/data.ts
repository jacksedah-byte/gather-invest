import type { Db } from "./db";
import { computeMetrics, type Metrics, type Statement } from "./finance/fundamentals";
import { buildLedger, valuePosition, type Ledger, type Txn } from "./finance/ledger";
import { changeSince, maxDrawdown, performanceSeries, periodReturn, shiftDate, volatility, xirr, type FxPoint, type PricePoint } from "./finance/returns";
import { DEFAULT_WEIGHTS, scoreSecurity, type ScoreResult, type Weights } from "./finance/scoring";
import { freshness, type Freshness } from "./market/freshness";
import type { Holiday } from "./market/calendar";
import Decimal from "decimal.js";

export const num = (v: unknown): number | null => (v == null || v === "" ? null : Number(v));
export const todayKE = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date());
export interface Sec { id: string; ticker: string; exchange: string; name: string; assetClass: string; sector: string | null; industry: string | null; country: string | null; currency: string; status: string; statusNote: string | null; shares: number | null; fund: Record<string, string | number> | null; source: string; sourceUrl: string | null; verifiedAt: Date | null; website: string | null; irUrl: string | null; description: string | null; cik: string | null;
  price: number | null; prevClose: number | null; changePct: number | null; open: number | null; high: number | null; low: number | null; volume: number | null; dataTs: Date | null; retrievedAt: Date | null; priceSource: string | null; fresh: Freshness }
export const SEC_SQL = `select s.*, m.price, m.previous_close, m.open m_open, m.high m_high, m.low m_low, m.volume m_volume, m.data_ts, m.retrieved_at, m.source m_source, m.data_type from securities s left join market_data m on m.security_id=s.id`;
let hol: { at: number; m: Map<string, Holiday[]> } | undefined;
export async function holidays(db: Db): Promise<Map<string, Holiday[]>> {
  if (hol && Date.now() - hol.at < 60000) return hol.m;
  const m = new Map<string, Holiday[]>(); for (const h of await db.q("select * from market_holidays")) m.set(h.exchange_code, [...(m.get(h.exchange_code) ?? []), { date: h.date, name: h.name, closeTime: h.close_time }]);
  hol = { at: Date.now(), m }; return m;
}
export function toSec(r: Record<string, any>, h: Map<string, Holiday[]>): Sec {
  const price = num(r.price), prev = num(r.previous_close);
  return { id: r.id, ticker: r.ticker, exchange: r.exchange_code, name: r.name, assetClass: r.asset_class, sector: r.sector, industry: r.industry, country: r.country, currency: r.currency, status: r.listing_status, statusNote: r.status_note, shares: num(r.shares_outstanding), fund: r.fund, source: r.source, sourceUrl: r.source_url, verifiedAt: r.verified_at, website: r.website, irUrl: r.ir_url, description: r.description, cik: r.cik,
    price, prevClose: prev, changePct: price && prev ? (price / prev - 1) * 100 : null, open: num(r.m_open), high: num(r.m_high), low: num(r.m_low), volume: num(r.m_volume), dataTs: r.data_ts, retrievedAt: r.retrieved_at, priceSource: r.m_source,
    fresh: freshness(r.data_ts ? { dataType: r.data_type, dataTs: r.data_ts, exchange: r.exchange_code } : null, new Date(), h.get(r.exchange_code)) };
}
export async function secs(db: Db, where: string, params: unknown[] = []): Promise<Sec[]> { const h = await holidays(db); return (await db.q(`${SEC_SQL} where ${where}`, params)).map((r) => toSec(r, h)); }

/** Base-currency value of one unit of `from`. All rates are stored against KES. */
export async function fxNow(db: Db, from: string, to: string): Promise<{ rate: number; date: string | null } | null> {
  if (from === to) return { rate: 1, date: null };
  const get = async (c: string) => (c === "KES" ? { rate: 1, date: null } : ((r) => r && { rate: Number(r.rate), date: r.date as string })(await db.one("select rate, date from currency_rates where base=$1 and quote='KES' order by date desc limit 1", [c])));
  const a = await get(from), b = await get(to); return a && b ? { rate: a.rate / b.rate, date: a.date ?? b.date } : null;
}
async function fxHistory(db: Db, cur: string[], to: string): Promise<Map<string, FxPoint[]>> {
  const rows = await db.q("select base, date, rate from currency_rates where quote='KES' and base = any($1) order by date", [[...cur, to]]), by = new Map<string, Map<string, number>>();
  for (const r of rows) { if (!by.has(r.base)) by.set(r.base, new Map()); by.get(r.base)!.set(r.date, Number(r.rate)); }
  const out = new Map<string, FxPoint[]>();
  for (const c of cur) if (c !== to) { const dates = new Set([...(by.get(c)?.keys() ?? []), ...(to === "KES" ? [] : by.get(to)?.keys() ?? [])]); let a = c === "KES" ? 1 : 0, b = to === "KES" ? 1 : 0; const pts: FxPoint[] = []; for (const d of [...dates].sort()) { a = by.get(c)?.get(d) ?? a; b = by.get(to)?.get(d) ?? b; if (a && b) pts.push({ date: d, rate: a / b }); } out.set(c, pts); }
  return out;
}
export const toTxn = (r: Record<string, any>): Txn => ({ id: r.id, type: r.type, date: r.trade_date, securityId: r.security_id, quantity: r.quantity, price: r.price, amount: r.amount, ratio: r.ratio, currency: r.currency, fxRate: r.fx_rate, fees: r.fees, taxes: r.taxes, strategy: r.strategy });
export interface Holding { sec: Sec; quantity: number; avgCost: number; costBase: number; marketBase: number | null; unrealised: number | null; priceEffect: number | null; fxEffect: number | null; returnPct: number | null; realised: number; dividendsNet: number; annualDividendBase: number; fxRate: number | null; strategy: string | null; weight: number }
export interface PortfolioView { id: string; name: string; base: string; trackCash: boolean; txnCount: number; holdings: Holding[]; ledger: Ledger; costBase: number; marketValue: number; unpriced: string[]; unrealised: number; realised: number; dividendsNet: number; dividendsGross: number; expenses: number; cash: number; totalReturn: number; totalReturnPct: number | null; netContributions: number; incomeExpected: number; total: number }
/** Everything the portfolio screens, AI and reports show comes from here, so they cannot disagree. */
export async function loadPortfolio(db: Db, id?: string): Promise<PortfolioView | null> {
  const p = await db.one(`select * from portfolios ${id ? "where id=$1" : ""} order by created_at limit 1`, id ? [id] : []); if (!p) return null;
  const txns = (await db.q("select * from transactions where portfolio_id=$1 order by trade_date, created_at", [p.id])).map(toTxn), L = buildLedger(txns), base = p.base_currency as string;
  const ids = [...L.positions.keys()], S = new Map((ids.length ? await secs(db, "s.id = any($1)", [ids]) : []).map((s) => [s.id, s]));
  const div = new Map((await db.q("select security_id, sum(amount) a from dividends where security_id = any($1) and coalesce(ex_date,record_date,payment_date) > current_date - 365 and coalesce(ex_date,record_date,payment_date) <= current_date and kind<>'special' group by 1", [ids])).map((r) => [r.security_id, Number(r.a)]));
  const rates = new Map<string, number | null>(); for (const s of S.values()) if (!rates.has(s.currency)) rates.set(s.currency, (await fxNow(db, s.currency, base))?.rate ?? null);
  const holdings: Holding[] = [], unpriced: string[] = []; let mv = new Decimal(0), cost = new Decimal(0), un = new Decimal(0);
  for (const pos of L.positions.values()) {
    if (pos.quantity.lte(0)) continue;
    const sec = S.get(pos.securityId)!, fx = rates.get(sec.currency) ?? null, v = sec.price && fx ? valuePosition(pos, sec.price, fx) : null;
    cost = cost.plus(pos.costBase); if (v) { mv = mv.plus(v.marketBase); un = un.plus(v.unrealisedBase); } else unpriced.push(sec.ticker);
    holdings.push({ sec, quantity: pos.quantity.toNumber(), avgCost: pos.costNative.div(pos.quantity).toNumber(), costBase: pos.costBase.toNumber(), marketBase: v?.marketBase.toNumber() ?? null, unrealised: v?.unrealisedBase.toNumber() ?? null, priceEffect: v?.priceEffectBase.toNumber() ?? null, fxEffect: v?.fxEffectBase.toNumber() ?? null, returnPct: v?.returnPct?.toNumber() ?? null, realised: pos.realisedBase.toNumber(), dividendsNet: pos.dividendsNetBase.toNumber(), annualDividendBase: pos.quantity.toNumber() * (div.get(sec.id) ?? 0) * (fx ?? 0), fxRate: fx, strategy: pos.strategy, weight: 0 });
  }
  const m = mv.toNumber(); for (const h of holdings) h.weight = m && h.marketBase ? (h.marketBase / m) * 100 : 0; holdings.sort((a, b) => (b.marketBase ?? 0) - (a.marketBase ?? 0));
  const cash = p.track_cash ? L.cashBase.toNumber() : 0, tr = un.plus(L.realisedBase).plus(L.dividendsNetBase).minus(L.expensesBase);
  const exp = await db.q("select d.security_id, d.amount from dividends d where d.security_id = any($1) and coalesce(d.payment_date, d.ex_date, d.record_date) >= current_date", [ids]);
  return { id: p.id, name: p.name, base, trackCash: p.track_cash, txnCount: txns.length, holdings, ledger: L, costBase: cost.toNumber(), marketValue: m, unpriced, unrealised: un.toNumber(), realised: L.realisedBase.toNumber(), dividendsNet: L.dividendsNetBase.toNumber(), dividendsGross: L.dividendsGrossBase.toNumber(), expenses: L.expensesBase.toNumber(), cash,
    totalReturn: tr.toNumber(), totalReturnPct: L.purchasesBase.gt(0) ? tr.div(L.purchasesBase).mul(100).toNumber() : null, netContributions: L.depositsBase.minus(L.withdrawalsBase).toNumber(), incomeExpected: exp.reduce((a, d) => { const h = holdings.find((x) => x.sec.id === d.security_id); return a + (h ? h.quantity * Number(d.amount) * (h.fxRate ?? 0) : 0); }, 0), total: m + cash };
}
export async function loadPerformance(db: Db, pv: PortfolioView) {
  const txns = (await db.q("select * from transactions where portfolio_id=$1 order by trade_date, created_at", [pv.id])).map(toTxn), ids = [...new Set(txns.map((t) => t.securityId).filter(Boolean))] as string[], today = todayKE();
  const prices = new Map<string, PricePoint[]>(); if (txns.length) for (const r of await db.q("select security_id, date, close, split_adjusted from historical_prices where security_id = any($1) and date >= $2::date - 10 order by date", [ids, txns[0].date])) { if (!prices.has(r.security_id)) prices.set(r.security_id, []); prices.get(r.security_id)!.push({ date: r.date, close: Number(r.close), splitAdjusted: r.split_adjusted }); }
  for (const h of pv.holdings) if (h.sec.price && h.sec.dataTs) { const a = prices.get(h.sec.id) ?? [], d = h.sec.dataTs.toISOString().slice(0, 10); if (!a.length || a[a.length - 1].date < d) { a.push({ date: d, close: h.sec.price }); prices.set(h.sec.id, a); } }
  const fx = await fxHistory(db, [...new Set(txns.map((t) => t.currency))], pv.base), { series, skippedDays } = performanceSeries(txns, prices, fx, pv.base, today, pv.trackCash);
  const first = series[0]?.date, from = (o: Parameters<typeof shiftDate>[1]) => { const d = shiftDate(today, o); return first && d >= first ? periodReturn(series, d) : null; };
  const flows = series.filter((s) => s.flow).map((s) => ({ date: s.date, amount: -s.flow })); if (series.length) flows.push({ date: series.at(-1)!.date, amount: series.at(-1)!.value });
  const young = !first || Date.parse(today) - Date.parse(first) < 90 * 864e5;
  return { series, skippedDays, periods: { Day: series.length > 1 ? (series.at(-1)!.twrIndex / series.at(-2)!.twrIndex - 1) * 100 : null, Week: from({ days: -7 }), Month: from({ months: -1 }), Quarter: from({ months: -3 }), Year: from({ years: -1 }), "All time": series.length > 1 ? series.at(-1)!.twrIndex - 100 : null }, moneyWeighted: young ? null : xirr(flows) };
}
/** Rebuilds the position cache. Throws LedgerError if the history is impossible, which rolls back the caller's change. */
export async function rebuildPositions(db: Db, userId: string, portfolioId: string) {
  const L = buildLedger((await db.q("select * from transactions where portfolio_id=$1 order by trade_date, created_at", [portfolioId])).map(toTxn));
  await db.q("delete from portfolio_positions where portfolio_id=$1", [portfolioId]);
  for (const p of L.positions.values()) if (p.quantity.gt(0)) await db.q("insert into portfolio_positions (user_id,portfolio_id,security_id,quantity,cost_native,cost_base) values ($1,$2,$3,$4,$5,$6)", [userId, portfolioId, p.securityId, p.quantity.toFixed(8), p.costNative.toFixed(6), p.costBase.toFixed(6)]);
}
export const toStatement = (r: Record<string, any>): Statement => ({ ...r.data, periodEnd: r.period_end, periodType: r.period_type, currency: r.currency, source: r.source, sourceUrl: r.source_url, filedAt: r.filed_at });
export interface Research { sec: Sec; bars: { date: string; open: number | null; high: number | null; low: number | null; close: number; volume: number | null }[]; statements: Statement[]; dividends: Record<string, any>[]; metrics: Metrics; score: ScoreResult; high52: number | null; low52: number | null; returns: Record<string, number | null>; drawdown: number | null; dividendsTtm: number | null }
export const isFinancial = (s: string | null) => /bank|insur|financ/i.test(s ?? "");
export async function loadResearch(db: Db, ids: string[], weights?: Weights | null): Promise<Research[]> {
  if (!ids.length) return [];
  const list = await secs(db, "s.id = any($1)", [ids]), group = (rows: Record<string, any>[]) => { const m = new Map<string, Record<string, any>[]>(); for (const r of rows) { const a = m.get(r.security_id); if (a) a.push(r); else m.set(r.security_id, [r]); } return m; };
  const B = group(await db.q("select * from historical_prices where security_id = any($1) and date > current_date - interval '6 years' order by date", [ids])), F = group(await db.q("select * from financial_statements where security_id = any($1) order by period_end desc", [ids])), D = group(await db.q("select * from dividends where security_id = any($1) order by coalesce(ex_date,record_date,payment_date) desc", [ids]));
  const today = todayKE(), yearAgo = shiftDate(today, { years: -1 }), rates = new Map<string, number | null>(); for (const s of list) if (!rates.has(s.currency)) rates.set(s.currency, (await fxNow(db, s.currency, "USD"))?.rate ?? null);
  return list.map((sec) => {
    const bars = (B.get(sec.id) ?? []).map((b) => ({ date: b.date as string, open: num(b.open), high: num(b.high), low: num(b.low), close: Number(b.close), volume: num(b.volume) })), pts: PricePoint[] = bars, yr = bars.filter((b) => b.date >= yearAgo), dv = D.get(sec.id) ?? [], when = (d: Record<string, any>) => (d.ex_date ?? d.record_date ?? d.payment_date) as string;
    const ttm = dv.filter((d) => when(d) > yearAgo && when(d) <= today && d.currency === sec.currency).reduce((a, d) => a + Number(d.amount), 0), y0 = Number(today.slice(0, 4)), years = new Set(dv.map((d) => Number(when(d).slice(0, 4))).filter((y) => y < y0 && y >= y0 - 5)).size;
    const v = yr.slice(-60).filter((b) => b.volume), turnover = v.length >= 10 ? v.reduce((a, b) => a + b.volume! * b.close, 0) / v.length : null, vol = volatility(yr.map((b) => b.close)), statements = (F.get(sec.id) ?? []).map(toStatement);
    const returns = { "1W": changeSince(pts, shiftDate(today, { days: -7 })), "1M": changeSince(pts, shiftDate(today, { months: -1 })), "6M": changeSince(pts, shiftDate(today, { months: -6 })), YTD: changeSince(pts, `${y0 - 1}-12-31`), "1Y": changeSince(pts, yearAgo), "5Y": changeSince(pts, shiftDate(today, { years: -5 })) };
    const metrics = computeMetrics({ statements, price: sec.price ?? undefined, priceCurrency: sec.currency, shares: sec.shares ?? undefined, dividendsTtm: dv.length ? ttm : undefined, dividendYears: dv.length ? years : undefined, closes: yr.length ? bars : undefined, momentum6m: returns["6M"], momentum12m: returns["1Y"], volatility: vol, avgTurnover: turnover, bank: isFinancial(sec.sector) });
    const hi = yr.length >= 200 ? Math.max(...yr.map((b) => b.high ?? b.close)) : null, lo = yr.length >= 200 ? Math.min(...yr.map((b) => b.low ?? b.close)) : null;
    if (hi && lo && hi > lo && sec.price) metrics.rangePosition = Math.min(100, Math.max(0, ((sec.price - lo) / (hi - lo)) * 100)); else delete metrics.rangePosition;
    const rate = rates.get(sec.currency);
    return { sec, bars, statements, dividends: dv, metrics, high52: hi, low52: lo, returns, drawdown: maxDrawdown(yr.map((b) => b.close)), dividendsTtm: dv.length ? ttm : null, score: scoreSecurity(metrics, weights ?? DEFAULT_WEIGHTS, { turnoverUsd: turnover != null && rate ? turnover * rate : null, bank: isFinancial(sec.sector), suspended: sec.status === "suspended" || sec.status === "delisted" }) };
  });
}
