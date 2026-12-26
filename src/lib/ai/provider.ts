import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { asSystem } from "../db";
import { redact } from "../market/http";
/** AI_PROVIDER = anthropic (default) | openai. Any OpenAI-compatible endpoint works through OPENAI_BASE_URL. */
export const aiConfig = () => {
  const provider = process.env.AI_PROVIDER === "openai" ? "openai" : "anthropic";
  return provider === "openai" ? { provider, model: process.env.AI_MODEL ?? "", ready: !!process.env.OPENAI_API_KEY && !!process.env.AI_MODEL } : { provider, model: process.env.AI_MODEL ?? "claude-opus-5-6", ready: !!process.env.ANTHROPIC_API_KEY };
};
const DAILY = () => Number(process.env.AI_DAILY_REQUESTS_PER_USER ?? 40);
export class AiError extends Error {}
/** Prices per million tokens, for the cost estimate only. Set these if your model or contract differs. */
const price = () => [Number(process.env.AI_PRICE_INPUT ?? 4), Number(process.env.AI_PRICE_OUTPUT ?? 20)];
export async function complete(userId: string, purpose: string, system: string, messages: { role: "user" | "assistant"; content: string }[]): Promise<{ text: string; model: string }> {
  const c = aiConfig(); if (!c.ready) throw new AiError("AI is not configured. An administrator must add an API key.");
  // The request is counted before it is sent, so parallel requests cannot exceed the limit.
  const id = await asSystem(async (db) => { await db.q("select pg_advisory_xact_lock(hashtext($1))", ["ai:" + userId]); const n = await db.one("select count(*)::int n from ai_usage where user_id=$1 and created_at > now()-interval '1 day'", [userId]); if (n!.n >= DAILY()) return null; return (await db.one("insert into ai_usage (user_id,provider,model,purpose,status) values ($1,$2,$3,$4,'started') returning id", [userId, c.provider, c.model, purpose]))!.id; });
  if (!id) throw new AiError(`Daily AI limit reached (${DAILY()} requests)`);
  const done = (status: string, i = 0, o = 0) => { const [pi, po] = price(); return asSystem((db) => db.q("update ai_usage set status=$2,input_tokens=$3,output_tokens=$4,est_cost_usd=$5 where id=$1", [id, status, i, o, (i * pi + o * po) / 1e6])); };
  try {
    if (c.provider === "openai") {
      const r = await fetch(`${process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"}/chat/completions`, { method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: c.model, messages: [{ role: "system", content: system }, ...messages] }), signal: AbortSignal.timeout(180000) });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new AiError(`AI provider returned HTTP ${r.status}`);
      const text = j.choices?.[0]?.message?.content; if (!text) throw new AiError("The AI provider returned no answer"); await done("ok", j.usage?.prompt_tokens, j.usage?.completion_tokens); return { text, model: j.model ?? c.model };
    }
    const r = await new Anthropic({ timeout: 280000, maxRetries: 1 }).beta.messages.create({ model: c.model, max_tokens: 16000, system, messages, output_config: { effort: "medium" }, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
    await done(r.stop_reason ?? "ok", r.usage.input_tokens, r.usage.output_tokens);
    if (r.stop_reason === "refusal") throw new AiError("The AI provider declined this request. Try rephrasing it.");
    const text = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim(); if (!text) throw new AiError("The AI returned no answer");
    return { text: r.stop_reason === "max_tokens" ? `${text}\n\n*This answer was cut off at the length limit.*` : text, model: r.model };
  } catch (e) {
    if (e instanceof AiError) { await asSystem((db) => db.q("update ai_usage set status='failed' where id=$1 and status='started'", [id])); throw e; }
    await done("failed"); console.error("AI request failed", redact((e as Error).message));
    if (e instanceof Anthropic.AuthenticationError) throw new AiError("The AI key was rejected"); if (e instanceof Anthropic.RateLimitError) throw new AiError("The AI provider is busy. Try again shortly."); throw new AiError("The AI provider could not be reached");
  }
}
