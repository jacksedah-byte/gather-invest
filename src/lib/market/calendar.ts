/**
 * Market-status engine. Works from published session times and holiday rules in each exchange's own time zone,
 * so daylight saving is handled by the IANA database. Status is schedule-based; it is not a live exchange feed.
 */
export type MarketState = "OPEN" | "CLOSED" | "PRE_MARKET" | "AFTER_HOURS" | "BREAK" | "HOLIDAY" | "WEEKEND" | "SUSPENDED" | "UNAVAILABLE";
export const STATE_LABEL: Record<MarketState, string> = { OPEN: "Open", CLOSED: "Closed", PRE_MARKET: "Pre-market", AFTER_HOURS: "After-hours", BREAK: "Midday break", HOLIDAY: "Trading holiday", WEEKEND: "Weekend", SUSPENDED: "Trading suspended", UNAVAILABLE: "Status unavailable" };
interface Session { from?: string; to?: string; pre?: [string, string]; regular: [string, string][]; post?: [string, string] }
export interface Holiday { date: string; name: string; closeTime?: string | null }
interface Cal { tz: string; sessions: Session[]; holidays: ((year: number) => Holiday[]) | null; note?: string }

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const dow = (s: string) => new Date(s + "T00:00:00Z").getUTCDay();
const add = (s: string, n: number) => new Date(Date.parse(s + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const nth = (y: number, m: number, wd: number, n: number) => { const f = iso(y, m, 1); return add(f, ((wd - dow(f) + 7) % 7) + 7 * (n - 1)); };
const last = (y: number, m: number, wd: number) => { const e = add(iso(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, 1), -1); return add(e, -((dow(e) - wd + 7) % 7)); };
export function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 19 * l) / 433), mo = Math.floor((h + l - 7 * m + 90) / 25);
  return iso(y, mo, (h + l - 7 * m + 33 * mo + 19) % 32);
}
const us = (y: number): Holiday[] => {
  const obs = (d: string) => (dow(d) === 6 ? add(d, -1) : dow(d) === 0 ? add(d, 1) : d);
  const h: Holiday[] = [];
  if (dow(iso(y, 1, 1)) !== 6) h.push({ date: obs(iso(y, 1, 1)), name: "New Year's Day" }); // Saturday New Year's Day is not observed
  h.push({ date: nth(y, 1, 1, 3), name: "Martin Luther King Jr. Day" }, { date: nth(y, 2, 1, 3), name: "Washington's Birthday" }, { date: add(easter(y), -2), name: "Good Friday" },
    { date: last(y, 5, 1), name: "Memorial Day" }, { date: obs(iso(y, 6, 19)), name: "Juneteenth" }, { date: obs(iso(y, 7, 4)), name: "Independence Day" },
    { date: nth(y, 9, 1, 1), name: "Labor Day" }, { date: nth(y, 11, 4, 4), name: "Thanksgiving" }, { date: obs(iso(y, 12, 25)), name: "Christmas Day" },
    { date: add(nth(y, 11, 4, 4), 1), name: "Day after Thanksgiving (early close)", closeTime: "13:00" });
  for (const [d, n] of [[iso(y, 7, 3), "Independence Day eve (early close)"], [iso(y, 12, 24), "Christmas Eve (early close)"]]) if (dow(d) >= 1 && dow(d) <= 4) h.push({ date: d, name: n, closeTime: "13:00" });
  return h;
};
const uk = (y: number): Holiday[] => {
  const e = easter(y), x = dow(iso(y, 12, 25)), ny = iso(y, 1, 1), h: Holiday[] = [
    { date: dow(ny) === 6 ? add(ny, 2) : dow(ny) === 0 ? add(ny, 1) : ny, name: "New Year's Day" }, { date: add(e, -2), name: "Good Friday" }, { date: add(e, 1), name: "Easter Monday" },
    { date: nth(y, 5, 1, 1), name: "Early May bank holiday" }, { date: last(y, 5, 1), name: "Spring bank holiday" }, { date: last(y, 8, 1), name: "Summer bank holiday" },
    { date: iso(y, 12, x === 6 || x === 0 ? 27 : 25), name: "Christmas Day" }, { date: iso(y, 12, x === 5 || x === 6 ? 28 : 26), name: "Boxing Day" }];
  for (const d of [iso(y, 12, 24), iso(y, 12, 31)]) if (dow(d) % 6 !== 0) h.push({ date: d, name: "Half day", closeTime: "12:30" });
  return h;
};
const ke = (y: number): Holiday[] => {
  const e = easter(y), sun = (d: string) => (dow(d) === 0 ? add(d, 1) : d); // Public Holidays Act: Sunday holidays move to Monday
  return [{ date: sun(iso(y, 1, 1)), name: "New Year's Day" }, { date: add(e, -2), name: "Good Friday" }, { date: add(e, 1), name: "Easter Monday" }, { date: sun(iso(y, 5, 1)), name: "Labour Day" },
    { date: sun(iso(y, 6, 1)), name: "Madaraka Day" }, { date: sun(iso(y, 10, 10)), name: "Mazingira Day" }, { date: sun(iso(y, 10, 20)), name: "Mashujaa Day" }, { date: sun(iso(y, 12, 12)), name: "Jamhuri Day" },
    { date: sun(iso(y, 12, 25)), name: "Christmas Day" }, { date: sun(iso(y, 12, 26)), name: "Boxing Day" }];
};
const de = (y: number): Holiday[] => { const e = easter(y); return [{ date: iso(y, 1, 1), name: "New Year's Day" }, { date: add(e, -2), name: "Good Friday" }, { date: add(e, 1), name: "Easter Monday" }, { date: iso(y, 5, 1), name: "Labour Day" }, { date: iso(y, 12, 24), name: "Christmas Eve" }, { date: iso(y, 12, 25), name: "Christmas Day" }, { date: iso(y, 12, 26), name: "Boxing Day" }, { date: iso(y, 12, 31), name: "New Year's Eve" }]; };

