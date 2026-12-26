# Status

## Working without any key
Accounts, invitations, two-factor sign-in; portfolios and all transaction types; gains, currency effect, time- and money-weighted returns; allocation; dividends; watchlists; in-app alerts; goals; journal; simulator; stress test; comparison; scoring; reports (PDF, Excel, CSV); academy; sharing; administration; CSV imports; market status from schedules.

These calculate from data you enter, import or load. With no market data, prices read "Unavailable".

## Built, but not yet run against the live service
The build environment blocked these hosts. Adapters are written from public documentation and tested only with sample responses or failure cases. Run each job once from Administration and check the result.

| Function | Needs |
|---|---|
| KES exchange rates | Nothing (ExchangeRate-API open access) |
| World Bank indicators; ECB, Federal Reserve and SEC news | Nothing |
| US statements and company directory | `SEC_USER_AGENT` |
| US quotes, company news, earnings dates | Finnhub, or Twelve Data / FMP |
| Price history | Twelve Data, FMP, EODHD or Alpha Vantage |
| Nairobi end-of-day prices | EODHD with XNAI coverage, or CSV import |
| US rates and inflation series | FRED key |
| Email alerts | Resend key and verified domain |
| AI chat, briefings, research and comparison text | AI provider key, and each member's consent |

## Entered by an administrator
No connected source was found for these: NSE company results, dividends, announcements and ownership; Central Bank Rate, Treasury bill and bond yields; central-bank meeting dates; ETF costs and holdings; broker terms; Kenyan news feeds.

## Not built
Live intraday Nairobi prices (needs an NSE data licence); live trading-halt feed; push notifications and SMS; broker account import; ownership data; automatic translation; native mobile apps; tax-lot (FIFO) cost basis; bond pricing; AI answers that search the web.

## Known limits
- Starting facts (listings, tickers, fees, trading hours, tax rates) come from secondary sources and are unverified. TRIFIC Green USD I-REIT and Quickmart are not included because their tickers were not confirmed.
- NSE trading is configured to close at 15:00 until 3 January 2027 and 16:00 from 4 January 2027, from press reports.
- Cash is kept in the portfolio's reporting currency. Foreign cash is not revalued.
- Recording a split needs a transaction. EODHD closes are not split-adjusted, so momentum across a split is wrong until corrected.
- London prices may be quoted in pence by some providers. Check the first one.
- Average-cost accounting only. The tax summary is a record, not a tax computation.
- Discover, movers and price filters cover only securities with stored prices: held, watched, alerted or imported.
- Headline tone is an English word count, not investor sentiment.
- Research scores use fixed scales set by judgement. They are not back-tested.
- PDF reports cover the first portfolio.
