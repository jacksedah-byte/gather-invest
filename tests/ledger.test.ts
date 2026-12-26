import { describe, expect, it } from "vitest";
import { buildLedger, LedgerError, valuePosition, type Txn } from "@/lib/finance/ledger";
let n = 0; const t = (x: Partial<Txn>): Txn => ({ id: String(++n), type: "BUY", date: "2026-01-01", currency: "KES", fxRate: 1, securityId: "A", ...x });
const pos = (l: ReturnType<typeof buildLedger>) => l.positions.get("A")!;
describe("weighted average cost", () => {
  it("averages purchases including fees", () => {
    const l = buildLedger([t({ quantity: 100, price: 20, fees: 40 }), t({ date: "2026-02-01", quantity: 50, price: 26, fees: 25 })]);
    expect(pos(l).costBase.toNumber()).toBe(3365); expect(pos(l).costBase.div(pos(l).quantity).toFixed(6)).toBe("22.433333");
  });
  it("partial sale keeps the average and books the gain net of fees", () => {
    const l = buildLedger([t({ quantity: 100, price: 10 }), t({ date: "2026-02-01", quantity: 100, price: 20 }), t({ type: "SELL", date: "2026-03-01", quantity: 50, price: 30, fees: 10 })]);
    expect(pos(l).quantity.toNumber()).toBe(150); expect(pos(l).costBase.toNumber()).toBe(2250); expect(l.realisedBase.toNumber()).toBe(50 * 30 - 10 - 750);
  });
  it("full sale leaves no residual cost", () => { const l = buildLedger([t({ quantity: 3, price: 10, fees: 1 }), t({ type: "SELL", date: "2026-03-01", quantity: 1, price: 12 }), t({ type: "SELL", date: "2026-03-02", quantity: 2, price: 12 })]); expect(pos(l).costBase.isZero()).toBe(true); expect(l.realisedBase.toNumber()).toBeCloseTo(5, 20); });
  it("rejects overselling, also when back-dated", () => { expect(() => buildLedger([t({ quantity: 10, price: 1 }), t({ type: "SELL", quantity: 11, price: 1 })])).toThrow(LedgerError); expect(() => buildLedger([t({ date: "2026-05-01", quantity: 10, price: 1 }), t({ type: "SELL", date: "2026-04-01", quantity: 1, price: 1 })])).toThrow(/only 0 held/); });
  it("splits, bonus and rights", () => {
    const l = buildLedger([t({ quantity: 100, price: 10 }), t({ type: "SPLIT", date: "2026-02-01", ratio: 2 }), t({ type: "BONUS", date: "2026-03-01", quantity: 50 }), t({ type: "RIGHTS", date: "2026-04-01", quantity: 50, price: 4 })]);
    expect(pos(l).quantity.toNumber()).toBe(300); expect(pos(l).costBase.toNumber()).toBe(1200);
  });
  it("dividends and reinvestment", () => {
    const l = buildLedger([t({ type: "DEPOSIT", securityId: null, amount: 1000 }), t({ quantity: 100, price: 10 }), t({ type: "DIVIDEND", date: "2026-02-01", amount: 100, taxes: 5 }), t({ type: "DRIP", date: "2026-03-01", amount: 100, taxes: 5, quantity: 9, price: 10 })]);
    expect(l.dividendsGrossBase.toNumber()).toBe(200); expect(l.dividendsNetBase.toNumber()).toBe(190); expect(l.cashBase.toNumber()).toBe(100); expect(pos(l).quantity.toNumber()).toBe(109); expect(l.taxesPaidBase.toNumber()).toBe(10);
  });
  it("separates price and currency effects exactly", () => {
    const l = buildLedger([t({ currency: "USD", fxRate: 130, quantity: 10, price: 100 })]), v = valuePosition(pos(l), 110, 140);
    expect(v.priceEffectBase.toNumber()).toBe(14000); expect(v.fxEffectBase.toNumber()).toBe(10000); expect(v.unrealisedBase.toNumber()).toBe(24000);
    const s = buildLedger([t({ currency: "USD", fxRate: 130, quantity: 10, price: 100 }), t({ type: "SELL", date: "2026-02-01", currency: "USD", fxRate: 140, quantity: 10, price: 110 })]);
    expect(s.realisedBase.toNumber()).toBe(24000); expect(s.realisedFxBase.toNumber()).toBe(10000);
  });
  it("cash identity: cash = deposits - withdrawals - purchases + proceeds + net dividends - expenses", () => {
    const l = buildLedger([t({ type: "DEPOSIT", securityId: null, amount: 5000, fees: 10 }), t({ quantity: 10, price: 100, fees: 20, taxes: 3 }), t({ type: "SELL", date: "2026-02-01", quantity: 4, price: 120, fees: 5 }), t({ type: "DIVIDEND", date: "2026-02-02", amount: 30, taxes: 1.5, fees: 1 }), t({ type: "FX_COST", securityId: null, date: "2026-02-03", amount: 7 }), t({ type: "WITHDRAWAL", securityId: null, date: "2026-02-04", amount: 100, fees: 2 })]);
    const proceeds = l.realised.reduce((s, r) => s + r.proceedsBase.toNumber(), 0);
    expect(l.cashBase.toNumber()).toBeCloseTo(5000 - 100 - 1023 + proceeds + 28.5 - (10 + 1 + 7 + 2), 10);
  });
});
