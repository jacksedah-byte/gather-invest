import { applyTxn, emptyLedger, sortTxns, type Txn } from "./ledger";

export interface PricePoint { date: string; close: number; splitAdjusted?: boolean }
export interface FxPoint { date: string; rate: number }
export interface DayValue { date: string; value: number; flow: number; twrIndex: number }

/** Last item dated on or before `date` (ascending array). */
export function asOf<T extends { date: string }>(arr: T[] | undefined, date: string): T | undefined {
  if (!arr?.length || arr[0].date > date) return undefined;
  let lo = 0, hi = arr.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (arr[m].date <= date) lo = m; else hi = m - 1; }
  return arr[lo];
}

/**
 * Daily valuation and true time-weighted return.
 * External flows: deposits/withdrawals when cash is tracked; otherwise each trade's own cash effect.
 * On a day with flows the portfolio is valued twice at that day's close: before the flow (return on what was already
 * held) and after it (execution price and fees against the close). The two sub-periods are chained.
 * Days on which a held security has no price or FX rate at or before the date are skipped and counted, never guessed.
 */
export function performanceSeries(txns: Txn[], prices: Map<string, PricePoint[]>, fx: Map<string, FxPoint[]>, base: string, today: string, trackCash: boolean) {
  const sorted = sortTxns(txns), out: DayValue[] = []; let skipped = 0;
  if (!sorted.length) return { series: out, skippedDays: 0 };
  const start = sorted[0].date, dates = new Set<string>(sorted.map((t) => t.date));
  for (const arr of prices.values()) for (const p of arr) if (p.date >= start && p.date <= today) dates.add(p.date);
  dates.add(today);
  const splits = sorted.filter((t) => t.type === "SPLIT"), L = emptyLedger();
  const valueOn = (date: string): number | null => {
    let v = trackCash ? L.cashBase.toNumber() : 0;
    for (const p of L.positions.values()) {
      if (p.quantity.isZero()) continue;
      const px = asOf(prices.get(p.securityId), date), rate = p.currency === base ? 1 : asOf(fx.get(p.currency), date)?.rate;
      if (!px || !rate) return null;
      let q = p.quantity.toNumber();
      if (px.splitAdjusted) for (const s of splits) if (s.securityId === p.securityId && s.date > date) q *= Number(s.ratio);
      v += q * px.close * rate;
    }
    return v;
  };
  let i = 0, prev = 0, idx = 100, flow = 0;
  for (const date of [...dates].filter((x) => x <= today).sort()) {
    const quantityOnly = () => i < sorted.length && sorted[i].date === date && (sorted[i].type === "SPLIT" || sorted[i].type === "BONUS");
    while (quantityOnly()) applyTxn(L, sorted[i++]);
    // A flow left over from a skipped day means the pre-flow value can no longer be observed.
    const before = flow === 0 ? valueOn(date) : null;
    while (i < sorted.length && sorted[i].date <= date) {
      const t = sorted[i++], cash = applyTxn(L, t).toNumber();
      if (trackCash) { if (t.type === "DEPOSIT" || t.type === "WITHDRAWAL") flow += Number(t.amount) * Number(t.fxRate) * (t.type === "DEPOSIT" ? 1 : -1); }
      else if (t.type !== "DEPOSIT" && t.type !== "WITHDRAWAL") flow -= cash;
    }
    const value = valueOn(date);
    if (value == null) { skipped++; continue; }
    const mid = before ?? prev, eps = 0.005;
    if (prev > eps && mid > eps) idx *= mid / prev;
    if (flow >= 0) { if (mid + flow > eps) idx *= value / (mid + flow); } else if (mid > eps) idx *= (value - flow) / mid;
    out.push({ date, value, flow, twrIndex: idx }); prev = value; flow = 0;
  }
  return { series: out, skippedDays: skipped };
}

/** Total TWR (percent) from the last observation on or before `from` to the end of the series. */
export function periodReturn(series: DayValue[], from: string): number | null {
  if (series.length < 2) return null;
  const b = asOf(series, from); if (!b) return null;
  const e = series[series.length - 1]; if (e.date === b.date) return null;
  return (e.twrIndex / b.twrIndex - 1) * 100;
}

/** Money-weighted annual return (XIRR, percent). Flows: negative = paid in, positive = received. Null when undefined. */
export function xirr(flows: { date: string; amount: number }[]): number | null {
  if (!flows.some((f) => f.amount > 0) || !flows.some((f) => f.amount < 0)) return null;
  const t0 = Math.min(...flows.map((f) => Date.parse(f.date)));
  const yrs = flows.map((f) => (Date.parse(f.date) - t0) / 86400000 / 365);
  if (Math.max(...yrs) === 0) return null;
  const npv = (r: number) => flows.reduce((s, f, i) => s + f.amount / (1 + r) ** yrs[i], 0);
  let lo = -0.9999, hi = 1; while (npv(lo) * npv(hi) > 0 && hi < 1e6) hi *= 4;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; if (npv(lo) * npv(m) <= 0) hi = m; else lo = m; }
  return ((lo + hi) / 2) * 100;
}

/** Annualised volatility (percent) from daily closes; needs at least 30 returns. */
export function volatility(closes: number[]): number | null {
  if (closes.length < 31) return null;
  const r = closes.slice(1).map((c, i) => Math.log(c / closes[i])), m = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1)) * Math.sqrt(252) * 100;
}
export function maxDrawdown(closes: number[]): number | null {
  if (closes.length < 2) return null;
  let peak = closes[0], dd = 0; for (const c of closes) { peak = Math.max(peak, c); dd = Math.min(dd, c / peak - 1); } return dd * 100;
}
export function shiftDate(date: string, o: { days?: number; months?: number; years?: number }): string {
  const x = new Date(date + "T00:00:00Z"), day = x.getUTCDate();
  if (o.months || o.years) {
    x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + (o.months ?? 0) + 12 * (o.years ?? 0));
    x.setUTCDate(Math.min(day, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate()));
  }
  if (o.days) x.setUTCDate(x.getUTCDate() + o.days);
  return x.toISOString().slice(0, 10);
}
/** Percentage change of the latest close against the close on or before a past date. */
export function changeSince(points: PricePoint[], from: string): number | null {
  const a = asOf(points, from), b = points[points.length - 1];
  return a && b && a.date !== b.date ? (b.close / a.close - 1) * 100 : null;
}
