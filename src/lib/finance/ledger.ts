/**
 * Portfolio accounting. Method: WEIGHTED AVERAGE COST.
 *  - Purchase fees and taxes are capitalised into cost; sale fees and taxes reduce proceeds.
 *  - A sale removes cost at the average held immediately before it; the average of what remains is unchanged.
 *  - Splits and bonus shares change quantity, never total cost.
 *  - Each transaction stores fxRate = base-currency units per 1 unit of transaction currency on its date.
 *  - Unrealised gain splits exactly into price effect (at today's FX) + currency effect (on cost).
 *  - Cash is kept in base currency at each transaction's own rate.
 */
import Decimal from "decimal.js";
Decimal.set({ precision: 34 });

export type TxnType = "BUY" | "SELL" | "DIVIDEND" | "DRIP" | "FEE" | "TAX" | "FX_COST" | "DEPOSIT" | "WITHDRAWAL" | "SPLIT" | "BONUS" | "RIGHTS";
export type Num = string | number;
export interface Txn {
  id: string; type: TxnType; date: string; securityId?: string | null;
  quantity?: Num | null; price?: Num | null; amount?: Num | null; ratio?: Num | null;
  currency: string; fxRate: Num; fees?: Num | null; taxes?: Num | null; strategy?: string | null;
}
export interface Position {
  securityId: string; currency: string; quantity: Decimal; costNative: Decimal; costBase: Decimal;
  realisedBase: Decimal; realisedFxBase: Decimal; dividendsGrossBase: Decimal; dividendsNetBase: Decimal; strategy: string | null;
}
export interface Realised {
  txnId: string; securityId: string; date: string; quantity: Decimal; proceedsBase: Decimal; costBase: Decimal; gainBase: Decimal; fxGainBase: Decimal;
}
export interface Ledger {
  positions: Map<string, Position>; realised: Realised[]; cashBase: Decimal;
  depositsBase: Decimal; withdrawalsBase: Decimal; expensesBase: Decimal; purchasesBase: Decimal;
  feesPaidBase: Decimal; taxesPaidBase: Decimal; dividendsGrossBase: Decimal; dividendsNetBase: Decimal; realisedBase: Decimal; realisedFxBase: Decimal;
}
export class LedgerError extends Error { constructor(public txnId: string, message: string) { super(message); } }

const d = (v: Num | null | undefined) => new Decimal(v ?? 0);
/** On one date: money and shares arrive before they leave. */
const order: Record<TxnType, number> = { SPLIT: 0, BONUS: 1, DEPOSIT: 2, RIGHTS: 3, BUY: 3, DRIP: 4, DIVIDEND: 4, SELL: 5, FEE: 6, TAX: 6, FX_COST: 6, WITHDRAWAL: 7 };
export const sortTxns = <T extends Txn>(t: T[]): T[] =>
  t.map((x, i) => [x, i] as const).sort(([a, i], [b, j]) => a.date.localeCompare(b.date) || order[a.type] - order[b.type] || i - j).map(([x]) => x);

export function emptyLedger(): Ledger {
  const z = new Decimal(0);
  return { positions: new Map(), realised: [], cashBase: z, depositsBase: z, withdrawalsBase: z, expensesBase: z, purchasesBase: z,
    feesPaidBase: z, taxesPaidBase: z, dividendsGrossBase: z, dividendsNetBase: z, realisedBase: z, realisedFxBase: z };
}

