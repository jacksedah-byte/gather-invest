import type { Statement } from "../../finance/fundamentals";
import { getJson } from "../http";
import { ProviderError, US_EXCHANGES, type MarketDataProvider } from "../types";
/** SEC EDGAR XBRL "company facts": figures exactly as filed. The SEC requires a contact in the User-Agent (SEC_USER_AGENT). */
interface Fact { start?: string; end: string; val: number; fy: number; fp: string; form: string; filed: string; accn: string }
export interface CompanyFacts { facts: Record<string, Record<string, { units: Record<string, Fact[]> }>> }
type Field = Exclude<keyof Statement, "periodEnd" | "periodType" | "currency" | "source" | "sourceUrl" | "filedAt">;
const TAGS: Partial<Record<Field, string[]>> = {
  revenue: ["Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "RevenueFromContractWithCustomerIncludingAssessedTax", "SalesRevenueNet"],
  grossProfit: ["GrossProfit"], operatingIncome: ["OperatingIncomeLoss"], netIncome: ["NetIncomeLoss", "ProfitLoss"], eps: ["EarningsPerShareDiluted", "EarningsPerShareBasic"],
  interestExpense: ["InterestExpense", "InterestExpenseNonoperating", "InterestExpenseDebt"], taxExpense: ["IncomeTaxExpenseBenefit"],
  pretaxIncome: ["IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest", "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments"],
  depreciation: ["DepreciationDepletionAndAmortization", "DepreciationAmortizationAndAccretionNet", "DepreciationAndAmortization"],
  totalAssets: ["Assets"], totalLiabilities: ["Liabilities"], equity: ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"],
  currentAssets: ["AssetsCurrent"], currentLiabilities: ["LiabilitiesCurrent"], cash: ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"],
  operatingCashFlow: ["NetCashProvidedByUsedInOperatingActivities"], capex: ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"], dividendsPerShare: ["CommonStockDividendsPerShareDeclared"],
};
const INSTANT = new Set<Field>(["totalAssets", "totalLiabilities", "equity", "currentAssets", "currentLiabilities", "cash"]);
export function parseCompanyFacts(cf: CompanyFacts, cik: string): { statements: Statement[]; shares?: { value: number; asOf: string } } {
  const g = cf.facts["us-gaap"] ?? {};
  /** Annual facts by period end; the latest filing wins, so restatements replace originals. */
  const annual = (tag: string, instant: boolean) => {
    const out = new Map<string, Fact>(), units = g[tag]?.units ?? {}, arr = units.USD ?? units["USD/shares"] ?? [];
    for (const f of arr) {
      if (!/^10-K/.test(f.form)) continue;
      if (!instant) { const days = f.start ? (Date.parse(f.end) - Date.parse(f.start)) / 864e5 : 0; if (days < 340 || days > 380) continue; }
      const cur = out.get(f.end); if (!cur || f.filed > cur.filed) out.set(f.end, f);
    }
    return out;
  };
  const maps = {} as Record<Field, Map<string, Fact>[]>;
  for (const [k, tags] of Object.entries(TAGS) as [Field, string[]][]) maps[k] = tags.map((t) => annual(t, INSTANT.has(k)));
  const ends = new Set<string>(); for (const m of [...maps.revenue, ...maps.netIncome]) for (const e of m.keys()) ends.add(e);
  // Total revenue is preferred over contract revenue, which omits items such as interest and premiums. A tag the company
  // still uses in its latest year goes first, so that growth compares like with like when a company changes tags.
  const last = [...ends].sort().at(-1); if (last) maps.revenue.sort((a, b) => Number(b.has(last)) - Number(a.has(last)));
  const at = (tag: string, e: string) => annual(tag, true).get(e)?.val;
  const statements = [...ends].sort().reverse().slice(0, 10).map((e) => {
    const s: Statement = { periodEnd: e, periodType: "FY", currency: "USD", source: "SEC EDGAR", sourceUrl: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=10-K` };
    for (const k of Object.keys(TAGS) as Field[]) for (const m of maps[k]) { const f = m.get(e); if (f) { s[k] = f.val; if (!s.filedAt || f.filed > s.filedAt) s.filedAt = f.filed; break; } }
    // Total debt = non-current + current borrowings. Left undefined unless a non-current or combined figure was reported.
    const combined = at("LongTermDebt", e), nonCurrent = at("LongTermDebtNoncurrent", e), short = (at("ShortTermBorrowings", e) ?? 0) + (at("CommercialPaper", e) ?? 0);
    if (nonCurrent != null) s.totalDebt = nonCurrent + (at("LongTermDebtCurrent", e) ?? 0) + short; else if (combined != null) s.totalDebt = combined + short;
    return s;
  });
  const sh = cf.facts.dei?.EntityCommonStockSharesOutstanding?.units.shares ?? [], latest = sh.reduce<Fact | undefined>((a, f) => (!a || f.end > a.end ? f : a), undefined);
  // Companies with several share classes report several values for one date; a single one would understate the count.
  const same = latest ? new Set(sh.filter((f) => f.end === latest.end && f.accn === latest.accn).map((f) => f.val)) : new Set();
  return { statements, shares: latest && same.size === 1 ? { value: latest.val, asOf: latest.end } : undefined };
}
export const secHeaders = () => ({ "User-Agent": process.env.SEC_USER_AGENT ?? "" });
export const edgar: MarketDataProvider = {
  id: "edgar", name: "SEC EDGAR", site: "https://www.sec.gov/search-filings/edgar-application-programming-interfaces",
  coverage: "Financial statements of US-listed companies filing 10-K, and the US company directory.", limits: "10 requests per second; contact User-Agent required.", licence: "Public domain.",
  supports: (s, c) => c === "fundamentals" && US_EXCHANGES.includes(s.exchange) && s.assetClass === "EQUITY" && !!s.cik,
  async fundamentals(s) {
    if (!s.cik) throw new ProviderError("edgar", "No CIK on record; run the US directory import first", "not_found");
    const cik = s.cik.padStart(10, "0");
    return parseCompanyFacts(await getJson<CompanyFacts>("edgar", `https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, secHeaders()), cik);
  },
};
