/**
 * Rule-based investment planning. Every figure below is a dated, sourced fact or a stated assumption.
 * Projections are ranges drawn from past ups and downs. They are never forecasts of a price and never guarantees.
 */
export type Asset = "cash" | "nse" | "world" | "gold";
export type PlanId = "safe" | "careful" | "balanced" | "growth";
export type Weights = Record<Asset, number>;
export const FACTS_DATE = "2026-12-24";
export const ASSET: Record<Asset, { name: string; growth: number; cost: number; why: string; basis: string }> = {
  cash: { name: "Money market fund", growth: 0.07, cost: 0, why: "Steady interest, and usually back in your account within a few days. It rarely falls, but it is not a bank deposit and is not guaranteed.", basis: "Kenyan funds averaged about 9.1% in 2026, or 7.7% after 15% tax. Set lower, at 7%, because these rates move and were lower in most earlier years." },
  nse: { name: "Nairobi shares", growth: 0.09, cost: 0.0214, why: "Part-ownership of large Kenyan companies. They can grow and pay dividends, and can lose a quarter of their value in a year.", basis: "The NSE All Share Index grew 4.6% a year from January 2008 to December 2026, plus dividends of about 4.7% a year before 5% tax." },
  world: { name: "Global shares", growth: 0.085, cost: 0.0214, why: "Hundreds of companies across the world in one fund. This spreads your risk outside Kenya and gains if the shilling weakens.", basis: "World shares returned 7.3% a year in dollars from December 2000 to April 2026, and the shilling lost about 2.1% a year from 2000 to 2025. One point is taken off for fund costs." },
  gold: { name: "Gold", growth: 0.06, cost: 0.0214, why: "Often moves differently from shares, so it can cushion a bad year. It pays no income.", basis: "Assumed only to keep up with Kenyan inflation. Gold has risen much faster since 2000, but has also gone many years without gains." },
};
/** Kenyan inflation averaged 6.0% a year over 2016 to 2025 (World Bank). */
export const INFLATION = 0.06;
/** How far money market rates may sit from the assumption, year after year. Kenyan deposit rates varied by about this much over 2014 to 2024. */
const CASH_RATE_SD = 0.015;
/** Calendar-year price changes, %. Shillings per dollar is the World Bank yearly average. */
export const YEARS = [2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025];
const NASI = [19.2, -10.4, -8.5, 28.4, -18.0, 18.5, -8.6, 9.6, -23.7, -27.7, 34.1, 51.1];
const WORLD_USD = [4.16, -2.36, 7.86, 23.97, -9.41, 26.6, 16.25, 18.54, -18.36, 22.2, 17.49, 22.34];
const GOLD_USD = [1222, 1201, 1076, 1157, 1264, 1250, 1479, 1858, 1790, 1798, 2026, 2648, 4309];
const KES = [86.12, 87.92, 98.18, 101.5, 103.41, 101.3, 101.99, 106.45, 109.64, 117.87, 139.85, 134.82, 129.3];
export const HISTORY: Record<Asset, number[]> = {
  cash: YEARS.map(() => ASSET.cash.growth), nse: NASI.map((x) => x / 100),
  world: WORLD_USD.map((x, i) => (1 + x / 100) * (KES[i + 1] / KES[i]) - 1), gold: YEARS.map((_, i) => (GOLD_USD[i + 1] / GOLD_USD[i]) * (KES[i + 1] / KES[i]) - 1),
};
export const PLANS: { id: PlanId; name: string; sub: string; weights: Weights }[] = [
  { id: "safe", name: "Keep it safe", sub: "Interest only", weights: { cash: 1, nse: 0, world: 0, gold: 0 } },
  { id: "careful", name: "Careful", sub: "Mostly interest, some growth", weights: { cash: 0.7, nse: 0.1, world: 0.1, gold: 0.1 } },
  { id: "balanced", name: "Balanced", sub: "Growth with a cushion", weights: { cash: 0.4, nse: 0.25, world: 0.25, gold: 0.1 } },
  { id: "growth", name: "Growth", sub: "Mostly shares", weights: { cash: 0.15, nse: 0.35, world: 0.4, gold: 0.1 } },
];
export type When = "0" | "1" | "3" | "7"; export type Nerve = "sell" | "unsure" | "hold";
/** Time sets the most risk that makes sense; the reaction to a fall can only lower it. */
export function matchPlan(when: When, nerve: Nerve): { id: PlanId; reason: string } {
  const top = { "0": 0, "1": 1, "3": 2, "7": 3 }[when], cap = nerve === "sell" ? Math.max(0, top - 1) : nerve === "unsure" ? Math.min(top, 2) : top;
  const time = { "0": "You need the money within a year, and shares can fall and stay down for longer than that.", "1": "One to three years is a short time for shares to recover from a fall, so most of the money stays in interest.", "3": "Three to seven years gives shares some time to recover, so about half the money can aim for growth.", "7": "With seven years or more, there is time to ride out bad years, so most of the money can aim for growth." }[when];
  return { id: PLANS[cap].id, reason: cap < top ? `${time} Because a fall would worry you, this is one step safer.` : time };
}
/**
 * Large companies from different sectors, each on the exchange for at least a year, so the pick follows size and not opinion.
 * Company sizes: Mansa Markets, 24 December 2026.
 */