/** Applies one transaction. Returns its effect on cash, in base currency. */
export function applyTxn(L: Ledger, t: Txn): Decimal {
  const fx = d(t.fxRate), fees = d(t.fees), taxes = d(t.taxes), qty = d(t.quantity), price = d(t.price), amount = d(t.amount);
  if (fx.lte(0)) throw new LedgerError(t.id, "Exchange rate must be greater than zero");
  L.feesPaidBase = L.feesPaidBase.plus(fees.mul(fx)); L.taxesPaidBase = L.taxesPaidBase.plus(taxes.mul(fx));
  let cash = new Decimal(0);
  const pos = (): Position => {
    if (!t.securityId) throw new LedgerError(t.id, `${t.type} needs a security`);
    let p = L.positions.get(t.securityId);
    if (!p) {
      const z = new Decimal(0);
      p = { securityId: t.securityId, currency: t.currency, quantity: z, costNative: z, costBase: z, realisedBase: z, realisedFxBase: z, dividendsGrossBase: z, dividendsNetBase: z, strategy: null };
      L.positions.set(t.securityId, p);
    }
    if (p.currency !== t.currency) throw new LedgerError(t.id, `Transaction currency ${t.currency} differs from the position currency ${p.currency}`);
    if (t.strategy) p.strategy = t.strategy;
    return p;
  };
  const buy = (p: Position, cost: Decimal) => {
    p.quantity = p.quantity.plus(qty); p.costNative = p.costNative.plus(cost); p.costBase = p.costBase.plus(cost.mul(fx));
    L.purchasesBase = L.purchasesBase.plus(cost.mul(fx)); cash = cash.minus(cost.mul(fx));
  };
  const income = (p: Position) => {
    const gross = amount.mul(fx), net = amount.minus(taxes).mul(fx);
    p.dividendsGrossBase = p.dividendsGrossBase.plus(gross); p.dividendsNetBase = p.dividendsNetBase.plus(net);
    L.dividendsGrossBase = L.dividendsGrossBase.plus(gross); L.dividendsNetBase = L.dividendsNetBase.plus(net); cash = cash.plus(net);
  };
  switch (t.type) {
    case "BUY": case "RIGHTS": buy(pos(), qty.mul(price).plus(fees).plus(taxes)); break;
    case "SELL": {
      const p = pos();
      if (qty.gt(p.quantity)) throw new LedgerError(t.id, `Cannot sell ${qty} on ${t.date}: only ${p.quantity} held`);
      const share = qty.div(p.quantity), costN = p.costNative.mul(share), costB = p.costBase.mul(share);
      const netN = qty.mul(price).minus(fees).minus(taxes), proceeds = netN.mul(fx), gain = proceeds.minus(costB);
      const fxGain = costN.mul(fx).minus(costB);
      const all = qty.eq(p.quantity);
      p.quantity = p.quantity.minus(qty); p.costNative = all ? new Decimal(0) : p.costNative.minus(costN); p.costBase = all ? new Decimal(0) : p.costBase.minus(costB);
      p.realisedBase = p.realisedBase.plus(gain); p.realisedFxBase = p.realisedFxBase.plus(fxGain);
      L.realisedBase = L.realisedBase.plus(gain); L.realisedFxBase = L.realisedFxBase.plus(fxGain); cash = proceeds;
      L.realised.push({ txnId: t.id, securityId: p.securityId, date: t.date, quantity: qty, proceedsBase: proceeds, costBase: costB, gainBase: gain, fxGainBase: fxGain });
      break;
    }
    case "DIVIDEND": {
      const p = pos(); income(p);
      if (fees.gt(0)) { cash = cash.minus(fees.mul(fx)); L.expensesBase = L.expensesBase.plus(fees.mul(fx)); }
      break;
    }
    case "DRIP": { const p = pos(); income(p); buy(p, qty.mul(price).plus(fees)); break; }
    case "FEE": case "TAX": case "FX_COST": {
      const a = amount.mul(fx); L.expensesBase = L.expensesBase.plus(a); cash = a.neg();
      if (t.type === "TAX") L.taxesPaidBase = L.taxesPaidBase.plus(a); else L.feesPaidBase = L.feesPaidBase.plus(a);
      break;
    }
    case "DEPOSIT": cash = amount.minus(fees).mul(fx); L.depositsBase = L.depositsBase.plus(amount.mul(fx)); L.expensesBase = L.expensesBase.plus(fees.mul(fx)); break;
    case "WITHDRAWAL": cash = amount.plus(fees).mul(fx).neg(); L.withdrawalsBase = L.withdrawalsBase.plus(amount.mul(fx)); L.expensesBase = L.expensesBase.plus(fees.mul(fx)); break;
    case "SPLIT": { const p = pos(), r = d(t.ratio); if (r.lte(0)) throw new LedgerError(t.id, "Split ratio must be greater than zero"); p.quantity = p.quantity.mul(r); break; }
    case "BONUS": { const p = pos(); p.quantity = p.quantity.plus(qty); break; }
  }
  L.cashBase = L.cashBase.plus(cash);
  return cash;
}

export function buildLedger(txns: Txn[]): Ledger {
  const L = emptyLedger();
  for (const t of sortTxns(txns)) applyTxn(L, t);
  return L;
}

export interface Valuation { marketNative: Decimal; marketBase: Decimal; unrealisedBase: Decimal; priceEffectBase: Decimal; fxEffectBase: Decimal; returnPct: Decimal | null; }
export function valuePosition(p: Position, price: Num, fxNow: Num): Valuation {
  const marketNative = p.quantity.mul(price), marketBase = marketNative.mul(fxNow), unrealisedBase = marketBase.minus(p.costBase);
  const priceEffectBase = marketNative.minus(p.costNative).mul(fxNow);
  return { marketNative, marketBase, unrealisedBase, priceEffectBase, fxEffectBase: unrealisedBase.minus(priceEffectBase),
    returnPct: p.costBase.gt(0) ? unrealisedBase.div(p.costBase).mul(100) : null };
}
