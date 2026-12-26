export type AlertType = "PRICE_ABOVE" | "PRICE_BELOW" | "PCT_UP" | "PCT_DOWN" | "DIVIDEND" | "EARNINGS" | "CORPORATE" | "VOLUME_SPIKE" | "HIGH_52W" | "LOW_52W" | "NEWS";
export const ALERT_LABEL: Record<AlertType, string> = { PRICE_ABOVE: "Price rises to", PRICE_BELOW: "Price falls to", PCT_UP: "Daily rise of %", PCT_DOWN: "Daily fall of %", DIVIDEND: "New dividend", EARNINGS: "Results or earnings date", CORPORATE: "Corporate announcement", VOLUME_SPIKE: "Volume above × 30-day average", HIGH_52W: "New 52-week high", LOW_52W: "New 52-week low", NEWS: "Company news" };
export const NEEDS_THRESHOLD: AlertType[] = ["PRICE_ABOVE", "PRICE_BELOW", "PCT_UP", "PCT_DOWN", "VOLUME_SPIKE"];
export interface AlertState {
  price?: number; previousClose?: number; volume?: number; avgVolume30?: number; high52?: number; low52?: number; currency: string; tradingDay?: string;
  events: { kind: "DIVIDEND" | "EARNINGS" | "CORPORATE" | "NEWS"; id: string; text: string; at: Date }[];
}
/** Returns a message and de-duplication key when the alert fires. `key` stops one observation firing twice. */
export function evaluateAlert(a: { type: AlertType; threshold?: number | null; lastKey?: string | null; createdAt: Date }, s: AlertState): { key: string; text: string } | null {
  const t = a.threshold ?? 0, p = s.price, f = (n: number) => `${s.currency} ${n.toLocaleString("en-KE", { maximumFractionDigits: 4 })}`;
  const fire = (key: string, text: string) => (key === a.lastKey ? null : { key, text });
  const day = s.tradingDay ?? "";
  const pct = p != null && s.previousClose ? (p / s.previousClose - 1) * 100 : null;
  switch (a.type) {
    case "PRICE_ABOVE": return p != null && p >= t ? fire(day, `Price ${f(p)} reached your level of ${f(t)}`) : null;
    case "PRICE_BELOW": return p != null && p <= t ? fire(day, `Price ${f(p)} fell to your level of ${f(t)}`) : null;
    case "PCT_UP": return pct != null && pct >= t ? fire(day, `Up ${pct.toFixed(2)}% on the day to ${f(p!)}`) : null;
    case "PCT_DOWN": return pct != null && pct <= -t ? fire(day, `Down ${Math.abs(pct).toFixed(2)}% on the day to ${f(p!)}`) : null;
    case "VOLUME_SPIKE": return s.volume && s.avgVolume30 && s.volume >= t * s.avgVolume30 ? fire(day, `Volume ${s.volume.toLocaleString()} is ${(s.volume / s.avgVolume30).toFixed(1)}× its 30-day average`) : null;
    case "HIGH_52W": return p != null && s.high52 && p > s.high52 ? fire(day, `New 52-week high at ${f(p)}`) : null;
    case "LOW_52W": return p != null && s.low52 && p < s.low52 ? fire(day, `New 52-week low at ${f(p)}`) : null;
    default: { const e = s.events.filter((x) => x.kind === a.type && x.at >= a.createdAt).sort((x, y) => y.at.getTime() - x.at.getTime())[0]; return e ? fire(e.id, e.text) : null; }
  }
}
