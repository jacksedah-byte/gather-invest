import "./env";
/** Long-running scheduler for hosts without cron. Due times come from the job log, so restarts never double-run or skip. */
const H = 60, PLAN = { quotes: 15, nse: 6 * H, history: 6 * H, fx: 12 * H, news: H, dividends: 24 * H, macro: 24 * H, fundamentals: 12 * H, universe: 7 * 24 * H, maintenance: 24 * H, alerts: 5, emails: 5 } as const;
(async () => {
  const { runJob } = await import("../src/lib/market/ingest"), { asSystem } = await import("../src/lib/db"), { marketStatus } = await import("../src/lib/market/calendar"); let stop = false; for (const s of ["SIGTERM", "SIGINT"] as const) process.on(s, () => { stop = true; });
  console.log("worker started");
  while (!stop) {
    try {
      const last = new Map((await asSystem((db) => db.q("select job, max(started_at) t from data_ingestion_logs group by 1"))).map((r) => [r.job as string, +r.t])), now = Date.now(), open = ["NSE", "NYSE", "LSE"].some((x) => marketStatus(x, new Date()).state === "OPEN");
      for (const [job, mins] of Object.entries(PLAN)) { const every = job === "quotes" && !open ? 6 * H : mins; if (stop || now - (last.get(job) ?? 0) < every * 60000) continue; const r = await runJob(job as keyof typeof PLAN); if (r.records || r.failures) console.log(new Date().toISOString(), job, r.status, r.records, r.failures, r.message ?? ""); }
    } catch (e) { console.error("worker:", (e as Error).message); }
    for (let i = 0; i < 30 && !stop; i++) await new Promise((r) => setTimeout(r, 1000));
  }
  process.exit(0);
})();
