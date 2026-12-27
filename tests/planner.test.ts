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
  it("monthly top-ups match a simulation of the same model", () => {
    const a = build(5000, plan("growth"), P).amounts, inv = sum(a), k = inv / 5000, one = project(5000, a).points.at(-1)!, r = project(5000, a, 1000).points.at(-1)!; expect(r.paid).toBe(125000); expect(r.paidReal).toBeGreaterThan(95000); expect(r.paidReal).toBeLessThan(96500);
    // Recover the model's yearly spread from its published one-payment ranges, then simulate every month.
    const p1 = project(5000, a, 0, [1]).points[0], z = 1.2815515655, s1 = (Math.log(p1.good / p1.poor) / 2 / z) ** 2, s10 = (Math.log(one.good / one.poor) / 2 / z) ** 2, u = (s10 - 10 * s1) / 90, v = s1 - u, mu = Math.log(p1.middle / inv);
    let seed = 7; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }, gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd()), out: number[] = [];
    for (let i = 0; i < 20000; i++) { const g = mu + Math.sqrt(u) * gauss(); let x = inv; for (let m = 0; m < 120; m++) x = x * Math.exp(g / 12 + Math.sqrt(v / 12) * gauss()) + 1000 * k; out.push(x); } out.sort((x, y) => x - y);
    for (const [got, q] of [[r.poor, 0.1], [r.middle, 0.5], [r.good, 0.9]]) expect(Math.abs(got / out[q * 20000] - 1)).toBeLessThan(0.03);
  });
  it("without growth risk, top-ups follow ordinary compound interest, and zero top-ups change nothing", () => {
    const w = { cash: 5000, nse: 0, world: 0, gold: 0 }, r = 1.07 ** (1 / 12), fv = 5000 * 1.07 + 1000 * ((r ** 12 - 1) / (r - 1)), p = project(5000, w, 1000, [0.25, 1]).points; expect(p[0].paid).toBe(8000); expect(p[1].paid).toBe(17000); expect(p[1].middle / fv).toBeCloseTo(1, 3); expect(project(5000, w, 0)).toEqual(project(5000, w));
  });
  it("normal probabilities are right", () => { expect(normCdf(0)).toBeCloseTo(0.5, 6); expect(normCdf(-1.2815515655)).toBeCloseTo(0.1, 5); expect(normCdf(1.96)).toBeCloseTo(0.975, 4); });
});
