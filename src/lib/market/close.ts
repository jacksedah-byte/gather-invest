import { CALENDARS, holidaysFor, localParts } from "./calendar";
/** UTC instant of an exchange's regular close on a date, used to timestamp end-of-day observations. */
export function closeInstant(exchange: string, date: string): Date {
  const cal = CALENDARS[exchange]; if (!cal) return new Date(`${date}T21:00:00Z`);
  const s = cal.sessions.find((x) => (!x.from || date >= x.from) && (!x.to || date <= x.to))!;
  const close = holidaysFor(exchange, Number(date.slice(0, 4))).find((h) => h.date === date)?.closeTime ?? s.regular.at(-1)![1];
  const guess = new Date(`${date}T${close.slice(0, 5)}:00Z`), l = localParts(cal.tz, guess);
  return new Date(guess.getTime() - (Date.parse(`${l.date}T${l.time}:00Z`) - guess.getTime()));
}
