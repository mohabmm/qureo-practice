// بوابة ألعاب المناهج على Vercel: من غير كود شغال على الجهاز ده، اللعبة بتحوّل لصفحة الكود
// المفتاح: النسخة اللي بتظهر للناس على eldahab.org. السطرين دول بس هم اللي بيتغيروا.
const GOLD_HOME = "/gold/v2.html"; // الموبايل. V2. For V1: "/gold/index.html"
const GOLD_DESKTOP = "/gold/index.html"; // الكمبيوتر والتابلت. V1 لحد ما شكل الكمبيوتر الجديد يجهز
const GOLD_V1 = "/gold/index.html";

export const config = { matcher: ["/", "/gold", "/gold/", "/gold/index.html", "/game", "/game/", "/game/index.html", "/statics", "/statics/", "/statics/index.html"] };

function isPhone(request) {
  const ua = request.headers.get("user-agent") || "";
  return request.headers.get("sec-ch-ua-mobile") === "?1" || /Mobi|iPhone|iPod|IEMobile|Opera Mini/i.test(ua);
}

// eldahab.org: الصفحة الرئيسية للدومين هي حاسبة الدهب، وباقي العناوين زي ما هي.
// العناوين القديمة (/gold/ و /gold/index.html، ومنها اللي نزّل الحاسبة على موبايله زمان) ماشية مع المفتاح برضه.
// ?v1 في آخر العنوان بيفتح النسخة الأولى دايمًا، للمقارنة.
function goldHome(request) {
  const u = new URL(request.url);
  const p = u.pathname, old = p === "/gold" || p === "/gold/" || p === GOLD_V1;
  if (p !== "/" && !old) return null;
  const h = u.hostname.toLowerCase();
  if (h !== "eldahab.org" && h !== "www.eldahab.org") return undefined;
  const to = u.searchParams.has("v1") ? GOLD_V1 : (GOLD_HOME === GOLD_DESKTOP || isPhone(request) ? GOLD_HOME : GOLD_DESKTOP);
  if (old && to === GOLD_V1) return undefined; // العنوان القديم والمطلوب النسخة الأولى: الملف نفسه زي ما هو
  u.pathname = to;
  return new Response(null, { headers: { "x-middleware-rewrite": u.toString(), "Vary": "User-Agent" } });
}

const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
function cookie(req, name) {
  const m = (req.headers.get("cookie") || "").split(";").map(s => s.trim()).find(s => s.startsWith(name + "="));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : "";
}

export default async function middleware(request) {
  const home = goldHome(request);
  if (home !== null) return home; // "/" على أي دومين: يا الحاسبة يا الصفحة العادية، من غير بوابة الألعاب
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
  const admin = process.env.ADMIN_KEY || "";
  if (!url || !token || !admin) return; // لسه ما اتظبطش، اللعب مفتوح زي الأول

  const path = new URL(request.url).pathname;
  const g = path.startsWith("/statics") ? "statics" : "game";

  const adm = cookie(request, "adm").split(".");
  if (adm.length === 2 && adm[1] === await hmac(admin, "adm|" + adm[0])) return;

  const p = cookie(request, "acc_" + g).split(".");
  if (p.length === 3 && p[2] === await hmac(token, g + "|" + p[0] + "|" + p[1])) {
    try {
      const r = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(["HGET", "c:" + p[0], "dev"]) });
      const j = await r.json();
      if (j.result === p[1]) return;
    } catch (e) {
      return; // المخزن مش بيرد: الكوكي متوقع صح، فنسيبه يلعب
    }
  }
  return Response.redirect(new URL("/gate/?g=" + g, request.url), 307);
}
