export interface Holding { id: string; label: string; valueBase: number; currency: string; sector: string; assetClass: string; annualDividendBase: number }
export interface Shock {
  marketPct: number; currency: Record<string, number>; sector: Record<string, number>;
  rateRisePts: number; bondDuration: number; equityRateSensitivityPct: number; dividendPct: number;
}
/** Shocks compound multiplicatively. `currency` = % change in the foreign currency's value in base-currency terms. */
export function stress(holdings: Holding[], cash: number, base: string, s: Shock) {
  const rows = holdings.map((h) => {
    const bond = h.assetClass === "BOND";
    const rate = bond ? -s.bondDuration * s.rateRisePts : -s.equityRateSensitivityPct * s.rateRisePts;
    const f = (p: number) => Math.max(0, 1 + p / 100);
    const after = h.valueBase * (bond ? 1 : f(s.marketPct)) * f(s.sector[h.sector] ?? 0) * f(rate) * (h.currency === base ? 1 : f(s.currency[h.currency] ?? 0));
    const divAfter = h.annualDividendBase * f(s.dividendPct) * (h.currency === base ? 1 : f(s.currency[h.currency] ?? 0));
    return { ...h, after, change: after - h.valueBase, divAfter };
  });
  const before = rows.reduce((a, r) => a + r.valueBase, 0) + cash, after = rows.reduce((a, r) => a + r.after, 0) + cash;
  return { rows, before, after, change: after - before, changePct: before ? (after / before - 1) * 100 : 0,
    dividendBefore: rows.reduce((a, r) => a + r.annualDividendBase, 0), dividendAfter: rows.reduce((a, r) => a + r.divAfter, 0) };
}
/** Herfindahl-Hirschman concentration (0-10000) and rule-of-thumb flags. */
export function concentration(items: { label: string; value: number }[]) {
  const t = items.reduce((a, i) => a + i.value, 0);
  const shares = items.map((i) => ({ label: i.label, pct: t ? (i.value / t) * 100 : 0 })).sort((a, b) => b.pct - a.pct);
  return { shares, hhi: shares.reduce((a, s) => a + s.pct ** 2, 0) };
}
