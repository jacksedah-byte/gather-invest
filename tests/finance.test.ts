import { describe, expect, it } from "vitest";
import { performanceSeries, periodReturn, shiftDate, volatility, xirr } from "@/lib/finance/returns";
import { blendedReturn, requiredMonthly, simulate, type SimInput } from "@/lib/finance/simulator";
import { concentration, stress } from "@/lib/finance/stress";
import { computeMetrics, type Statement } from "@/lib/finance/fundamentals";
import { DEFAULT_WEIGHTS, interpolate, scoreSecurity } from "@/lib/finance/scoring";
import type { Txn } from "@/lib/finance/ledger";
const base: SimInput = { lumpSum: 0, contribution: 1000, frequency: "monthly", years: 10, annualReturnPct: 7, contributionGrowthPct: 0, dividendYieldPct: 0, dividendTaxPct: 0, reinvestDividends: true, annualFeePct: 0, transactionFeePct: 0, inflationPct: 0, missedPerYear: 0, path: "steady", shockPct: 0, shockYear: 1 };
describe("returns", () => {
  const T = (x: Partial<Txn>): Txn => ({ id: Math.random() + "", type: "BUY", date: "2026-01-01", currency: "KES", fxRate: 1, securityId: "A", ...x });
  const px = new Map([["A", [{ date: "2026-01-01", close: 10 }, { date: "2026-01-02", close: 11 }, { date: "2026-01-05", close: 12.1 }]]]);
  it("TWR ignores the size and timing of contributions", () => {
    const a = performanceSeries([T({ quantity: 10, price: 10 })], px, new Map(), "KES", "2026-01-05", false).series, b = performanceSeries([T({ quantity: 10, price: 10 }), T({ date: "2026-01-02", quantity: 1000, price: 11 })], px, new Map(), "KES", "2026-01-05", false).series;
    expect(a.at(-1)!.twrIndex).toBeCloseTo(121, 8); expect(b.at(-1)!.twrIndex).toBeCloseTo(121, 8); expect(periodReturn(a, "2026-01-02")).toBeCloseTo(10, 8);
  });
  it("dividends, full exit and tracked cash", () => {
    const p2 = new Map([["A", [{ date: "2026-01-01", close: 10 }, { date: "2026-01-02", close: 10 }, { date: "2026-01-05", close: 11 }]]]);
    const buy = T({ quantity: 10, price: 10 }), dv = T({ type: "DIVIDEND", date: "2026-01-02", amount: 5 }), sell = T({ type: "SELL", date: "2026-01-05", quantity: 10, price: 11 });
    expect(performanceSeries([buy, dv, sell], p2, new Map(), "KES", "2026-01-06", false).series.at(-1)!.twrIndex).toBeCloseTo(115.5, 8);
    const dep = T({ type: "DEPOSIT", securityId: null, amount: 100 }), wd = T({ type: "WITHDRAWAL", securityId: null, date: "2026-01-05", amount: 60 });
    expect(performanceSeries([dep, buy, dv, sell, wd], p2, new Map(), "KES", "2026-01-06", true).series.at(-1)!.twrIndex).toBeCloseTo(115, 8);
  });
  it("skips days without a price instead of guessing", () => { const r = performanceSeries([T({ date: "2025-12-30", quantity: 1, price: 9 })], px, new Map(), "KES", "2026-01-05", false); expect(r.skippedDays).toBe(1); expect(r.series[0].date).toBe("2026-01-01"); });
  it("a split does not change value with split-adjusted prices", () => {
    const p = new Map([["A", [{ date: "2026-01-01", close: 5, splitAdjusted: true }, { date: "2026-01-02", close: 5, splitAdjusted: true }]]]);
    expect(performanceSeries([T({ quantity: 10, price: 10 }), T({ type: "SPLIT", date: "2026-01-02", ratio: 2 })], p, new Map(), "KES", "2026-01-02", false).series.map((s) => s.value)).toEqual([100, 100]);
  });
  it("XIRR", () => { expect(xirr([{ date: "2025-01-01", amount: -1000 }, { date: "2026-01-01", amount: 1100 }])).toBeCloseTo(10, 6); expect(xirr([{ date: "2025-01-01", amount: -1000 }])).toBeNull(); expect(xirr([{ date: "2025-01-01", amount: -1000 }, { date: "2026-01-01", amount: 500 }])).toBeCloseTo(-50, 6); });
  it("date shift clamps to month end", () => { expect(shiftDate("2026-03-31", { months: -1 })).toBe("2026-02-28"); expect(shiftDate("2024-02-29", { years: 1 })).toBe("2025-02-28"); });
  it("volatility needs enough data", () => { expect(volatility([1, 2, 3])).toBeNull(); expect(volatility(Array(40).fill(10))).toBe(0); });
});
describe("simulator", () => {
  it("matches the annuity formula", () => { const r = 1.07 ** (1 / 12) - 1; expect(simulate(base).finalValue).toBeCloseTo((1000 * ((1 + r) ** 120 - 1)) / r, 4); expect(simulate(base).contributed).toBe(120000); });
  it("lump sum compounds annually", () => expect(simulate({ ...base, contribution: 0, lumpSum: 1000 }).finalValue).toBeCloseTo(1000 * 1.07 ** 10, 6));
  it("zero return keeps contributions; step-up raises them", () => { expect(simulate({ ...base, annualReturnPct: 0 }).finalValue).toBeCloseTo(120000, 6); expect(simulate({ ...base, years: 2, annualReturnPct: 0, contributionGrowthPct: 10 }).contributed).toBeCloseTo(12000 + 13200, 6); });
  it("fees, tax, missed payments and bear markets all reduce the outcome", () => { const r = simulate({ ...base, annualFeePct: 1, dividendYieldPct: 4, dividendTaxPct: 5, missedPerYear: 2 }); expect(r.feeEffect).toBeGreaterThan(0); expect(r.taxEffect).toBeGreaterThan(0); expect(r.missedEffect).toBeGreaterThan(20000); expect(r.contributed).toBe(100000); expect(simulate({ ...base, path: "bear", shockPct: 30, shockYear: 10 }).finalValue).toBeLessThan(simulate(base).finalValue * 0.71); });
  it("inflation adjusts the final value", () => expect(simulate({ ...base, contribution: 0, lumpSum: 1000, annualReturnPct: 5, inflationPct: 5 }).realValue).toBeCloseTo(1000, 6));
  it("required contribution round-trips", () => { const m = requiredMonthly(500000, 20000, 60, 8), s = simulate({ ...base, lumpSum: 20000, contribution: m, years: 5, annualReturnPct: 8 }); expect(s.finalValue).toBeCloseTo(500000, 2); expect(requiredMonthly(100, 0, 10, 0)).toBe(10); });
  it("blends allocations", () => expect(blendedReturn([{ weight: 60, returnPct: 10 }, { weight: 40, returnPct: 5 }])).toBe(8));
});
describe("stress and concentration", () => {
  const h = [{ id: "a", label: "A", valueBase: 600, currency: "KES", sector: "Banking", assetClass: "EQUITY", annualDividendBase: 30 }, { id: "b", label: "B", valueBase: 400, currency: "USD", sector: "Tech", assetClass: "BOND", annualDividendBase: 10 }];
  it("applies market, currency and rate shocks", () => { const r = stress(h, 100, "KES", { marketPct: -20, currency: { USD: 10 }, sector: { Banking: -10 }, rateRisePts: 1, bondDuration: 5, equityRateSensitivityPct: 0, dividendPct: -50 }); expect(r.after).toBeCloseTo(600 * 0.8 * 0.9 + 400 * 0.95 * 1.1 + 100, 8); expect(r.dividendAfter).toBeCloseTo(15 + 5.5, 8); });
  it("HHI", () => expect(concentration([{ label: "a", value: 50 }, { label: "b", value: 50 }]).hhi).toBe(5000));
});
describe("fundamentals and scoring", () => {
  const s = (y: number, x: Partial<Statement>): Statement => ({ periodEnd: `${y}-12-31`, periodType: "FY", currency: "KES", source: "t", revenue: 1000, netIncome: 150, operatingIncome: 220, eps: 1.5, equity: 900, totalDebt: 200, cash: 100, depreciation: 30, operatingCashFlow: 200, capex: 50, interestExpense: 20, currentAssets: 300, currentLiabilities: 150, pretaxIncome: 200, taxExpense: 60, ...x });
  it("computes ratios", () => { const m = computeMetrics({ statements: [s(2025, {}), s(2024, { revenue: 800, netIncome: 100, eps: 1, equity: 700 })], price: 15, priceCurrency: "KES", shares: 100, dividendsTtm: 0.75 }); expect(m.pe).toBe(10); expect(m.pb).toBeCloseTo(15 / 9, 10); expect(m.evEbitda).toBe(6.4); expect(m.fcfYield).toBe(10); expect(m.dividendYield).toBe(5); expect(m.revenueGrowth).toBe(25); expect(m.roe).toBe(18.75); expect(m.roic).toBeCloseTo(15.4, 8); expect(m.payoutRatio).toBe(50); });
  it("leaves meaningless ratios undefined", () => { const m = computeMetrics({ statements: [s(2025, { eps: -1, netIncome: -100 })], price: 10, priceCurrency: "KES", shares: 100 }); expect(m.pe).toBeUndefined(); expect(m.revenueGrowth).toBeUndefined(); expect(computeMetrics({ statements: [s(2025, { currency: "USD" })], price: 10, priceCurrency: "KES", shares: 100 }).pe).toBeUndefined(); });
  it("default weights total 100", () => expect(Object.values(DEFAULT_WEIGHTS).reduce((a, b) => a + b)).toBe(100));
  it("interpolates and clamps", () => { expect(interpolate([[0, 0], [10, 100]], 5)).toBe(50); expect(interpolate([[0, 0], [10, 100]], 99)).toBe(100); });
  it("publishes no score on thin data", () => { const r = scoreSecurity({ pe: 5 }); expect(r.score).toBeNull(); expect(r.classifications[0].label).toBe("Insufficient data"); });
  it("material risk caps a high score", () => { const good = { pe: 5, pb: 0.5, evEbitda: 4, fcfYield: 12, peVsHistory: -40, debtToEquity: 0.1, currentRatio: 2, ocfToNetIncome: 1.3, earningsConsistency: 100, revenueGrowth: 25, earningsGrowth: 30, epsGrowth: 30, revenueCagr3: 20, cashFlowGrowth: 30, roe: 25, roic: 20, netMargin: 25, marginTrend: 5, momentum6m: 30, momentum12m: 40, rangePosition: 100 }; expect(scoreSecurity(good).score).toBeGreaterThan(90); const r = scoreSecurity({ ...good, interestCoverage: 1.1 }); expect(r.score).toBe(50); expect(r.classifications.some((c) => c.label === "Requires caution")).toBe(true); expect(r.classifications.some((c) => c.label === "Potential value")).toBe(false); });
});
