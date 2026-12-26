import type { Metric, Metrics } from "./fundamentals";
/**
 * Explainable research score. Each metric maps to 0-100 by linear interpolation between fixed anchors;
 * a dimension is the mean of its available metrics; the total is the weighted mean of available dimensions.
 * Missing data lowers "coverage", never the score itself. Below 50% coverage no score is published.
 * Material risks cap the score, so a high total can never mask them.
 */
export const DIMENSIONS = ["valuation", "health", "growth", "profitability", "dividend", "momentum", "liquidity"] as const;
export type Dimension = (typeof DIMENSIONS)[number];
export type Weights = Record<Dimension, number>;
export const DEFAULT_WEIGHTS: Weights = { valuation: 20, health: 20, growth: 20, profitability: 15, dividend: 10, momentum: 10, liquidity: 5 };
export const DIMENSION_LABEL: Record<Dimension, string> = { valuation: "Valuation", health: "Financial health", growth: "Growth", profitability: "Profitability", dividend: "Dividend quality", momentum: "Market momentum", liquidity: "Liquidity" };
type Anchor = [number, number][];
export const METRIC_LABEL: Record<Metric, string> = {
  pe: "Price / earnings", pb: "Price / book", evEbitda: "EV / EBITDA", fcfYield: "Free cash flow yield %", dividendYield: "Dividend yield %", debtToEquity: "Debt / equity",
  revenueGrowth: "Revenue growth %", earningsGrowth: "Earnings growth %", epsGrowth: "EPS growth %", revenueCagr3: "Revenue CAGR 3y %", roe: "Return on equity %", roic: "Return on invested capital %",
  netMargin: "Net margin %", operatingMargin: "Operating margin %", marginTrend: "Net margin change (pts)", cashFlowGrowth: "Operating cash flow growth %", interestCoverage: "Interest coverage ×", currentRatio: "Current ratio",
  ocfToNetIncome: "Cash flow / net income", earningsConsistency: "Profitable years %", payoutRatio: "Payout ratio %", dividendYears: "Years with dividends (last 5)", momentum6m: "6-month price change %", momentum12m: "12-month price change %",
  rangePosition: "Position in 52-week range %", volatility: "Annualised volatility %", avgTurnover: "Average daily turnover", marketCap: "Market capitalisation", eps: "Earnings per share", bookValuePerShare: "Book value per share", peVsHistory: "P/E above own median %",
};
export const RULES: Record<Dimension, Partial<Record<Metric, Anchor>>> = {
  valuation: { pe: [[5, 100], [12, 75], [20, 50], [35, 15], [60, 0]], pb: [[0.5, 100], [1.5, 70], [3, 45], [8, 10], [15, 0]], evEbitda: [[4, 100], [9, 70], [15, 40], [30, 0]], fcfYield: [[0, 0], [3, 40], [7, 80], [12, 100]], peVsHistory: [[-50, 100], [0, 50], [50, 0]] },
  health: { debtToEquity: [[0, 100], [0.5, 80], [1, 55], [2, 20], [4, 0]], interestCoverage: [[1, 0], [3, 40], [8, 80], [15, 100]], currentRatio: [[0.5, 0], [1, 40], [1.5, 75], [2, 100]], ocfToNetIncome: [[0, 0], [0.7, 45], [1, 75], [1.3, 100]], earningsConsistency: [[40, 0], [80, 60], [100, 100]] },
  growth: { revenueGrowth: [[-15, 0], [0, 35], [10, 70], [25, 100]], earningsGrowth: [[-25, 0], [0, 35], [12, 70], [30, 100]], epsGrowth: [[-25, 0], [0, 35], [12, 70], [30, 100]], revenueCagr3: [[-10, 0], [0, 30], [8, 70], [20, 100]], cashFlowGrowth: [[-25, 0], [0, 40], [15, 75], [30, 100]] },
  profitability: { roe: [[0, 0], [8, 40], [15, 75], [25, 100]], roic: [[0, 0], [6, 40], [12, 75], [20, 100]], netMargin: [[0, 0], [5, 40], [15, 75], [25, 100]], marginTrend: [[-8, 0], [0, 50], [5, 100]] },
  dividend: { dividendYield: [[0, 0], [2, 50], [5, 90], [8, 100], [14, 40]], payoutRatio: [[0, 40], [30, 100], [60, 85], [90, 30], [120, 0]], dividendYears: [[0, 0], [3, 60], [5, 100]] },
  momentum: { momentum6m: [[-30, 0], [0, 50], [30, 100]], momentum12m: [[-40, 0], [0, 50], [40, 100]], rangePosition: [[0, 20], [50, 55], [100, 90]] },
  liquidity: { avgTurnover: [[0, 0], [1, 100]] }, // rescaled below by currency-aware thresholds
};
export const interpolate = (a: Anchor, x: number): number => {
  if (x <= a[0][0]) return a[0][1];
  for (let i = 1; i < a.length; i++) if (x <= a[i][0]) { const [x0, y0] = a[i - 1], [x1, y1] = a[i]; return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0); }
  return a[a.length - 1][1];
};
export interface ScoreResult {
  score: number | null; rawScore: number | null; coveragePct: number;
  dimensions: { key: Dimension; weight: number; score: number | null; inputs: { metric: Metric; value: number; points: number }[]; missing: Metric[] }[];
  risks: { text: string; severe: boolean }[]; classifications: { label: string; reason: string }[]; notes: string[];
}
/** Turnover (USD per day) at which a retail-size order is considered easy: log scale from $1k (0) to $1m (100). */
export function scoreSecurity(m: Metrics, w: Weights = DEFAULT_WEIGHTS, o: { turnoverUsd?: number | null; bank?: boolean; suspended?: boolean } = {}): ScoreResult {
  let got = 0, all = 0, sum = 0, sumW = 0;
  const na = new Set<Metric>(o.bank ? ["evEbitda", "fcfYield", "debtToEquity", "interestCoverage", "currentRatio", "ocfToNetIncome", "cashFlowGrowth", "roic"] : []);
  const dimensions = DIMENSIONS.map((key) => {
    const inputs: { metric: Metric; value: number; points: number }[] = [], missing: Metric[] = [];
    for (const [k, anchors] of Object.entries(RULES[key]) as [Metric, Anchor][]) {
      if (na.has(k)) continue;
      const v = key === "liquidity" ? o.turnoverUsd ?? undefined : m[k];
      if (v == null) { missing.push(k); continue; }
      inputs.push({ metric: k, value: v, points: key === "liquidity" ? Math.min(100, Math.max(0, ((Math.log10(Math.max(v, 1)) - 3) / 3) * 100)) : interpolate(anchors, v) });
    }
    const n = inputs.length + missing.length, score = inputs.length ? inputs.reduce((s, i) => s + i.points, 0) / inputs.length : null, weight = Math.max(0, w[key]);
    all += weight; got += n ? (weight * inputs.length) / n : 0; if (score != null) { sum += weight * score; sumW += weight; }
    return { key, weight, score, inputs, missing };
  });
  const coveragePct = all ? (got / all) * 100 : 0, raw = sumW ? sum / sumW : null;
  const risks: ScoreResult["risks"] = [];
  const risk = (c: boolean | undefined, text: string, severe = false) => { if (c) risks.push({ text, severe }); };
  risk(o.suspended, "Trading is suspended or listing status is in doubt", true);
  risk(m.eps != null && m.eps < 0, "Loss-making in the latest fiscal year", true);
  risk(m.bookValuePerShare != null && m.bookValuePerShare < 0, "Liabilities exceed assets (negative equity)", true);
  risk(m.interestCoverage != null && m.interestCoverage < 1.5, "Operating profit barely covers interest", true);
  risk(m.debtToEquity != null && m.debtToEquity > 2.5, "High debt relative to equity", true);
  risk(m.currentRatio != null && m.currentRatio < 0.8, "Short-term liabilities exceed short-term assets");
  risk(m.payoutRatio != null && m.payoutRatio > 100, "Dividends exceed earnings");
  risk(m.dividendYield != null && m.dividendYield > 12, "Unusually high yield, which can signal a falling price or a one-off dividend");
  risk(m.volatility != null && m.volatility > 45, "High price volatility");
  risk(m.earningsConsistency != null && m.earningsConsistency < 60, "Losses in several recent years");
  risk(o.turnoverUsd != null && o.turnoverUsd < 2000, "Thinly traded: exiting may be slow or costly");
  const severe = risks.filter((r) => r.severe).length;
  const enough = coveragePct >= 50 && raw != null;
  const score = enough ? Math.min(raw, severe >= 2 ? 35 : severe === 1 ? 50 : 100) : null;
  const D = Object.fromEntries(dimensions.map((x) => [x.key, x.score])) as Record<Dimension, number | null>;
  const classifications: ScoreResult["classifications"] = [], tag = (c: boolean | undefined | null, label: string, reason: string) => { if (c) classifications.push({ label, reason }); };
  if (severe) tag(true, "Requires caution", risks.filter((r) => r.severe).map((r) => r.text).join("; "));
  if (m.volatility != null) tag(m.volatility > 45, "High volatility", `Annualised volatility ${m.volatility.toFixed(0)}%`);
  tag(severe > 0 && ((m.volatility ?? 0) > 45 || (m.earningsConsistency ?? 100) < 60), "Speculative", "Material financial risk combined with volatile prices or repeated losses");
  if (enough && !severe) {
    tag(D.valuation != null && D.valuation >= 65, "Potential value", `Valuation dimension ${D.valuation?.toFixed(0)}/100`);
    tag(D.valuation != null && D.valuation >= 70 && (D.health ?? 0) >= 60 && (D.profitability ?? 0) >= 50, "Undervalued candidate", "Low valuation ratios with sound health and profitability; confirm the reason for the low price");
    tag(D.growth != null && D.growth >= 65, "Potential growth", `Growth dimension ${D.growth?.toFixed(0)}/100`);
    tag(D.dividend != null && D.dividend >= 65 && (m.dividendYield ?? 0) >= 2.5, "Dividend-focused", `Yield ${m.dividendYield?.toFixed(1)}%, dividend dimension ${D.dividend?.toFixed(0)}/100`);
    tag(D.health != null && D.health >= 70, "Financially strong", `Health dimension ${D.health?.toFixed(0)}/100`);
    tag((D.health ?? 0) >= 60 && (D.profitability ?? 0) >= 60 && (D.growth ?? 0) >= 45 && (m.volatility ?? 0) <= 45, "Long-term research candidate", "Health, profitability and growth all above threshold");
  }
  if (!enough) tag(true, "Insufficient data", `Only ${coveragePct.toFixed(0)}% of inputs are available`);
  const notes = ["Research score from past data. It does not predict returns and is not a recommendation."];
  if (score != null && raw != null && score < raw) notes.push(`Capped from ${raw.toFixed(0)} because of material risk.`);
  if (o.bank) notes.push("Debt, cash-flow and enterprise-value ratios are excluded for banks and insurers, where they are not meaningful.");
  return { score, rawScore: raw, coveragePct, dimensions, risks, classifications, notes };
}