export const BASKET = [{ ticker: "SCOM", sector: "Telecoms", usdBn: 9.32 }, { ticker: "EQTY", sector: "Banking", usdBn: 2.22 }, { ticker: "EABL", sector: "Drinks", usdBn: 1.61 }, { ticker: "KEGN", sector: "Energy", usdBn: 0.48 }, { ticker: "BRIT", sector: "Insurance", usdBn: 0.24 }] as const;
export const WORLD_FUND = "SMWF", GOLD_FUND = "GLD";
/** Official closing prices one year earlier: NSE daily price list, 24 December 2025. Suspended and untraded shares are left out. */
export const YEAR_AGO_DATE = "2025-12-24";
export const YEAR_AGO: Record<string, number> = { EGAD: 20.25, KUKZ: 414.75, KAPC: 228.5, SASN: 17.95, WTK: 150, CGEN: 51, ABSA: 23, BKG: 42, DTK: 114, EQTY: 65.75, HFCK: 10, IMH: 42.4, KCB: 62.5, NCBA: 83, SBIC: 197.25, SCBK: 300, COOP: 23.7, EVRD: 1.32, XPRS: 6.72, KQ: 3.47, LKL: 2.88, NBV: 1.43, NMG: 12.95, SMER: 13.15, SGL: 5.54, TPSE: 15.9, UCHM: 0.79, SCAN: 2.6, CRWN: 50.5, PORT: 73.75, KEGN: 9.16, KPLC: 13.1, TOTL: 37.1, UMME: 7.92, BRIT: 8.98, CIC: 4.67, JUB: 329.75, KNRE: 3.01, LBTY: 10.05, SLAM: 8.64, CTUM: 13.05, HAFR: 1.19, OCH: 8.14, NSE: 20, BOC: 129, BAT: 459, CARB: 29.8, EABL: 268, FTGH: 1.59, UNGA: 24, SKL: 7.84, SCOM: 27.95, GLD: 5405, SMWF: 847, NASI: 183.98 };
/** Well-known funds and companies followed for everyone, so their performance is always available. */
export const GLOBAL_WATCH = ["VT", "VOO", "QQQ", "SCHD", "VWO", "BND", "AAPL", "MSFT", "NVDA", "GOOGL", "AMZN"];

