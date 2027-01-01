// Google sign-in in front of every file of the site. Fails closed: with a missing
// setting it answers 503, and Netlify itself blocks the request if this code throws.
// Settings (Netlify > Environment variables): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET,
// SESSION_SECRET (32+ characters), ALLOWED_EMAILS (comma separated).
// The addresses in ALLOWED_EMAILS always get in, and the first one is the owner. The owner
// adds and removes everyone else at /invite; that list is kept in Netlify Blobs.
import { getStore } from "@netlify/blobs";

const DAY = 86400;
const SESSION_DAYS = 30;
const enc = new TextEncoder();
const env = (k) => (Netlify.env.get(k) ?? "").trim();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const key = () => crypto.subtle.importKey("raw", enc.encode(env("SESSION_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

async function seal(kind, data, seconds) {
  const body = b64(enc.encode(JSON.stringify({ ...data, kind, exp: Math.floor(Date.now() / 1000) + seconds })));
  return `${body}.${b64(await crypto.subtle.sign("HMAC", await key(), enc.encode(body)))}`;
}
async function open(kind, token) {
  try {
    const [body, sig] = (token ?? "").split(".");
    if (!body || !sig || !(await crypto.subtle.verify("HMAC", await key(), unb64(sig), enc.encode(body)))) return null;
    const data = JSON.parse(new TextDecoder().decode(unb64(body)));
    return data.kind === kind && data.exp > Date.now() / 1000 ? data : null;
  } catch { return null; }
}
const readCookie = (request, name) =>
  (request.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(name + "="))?.slice(name.length + 1);
const cookie = (name, value, seconds) => `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
const fixed = () => env("ALLOWED_EMAILS").toLowerCase().split(/[\s,;]+/).filter(Boolean);
const store = () => getStore({ name: "invites", consistency: "strong" });
const invited = async () => { const l = await store().get("emails", { type: "json" }); return Array.isArray(l) ? l : []; };
async function allowed(email) {
  if (typeof email !== "string" || !email) return false;
  const e = email.toLowerCase();
  if (fixed().includes(e)) return true;
  try { return (await invited()).includes(e); } catch { return false; } // no list, no entry
}
const esc = (t) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Owner only: see, add and remove invited addresses.
async function invite(request, url) {
  let list = await invited(), note = "";
  if (request.method === "POST") {
    if (request.headers.get("origin") !== url.origin) return new Response("Forbidden", { status: 403 });
    const form = await request.formData();
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    if (form.get("do") === "remove") list = list.filter((e) => e !== email);
    else if (!/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(email) || email.length > 254) note = "הכתובת לא תקינה · Not a valid address";
    else if (!list.includes(email) && !fixed().includes(email)) list = [...list, email];
    if (!note) { await store().setJSON("emails", list); return go("/invite"); } // ponytail: last write wins, one owner
  }
  const rows = list.map((e) => `<li><bdi>${esc(e)}</bdi><form method="post"><input type="hidden" name="do" value="remove"><input type="hidden" name="email" value="${esc(e)}"><button aria-label="הסרת ${esc(e)}">הסרה · Remove</button></form></li>`).join("");
  return new Response(`<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>הזמנת בני משפחה</title>
<style>body{margin:0 auto;max-width:34em;padding:32px 20px;font:18px/1.5 system-ui,sans-serif;background:#fafafa;color:#15171c}h1{font-size:26px;margin:0 0 8px}p{margin:0 0 20px}form{display:flex;gap:8px;flex-wrap:wrap}label{flex-basis:100%}input[type=email]{flex:1;min-width:0;padding:10px;font:inherit;border:1px solid #777;border-radius:6px;direction:ltr}button{padding:10px 16px;font:inherit;border:1px solid #15171c;border-radius:6px;background:#fff;color:#15171c;cursor:pointer}.add button{background:#15171c;color:#fff}ul{list-style:none;padding:0;margin:28px 0}li{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-top:1px solid #ddd;overflow-wrap:anywhere}.note{color:#a11}a{color:#2356a8}:focus-visible{outline:3px solid #2356a8;outline-offset:2px}</style>
<h1>הזמנת בני משפחה</h1><p>מוסיפים כתובת של חשבון Google ושולחים לאדם את הקישור <bdi>${esc(url.origin)}</bdi>. האתר לא שולח הודעה בעצמו.</p>${note && `<p class="note" role="alert">${note}</p>`}
<form class="add" method="post"><label for="email">כתובת דוא״ל · Email</label><input id="email" name="email" type="email" required autocomplete="off"><button>הוספה · Add</button></form>
<ul>${rows || "<li>עדיין לא הוזמן אף אחד.</li>"}</ul><p><a href="/">חזרה לאילן</a></p></html>`, { headers: {
    "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" } });
}
// Same-site paths only: no "//host", no backslash tricks.
const safeNext = (p) => (typeof p === "string" && /^\/(?![/\\])[^\\\s]*$/.test(p) && !p.startsWith("/auth/") ? p : "/");

function go(location, cookies = []) {
  const h = new Headers({ Location: location, "Cache-Control": "no-store" });
  for (const c of cookies) h.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers: h });
}
function page(status, he, en, next, cookies = []) {
  const button = next === null ? "" : `<a href="/auth/login?next=${encodeURIComponent(next)}"><bdi>כניסה עם Google</bdi> · <bdi>Sign in with Google</bdi></a>`;
  const h = new Headers({
    "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  });
  for (const c of cookies) h.append("Set-Cookie", c);
  return new Response(`<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>אתר פרטי</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:12px;padding:24px;text-align:center;font:18px/1.5 system-ui,sans-serif;background:#fafafa;color:#15171c}p{margin:0;max-width:32em}p a{color:#2356a8}body>a{margin-top:12px;padding:12px 20px;border-radius:6px;background:#15171c;color:#fff;text-decoration:none}a:focus-visible{outline:3px solid #2356a8;outline-offset:3px}</style>
<p>${he}</p><p dir="ltr" lang="en">${en}</p>${button}</html>`, { status, headers: h });
}

// The only two pages open to everyone. Google asks for them. They must never carry family details.
const PUBLIC = {
  "/about": ["<b>Family Archive</b><br>ארכיון משפחתי פרטי: אילן יוחסין, תמונות ומסמכים. האתר פתוח לבני משפחה שהוזמנו בלבד. הכניסה עם Google משמשת רק כדי לבדוק שכתובת הדוא״ל שלכם ברשימת המוזמנים.<br><a href=\"/privacy\">מדיניות פרטיות</a>",
    "<b>Family Archive</b><br>A private family archive: a family tree, photographs and documents, open only to invited relatives. Google sign-in is used only to check that your email address is on the invitation list.<br><a href=\"/privacy\">Privacy policy</a>"],
  "/privacy": ["<b>מדיניות פרטיות</b><br>בכניסה עם Google האתר מקבל את כתובת הדוא״ל שלכם ואת המזהה הבסיסי של חשבון Google, ולא שום מידע אחר מהחשבון. הכתובת משמשת רק לבדיקה מול רשימת המוזמנים.<br>אחרי הכניסה נשמרת בדפדפן עוגייה חתומה עם הכתובת, עד 30 יום, כדי שלא תצטרכו להיכנס שוב. אין פרסום ואין מעקב, והמידע לא נמכר. שאלה שכותבים בתיבת השאלות נשלחת, יחד עם פרטים מהארכיון שדרושים לתשובה, אל Anthropic, החברה שמפעילה את Claude, והיא עשויה לשמור אותם עד 30 יום או יותר לפי תנאיה. האתר סופר כמה שאלות נשאלו ביום מכל כתובת. מעבר לכך המידע לא נמסר לאחרים. האתר מתארח ב-Netlify, שעשויה לשמור יומנים טכניים כמו כתובת IP.<br>להסרה מרשימת המוזמנים פנו למי שהזמין אתכם, או לכתובת התמיכה שמופיעה במסך הכניסה של Google. אפשר לבטל את הגישה גם בהגדרות חשבון Google.",
    "<b>Privacy policy</b><br>When you sign in with Google, this site receives your email address and basic Google account identifier, and nothing else from your account. The address is used only to check it against the invitation list.<br>After sign-in, a signed cookie holding the address stays in your browser for up to 30 days so you need not sign in again. There is no advertising or tracking, and the information is never sold. A question you type in the question box is sent, with the archive details needed to answer it, to Anthropic, the company that runs Claude, which may keep them for 30 days or longer under its own terms. The site counts how many questions each address asks per day. Beyond that, nothing is shared. The site is hosted by Netlify, which may keep technical logs such as IP addresses.<br>To be removed from the list, ask the person who invited you or write to the support address shown on the Google sign-in screen. You can also remove access in your Google account settings."],
};

export default async function auth(request, context) {
  const url = new URL(request.url);
  if (Object.hasOwn(PUBLIC, url.pathname)) return page(200, ...PUBLIC[url.pathname], url.pathname === "/about" ? "/" : null);
  if (["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "ALLOWED_EMAILS"].some((k) => !env(k)) || env("SESSION_SECRET").length < 32)
    return page(503, "האתר עדיין לא הוגדר.", "This site is not set up yet.", null);
  const redirectUri = `${url.origin}/auth/callback`;

  if (url.pathname === "/auth/login") {
    const state = b64(crypto.getRandomValues(new Uint8Array(24)));
    const nonce = b64(crypto.getRandomValues(new Uint8Array(24)));
    const q = new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), redirect_uri: redirectUri, response_type: "code",
      scope: "openid email", state, nonce, prompt: "select_account" });
    return go(`https://accounts.google.com/o/oauth2/v2/auth?${q}`,
      [cookie("fa_login", await seal("login", { state, nonce, next: safeNext(url.searchParams.get("next")) }, 600), 600)]);
  }
  if (url.pathname === "/auth/logout")
    return page(200, "יצאתם מהאתר.", "You are signed out.", "/", [cookie("fa_session", "", 0)]);
  if (url.pathname === "/auth/callback") {
    const clear = cookie("fa_login", "", 0);
    const login = await open("login", readCookie(request, "fa_login"));
    const code = url.searchParams.get("code");
    const retry = () => page(400, "הכניסה לא הושלמה. נסו שוב.", "Sign-in did not finish. Please try again.", "/", [clear]);
    if (!login || !code || url.searchParams.get("state") !== login.state) return retry();
    const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({
      code, client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), redirect_uri: redirectUri, grant_type: "authorization_code" }) });
    if (!res.ok) return retry();
    // The token comes straight from Google over TLS, so its claims are checked, not its signature (OpenID Core 3.1.3.7).
    let c;
    try { c = JSON.parse(new TextDecoder().decode(unb64((await res.json()).id_token.split(".")[1]))); } catch { return retry(); }
    const good = ["https://accounts.google.com", "accounts.google.com"].includes(c.iss) && c.aud === env("GOOGLE_CLIENT_ID") &&
      c.exp > Date.now() / 1000 && c.nonce === login.nonce && c.email_verified === true;
    if (!good) return retry();
    if (!(await allowed(c.email))) return page(403, "לחשבון הזה אין גישה. בקשו מבעל האתר להוסיף אותו.", "This account has no access. Ask the site owner to add it.", "/", [clear]);
    return go(login.next, [clear, cookie("fa_session", await seal("session", { email: c.email }, SESSION_DAYS * DAY), SESSION_DAYS * DAY)]);
  }

  const session = await open("session", readCookie(request, "fa_session"));
  if (!session || !(await allowed(session.email))) { // the list is read on every request, so removing an address takes effect at once
    const wantsPage = (request.headers.get("accept") ?? "").includes("text/html");
    return wantsPage ? page(401, "אתר משפחתי פרטי. הכניסה למוזמנים בלבד.", "A private family site, open to invited people only.", safeNext(url.pathname + url.search))
      : new Response("Sign in first", { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  if (url.pathname === "/invite") {
    if (session.email.toLowerCase() !== fixed()[0]) return page(403, "הדף הזה פתוח לבעל האתר בלבד.", "Only the site owner can open this page.", null);
    return invite(request, url);
  }
  // Loaded only when used, so a fault in the chat cannot close the whole site.
  if (url.pathname === "/api/ask") return (await import("../ask.js")).ask(request, url, session.email);
  if (url.pathname.startsWith("/api/")) return Response.json({ error: "not_available" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const upstream = await context.next();
  const out = new Response(upstream.body, upstream);
  out.headers.set("Cache-Control", "private, no-store");
  out.headers.set("X-Robots-Tag", "noindex, nofollow");
  return out;
}
export const config = { path: "/*", onError: "fail" };
