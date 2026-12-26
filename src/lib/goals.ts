import type { Db } from "./db";
import { fxNow, loadPortfolio, todayKE } from "./data";
import { requiredMonthly } from "./finance/simulator";
export async function goalProgress(db: Db) {
  const goals = await db.q("select * from investment_goals order by created_at"), ps = (await Promise.resolve(db.q("select id from portfolios"))), out = [];
  const views = []; for (const p of await ps) views.push((await loadPortfolio(db, p.id))!);
  for (const g of goals) {
    let cur: number | null = 0;
    for (const v of views) { const r = await fxNow(db, v.base, g.currency); if (!r) { cur = null; break; } const x = g.kind === "annual_dividends" ? v.holdings.reduce((a, h) => a + h.annualDividendBase, 0) : g.kind === "international_value" ? v.holdings.filter((h) => h.sec.exchange !== "NSE").reduce((a, h) => a + (h.marketBase ?? 0), 0) : v.total; cur! += x * r.rate; }
    const target = Number(g.target_amount), months = g.target_date ? Math.max(0, Math.round((Date.parse(g.target_date) - Date.parse(todayKE())) / 864e5 / 30.44)) : null;
    out.push({ id: g.id as string, name: g.name as string, kind: g.kind as string, currency: g.currency as string, target, current: cur, pct: cur == null ? null : Math.min(100, Math.max(0, (cur / target) * 100)), targetDate: g.target_date as string | null, months, assumed: Number(g.assumed_return_pct ?? 0), planned: g.monthly_contribution == null ? null : Number(g.monthly_contribution), required: months != null && cur != null && g.kind !== "annual_dividends" ? requiredMonthly(target, cur, months, Number(g.assumed_return_pct ?? 0)) : null });
  }
  return out;
}
