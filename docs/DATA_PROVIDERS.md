# Data providers

Each provider implements `MarketDataProvider` in `src/lib/market/types.ts`. Jobs try enabled providers in priority order, keep the last good value on failure, and record source and time. Set the order, or switch a provider off, in Administration.

| Provider | Used for | Key variable | Nairobi |
|---|---|---|---|
| Finnhub | US quotes, news, earnings dates | `FINNHUB_API_KEY` | Not documented |
| Twelve Data | Quotes, history | `TWELVEDATA_API_KEY` | No shares listed; reference page only |
| Financial Modeling Prep | Quotes, history, dividends | `FMP_API_KEY` | Not documented |
| EODHD | End-of-day history, dividends | `EODHD_API_KEY` | Not listed; SCOM not found in December 2026 |
| Mansa Markets | Nairobi closing prices and indices | `MANSA_API_KEY` | Yes, once a day after the close |
| Alpha Vantage | Fallback history | `ALPHAVANTAGE_API_KEY` | Not documented |
| SEC EDGAR | US statements, directory | `SEC_USER_AGENT` | No |
| FRED | US economic series | `FRED_API_KEY` | No |
| World Bank | Kenyan yearly indicators | None | Yes |
| ExchangeRate-API | Exchange rates | None | KES included |
| Resend | Email | `RESEND_API_KEY` | |
| Anthropic or OpenAI-compatible | AI | `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` | |

Not connected: **Polygon** (US only, overlaps with the above), **Nasdaq Data Link** (paid datasets, no NSE source found), **Yahoo Finance** (no official public API, and automated use is restricted). The **NSE** sells its own end-of-day and real-time data; showing licensed prices to friends may need redistribution rights.

Prices, free allowances and terms change. Check them before subscribing, including whether your plan lets other people see the data.

## Nairobi prices
Mansa's Nairobi pages say its prices are end-of-day, published once after the close, although its general pages mention 30-minute updates. The app follows the Nairobi pages. The `nse` job reads the whole exchange in one request, three times a day. Compared with the NSE lists for 21 to 24 December 2026, 19 heavily traded shares matched on every day, and nearly all the others were exactly one session late. The 19 are listed in `SAME_DAY` in `src/lib/market/providers/mansa.ts`; the rest are dated one session back, without volume. Repeat the comparison now and then. NASI matched; the NSE 10, 20 and 25 indices are not supplied. Shares with no trading information are skipped. Free-plan rules: credit MansaAPI wherever the data appears (the page footer and the source field do this), and keep prices for up to 24 hours. So they are not added to price history, and one that cannot be refreshed is removed and replaced by your latest imported close, if any. Kenyan charts need imported price lists or a paid plan.

## Labels
LIVE needs a source you marked real-time, an open market and data under two minutes old. DELAYED is recent data in an open session. END-OF-DAY is the latest completed session. Anything older is HISTORICAL. DEMO is fictional.

## Importing
Administration, Import data lists the header for each type. Dates are `YYYY-MM-DD`. One bad row rejects the file and names the row.

```
date,ticker,exchange,close,open,high,low,volume
```

## Adding a provider
Add an adapter in `src/lib/market/providers`, list it in `PROVIDERS`, add its row to `PROVIDER_ROWS` in `db/reference/seed.ts`, and run `npm run db:migrate`.

## AI
The default Anthropic model requires 30-day data retention on the provider's side. If it declines a request, a fallback model may answer. Change either with `AI_MODEL` or `AI_PROVIDER`.

## Investment planner figures

`/plan` uses dated figures and assumptions kept in `src/lib/finance/planner.ts`, with sources shown on the page. Review them about once a year:

- `HISTORY`: yearly results for Nairobi shares, world shares and gold, 2014 to 2025. Add each finished year.
- `ASSET`: the growth rate used for each type, with the reason, and the highest cost of buying shares.
- `YEAR_AGO`: official closing prices for 24 December 2025, used for the one-year change. Replace the prices and the date together.
- `BASKET`: large companies from different sectors, chosen by size.

Ranges use past movement and widen with time. They are not price forecasts. The planner also adds the funds and companies in `GLOBAL_WATCH` to the price jobs.
