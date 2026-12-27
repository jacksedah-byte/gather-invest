# Gather Invest

A private, invitation-only web app for researching investments, tracking a portfolio and learning to invest, covering the Nairobi Securities Exchange and international markets.

It is a research and record-keeping tool. It holds no money, places no trades and gives no licensed advice.

## Try the demo

Needs Node.js 22 or later and PostgreSQL 15 or later. Copy `.env.example` to `.env` and fill in the four required values, then:

```bash
npm install
```
```bash
npm run demo:seed
```
```bash
npm run build
```
```bash
DEMO_MODE=true INSECURE_COOKIES=true npm start
```

Open http://localhost:3000 and sign in with `demo@example.com` / `demo-password-1`. Demo companies are invented and live in a separate database schema that a normal deployment cannot read. Never expose a demo server that shares a database with real data: its passwords are public.

## Set up for real use

```bash
npm run db:migrate
```
```bash
npm run admin:create -- you@example.com "Your Name"
```
```bash
npm start
```

In a second terminal, start the scheduler that loads data and checks alerts:

```bash
npm run worker
```

Then:
1. Turn on two-factor authentication in Settings.
2. Add data keys ([docs/DATA_PROVIDERS.md](docs/DATA_PROVIDERS.md)). Without any, exchange rates, World Bank indicators and central-bank news are the only sources that need no key.
3. For Nairobi closing prices, add a free Mansa Markets key as `MANSA_API_KEY`, or import the NSE price list under Administration, Import data.
4. Check the fee schedule, tax notes and company list against official sources. They come from press reports and are marked unverified.

## Documentation

| | |
|---|---|
| [STATUS](docs/STATUS.md) | What works, what needs a key, what is not built, known limits |
| [DEPLOYMENT](docs/DEPLOYMENT.md) | Vercel, Docker, scheduling, backups, updates |
| [DATA_PROVIDERS](docs/DATA_PROVIDERS.md) | Services, keys, coverage, adding a provider, CSV imports |
| [SECURITY](docs/SECURITY.md) | How private data is protected, and your responsibilities |
| [TESTING](docs/TESTING.md) | Running the tests and what they cover |

Every environment variable is explained in [.env.example](.env.example).

## Where things are

| Path | Contents |
|---|---|
| `src/lib/finance` | Ledger, returns, investment planner, simulator, stress test, scoring. Pure functions |
| `src/lib/market` | Trading calendar, freshness labels, providers, jobs |
| `src/lib/ai` | AI provider, prompt rules, data given to the model |
| `src/lib/data.ts` | Portfolio and research figures used by every screen, report and AI answer |
| `src/app` | Pages, server actions, API routes |
| `db/migrations`, `db/reference` | Database structure and starting directory |

Next.js, React, TypeScript, Tailwind CSS, PostgreSQL, Recharts and TradingView Lightweight Charts. Interface components are written in this project instead of using shadcn/ui.

## Routine care

- Weekly: Administration, Overview. Look for failed jobs and old prices.
- Yearly: import new market holidays; check fees and taxes. Idd holidays need adding when gazetted.
- After updating the code: `npm install`, `npm run db:migrate`, `npm run build`, restart.
- Back up daily (`npm run backup`) and practise a restore.
