import { Head } from "@/components/ui"; import { requireUser } from "@/lib/auth"; import { loadResearch, secs } from "@/lib/data"; import { asUser } from "@/lib/db"; import { GLOBAL_WATCH, YEAR_AGO } from "@/lib/finance/planner"; import { Planner, type Share } from "./planner";
export const metadata = { title: "Investment planner" };
export default async function P({ searchParams }: { searchParams: Promise<{ amount?: string }> }) {
  const u = await requireUser(), a = Number((await searchParams).amount), demo = process.env.DEMO_MODE === "true";
  const d = await asUser(u.id, async (db) => { const ke = await secs(db, "s.exchange_code='NSE' and m.price is not null and s.asset_class<>'INDEX' order by s.ticker"), g = await db.q("select id from securities where exchange_code<>'NSE' and (ticker = any($1) or asset_class='INDEX')", [GLOBAL_WATCH]); return { ke, gl: await loadResearch(db, g.map((x) => x.id)) }; });
  const base = (s: (typeof d.ke)[number]): Share => ({ id: s.id, ticker: s.ticker, name: s.name, kind: s.assetClass, currency: s.currency, price: s.price, day: s.changePct, fresh: s.fresh, dataTs: s.dataTs?.toISOString() ?? null, source: s.priceSource, year: null, month: null, five: null, score: null });
  // The fixed year-ago prices are real, so they are never compared with demonstration prices.
  const ke = d.ke.map((s) => ({ ...base(s), year: !demo && s.price && YEAR_AGO[s.ticker] ? (s.price / YEAR_AGO[s.ticker] - 1) * 100 : null }));
  const gl = d.gl.filter((r) => r.sec.price).map((r) => ({ ...base(r.sec), month: r.returns["1M"], year: r.returns["1Y"], five: r.returns["5Y"], score: r.score.score })).sort((x, y) => (y.year ?? -1e9) - (x.year ?? -1e9));
  return <><Head title="Investment planner" sub="Enter an amount to see ways to spread it across Kenya and the world, what it would buy, and how it could look from 3 months to 10 years." /><Planner start={a > 0 && a < 1e10 ? a : 5000} kenya={ke} global={gl} /></>;
}
