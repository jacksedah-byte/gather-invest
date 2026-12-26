import type { DataType } from "./freshness";
import type { Statement } from "../finance/fundamentals";
export interface SecurityRef { id: string; ticker: string; exchange: string; currency: string; assetClass: string; cik?: string | null; symbols: Record<string, string> }
export interface Quote { price: number; previousClose?: number; open?: number; high?: number; low?: number; volume?: number; currency: string; dataTs: Date; dataType: DataType }
export interface Bar { date: string; open?: number; high?: number; low?: number; close: number; volume?: number; splitAdjusted: boolean }
export interface DividendRecord { amount: number; currency: string; announcedOn?: string; exDate?: string; recordDate?: string; paymentDate?: string }
export interface NewsItem { title: string; url: string; summary?: string; source: string; publishedAt: Date }
export interface EarningsEvent { ticker: string; date: string; epsEstimate?: number; epsActual?: number }
/** Every data source implements only the capabilities its documentation supports. Callers check with `supports`. */
export interface MarketDataProvider {
  id: string; name: string; site: string; envKey?: string; coverage: string; limits: string; licence: string;
  supports(s: SecurityRef, cap: "quote" | "history" | "fundamentals" | "dividends" | "news"): boolean;
  quote?(s: SecurityRef, realtimeEntitled: boolean): Promise<Quote>;
  history?(s: SecurityRef, from: string, to: string): Promise<Bar[]>;
  fundamentals?(s: SecurityRef): Promise<{ statements: Statement[]; shares?: { value: number; asOf: string } }>;
  dividends?(s: SecurityRef): Promise<DividendRecord[]>;
  news?(s: SecurityRef, from: string, to: string): Promise<NewsItem[]>;
}
export class ProviderError extends Error { constructor(public provider: string, message: string, public kind: "auth" | "rate_limit" | "not_found" | "network" | "invalid" = "invalid") { super(message); } }
export const US_EXCHANGES = ["NYSE", "NASDAQ", "ARCA", "BATS", "AMEX"];
