import { CALENDARS, lastCompletedSession, localParts, marketStatus, type Holiday } from "./calendar";
export type Freshness = "LIVE" | "DELAYED" | "END-OF-DAY" | "HISTORICAL" | "UNAVAILABLE" | "DEMO";
export type DataType = "REALTIME" | "DELAYED" | "EOD" | "MANUAL" | "DEMO";
/**
 * LIVE needs all of: a source with real-time entitlement, an open market and an observation under 2 minutes old.
 * END-OF-DAY means the observation belongs to the latest completed session. Older observations are HISTORICAL.
 */
export function freshness(o: { dataType: DataType; dataTs: Date; exchange: string } | null, now = new Date(), holidays: Holiday[] = []): Freshness {
  if (!o) return "UNAVAILABLE";
  if (o.dataType === "DEMO") return "DEMO";
  const age = (now.getTime() - o.dataTs.getTime()) / 60000, cal = CALENDARS[o.exchange];
  if (!cal) return age < 60 * 36 && o.dataType === "EOD" ? "END-OF-DAY" : "HISTORICAL";
  const open = marketStatus(o.exchange, now, holidays).state === "OPEN";
  if (open && o.dataType === "REALTIME" && age <= 2 && age > -2) return "LIVE";
  if (open && (o.dataType === "REALTIME" || o.dataType === "DELAYED") && age <= 60) return "DELAYED";
  const last = lastCompletedSession(o.exchange, now, holidays), day = localParts(cal.tz, o.dataTs).date;
  if (last && day >= last) return open && o.dataType !== "EOD" && o.dataType !== "MANUAL" && day > last ? "DELAYED" : "END-OF-DAY";
  return "HISTORICAL";
}
