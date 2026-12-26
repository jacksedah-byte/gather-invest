# Data providers

Each provider implements `MarketDataProvider` in `src/lib/market/types.ts`. Jobs try enabled providers in priority order, keep the last good value on failure, and record source and time. Set the order, or switch a provider off, in Administration.

| Provider | Used for | Key variable | Nairobi |
|---|---|---|---|
| Finnhub | US quotes, news, earnings dates | `FINNHUB_API_KEY` | Not documented |
| Twelve Data | Quotes, history | `TWELVEDATA_API_KEY` | XNAI appears only as a reference page |
| Financial Modeling Prep | Quotes, history, dividends | `FMP_API_KEY` | Not documented |
| EODHD | End-of-day history, dividends | `EODHD_API_KEY` | Lists XNAI. Confirm your plan |
| Alpha Vantage | Fallback history | `ALPHAVANTAGE_API_KEY` | Not documented |
| SEC EDGAR | US statements, directory | `SEC_USER_AGENT` | No |
| FRED | US economic series | `FRED_API_KEY` | No |
| World Bank | Kenyan yearly indicators | None | Yes |
| ExchangeRate-API | Exchange rates | None | KES included |
| Resend | Email | `RESEND_API_KEY` | |
| Anthropic or OpenAI-compatible | AI | `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` | |

Not connected: **Polygon** (US only, overlaps with the above), **Nasdaq Data Link** (paid datasets, no NSE source found), **Yahoo Finance** (no official public API, and automated use is restricted). The **NSE** sells its own end-of-day and real-time data; showing licensed prices to friends may need redistribution rights.

Prices, free allowances and terms change. Check them before subscribing, including whether your plan lets other people see the data.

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
