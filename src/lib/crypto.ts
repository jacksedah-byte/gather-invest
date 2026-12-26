import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
const N = 2 ** 15, R = 8, P = 3; // OWASP-recommended scrypt parameters (about 32 MB per hash)
const kdf = (pw: string, salt: Buffer, n: number, r: number, p: number) => new Promise<Buffer>((ok, no) => scrypt(pw.normalize("NFKC"), salt, 32, { N: n, r, p, maxmem: 256 * n * r }, (e, k) => (e ? no(e) : ok(k))));
export async function hashPassword(pw: string) { const s = randomBytes(16); return `scrypt$${N}$${R}$${P}$${s.toString("base64")}$${(await kdf(pw, s, N, R, P)).toString("base64")}`; }
export async function verifyPassword(pw: string, stored: string) { const [, n, r, p, s, h] = stored.split("$"), want = Buffer.from(h, "base64"); return timingSafeEqual(await kdf(pw, Buffer.from(s, "base64"), +n, +r, +p), want); }
export const newToken = () => randomBytes(32).toString("base64url");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const safeEqual = (a: string, b: string) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));
const key = () => { const k = Buffer.from(process.env.APP_ENCRYPTION_KEY ?? "", "base64"); if (k.length !== 32) throw new Error("APP_ENCRYPTION_KEY must be 32 bytes, base64 encoded"); return k; };
export function encrypt(text: string) { const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv), b = Buffer.concat([c.update(text, "utf8"), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]).toString("base64"); }
export function decrypt(s: string) { const b = Buffer.from(s, "base64"), d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"); }
const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const newTotpSecret = () => Array.from(randomBytes(32), (b) => A[b & 31]).join("");
const b32 = (s: string) => { let bits = ""; for (const c of s) bits += A.indexOf(c).toString(2).padStart(5, "0"); return Buffer.from(bits.match(/.{8}/g)!.map((x) => parseInt(x, 2))); };
export function totp(secret: string, step: number) { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(step)); const h = createHmac("sha1", b32(secret)).update(m).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0"); }
/** Accepts the current code and one step either side. Returns the matched step so callers can reject reuse. */
export function checkTotp(secret: string, code: string, lastStep = 0, now = Date.now()): number | null { const s = Math.floor(now / 30000); for (const x of [s, s - 1, s + 1]) if (x > lastStep && safeEqual(totp(secret, x), code.replace(/\s/g, ""))) return x; return null; }
