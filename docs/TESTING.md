# Testing

```bash
npm run typecheck
```

`npm test` needs a separate database whose name contains "test". Its `gather` schema is erased on each run. The default is `gather_test` on localhost; set `TEST_DATABASE_URL` to change it.

```bash
npm test
```

The browser test needs Playwright and a freshly seeded demo server on port 3001. It changes demo data.

```bash
npm run test:e2e
```

Covered: average cost, fees, splits, bonus and rights issues, dividends, reinvestment, currency effect, time- and money-weighted returns, investment planner, simulator, stress test, scoring caps, trading calendars and holidays, freshness labels, provider parsing with sample responses, provider failure, alerts, imports, isolation on every private table, reports in each format, encryption, sign-in codes, and the main journeys in a browser.

Not covered by the automated tests: live provider, email and AI requests. [STATUS](STATUS.md) lists the providers checked by hand.
