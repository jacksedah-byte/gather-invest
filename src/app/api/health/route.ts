import { asSystem } from "@/lib/db";
export async function GET() { try { await asSystem((db) => db.q("select 1")); return Response.json({ status: "ok" }); } catch { return Response.json({ status: "error" }, { status: 503 }); } }
