import { describe, expect, it } from "vitest";
import { ASSET, build, HISTORY, HORIZONS, matchPlan, normCdf, PLANS, project, YEARS, type Weights } from "@/lib/finance/planner";
const P = { SCOM: 33.75, EQTY: 97.5, EABL: 272, KEGN: 9.66, BRIT: 17.95, SMWF: 909, GLD: 4405 }, plan = (id: string) => PLANS.find((p) => p.id === id)!.weights, sum = (w: Weights) => Object.values(w).reduce((a, b) => a + b, 0);
describe("investment planner", () => {
  it("has complete data and weights that total 100%", () => { for (const h of Object.values(HISTORY)) expect(h).toHaveLength(YEARS.length); for (const p of PLANS) expect(sum(p.weights)).toBeCloseTo(1, 10); });
  it("index changes agree with the published closing levels", () => { const c = (a: number, b: number) => HISTORY.nse.slice(a, b).reduce((x, r) => x * (1 + r), 1); expect(136.65 * c(0, 10)).toBeCloseTo(92.11, -0.5); expect(92.11 * c(10, 11)).toBeCloseTo(123.48, 0); expect(123.48 * c(11, 12)).toBeCloseTo(186.58, 0); });
  it("time limits risk, and worry can only lower it", () => { expect(matchPlan("0", "hold").id).toBe("safe"); expect(matchPlan("0", "sell").id).toBe("safe"); expect(matchPlan("3", "hold").id).toBe("balanced"); expect(matchPlan("7", "hold").id).toBe("growth"); expect(matchPlan("7", "unsure").id).toBe("balanced"); expect(matchPlan("7", "sell").id).toBe("balanced"); });
  it("KSh 5,000 becomes whole shares, and every shilling is accounted for", () => {
    for (const amount of [100, 5000, 47123.55, 1e6]) for (const p of PLANS) { const b = build(amount, p.weights, P); expect(b.lines.reduce((a, l) => a + l.amount + l.cost, 0)).toBeCloseTo(amount, 6); expect(sum(b.amounts)).toBeCloseTo(b.invested, 6); for (const l of b.lines) { expect(l.amount).toBeGreaterThan(0); if (l.units) expect(Number.isInteger(l.units)).toBe(true); } for (const k of ["nse", "world", "gold"] as const) expect(b.lines.filter((l) => l.asset === k).reduce((a, l) => a + l.amount + l.cost, 0)).toBeLessThanOrEqual(amount * p.weights[k] + 1e-6); }
    const b = build(5000, plan("balanced"), P); expect(b.lines.find((l) => l.ticker === "SMWF")!.units).toBe(1); expect(b.lines.some((l) => l.ticker === "GLD")).toBe(false); expect(b.notes.join()).toContain("Gold"); expect(build(1e5, plan("balanced"), P).lines.some((l) => l.ticker === "GLD")).toBe(true);
  });
  it("a missing price is stated, not invented", () => { const b = build(5000, plan("growth"), {}); expect(b.lines.every((l) => l.units === undefined)).toBe(true); expect(b.notes).toHaveLength(3); expect(b.lines.reduce((a, l) => a + l.amount + l.cost, 0)).toBeCloseTo(5000, 6); });
  it("ranges are ordered, widen with time and are riskier for shares", () => {
    const g = project(5000, build(5000, plan("growth"), P).amounts), s = project(5000, build(5000, plan("safe"), P).amounts); expect(g.points).toHaveLength(HORIZONS.length);
    let w = 0; for (const p of g.points) { expect(p.poor).toBeLessThan(p.middle); expect(p.good).toBeGreaterThan(p.middle); expect(p.real).toBeLessThan(p.middle); expect(p.good / p.poor).toBeGreaterThan(w); w = p.good / p.poor; }
    expect(g.points[2].lossChance).toBeGreaterThan(s.points[2].lossChance); expect(g.points[2].poor).toBeLessThan(5000); expect(g.worst.pct).toBeLessThan(0);
    expect(s.points[2].middle).toBeCloseTo(5000 * (1 + ASSET.cash.growth), 6); expect(s.points.at(-1)!.middle).toBeCloseTo(5000 * 1.07 ** 10, 6);
  });
  it("normal probabilities are right", () => { expect(normCdf(0)).toBeCloseTo(0.5, 6); expect(normCdf(-1.2815515655)).toBeCloseTo(0.1, 5); expect(normCdf(1.96)).toBeCloseTo(0.975, 4); });
});
