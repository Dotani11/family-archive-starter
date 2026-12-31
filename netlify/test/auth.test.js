// Run: bun test netlify/test   (no network: Google is faked)
import { expect, test, beforeEach, mock } from "bun:test";
let saved, broken;
mock.module("@netlify/blobs", () => ({ getStore: () => ({
  get: async () => { if (broken) throw new Error("down"); return saved; }, setJSON: async (_, v) => { saved = v; } }) }));
let vars;
globalThis.Netlify = { env: { get: (k) => vars[k] } };
const { default: auth, config } = await import("../edge-functions/auth.js");
const O = "https://site.test";
const next = { next: async () => new Response("SECRET", { headers: { "Cache-Control": "public" } }) };
const call = (path, cookie, accept = "text/html") => auth(new Request(O + path, { headers: { accept, ...(cookie && { cookie }) } }), next);
const jar = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
beforeEach(() => { saved = null; broken = false; vars = { GOOGLE_CLIENT_ID: "cid", GOOGLE_CLIENT_SECRET: "s", SESSION_SECRET: "x".repeat(40), ALLOWED_EMAILS: "a@x.com, B@x.com" }; });

async function signIn(claims = {}, { path = "/?person=p_I048", state } = {}) {
  const l = await call("/auth/login?next=" + encodeURIComponent(path));
  const q = new URL(l.headers.get("location")).searchParams;
  const body = { iss: "https://accounts.google.com", aud: "cid", exp: Date.now() / 1000 + 60, nonce: q.get("nonce"), email: "a@x.com", email_verified: true, ...claims };
  globalThis.fetch = async () => Response.json({ id_token: "h." + btoa(JSON.stringify(body)) + ".s" });
  return call(`/auth/callback?code=1&state=${state ?? q.get("state")}`, jar(l));
}
test("covers every path and fails closed", () => { expect(config).toEqual({ path: "/*", onError: "fail" }); });
test("nothing is served without a session", async () => {
  for (const p of ["/", "/family/published-bundle.json", "/family/evidence/item-1.png", "/_app/x.js", "/favicon.svg"])
    for (const a of ["text/html", "*/*"]) { const r = await call(p, null, a); expect(r.status).toBe(401); expect(await r.text()).not.toContain("SECRET"); }
});
test("a missing or short setting closes the site", async () => {
  for (const k of Object.keys(vars)) { const old = vars[k]; vars[k] = ""; expect((await call("/")).status).toBe(503); vars[k] = old; }
  vars.SESSION_SECRET = "short"; expect((await call("/")).status).toBe(503);
});
test("invited account gets in, returns to its page, uncached", async () => {
  const r = await signIn({ email: "b@X.com" }); expect(r.status).toBe(302); expect(r.headers.get("location")).toBe("/?person=p_I048");
  const p = await call("/", jar(r)); expect(await p.text()).toBe("SECRET"); expect(p.headers.get("cache-control")).toBe("private, no-store");
  vars.ALLOWED_EMAILS = "a@x.com"; expect((await call("/", jar(r))).status).toBe(401); // removed from the list
});
test("everyone else stays out", async () => {
  expect((await signIn({ email: "c@x.com" })).status).toBe(403);
  for (const c of [{ email_verified: false }, { aud: "other" }, { iss: "https://evil.test" }, { exp: 1 }, { nonce: "n" }]) expect((await signIn(c)).status).toBe(400);
  expect((await signIn({}, { state: "wrong" })).status).toBe(400);
});
test("forged, altered and swapped cookies fail", async () => {
  const good = (await signIn()).headers.getSetCookie().find((c) => c.startsWith("fa_session=")).split(";")[0];
  const [b, s] = good.slice(11).split(".");
  const other = btoa(JSON.stringify({ email: "a@x.com", kind: "session", exp: 9e9 }));
  const login = jar(await call("/auth/login")).slice(9);
  for (const c of [`${other}.${s}`, `${b}.AAAA`, b, "", login]) expect((await call("/", "fa_session=" + c)).status).toBe(401);
});
test("no redirect to another site", async () => {
  for (const p of ["//evil.test", "https://evil.test", "/\\evil.test", "/auth/logout"]) expect((await signIn({}, { path: p })).headers.get("location")).toBe("/");
});
test("only the two public pages are open, and they never reach the site's files", async () => {
  for (const p of ["/about", "/privacy"]) { const r = await call(p); expect(r.status).toBe(200); const h = await r.text(); expect(h).toContain("Google"); expect(h).not.toContain("SECRET"); expect(h).not.toMatch(/p_I0|published-bundle/i); }
  for (const p of ["/about/", "/privacy/x", "/About", "/about.html", "/toString", "//about"]) expect((await call(p)).status).toBe(401);
});

const post = (cookie, body, origin = O) => auth(new Request(O + "/invite", { method: "POST", headers: { cookie, origin, accept: "text/html" }, body: new URLSearchParams(body) }), next);
test("only the owner opens the invite page", async () => {
  expect((await call("/invite")).status).toBe(401);
  const second = jar(await signIn({ email: "b@x.com" }));
  expect((await call("/invite", second)).status).toBe(403);
  expect((await post(second, { email: "evil@x.com" })).status).toBe(403); expect(saved).toBe(null);
  expect((await call("/invite", jar(await signIn()))).status).toBe(200);
});
test("inviting lets a person in, removing puts them out at once", async () => {
  const owner = jar(await signIn());
  expect((await post(owner, { email: "x@x.com" }, "https://evil.test")).status).toBe(403); expect(saved).toBe(null);
  expect((await post(owner, { email: "<b>no" })).status).toBe(200); expect(saved).toBe(null);
  expect((await post(owner, { email: " New@x.com " })).status).toBe(302); expect(saved).toEqual(["new@x.com"]);
  const guest = jar(await signIn({ email: "new@x.com" })); expect((await call("/", guest)).status).toBe(200);
  expect((await call("/invite", guest)).status).toBe(403);
  broken = true; expect((await call("/", guest)).status).toBe(401); expect((await call("/", owner)).status).toBe(200); broken = false;
  await post(owner, { do: "remove", email: "new@x.com" }); expect((await call("/", guest)).status).toBe(401);
});