const US: Cal = { tz: "America/New_York", sessions: [{ pre: ["04:00", "09:30"], regular: [["09:30", "16:00"]], post: ["16:00", "20:00"] }], holidays: us };
export const CALENDARS: Record<string, Cal> = {
  NSE: { tz: "Africa/Nairobi", holidays: ke, note: "Idd-ul-Fitr and other gazetted holidays are announced at short notice; an administrator adds them.",
    // Close moves from 15:00 to 16:00 on 4 January 2027 (CMA-approved extension).
    sessions: [{ to: "2027-01-03", pre: ["09:00", "09:30"], regular: [["09:30", "15:00"]] }, { from: "2027-01-04", pre: ["09:00", "09:30"], regular: [["09:30", "16:00"]] }] },
  NYSE: US, NASDAQ: US, ARCA: US, BATS: US, AMEX: US,
  LSE: { tz: "Europe/London", sessions: [{ regular: [["08:00", "16:30"]] }], holidays: uk },
  XETRA: { tz: "Europe/Berlin", sessions: [{ regular: [["09:00", "17:30"]] }], holidays: de },
  TSE: { tz: "Asia/Tokyo", sessions: [{ regular: [["09:00", "11:30"], ["12:30", "15:30"]] }], holidays: null },
  HKEX: { tz: "Asia/Hong_Kong", sessions: [{ regular: [["09:30", "12:00"], ["13:00", "16:00"]] }], holidays: null },
};
export function localParts(tz: string, at: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
export interface Status { state: MarketState; label: string; reason: string; localTime: string; localDate: string; tz: string; hours: string; holidaysVerified: boolean }
export function holidaysFor(code: string, year: number, extra: Holiday[] = []): Holiday[] {
  const base = CALENDARS[code]?.holidays?.(year) ?? [], mine = extra.filter((h) => h.date.startsWith(String(year)));
  return [...base.filter((b) => !mine.some((m) => m.date === b.date)), ...mine].sort((a, b) => a.date.localeCompare(b.date));
}
export function marketStatus(code: string, at: Date, extra: Holiday[] = []): Status {
  const cal = CALENDARS[code];
  if (!cal) return { state: "UNAVAILABLE", label: STATE_LABEL.UNAVAILABLE, reason: "No trading calendar is configured for this exchange", localTime: "", localDate: "", tz: "", hours: "", holidaysVerified: false };
  const { date, time } = localParts(cal.tz, at), s = cal.sessions.find((x) => (!x.from || date >= x.from) && (!x.to || date <= x.to))!;
  const hol = holidaysFor(code, Number(date.slice(0, 4)), extra).find((h) => h.date === date), verified = !!cal.holidays;
  const regular = s.regular.map(([a, b]) => [a, hol?.closeTime && hol.closeTime < b ? hol.closeTime.slice(0, 5) : b] as const).filter(([a, b]) => a < b);
  const mk = (state: MarketState, reason: string): Status => ({ state, label: STATE_LABEL[state], reason: verified ? reason : `${reason}. Holidays for this exchange are not loaded`, localTime: time, localDate: date, tz: cal.tz, hours: regular.map((r) => r.join("-")).join(", "), holidaysVerified: verified });
  if (dow(date) % 6 === 0) return mk("WEEKEND", "Weekend");
  if (hol && !hol.closeTime) return mk("HOLIDAY", hol.name);
  const inside = (r?: readonly [string, string]) => !!r && time >= r[0] && time < r[1];
  const note = hol ? hol.name : "Regular schedule";
  if (regular.some(inside)) return mk("OPEN", note);
  if (inside(s.pre)) return mk("PRE_MARKET", code === "NSE" ? "Pre-open order entry" : note);
  if (inside(s.post)) return mk("AFTER_HOURS", note);
  if (regular.length > 1 && time >= regular[0][1] && time < regular[1][0]) return mk("BREAK", note);
  return mk("CLOSED", note);
}
/** Most recent date with a regular session that had already closed by `at`. */
export function lastCompletedSession(code: string, at: Date, extra: Holiday[] = []): string | null {
  const cal = CALENDARS[code]; if (!cal) return null;
  const { date, time } = localParts(cal.tz, at);
  for (let k = 0, d = date; k < 15; k++, d = add(d, -1)) {
    if (dow(d) % 6 === 0) continue;
    const h = holidaysFor(code, Number(d.slice(0, 4)), extra).find((x) => x.date === d); if (h && !h.closeTime) continue;
    const s = cal.sessions.find((x) => (!x.from || d >= x.from) && (!x.to || d <= x.to))!, close = h?.closeTime?.slice(0, 5) ?? s.regular.at(-1)![1];
    if (d < date || time >= close) return d;
  }
  return null;
}
