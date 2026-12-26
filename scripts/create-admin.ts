import "./env";
import { createInterface } from "node:readline/promises";
/** Usage: npm run admin:create -- you@example.com "Your Name"   (password is asked for, or read from ADMIN_PASSWORD) */
(async () => {
  const [email, name = "Owner"] = process.argv.slice(2); if (!email?.includes("@")) throw new Error('Usage: npm run admin:create -- email "Name"');
  let pw = process.env.ADMIN_PASSWORD; if (!pw) { const rl = createInterface({ input: process.stdin, output: process.stdout }); pw = await rl.question("Password (12+ characters): "); rl.close(); }
  if (pw.length < 12) throw new Error("Use at least 12 characters");
  const { asSystem } = await import("../src/lib/db"), { hashPassword } = await import("../src/lib/crypto"), hash = await hashPassword(pw);
  await asSystem(async (db) => {
    const u = await db.one("insert into users (email,password_hash,role) values ($1,$2,'admin') returning id", [email, hash]);
    await db.q("insert into profiles (user_id,display_name) values ($1,$2)", [u!.id, name]); await db.q("insert into portfolios (user_id,name) values ($1,'My portfolio')", [u!.id]);
  });
  console.log(`Administrator ${email} created`); process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
