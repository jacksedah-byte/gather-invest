import { safeEqual } from "@/lib/crypto"; import { JOBS, runJob, type JobName } from "@/lib/market/ingest";
export const maxDuration = 300;
/** Called by a scheduler with "Authorization: Bearer CRON_SECRET". Several jobs may be joined with "+", for example quotes+alerts+emails. */
export async function GET(r: Request, c: { params: Promise<{ job: string }> }) { const s = process.env.CRON_SECRET; if (!s || s.length < 24 || !safeEqual(r.headers.get("authorization") ?? "", `Bearer ${s}`)) return Response.json({ error: "unauthorised" }, { status: 401 }); const jobs = decodeURIComponent((await c.params).job).split("+"); if (jobs.some((j) => !(j in JOBS))) return Response.json({ error: "unknown job" }, { status: 404 }); const out: Record<string, unknown> = {}; for (const j of jobs) out[j] = await runJob(j as JobName); return Response.json(out); }
export const POST = GET;
