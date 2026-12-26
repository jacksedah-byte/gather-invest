export interface Statement {
  periodEnd: string; periodType: string; currency: string; source: string; sourceUrl?: string | null; filedAt?: string | null;
  revenue?: number; grossProfit?: number; operatingIncome?: number; netIncome?: number; eps?: number; ebitda?: number;
  interestExpense?: number; taxExpense?: number; pretaxIncome?: number; depreciation?: number;
  totalAssets?: number; totalLiabilities?: number; equity?: number; currentAssets?: number; currentLiabilities?: number;
  cash?: number; totalDebt?: number; operatingCashFlow?: number; capex?: number; dividendsPerShare?: number; sharesOutstanding?: number;
}
export type Metric = "pe" | "pb" | "evEbitda" | "fcfYield" | "dividendYield" | "debtToEquity" | "revenueGrowth" | "earningsGrowth" | "epsGrowth" | "revenueCagr3"
  | "roe" | "roic" | "netMargin" | "operatingMargin" | "marginTrend" | "cashFlowGrowth" | "interestCoverage" | "currentRatio" | "ocfToNetIncome" | "earningsConsistency"
  | "payoutRatio" | "dividendYears" | "momentum6m" | "momentum12m" | "rangePosition" | "volatility" | "avgTurnover" | "marketCap" | "eps" | "bookValuePerShare" | "peVsHistory";
export type Metrics = Partial<Record<Metric, number>>;

const div = (a?: number, b?: number) => (a == null || !b ? undefined : a / b);
const growth = (a?: number, b?: number) => (a == null || b == null || b <= 0 ? undefined : (a / b - 1) * 100);

/**
 * Derives ratios from reported annual statements (newest first), price and dividends.
 * A metric whose inputs are missing, or meaningless (negative earnings for P/E), stays undefined.
 */
export function computeMetrics(input: {
  statements: Statement[]; price?: number; priceCurrency?: string; shares?: number; dividendsTtm?: number; dividendYears?: number;
  closes?: { date: string; close: number }[]; momentum6m?: number | null; momentum12m?: number | null; volatility?: number | null; avgTurnover?: number | null; bank?: boolean;
}): Metrics {
  const fy = input.statements.filter((s) => s.periodType === "FY").sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
  const [c, p] = fy; const m: Metrics = {};
  const shares = input.shares ?? c?.sharesOutstanding;
  // Prices and statements in different currencies cannot be combined into a ratio without conversion.
  const price = c && input.priceCurrency && c.currency !== input.priceCurrency ? undefined : input.price;
  const set = (k: Metric, v?: number | null) => { if (v != null && Number.isFinite(v)) m[k] = v; };
  if (input.price && shares) set("marketCap", input.price * shares);
  if (input.price && input.dividendsTtm != null) set("dividendYield", (input.dividendsTtm / input.price) * 100);
  set("dividendYears", input.dividendYears);
  set("momentum6m", input.momentum6m); set("momentum12m", input.momentum12m); set("volatility", input.volatility); set("avgTurnover", input.avgTurnover);
  if (input.closes?.length && input.price) {
    const cs = input.closes.map((x) => x.close), hi = Math.max(...cs, input.price), lo = Math.min(...cs, input.price);
    if (hi > lo) set("rangePosition", ((input.price - lo) / (hi - lo)) * 100);
  }
  if (!c) return m;
  const cap = price && shares ? price * shares : undefined, eps = c.eps ?? div(c.netIncome, shares);
  set("eps", eps);
  if (price && eps && eps > 0) set("pe", price / eps);
  const bvps = div(c.equity, shares); set("bookValuePerShare", bvps);
  if (price && bvps && bvps > 0) set("pb", price / bvps);
  // Enterprise value, free cash flow, current ratio and interest cover are not meaningful for banks and insurers.
  if (!input.bank) {
    const ebitda = c.ebitda ?? (c.operatingIncome != null && c.depreciation != null ? c.operatingIncome + c.depreciation : undefined);
    if (cap && ebitda && ebitda > 0 && c.totalDebt != null && c.cash != null) set("evEbitda", (cap + c.totalDebt - c.cash) / ebitda);
    if (cap && c.operatingCashFlow != null && c.capex != null) set("fcfYield", ((c.operatingCashFlow - Math.abs(c.capex)) / cap) * 100);
    if (c.equity && c.equity > 0) set("debtToEquity", div(c.totalDebt, c.equity));
    set("currentRatio", div(c.currentAssets, c.currentLiabilities));
    if (c.interestExpense && c.operatingIncome != null) set("interestCoverage", c.operatingIncome / Math.abs(c.interestExpense));
    if (c.netIncome && c.netIncome > 0) set("ocfToNetIncome", div(c.operatingCashFlow, c.netIncome));
    set("cashFlowGrowth", growth(c.operatingCashFlow, p?.operatingCashFlow));
    if (c.operatingIncome != null && c.equity != null && c.totalDebt != null) {
      const rate = c.pretaxIncome && c.pretaxIncome > 0 && c.taxExpense != null ? Math.min(0.5, Math.max(0, c.taxExpense / c.pretaxIncome)) : undefined;
      const cap = c.equity + c.totalDebt - (c.cash ?? 0);
      if (rate != null && cap > 0) set("roic", ((c.operatingIncome * (1 - rate)) / cap) * 100);
    }
  }
  set("revenueGrowth", growth(c.revenue, p?.revenue)); set("earningsGrowth", growth(c.netIncome, p?.netIncome)); set("epsGrowth", growth(c.eps, p?.eps));
  if (fy[3]?.revenue && c.revenue && fy[3].revenue > 0 && c.revenue > 0) set("revenueCagr3", ((c.revenue / fy[3].revenue) ** (1 / 3) - 1) * 100);
  if (c.netIncome != null && c.equity && c.equity > 0) set("roe", (c.netIncome / (p?.equity && p.equity > 0 ? (c.equity + p.equity) / 2 : c.equity)) * 100);
  const nm = (s?: Statement) => (s?.netIncome != null && s.revenue ? (s.netIncome / s.revenue) * 100 : undefined);
  set("netMargin", nm(c)); if (c.operatingIncome != null && c.revenue) set("operatingMargin", (c.operatingIncome / c.revenue) * 100);
  const a = nm(c), b = nm(p); if (a != null && b != null) set("marginTrend", a - b);
  const ni = fy.slice(0, 5).map((s) => s.netIncome).filter((x): x is number => x != null);
  if (ni.length >= 3) set("earningsConsistency", (ni.filter((x) => x > 0).length / ni.length) * 100);
  const dps = c.dividendsPerShare ?? input.dividendsTtm; if (dps != null && eps && eps > 0) set("payoutRatio", (dps / eps) * 100);
  // Current P/E against the median of past fiscal years, each priced at its own period end.
  if (m.pe && input.closes?.length) {
    const past = fy.slice(1, 6).map((s) => { const x = input.closes!.filter((q) => q.date <= s.periodEnd).at(-1); return x && s.eps && s.eps > 0 ? x.close / s.eps : null; }).filter((x): x is number => x != null).sort((x, y) => x - y);
    if (past.length >= 2) set("peVsHistory", (m.pe / ((past[(past.length - 1) >> 1] + past[past.length >> 1]) / 2) - 1) * 100);
  }
  return m;
}
