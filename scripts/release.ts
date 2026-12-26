import "./env";
import { migrate } from "./migrate"; import { schedule } from "./schedule";
/** Runs before a Vercel build. Only production deployments touch the database, so a preview can never alter it. */
(async () => {
  if (process.env.VERCEL_ENV !== "production") return console.log("not a production deployment: database left alone");
  if (Buffer.from(process.env.APP_ENCRYPTION_KEY ?? "", "base64").length !== 32) throw new Error("APP_ENCRYPTION_KEY must be 32 random bytes in base64 (openssl rand -base64 32)");
  await migrate(); if (process.env.DEMO_MODE !== "true") await schedule();
})().then(() => process.exit(0), (e) => { console.error(`release: ${(e as Error).message}`); process.exit(1); });