export interface Line { asset: Asset; ticker?: string; units?: number; price?: number; amount: number; cost: number }
export interface Built { lines: Line[]; amounts: Weights; invested: number; costs: number; notes: string[] }
/** Turns target weights into whole shares that the amount can really buy. Whatever cannot be placed stays in the money market fund. */
export function build(amount: number, weights: Weights, prices: Record<string, number | null | undefined>): Built {
  const lines: Line[] = [], notes: string[] = []; let spent = 0;
  const buy = (asset: Asset, ticker: string, units: number, price: number) => { const v = units * price, cost = v * ASSET[asset].cost; lines.push({ asset, ticker, units, price, amount: v, cost }); spent += v + cost; };
  const pool = (asset: Asset, tickers: readonly string[]) => {
    const slice = amount * weights[asset]; if (!slice) return; const f = 1 + ASSET[asset].cost, have = tickers.filter((t) => Number(prices[t]) > 0);
    if (!have.length) { const v = slice / f; lines.push({ asset, amount: v, cost: slice - v }); spent += slice; notes.push(`${ASSET[asset].name}: no current price is available, so the number to buy cannot be shown.`); return; }
    const n = new Map(have.map((t) => [t, 0])); let left = slice; const each = slice / have.length;
    for (const t of have) { const k = Math.floor(each / (prices[t]! * f)); n.set(t, k); left -= k * prices[t]! * f; }
    // Leftover shillings go to whichever affordable share is furthest below its equal part.
    for (;;) { const t = have.filter((x) => prices[x]! * f <= left + 1e-9).sort((a, b) => n.get(a)! * prices[a]! - n.get(b)! * prices[b]!)[0]; if (!t) break; n.set(t, n.get(t)! + 1); left -= prices[t]! * f; }
    for (const t of have) if (n.get(t)) buy(asset, t, n.get(t)!, prices[t]!);
    if (![...n.values()].some(Boolean)) notes.push(`${ASSET[asset].name}: this part would be KSh ${Math.floor(slice).toLocaleString("en-KE")}, but the cheapest unit costs KSh ${Math.ceil(Math.min(...have.map((t) => prices[t]! * f))).toLocaleString("en-KE")} with fees. That money stays in the money market fund.`);
  };
  pool("nse", BASKET.map((b) => b.ticker)); pool("world", [WORLD_FUND]); pool("gold", [GOLD_FUND]);
  const cash = Math.max(0, amount - spent); if (cash > 0.005) lines.unshift({ asset: "cash", amount: cash, cost: 0 });
  const amounts: Weights = { cash: 0, nse: 0, world: 0, gold: 0 }; for (const l of lines) amounts[l.asset] += l.amount;
  const costs = lines.reduce((a, l) => a + l.cost, 0); return { lines, amounts, invested: amount - costs, costs, notes };
}
const Z = 1.2815515655;
/** Standard normal cumulative probability (Abramowitz and Stegun 7.1.26). */
export function normCdf(x: number): number { const z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.3275911 * z), e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z); return x >= 0 ? (1 + e) / 2 : (1 - e) / 2; }
export const mixHistory = (w: Weights) => YEARS.map((_, i) => (Object.keys(w) as Asset[]).reduce((a, k) => a + w[k] * HISTORY[k][i], 0));
export interface Point { years: number; paid: number; paidReal: number; poor: number; middle: number; good: number; real: number; lossChance: number }
export interface Projection { points: Point[]; growth: number; worst: { year: number; pct: number }; best: { year: number; pct: number } }
export const HORIZONS = [0.25, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
/** One in ten outcomes falls below `poor`, and one in ten rises above `good`. The spread widens with time, because the long-run growth rate is itself uncertain.
 * Monthly payments join the same mix at the end of each month, at the same buying cost. Their total is fitted to a lognormal by its mean and variance; one payment alone is exact. */
export function project(paidIn: number, amounts: Weights, monthly = 0, horizons = HORIZONS): Projection {
  const invested = Object.values(amounts).reduce((a, b) => a + b, 0), w = Object.fromEntries(Object.entries(amounts).map(([k, v]) => [k, invested ? v / invested : 0])) as Weights;
  const g = (Object.keys(w) as Asset[]).reduce((a, k) => a + w[k] * ASSET[k].growth, 0), mu = Math.log(1 + g), h = mixHistory(w), logs = h.map((x) => Math.log(1 + x)), m = logs.reduce((a, b) => a + b, 0) / logs.length, v = logs.reduce((a, b) => a + (b - m) ** 2, 0) / (logs.length - 1);
  const drift = v / logs.length + (w.cash * CASH_RATE_SD) ** 2, each = paidIn ? (monthly * invested) / paidIn : 0;
  const points = horizons.map((t) => {
    // Every payment with the time it has left to grow, longest first.
    const n = each ? Math.round(t * 12) : 0, pay = [{ x: invested, r: t }, ...Array.from({ length: n }, (_, i) => ({ x: each, r: t - (i + 1) / 12 }))].map((p) => ({ ...p, mean: p.x * Math.exp(mu * p.r + (v * p.r + drift * p.r * p.r) / 2) }));
    const m1 = pay.reduce((a, p) => a + p.mean, 0); let m2 = 0;
    for (let i = 0; i < pay.length; i++) for (let j = i; j < pay.length; j++) m2 += (i === j ? 1 : 2) * pay[i].mean * pay[j].mean * Math.exp(v * pay[j].r + drift * pay[i].r * pay[j].r);
    const s2 = Math.max(0, Math.log(m2 / (m1 * m1))), sd = Math.sqrt(s2), c = Math.log(m1) - s2 / 2, at = (z: number) => (m1 ? Math.exp(c + z * sd) : 0), paid = paidIn + monthly * n;
    return { years: t, paid, paidReal: paidIn + Array.from({ length: n }, (_, i) => monthly / (1 + INFLATION) ** ((i + 1) / 12)).reduce((a, b) => a + b, 0), poor: at(-Z), middle: at(0), good: at(Z), real: at(0) / (1 + INFLATION) ** t, lossChance: m1 && sd ? normCdf((Math.log(paid) - c) / sd) : 0 };
  });
  const pick = (f: (...x: number[]) => number) => { const x = f(...h), i = h.indexOf(x); return { year: YEARS[i], pct: x * 100 }; };
  return { points, growth: g * 100, worst: pick(Math.min), best: pick(Math.max) };
}
export const SOURCES: { what: string; name: string; url: string }[] = [
  { what: "Nairobi index, share prices and the 2025 list", name: "Nairobi Securities Exchange", url: "https://www.nse.co.ke/" },
  { what: "Index closes for 2023 and 2024", name: "NSE annual report 2024", url: "https://www.nse.co.ke/wp-content/uploads/NSE-Plc-2024-Integrated-Annual-Report-and-Financial-Statements-1.pdf" },
  { what: "Index changes 2016 to 2023. 2021 is worked out from closing levels, because published figures differ", name: "Cytonn annual reviews", url: "https://cytonnreport.com/research/cytonn-annual-markets-review-2022" },
  { what: "World share returns", name: "MSCI ACWI factsheets", url: "https://www.msci.com/documents/10199/a71b65b5-d0ea-4b5c-a709-24b1213bc3c5" },
  { what: "Gold prices", name: "World Bank, via DataHub", url: "https://datahub.io/core/gold-prices" },
  { what: "Inflation and exchange rates", name: "World Bank", url: "https://data.worldbank.org/country/kenya" },
  { what: "Treasury minimums", name: "Central Bank of Kenya", url: "https://www.centralbank.go.ke/securities/treasury-bills/" },
  { what: "Fund yields and the KSh 100 minimum", name: "Business Radar", url: "https://businessradar.co.ke/ziidi-money-market-fund/" },
  { what: "Highest cost of buying shares from January 2027", name: "Business Radar", url: "https://businessradar.co.ke/cdsc-levy-nse-share-trades-2027/" },
];
