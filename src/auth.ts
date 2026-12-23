import { type Env, HttpError } from "./env.ts";
const enc = new TextEncoder(), COOKIE = "mg_session", DAYS = 60;

const key = (s: string) => crypto.subtle.importKey("raw", enc.encode(s), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map((x) => parseInt(x, 16)));

function secrets(env: Env) {
  if (!env.APP_PASSCODE || env.APP_PASSCODE.length < 12 || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32)
    throw new HttpError(503, "not_configured");
  // Changing the passcode signs every device out, because it is part of the signing key.
  return { pass: env.APP_PASSCODE, sign: env.SESSION_SECRET + "\n" + env.APP_PASSCODE };
}

export async function signedIn(req: Request, env: Env): Promise<boolean> {
  const { sign } = secrets(env);
  const m = (req.headers.get("cookie") ?? "").match(/(?:^|;\s*)mg_session=(\d+)\.([0-9a-f]{64})(?:;|$)/);
  if (!m || Number(m[1]) < Date.now()) return false;
  return crypto.subtle.verify("HMAC", await key(sign), unhex(m[2]), enc.encode(m[1]));
}

const cookie = (req: Request, v: string, age: number) =>
  `${COOKIE}=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(req.url).protocol === "https:" ? "; Secure" : ""}`;

export async function login(req: Request, env: Env): Promise<Response> {
  const { pass, sign } = secrets(env);
  const ip = req.headers.get("cf-connecting-ip") ?? "local", now = Date.now(), since = now - 15 * 60_000;
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_failures WHERE ip = ? AND at > ?").bind(ip, since).first<{ n: number }>();
  if ((row?.n ?? 0) >= 8) throw new HttpError(429, "too_many_attempts");
  const body = await req.json<{ passcode?: unknown }>().catch(() => ({ passcode: "" }));
  // Verifying a MAC compares in constant time.
  const k = await key(sign), given = await crypto.subtle.sign("HMAC", k, enc.encode(String(body.passcode ?? "")));
  if (!(await crypto.subtle.verify("HMAC", k, given, enc.encode(pass)))) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM login_failures WHERE at <= ?").bind(since),
      env.DB.prepare("INSERT INTO login_failures (ip, at) VALUES (?, ?)").bind(ip, now),
    ]);
    throw new HttpError(401, "wrong_passcode");
  }
  const exp = String(now + DAYS * 86400_000);
  return Response.json({ ok: true }, { headers: { "set-cookie": cookie(req, `${exp}.${hex(await crypto.subtle.sign("HMAC", k, enc.encode(exp)))}`, DAYS * 86400) } });
}
export const logout = (req: Request) => Response.json({ ok: true }, { headers: { "set-cookie": cookie(req, "", 0) } });
