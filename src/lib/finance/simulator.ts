/** Hypothetical compound-growth modelling. Rates are user assumptions, never forecasts. */
export interface SimInput {
  lumpSum: number; contribution: number; frequency: "weekly" | "monthly"; years: number;
  annualReturnPct: number;          // total return before fees, including dividends
  contributionGrowthPct: number;    // yearly step-up
  dividendYieldPct: number;         // part of the total return paid as dividends
  dividendTaxPct: number; reinvestDividends: boolean;
  annualFeePct: number; transactionFeePct: number; inflationPct: number;
  missedPerYear: number;            // contributions skipped each year
  path: "steady" | "bear" | "bull"; shockPct: number; shockYear: number;
}
export interface SimYear { year: number; contributed: number; value: number; realValue: number; dividendsPaidOut: number }
export interface SimResult {
  years: SimYear[]; contributed: number; finalValue: number; dividendsPaidOut: number; gain: number; realValue: number;
  feeEffect: number; taxEffect: number; missedEffect: number;
}
function run(i: SimInput): Omit<SimResult, "feeEffect" | "taxEffect" | "missedEffect"> {
  const ppy = i.frequency === "weekly" ? 52 : 12, n = Math.round(i.years * ppy), y = i.dividendYieldPct / 100;
  // Price growth and dividend yield are separated so that tax applies to dividends only.
  const growth = (1 + i.annualReturnPct / 100 - y) ** (1 / ppy) - 1, div = y / ppy, fee = 1 - (1 - i.annualFeePct / 100) ** (1 / ppy);
  const buy = 1 - i.transactionFeePct / 100, missed = Math.min(Math.max(0, Math.round(i.missedPerYear)), ppy);
  let v = i.lumpSum * buy, contributed = i.lumpSum, paid = 0; const years: SimYear[] = [];
  for (let k = 0; k < n; k++) {
    const yr = Math.floor(k / ppy), inYear = k % ppy;
    const d = v * div * (1 - i.dividendTaxPct / 100);
    v = v * (1 + growth) * (1 - fee);
    if (i.reinvestDividends) v += d; else paid += d;
    if (i.path !== "steady" && k + 1 === Math.min(n, Math.max(1, Math.round(i.shockYear * ppy)))) v *= 1 + (i.path === "bear" ? -1 : 1) * Math.abs(i.shockPct) / 100;
    if (inYear < ppy - missed) { const c = i.contribution * (1 + i.contributionGrowthPct / 100) ** yr; v += c * buy; contributed += c; }
    if (inYear === ppy - 1 || k === n - 1) years.push({ year: (k + 1) / ppy, contributed, value: v, realValue: v / (1 + i.inflationPct / 100) ** ((k + 1) / ppy), dividendsPaidOut: paid });
  }
  const realValue = years.at(-1)?.realValue ?? v;
  return { years, contributed, finalValue: v, dividendsPaidOut: paid, gain: v + paid - contributed, realValue };
}
export function simulate(i: SimInput): SimResult {
  const r = run(i), total = (x: { finalValue: number; dividendsPaidOut: number }) => x.finalValue + x.dividendsPaidOut;
  return { ...r,
    feeEffect: total(run({ ...i, annualFeePct: 0, transactionFeePct: 0 })) - total(r),
    taxEffect: total(run({ ...i, dividendTaxPct: 0 })) - total(r),
    missedEffect: total(run({ ...i, missedPerYear: 0 })) - total(r) };
}
/** Level monthly contribution needed to reach a target. */
export function requiredMonthly(target: number, current: number, months: number, annualPct: number): number {
  if (months <= 0) return Math.max(0, target - current);
  const r = (1 + annualPct / 100) ** (1 / 12) - 1, g = (1 + r) ** months, gap = target - current * g;
  return gap <= 0 ? 0 : r === 0 ? gap / months : (gap * r) / (g - 1);
}
export const blendedReturn = (a: { weight: number; returnPct: number }[]) => {
  const w = a.reduce((s, x) => s + x.weight, 0); return w ? a.reduce((s, x) => s + x.weight * x.returnPct, 0) / w : 0;
};
