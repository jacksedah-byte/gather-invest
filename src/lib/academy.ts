export interface Lesson { slug: string; title: string; level: "Beginner" | "Intermediate" | "Advanced"; minutes: number; body: string; quiz: { q: string; o: string[]; a: number; why: string }[] }
const Q = (q: string, o: string[], a: number, why: string) => ({ q, o, a, why });
export const LESSONS: Lesson[] = [
  { slug: "fundamentals", title: "Investing fundamentals", level: "Beginner", minutes: 5, body: `Investing means putting money into something you expect to grow or pay income over years. A **share** is part-ownership of a company. A **bond** is a loan you make to a government or company. A **fund** pools many of these into one holding.

## What comes first
1. Money for this month's living costs.
2. An emergency reserve, commonly three to six months of expenses, somewhere you can reach quickly.
3. Clearing expensive debt. Repaying a loan that costs 20% a year is a certain saving; no share offers that.
4. Only then, money you can leave alone for five years or more.

## Return and inflation
If your investment grows 9% and prices rise 6%, your buying power grew by about 2.8%, not 9%. The simulator's inflation setting shows this.

## Compounding
KSh 2,500 a month for ten years is KSh 300,000 paid in. At a hypothetical 8% a year it becomes roughly KSh 450,000; at 0% it stays at KSh 300,000. Real returns vary from year to year and can be negative.`, quiz: [Q("Your investment grows 9% while inflation is 6%. Your buying power grew by about:", ["15%", "9%", "2.8%"], 2, "1.09 ÷ 1.06 = 1.028."), Q("Which usually comes before buying shares?", ["An emergency reserve", "A second brokerage account", "A stock tip"], 0, "Reserves stop you from being forced to sell at a bad time.")] },
  { slug: "nse", title: "Understanding the NSE", level: "Beginner", minutes: 5, body: `The Nairobi Securities Exchange is where shares of listed Kenyan companies, REITs, exchange-traded funds and bonds are bought and sold. The **Capital Markets Authority (CMA)** regulates it. The **Central Depository and Settlement Corporation (CDSC)** keeps the electronic record of who owns what.

## Trading day
Orders can be entered from 09:00, and continuous trading starts at 09:30 East Africa Time. Trading closed at 15:00 until the end of 2026; the close moves to 16:00 from 4 January 2027. Equity trades settle three business days after the trade (T+3).

## Indices
- **NASI** tracks all listed shares, weighted by market value, so the largest companies dominate it.
- **NSE 20** tracks 20 established companies.
- **NSE 25** tracks 25 larger, more liquid companies.

## Liquidity matters
Some NSE shares trade every minute. Others go days without a trade. With a thinly traded share the displayed price may be old, and you may wait a long time to sell.`, quiz: [Q("Who keeps the electronic record of share ownership?", ["KRA", "CDSC", "CBK"], 1, "CDSC runs the central depository."), Q("A share has not traded for four days. Its displayed price is:", ["The price you are sure to get", "Possibly out of date", "Set by the CMA"], 1, "The last trade may not reflect today's buyers and sellers.")] },
  { slug: "international-markets", title: "How international markets work", level: "Beginner", minutes: 4, body: `The two main US exchanges are the **NYSE** and **Nasdaq**. Regular trading runs 09:30 to 16:00 New York time. In Nairobi that is 16:30 to 23:00 during US summer time and 17:30 to midnight in winter.

## Access from Kenya
You need a broker that accepts Kenyan residents. Check three things yourself: which regulator licenses the broker, whether it accepts your country today, and what protection applies if the broker fails. The CMA's register lists firms licensed in Kenya.

## Costs stack up
Suppose you send KSh 10,000. A transfer fee of KSh 500 and a 2% currency margin (KSh 190 on the remainder) take about 7% before you buy anything. Larger, less frequent transfers usually cost less per shilling.

## Fractional shares
Some brokers let you buy part of a share. You own a slice by value, but you may be unable to transfer it to another broker, and voting rights can differ.`, quiz: [Q("In December, regular US trading opens in Nairobi at:", ["15:30", "16:30", "17:30"], 2, "New York is eight hours behind Nairobi in winter."), Q("Fees of KSh 690 on a KSh 10,000 transfer mean you need a gain of about how much to break even?", ["7.4%", "0.7%", "69%"], 0, "690 ÷ 9,310 = 7.4%.")] },
  { slug: "buying-shares", title: "How to purchase shares", level: "Beginner", minutes: 5, body: `## On the NSE
1. Choose a stockbroker or investment bank and check its licence on the CMA register.
2. Open a **CDS account** through it. Expect to provide your ID or passport, KRA PIN, a photo and bank or mobile-money details.
3. Send money only to the broker's official account, never to an individual.
4. Place an order. A **limit order** sets the highest price you will pay. A **market order** takes the prices on offer.
5. Check the contract note: quantity, price, commission and levies.

## A worked example
Buy 200 shares at KSh 25: KSh 5,000. If total charges are 2.1%, you pay KSh 105 more, so your cost is KSh 5,105 or KSh 25.53 a share. Selling also costs about 2.1%, so the price must rise to roughly KSh 26.07 for you to break even.

## Minimums
Rules on minimum quantity and minimum commission vary by market, security and broker. Ask your broker, because a fixed minimum fee can take a large share of a small order.`, quiz: [Q("An order with the highest price you will pay is a:", ["Market order", "Limit order", "Rights issue"], 1, "A limit order protects your price but may not be filled."), Q("Where should investment money go?", ["The agent's personal number", "The broker's official account", "A group chat treasurer"], 1, "Payments to individuals are a common sign of fraud.")] },
  { slug: "etfs", title: "Understanding ETFs", level: "Beginner", minutes: 4, body: `An exchange-traded fund holds a basket of assets and trades like a share. One purchase of a broad fund can spread your money over hundreds of companies.

## What to compare
- **Expense ratio**: a yearly charge taken from the fund. On KSh 100,000, 0.05% costs KSh 50 a year and 0.75% costs KSh 750.
- **What it holds**: two technology funds may own the same ten companies.
- **Distributing or accumulating**: distributing funds pay dividends out; accumulating funds reinvest them inside the fund.
- **Domicile**: where the fund is legally based. This affects tax.

## A tax point for Kenyan residents
US-domiciled funds usually withhold 30% of dividends for investors whose country has no US tax treaty. US-based assets held by non-residents can also face US estate tax above a low threshold. Irish-domiciled funds are treated differently. Confirm your own position with a tax professional.`, quiz: [Q("An accumulating fund:", ["Pays cash dividends", "Reinvests dividends inside the fund", "Has no costs"], 1, "Income raises the fund's value instead of reaching you as cash."), Q("0.75% a year on KSh 100,000 is:", ["KSh 75", "KSh 750", "KSh 7,500"], 1, "100,000 × 0.0075.")] },
  { slug: "dividends", title: "Dividend investing", level: "Intermediate", minutes: 5, body: `A dividend is part of a company's profit paid to shareholders. It is never guaranteed and can be cut.

## Dates
- **Announcement**: the board proposes the amount.
- **Ex-dividend date**: buy on or after this date and you do not get this dividend.
- **Record date** (Kenyan notices often say *book closure*): the register is checked.
- **Payment date**: cash is sent.

## Yield
Dividend per share ÷ price. A KSh 1.20 dividend on a KSh 24 share is 5%. If the price halves to KSh 12, the yield shows 10%, yet nothing improved. A very high yield is often a warning.

## Can it last?
Check the **payout ratio** (dividend ÷ earnings per share). Above 100%, the company is paying more than it earned. Look at several years and at cash flow.

## Yield on cost
If you paid KSh 15 for that share, KSh 1.20 is 8% on your cost. It describes your past purchase; use current yield for new decisions.`, quiz: [Q("You buy on the ex-dividend date. Do you receive that dividend?", ["Yes", "No"], 1, "You must own the shares before the ex-dividend date."), Q("Earnings are KSh 2.00 a share and the dividend is KSh 2.40. The payout ratio is:", ["83%", "120%", "48%"], 1, "2.40 ÷ 2.00 = 120%, which is hard to sustain.")] },
  { slug: "value", title: "Value investing", level: "Intermediate", minutes: 4, body: `Value investors look for a price below what a business is reasonably worth.

## Common ratios
- **P/E**: price ÷ earnings per share. At KSh 30 with EPS of KSh 5, it is 6.
- **P/B**: price ÷ book value per share, often used for banks.
- **EV/EBITDA**: includes debt, so it compares companies with different borrowing.
- **Free cash flow yield**: cash left after investment ÷ market value.

## A low share price is not a low valuation
A KSh 2 share with earnings of KSh 0.05 has a P/E of 40. A KSh 300 share earning KSh 50 has a P/E of 6. The second is cheaper relative to profit.

## Value traps
A share can look cheap because profits are about to fall. Ask why the market is pessimistic, and whether you can show that the reason is temporary.`, quiz: [Q("Which is cheaper relative to earnings?", ["KSh 2 share, EPS 0.05", "KSh 300 share, EPS 50"], 1, "P/E of 6 against 40."), Q("A value trap is:", ["A share that looks cheap because the business is weakening", "A fee", "A type of order"], 0, "Low ratios can reflect real decline.")] },
  { slug: "growth", title: "Growth investing", level: "Intermediate", minutes: 3, body: `Growth investors accept a higher valuation for faster expansion.

## What to check
- Revenue growing over several years, not one.
- Profit and **cash flow** growing with it.
- Margins holding steady or improving.
- New shares: if profit doubles but the share count also doubles, earnings per share stand still.

## The price of growth
At a P/E of 50, a company must grow for years just to justify today's price. If growth slows from 30% to 15%, profit still rises, yet the share can fall sharply because expectations were higher.

## Base effects
Profit rising from KSh 1 million to KSh 3 million is 200% growth. Check what the starting year looked like.`, quiz: [Q("Profit doubles and the number of shares doubles. EPS:", ["Doubles", "Is unchanged", "Halves"], 1, "Both parts of the ratio doubled."), Q("Why can a growing company's share fall?", ["Growth was slower than expected", "Growth is always bad"], 0, "Prices already include expectations.")] },
  { slug: "diversification", title: "Portfolio diversification", level: "Beginner", minutes: 4, body: `Diversification means no single event can do lasting harm to your savings.

## Dimensions
Company, sector, country, currency and asset type. Five Kenyan banks are five companies but one sector, one economy and one currency.

## Concentration arithmetic
With 60% in one share, a 50% fall in it costs 30% of the portfolio. At 10%, the same fall costs 5%.

## Limits
Diversification lowers company risk, not market risk: in a crisis most shares fall together. Adding a tenth similar fund adds cost, not protection.

The portfolio page shows your weights and a concentration index (HHI). One holding scores 10,000; ten equal holdings score 1,000.`, quiz: [Q("60% of your portfolio halves in value. The portfolio falls by:", ["50%", "30%", "6%"], 1, "0.60 × 50%."), Q("Five Kenyan banks are well diversified by:", ["Sector", "Currency", "Company only"], 2, "They share a sector, economy and currency.")] },
  { slug: "risk", title: "Risk management", level: "Intermediate", minutes: 4, body: `Risk is the chance of losing money you need, when you need it.

## Losses are lopsided
After a 20% fall you need 25% to recover. After 50% you need 100%.

## Practical controls
- Decide the largest share any one holding may reach.
- Write down what would prove your thesis wrong *before* you buy. The journal has a field for it.
- Do not invest borrowed money.
- Keep short-term money out of shares.
- Test yourself with the stress page: would a 20% fall make you sell?

## Volatility
Annualised volatility of 30% means yearly outcomes 30 points above or below average would be unremarkable. It measures movement, not the risk of business failure.`, quiz: [Q("After a 50% loss, the gain needed to recover is:", ["50%", "75%", "100%"], 2, "50 must become 100."), Q("When is the best time to define what would change your mind?", ["Before buying", "After a fall"], 0, "It is harder to be objective once money is at stake.")] },
  { slug: "statements", title: "Reading financial statements", level: "Advanced", minutes: 6, body: `## Income statement
Revenue, minus costs, gives operating profit. After interest and tax you reach net income. Compare several years and look for one-off gains.

## Balance sheet
Assets = liabilities + equity. **Current ratio** is current assets ÷ current liabilities; below 1 deserves a question. **Debt to equity** shows how much is borrowed.

## Cash flow statement
Profit is an opinion shaped by accounting choices; cash is harder to dress up. If net income rises while operating cash flow falls for years, find out why.

## Banks are different
Deposits are liabilities, so debt ratios and EBITDA say little. Look at net interest margin, non-performing loans, cost-to-income and capital ratios. The scoring engine leaves out unsuitable ratios for banks and insurers.

## Return on equity
Net income ÷ average equity. A high figure can come from good business or from heavy borrowing. Check which.`, quiz: [Q("Profit rises but operating cash flow falls for years. You should:", ["Ignore it", "Investigate why"], 1, "It can signal aggressive accounting or unpaid customer bills."), Q("Which measure suits a bank least?", ["EV/EBITDA", "Price/book", "Return on equity"], 0, "Interest is a bank's main business cost, not a financing item.")] },
  { slug: "cycles", title: "Market cycles", level: "Intermediate", minutes: 3, body: `Markets move between optimism and pessimism. A **bear market** commonly means a fall of 20% or more from a peak.

## Interest rates
When the Central Bank of Kenya raises its rate, Treasury bills and bonds pay more, so shares must offer more to compete. Borrowers' costs rise. Banks may earn wider margins but face more defaults.

## Timing
Few people time markets reliably. Regular fixed contributions buy more shares when prices are low and fewer when high. This does not guarantee a profit or prevent loss in a falling market.

## Your own cycle
Someone needing the money in two years and someone needing it in twenty should act differently in the same market.`, quiz: [Q("Higher Treasury bill yields tend to make shares:", ["More attractive", "Less attractive by comparison"], 1, "Investors can earn more with less risk elsewhere."), Q("Regular contributions guarantee a profit.", ["True", "False"], 1, "They spread entry prices but do not remove market risk.")] },
  { slug: "currency", title: "Currency risk", level: "Intermediate", minutes: 4, body: `When you own a US share, you own two things: the share and the dollar.

## Worked example
You buy one share at USD 100 when a dollar costs KSh 130: KSh 13,000. Later the share is USD 110 and the dollar KSh 120. You hold KSh 13,200. The share rose 10%; you gained 1.5%.

Had the dollar risen to KSh 140, you would hold KSh 15,400, an 18.5% gain.

## Both directions
A weaker shilling raises the value of foreign holdings and the cost of new ones. If your future spending is in shillings, foreign assets add currency movement; if you expect costs in dollars, they may reduce it.

Gather Invest shows the **price effect** and **currency effect** separately for every foreign holding.`, quiz: [Q("The share is flat in dollars and the shilling weakens 10%. In shillings your holding:", ["Rises", "Falls", "Is unchanged"], 0, "Each dollar converts into more shillings."), Q("USD 110 at KSh 120 is:", ["KSh 13,200", "KSh 14,300"], 0, "110 × 120.")] },
  { slug: "tax", title: "Taxation and regulation", level: "Advanced", minutes: 4, body: `Tax rules change, often every July. Treat this as a list of questions, not an answer.

## Kenya
- **Dividends** from Kenyan companies normally have withholding tax deducted before you are paid. Published guides give 5% for residents on ordinary listed dividends and 15% for non-residents, but sources differ. Confirm the current rate with KRA.
- **Gains on listed shares** traded on a CMA-licensed exchange are reported as outside capital gains tax. Changes made in 2026 affect some non-residents.
- **Foreign income** may need to be declared. Ask about relief for tax withheld abroad.

## United States
Non-residents usually complete Form W-8BEN with their broker. Dividends are typically taxed at 30% where no treaty applies, and Kenya has no comprehensive income tax treaty with the US that lowers it. US estate tax can apply to US assets above a low threshold.

## Keep records
Dates, quantities, prices, fees, exchange rates and tax withheld. The tax summary report collects these from your transactions. It is not a tax return.`, quiz: [Q("Who should confirm the current withholding rate?", ["A social media group", "KRA or a tax adviser"], 1, "Rates change with Finance Acts."), Q("Which record matters for a foreign purchase but not a local one?", ["Quantity", "Exchange rate"], 1, "You need it to measure cost in shillings.")] },
  { slug: "scams", title: "Investment scams and fraud", level: "Beginner", minutes: 4, body: `## Warning signs
- Guaranteed returns, or a fixed high return each month.
- Pressure to act today.
- Rewards for recruiting others.
- Payment to a personal number or a crypto wallet.
- You can deposit easily, but withdrawing needs another "fee" or "tax".
- A licence number that does not match the CMA register.

## Impersonation
Fraudsters copy the names and logos of real firms. Reach the firm through the contact on the regulator's register, not the link you were sent.

## Do the arithmetic
A promise of 10% a month is 214% a year. No lawful investment pays that reliably.

## If it happens
Stop paying, even if told it will release your money. Keep all messages and receipts. Contact your bank or mobile-money provider at once, then report to the CMA and the Directorate of Criminal Investigations. Be wary of anyone who offers to recover lost funds for a fee.`, quiz: [Q("You must pay a tax to release your winnings. You should:", ["Pay quickly", "Stop and report it"], 1, "Advance-fee demands are a classic fraud."), Q("10% a month, compounded, is about how much a year?", ["120%", "214%"], 1, "1.10^12 − 1 = 2.14.")] },
];
export const GLOSSARY: [string, string][] = [["Ask", "The lowest price a seller will accept."], ["Average cost", "Total cost of a holding divided by its quantity."], ["Bid", "The highest price a buyer will pay."], ["Bonus issue", "Free extra shares given in proportion to a holding. The price normally adjusts down."], ["Book closure", "The date the company closes its register to decide who gets a dividend."], ["CBR", "Central Bank Rate, the policy rate set by Kenya's Monetary Policy Committee."], ["CDS account", "Your electronic share account at the central depository."], ["Contract note", "The broker's record of a completed trade."], ["Domicile", "The country where a fund is legally established."], ["Drawdown", "The fall from a peak to a later low."], ["EPS", "Earnings per share: profit divided by the number of shares."], ["Ex-dividend date", "The first day a buyer does not receive the declared dividend."], ["Expense ratio", "A fund's yearly cost as a share of assets."], ["Liquidity", "How easily you can trade without moving the price."], ["Market capitalisation", "Share price multiplied by shares outstanding."], ["Money-weighted return", "Your personal yearly return, affected by when you added money."], ["Payout ratio", "Share of earnings paid as dividends."], ["P/E", "Price divided by earnings per share."], ["REIT", "A trust that owns property and passes income to investors."], ["Rights issue", "An offer to existing holders to buy new shares, often below market price."], ["Settlement", "The exchange of shares and cash after a trade."], ["Stock split", "Dividing each share into more shares, with no change in total value."], ["Time-weighted return", "Return that ignores the size and timing of your contributions."], ["Volatility", "How much a price moves around its average."], ["Yield", "Annual income divided by price."]];
