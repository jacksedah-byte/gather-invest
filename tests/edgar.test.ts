import { expect, it } from "vitest";
import { parseCompanyFacts } from "@/lib/market/providers/edgar";
const f = (y: number, val: number) => ({ start: `${y}-01-01`, end: `${y}-12-31`, val, fy: y, fp: "FY", form: "10-K", filed: `${y + 1}-02-01`, accn: `a${y}` });
const rev = (tags: Record<string, ReturnType<typeof f>[]>) => parseCompanyFacts({ facts: { "us-gaap": Object.fromEntries(Object.entries(tags).map(([k, v]) => [k, { units: { USD: v } }])) } }, "1").statements.map((s) => s.revenue);
const C = "RevenueFromContractWithCustomerExcludingAssessedTax";
it("uses total revenue, not only contract revenue", () => expect(rev({ [C]: [f(2024, 90), f(2025, 95)], Revenues: [f(2024, 100), f(2025, 110)] })).toEqual([110, 100]));
it("keeps to the tag used in the latest year", () => expect(rev({ [C]: [f(2024, 90), f(2025, 95)], Revenues: [f(2024, 100)] })).toEqual([95, 90]));
it("falls back for years the current tag does not cover", () => expect(rev({ [C]: [f(2025, 95)], Revenues: [f(2024, 100)] })).toEqual([95, 100]));
