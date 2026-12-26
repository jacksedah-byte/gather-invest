import { afterEach, describe, expect, it, vi } from "vitest";
import { easter, holidaysFor, lastCompletedSession, marketStatus } from "@/lib/market/calendar";
import { closeInstant } from "@/lib/market/close";
import { freshness } from "@/lib/market/freshness";
import { evaluateAlert } from "@/lib/market/alerts";
import { sentiment } from "@/lib/market/sentiment";
import { unchanged } from "@/lib/market/ingest";
import { indexTicker, MANSA_SOURCE, mansa, nseIndices, nseStocks } from "@/lib/market/providers/mansa";
import { alphavantage, eodhd, finnhub, fmp, fred, twelvedata } from "@/lib/market/providers";
import { parseCompanyFacts } from "@/lib/market/providers/edgar";
import { redact } from "@/lib/market/http";
const at = (s: string) => new Date(s), st = (x: string, s: string) => marketStatus(x, at(s)).state;
describe("market status", () => {
  it("NSE closes at 15:00 until 3 Jan 2027 and 16:00 from 4 Jan 2027 (EAT)", () => { expect(st("NSE", "2026-12-23T12:30:00Z")).toBe("CLOSED"); expect(st("NSE", "2026-12-23T11:59:00Z")).toBe("OPEN"); expect(st("NSE", "2027-01-04T12:30:00Z")).toBe("OPEN"); expect(st("NSE", "2026-12-23T06:10:00Z")).toBe("PRE_MARKET"); });
  it("weekends and holidays", () => { expect(st("NSE", "2026-12-26T09:00:00Z")).toBe("WEEKEND"); expect(st("NSE", "2026-12-25T09:00:00Z")).toBe("HOLIDAY"); expect(marketStatus("NSE", at("2027-03-10T09:00:00Z"), [{ date: "2027-03-10", name: "Idd-ul-Fitr" }]).reason).toBe("Idd-ul-Fitr"); });
  it("US daylight saving", () => { expect(st("NYSE", "2026-07-01T13:45:00Z")).toBe("OPEN"); expect(st("NYSE", "2026-12-01T13:45:00Z")).toBe("PRE_MARKET"); expect(st("NYSE", "2026-12-01T21:30:00Z")).toBe("AFTER_HOURS"); });
  it("matches the published 2027 NYSE calendar", () => { const h = holidaysFor("NYSE", 2027); expect(h.filter((x) => !x.closeTime).map((x) => x.date)).toEqual(["2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24"]); expect(h.filter((x) => x.closeTime).map((x) => x.date)).toEqual(["2027-11-26"]); });
  it("early close, lunch break, unknown exchange", () => { expect(st("NYSE", "2026-12-24T18:30:00Z")).not.toBe("OPEN"); expect(st("TSE", "2026-12-01T03:00:00Z")).toBe("BREAK"); expect(st("XXXX", "2026-12-01T03:00:00Z")).toBe("UNAVAILABLE"); expect(marketStatus("TSE", at("2026-12-01T03:00:00Z")).holidaysVerified).toBe(false); });
  it("easter and UK substitutes", () => { expect(easter(2026)).toBe("2026-04-05"); expect(holidaysFor("LSE", 2026).map((h) => h.date)).toContain("2026-12-28"); });
  it("last completed session skips holidays", () => { expect(lastCompletedSession("NSE", at("2026-12-26T09:00:00Z"))).toBe("2026-12-24"); expect(closeInstant("NSE", "2026-12-24").toISOString()).toBe("2026-12-24T12:00:00.000Z"); expect(closeInstant("NYSE", "2026-07-01").toISOString()).toBe("2026-07-01T20:00:00.000Z"); });
});
describe("freshness", () => {
  const now = at("2026-12-23T10:00:00Z"), f = (dataType: "REALTIME" | "DELAYED" | "EOD" | "DEMO", ts: string) => freshness({ dataType, dataTs: at(ts), exchange: "NSE" }, now);
  it("never calls delayed data live", () => { expect(f("REALTIME", "2026-12-23T09:59:30Z")).toBe("LIVE"); expect(f("DELAYED", "2026-12-23T09:59:30Z")).toBe("DELAYED"); expect(f("REALTIME", "2026-12-23T09:30:00Z")).toBe("DELAYED"); });
  it("end of day, stale, missing, demo", () => { expect(f("EOD", "2026-12-22T12:00:00Z")).toBe("END-OF-DAY"); expect(f("EOD", "2026-12-18T12:00:00Z")).toBe("HISTORICAL"); expect(freshness(null)).toBe("UNAVAILABLE"); expect(f("DEMO", "2026-12-23T09:59:59Z")).toBe("DEMO"); expect(freshness({ dataType: "REALTIME", dataTs: at("2026-12-26T08:59:30Z"), exchange: "NSE" }, at("2026-12-26T09:00:00Z"))).not.toBe("LIVE"); });
});
describe("alerts", () => {
  const s = { price: 105, previousClose: 100, currency: "KES", tradingDay: "2026-12-23", volume: 900, avgVolume30: 300, high52: 104, low52: 50, events: [{ kind: "DIVIDEND" as const, id: "d1", text: "x", at: at("2026-12-22") }] }, c = at("2026-12-01");
  it("fires once per observation day", () => { expect(evaluateAlert({ type: "PRICE_ABOVE", threshold: 105, createdAt: c }, s)?.key).toBe("2026-12-23"); expect(evaluateAlert({ type: "PRICE_ABOVE", threshold: 105, createdAt: c, lastKey: "2026-12-23" }, s)).toBeNull(); expect(evaluateAlert({ type: "PCT_UP", threshold: 6, createdAt: c }, s)).toBeNull(); expect(evaluateAlert({ type: "VOLUME_SPIKE", threshold: 3, createdAt: c }, s)).not.toBeNull(); expect(evaluateAlert({ type: "HIGH_52W", createdAt: c }, s)).not.toBeNull(); });
  it("ignores events older than the alert", () => { expect(evaluateAlert({ type: "DIVIDEND", createdAt: at("2026-12-23") }, s)).toBeNull(); expect(evaluateAlert({ type: "DIVIDEND", createdAt: c }, s)?.key).toBe("d1"); });
  it("sentiment handles negation", () => { expect(sentiment("Profit surges to record").label).toBe("positive"); expect(sentiment("No growth").label).toBe("negative"); expect(sentiment("Board meets").label).toBe("neutral"); });
});
describe("providers (documented response shapes, mocked network)", () => {
  afterEach(() => vi.unstubAllGlobals());
  const mock = (b: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(b), { status })));
  const s = { id: "1", ticker: "AAPL", exchange: "NASDAQ", currency: "USD", assetClass: "EQUITY", symbols: {} };
  it("finnhub: delayed unless entitled; unknown symbol is an error, not a zero", async () => { mock({ c: 10, pc: 9, o: 9, h: 11, l: 8, t: 1790000000 }); expect((await finnhub.quote!(s, false)).dataType).toBe("DELAYED"); mock({ c: 0, pc: 0, o: 0, h: 0, l: 0, t: 0 }); await expect(finnhub.quote!(s, false)).rejects.toThrow(/not found/); });
  it("twelve data and FMP", async () => { mock({ values: [{ datetime: "2026-12-22", close: "10.5", volume: "0" }, { datetime: "2026-12-21", close: "0" }] }); expect(await twelvedata.history!(s, "a", "b")).toEqual([expect.objectContaining({ date: "2026-12-22", close: 10.5, volume: undefined, splitAdjusted: true })]); mock({ code: 429, message: "limit" }); await expect(twelvedata.quote!(s, false)).rejects.toMatchObject({ kind: "rate_limit" }); mock([]); await expect(fmp.quote!(s, false)).rejects.toThrow(); });
  it("alpha vantage limit message is a failure", async () => { mock({ Information: "limit" }); await expect(alphavantage.quote!(s, false)).rejects.toMatchObject({ kind: "rate_limit" }); });
  it("NSE goes only to providers that document it", () => { const k = { ...s, exchange: "NSE", ticker: "SCOM", currency: "KES" }; expect([finnhub, twelvedata, fmp, alphavantage, fred].some((p) => p.supports(k, "history") || p.supports(k, "quote"))).toBe(false); expect(eodhd.supports(k, "history")).toBe(false); expect(mansa.supports(k, "quote")).toBe(false); });
  it("Mansa: Nairobi closes are dated to the last completed session, never live", async () => {
    const row = (o = {}) => ({ ticker: "SCOM", price: 33.75, change: -0.05, change_pct: -0.1479, volume: 701373, currency: "KES", updated_at: "2026-12-25T15:01:00Z", ...o }), now = at("2026-12-26T10:00:00Z");
    mock({ success: true, data: [row(), row({ ticker: "HALT", price: null })] }); const r = await nseStocks([], now); expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ ticker: "SCOM", session: "2026-12-24", quote: { price: 33.75, previousClose: 33.8, dataType: "EOD", dataTs: new Date("2026-12-24T12:00:00Z") } });
    expect(freshness({ ...r[0].quote, exchange: "NSE" }, now)).toBe("END-OF-DAY");
    mock({ success: true, data: [row({ updated_at: "2026-12-23T09:00:00Z" })] }); expect((await nseStocks([], now))[0].session).toBe("2026-12-22");
    mock({ success: true, data: [row({ updated_at: undefined })] }); await expect(nseStocks([], now)).rejects.toThrow(/No update time/);
    mock({ success: true, data: [{ code: "NASI", name: "NSE All Share Index", value: 234.84, change_pct: 0.36, currency: "KES", updated_at: "2026-12-24T15:01:00Z" }] }); expect((await nseIndices([], now))[0]).toMatchObject({ ticker: "NASI", quote: { price: 234.84 } });
    expect([indexTicker("N20I", "NSE 20 Share Index"), indexTicker("NSE25", ""), indexTicker("X", "Banking")]).toEqual(["NSE20", "NSE25", undefined]);
  });
  it("Mansa: shares outside the checked list are dated one session back, across weekends and holidays", async () => {
    const r = (ticker: string, updated_at: string, o = {}) => ({ ticker, price: 329.75, change: 0.25, volume: 11047, currency: "KES", updated_at, ...o });
    mock({ success: true, data: [r("SCBK", "2026-12-25T15:01:00Z"), r("ARM", "2026-12-25T15:01:00Z", { change: null, volume: null })] }); const a = await nseStocks([], at("2026-12-26T10:00:00Z"));
    expect(a).toHaveLength(1); expect(a[0]).toMatchObject({ session: "2026-12-23", quote: { volume: undefined, previousClose: 329.5 } }); expect(freshness({ ...a[0].quote, exchange: "NSE" }, at("2026-12-26T10:00:00Z"))).toBe("HISTORICAL");
    mock({ success: true, data: [r("SCBK", "2026-12-28T15:01:00Z")] }); expect((await nseStocks([], at("2026-12-28T16:00:00Z")))[0].session).toBe("2026-12-24");
  });
  it("Mansa: a repeated session keeps its stored date", () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ ticker: `T${i}`, index: false, session: "2026-12-24", quote: { price: 10 + i, volume: 100 + i, currency: "KES", dataTs: at("2026-12-24T12:00:00Z"), dataType: "EOD" as const } })), old = at("2026-12-23T12:00:00Z");
    const stored = (d: number) => new Map(items.map((i) => [i.ticker, { price: i.quote.price + d, volume: i.quote.volume, data_ts: old, source: MANSA_SOURCE }]));
    expect(unchanged(items, stored(0))[0].quote.dataTs).toEqual(old); expect(unchanged(items, stored(1))[0].quote.dataTs).toEqual(items[0].quote.dataTs);
  });
  it("keys are redacted from errors", () => expect(redact("https://x?token=SECRET&api_token=S2&apikey=S3")).not.toMatch(/SECRET|S2|S3/));
  it("EDGAR: annual facts only, latest filing wins, multi-class share counts rejected", () => {
    const f = (end: string, val: number, filed: string, start?: string, form = "10-K") => ({ start, end, val, fy: 2025, fp: "FY", form, filed, accn: "a" });
    const r = parseCompanyFacts({ facts: { "us-gaap": { Revenues: { units: { USD: [f("2025-12-31", 100, "2026-02-01", "2025-01-01"), f("2025-12-31", 110, "2027-02-01", "2025-01-01"), f("2025-12-31", 30, "2026-02-01", "2025-10-01"), f("2025-09-30", 70, "2025-10-01", "2025-01-01", "10-Q")] } }, LongTermDebtNoncurrent: { units: { USD: [f("2025-12-31", 40, "2026-02-01")] } } }, dei: { EntityCommonStockSharesOutstanding: { units: { shares: [f("2026-01-15", 5, "2026-02-01"), f("2026-01-15", 9, "2026-02-01")] } } } } }, "1");
    expect(r.statements).toHaveLength(1); expect(r.statements[0]).toMatchObject({ revenue: 110, totalDebt: 40 }); expect(r.statements[0].netIncome).toBeUndefined(); expect(r.shares).toBeUndefined();
  });
});
