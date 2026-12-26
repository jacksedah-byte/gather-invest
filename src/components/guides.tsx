import type { Db } from "@/lib/db"; import { num, todayKE } from "@/lib/data"; import { day, Empty, Md, Note, Panel, Tag } from "./ui";
export async function feeRows(db: Db, ex: string) { return db.q("select * from fee_schedules where exchange_code=$1 order by component, effective_from nulls first, rate_pct desc", [ex]); }
export function Fees({ rows }: { rows: Record<string, any>[] }) { const t = todayKE(); return rows.length ? <><table className="tbl"><thead><tr><th>Charge</th><th className="n">Rate</th><th>Applies to</th><th>In force</th><th>Checked</th></tr></thead><tbody>{rows.map((r) => { const past = r.effective_to && r.effective_to < t, next = r.effective_from && r.effective_from > t; return <tr key={r.id} className={past ? "opacity-60" : ""}><td>{r.component}{r.note && <span className="block max-w-[44ch] text-[.8rem] text-muted">{r.note}</span>}</td><td className="n">{num(r.rate_pct) == null ? "" : `${num(r.rate_pct)}%`}</td><td>{r.applies_to}</td><td>{next ? <Tag tone="warn">From {day(r.effective_from)}</Tag> : past ? "Ended" : r.effective_to ? `Until ${day(r.effective_to)}` : "Current"}</td><td>{r.verified_at ? day(r.verified_at) : <span className="text-warn">Not verified</span>}{r.source_url && <a className="link block text-[.8rem]" href={r.source_url} target="_blank" rel="noreferrer">Source</a>}</td></tr>; })}</tbody></table><p className="px-4 py-3 text-[.82rem] text-muted">Rates marked “not verified” come from press reports, not the official schedule. An administrator can replace them once checked.</p></> : <Empty>No fee schedule is recorded for this exchange.</Empty>; }
export const NseGuide = ({ fees }: { fees: Record<string, any>[] }) => <div className="grid gap-4"><Panel title="How to invest in NSE securities"><Md text={`### 1. Choose a licensed broker
Stockbrokers and investment banks connect you to the exchange. Confirm the licence on the CMA register at [licensees.cma.or.ke](https://licensees.cma.or.ke) before you share documents or money.

### 2. Open a CDS account
Your broker, acting as a central depository agent, opens it for you. Expect to give an ID or passport, KRA PIN, photo, and bank or mobile-money details. Ask about any account maintenance fee.

### 3. Buy
Fund your broker's official account and place an order. A limit order caps your price. The amount you need depends on the share price, the smallest quantity your broker accepts for that security, and the broker's minimum commission. These differ, so ask before you order.

### 4. Settle
Equity trades settle on T+3: ownership and cash change hands three business days after the trade.

### 5. Sell
Place a sell order through the same broker. Proceeds arrive after settlement, less charges.

### 6. Collect dividends
Register your bank or mobile-money details with your broker or the company's registrar. Unclaimed dividends are eventually passed to the Unclaimed Financial Assets Authority.

### 7. Follow corporate actions
Rights issues have deadlines, and unused rights can expire worthless. Bonus shares and splits are credited to your CDS account.

### Tax
Dividend withholding tax is deducted before payment. Published guides give 5% for residents and 15% for non-residents, though sources differ. Gains on listed shares are reported as outside capital gains tax. Confirm both with KRA.`} /></Panel><Panel title="NSE transaction charges" flush><Fees rows={fees} /></Panel></div>;
export const IntlGuide = ({ brokers }: { brokers: Record<string, any>[] }) => <div className="grid gap-4"><Note tone="warn">A broker's acceptance of Kenyan residents can change without notice. An entry counts as confirmed only when it says “yes” and shows a verification date.</Note><Panel title="Broker directory" flush>{!brokers.length ? <Empty>No brokers are recorded.</Empty> : <table className="tbl"><thead><tr><th>Broker</th><th>Regulator</th><th>Accepts Kenyan residents</th><th>Fractional shares</th><th>Fees and funding</th><th>Last verified</th></tr></thead><tbody>{brokers.map((b) => <tr key={b.id}><td className="min-w-52">{b.website ? <a className="link font-semibold" href={b.website} target="_blank" rel="noreferrer">{b.name}</a> : b.name}<span className="block text-[.8rem] text-muted">{b.markets}</span>{b.notes && <span className="block max-w-[46ch] text-[.8rem] text-muted">{b.notes}</span>}</td><td>{b.regulator}</td><td><Tag tone={b.accepts_kenya === "yes" ? "up" : b.accepts_kenya === "no" ? "down" : "warn"}>{b.accepts_kenya}</Tag></td><td><Tag tone={b.fractional === "yes" ? "up" : b.fractional === "no" ? "" : "warn"}>{b.fractional}</Tag></td><td className="max-w-60">{[b.fees, b.funding].filter(Boolean).join(". ") || <span className="text-muted">Not recorded</span>}</td><td>{day(b.verified_at) ?? <span className="text-warn">Not verified</span>}{b.source_url && <a className="link block text-[.8rem]" href={b.source_url} target="_blank" rel="noreferrer">Source</a>}</td></tr>)}</tbody></table>}</Panel><Panel title="Reaching international markets from Kenya"><Md text={`### Before you open an account
- **Regulator**: find the firm on the regulator's own register and match the exact legal name.
- **Residence**: ask the broker in writing whether it accepts Kenyan residents and which services are excluded.
- **Product**: check that you will own the shares. Contracts for difference (CFDs) only track a price and usually involve borrowing.

### Documents
Expect to provide a passport or ID, proof of address, KRA PIN, source of funds and, for US securities, Form W-8BEN.

### Funding and currency
Bank transfers and cards are typical. You pay the transfer fee and a margin on the exchange rate, often in both directions. Compare the rate you are offered with the mid-market rate for the day.

### Fees to ask about
Commission, currency conversion, custody, inactivity and withdrawal charges. A fixed fee weighs heavily on small orders.

### Custody and protection
Ask who holds the shares, whether they are kept apart from the broker's own assets, and which investor compensation scheme covers non-residents, up to what limit.

### Tax
US dividends paid to non-residents are generally taxed at 30% where no treaty applies. US assets may also face US estate tax. Foreign income may be reportable in Kenya. Take professional advice for larger sums.

### Currency exposure
US shares carry dollar exposure, London shares often sterling, and most European shares the euro. A fund that trades in one currency can hold assets in others.

### What “affordable” means
- **Low-priced share**: the price is small. This says nothing about value, and very cheap shares are often risky and hard to sell.
- **Fractional share**: part of an expensive share, if your broker offers it.
- **Low-cost ETF**: a low yearly charge. The price of one unit may still be high.
- **High minimum cost**: a fixed commission can make any small order expensive.`} /></Panel></div>;
