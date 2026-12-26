import { ProviderError } from "./types";
/** Removes key material before an error can reach logs or the admin console. */
export const redact = (s: string) => s.replace(/((?:api_?key|apikey|token|access_key|api_token)=)[^&\s"']+/gi, "$1***").slice(0, 400);
export async function getText(provider: string, url: string, headers: Record<string, string> = {}, timeoutMs = 15000): Promise<string> {
  let lastErr: ProviderError | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 400 * 3 ** attempt));
    try {
      const res = await fetch(url, { headers: { "User-Agent": "GatherInvest/1.0", ...headers }, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
      const body = await res.text();
      if (res.ok) return body;
      const kind = res.status === 401 || res.status === 403 ? "auth" : res.status === 429 ? "rate_limit" : res.status === 404 ? "not_found" : "network";
      lastErr = new ProviderError(provider, redact(`HTTP ${res.status}: ${body.replace(/\s+/g, " ").slice(0, 160)}`), kind);
      if (res.status < 500) throw lastErr;
    } catch (e) {
      if (e instanceof ProviderError && e.kind !== "network") throw e;
      lastErr = e instanceof ProviderError ? e : new ProviderError(provider, redact(`Network error: ${(e as Error).message}`), "network");
    }
  }
  throw lastErr!;
}
export async function getJson<T>(provider: string, url: string, headers?: Record<string, string>): Promise<T> {
  const t = await getText(provider, url, headers);
  try { return JSON.parse(t) as T; } catch { throw new ProviderError(provider, "Response was not valid JSON"); }
}
/** Accepts only finite, positive numbers; providers use 0, "" or null for "no data". */
export const pos = (v: unknown): number | undefined => { const n = typeof v === "string" ? Number(v.replace(/,/g, "")) : v; return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : undefined; };
export const need = (provider: string, v: number | undefined, what: string): number => { if (v == null) throw new ProviderError(provider, `No ${what} returned`, "not_found"); return v; };
