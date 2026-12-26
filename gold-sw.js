// عامل الخدمة لحاسبة الدهب: بيخلي الحاسبة تتنزل كتطبيق، ولو النت قطع بيفتح آخر نسخة اتفتحت.
// الصفحات بتيجي من النت الأول دايما (عشان السعر يبقى جديد)، والنسخة المحفوظة للطوارئ بس.
var C = "gold-pages-v1"; // نسخة 2: إشعار سعر الدهب
self.addEventListener("install", function(){ self.skipWaiting(); });
self.addEventListener("activate", function(e){
  e.waitUntil(caches.keys().then(function(ks){ return Promise.all(ks.filter(function(k){ return k.indexOf("gold-pages-") === 0 && k !== C; }).map(function(k){ return caches.delete(k); })); }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener("fetch", function(e){
  var r = e.request;
  if (r.method !== "GET" || r.mode !== "navigate") return;
  var key = r.url.split("#")[0].split("?")[0];
  e.respondWith(fetch(r).then(function(res){
    if (res && res.ok && res.type === "basic") { var cp = res.clone(); caches.open(C).then(function(c){ c.put(key, cp); }); }
    return res;
  }).catch(function(){
    return caches.match(key).then(function(m){ return m || caches.match(new URL("./", self.registration.scope).href) || Response.error(); });
  }));
});

// تذكير يومي بسعر الدهب: السيرفر بيبعت إشارة فاضية، والعامل بيجيب سعر النهارده ويعرضه
var NS = "gold_mm_2026";
function hit(k){ return fetch("https://abacus.jasoncameron.dev/hit/" + NS + "/" + k, {cache:"no-store"}).catch(function(){}); }
function fmtN(n){ try{ return Number(n).toLocaleString("en-US"); }catch(e){ return String(n); } }
// تذكير الزكاة: الصفحة بتحفظ ميعاده هنا (gold-zak). لو النهارده ميعاده نعرض «ميعاد زكاتك»، ولو التذكير اليومي شغال نعرض السعر كمان
function calParts(date, c){
  var p = {};
  new Intl.DateTimeFormat("en-u-ca-" + (c === "h" ? "islamic-umalqura" : "gregory"), {timeZone: "Africa/Cairo", year: "numeric", month: "numeric", day: "numeric"}).formatToParts(date).forEach(function(x){ p[x.type] = x.value; });
  return {m: Number(p.month), d: Number(p.day), k: p.year + "-" + p.month + "-" + p.day};
}
function zMatch(z, date){
  try{
    if (!z || !z.m || !z.d) return false;
    var a = calParts(date, z.c);
    if (a.m !== z.m) return false;
    if (a.d === z.d) return true;
    return z.d > a.d && calParts(new Date(date.getTime() + 864e5), z.c).m !== a.m;
  }catch(e){ return false; }
}
function zRead(){ return caches.open("gold-zak").then(function(c){ return c.match("/__zak"); }).then(function(m){ return m ? m.json() : null; }).catch(function(){ return null; }); }
function zWrite(o){ return caches.open("gold-zak").then(function(c){ return c.put("/__zak", new Response(JSON.stringify(o), {headers: {"Content-Type": "application/json"}})); }).catch(function(){}); }
// تنبيه «فلوسك بقت تجيب كام جرام»: الصفحة بتحفظ المبلغ هنا (gold-bud)، والحسبة هي هي حسبة الصفحة (سبايك عيار 24، مصنعية ودمغة للجرام)
function bRead(){ return caches.open("gold-bud").then(function(c){ return c.match("/__bud"); }).then(function(m){ return m ? m.json() : null; }).catch(function(){ return null; }); }
function budG(B, ps, fee){
  var per = ps + fee, raw = ps ? B / per : 0, g = Math.floor(raw * 2 + 1e-9) / 2;
  if (g % 1 && g < 2.5) g -= .5;
  return g;
}
function budMsg(bd, j){
  try{
    if (!bd || !(bd.b > 0) || !j || !j.ok || !j.k24 || !(j.k24.sell > 1000)) return null;
    var g = budG(Number(bd.b), Math.round(j.k24.sell), bd.fee >= 0 ? Number(bd.fee) : 84);
    if (!(g > 0)) return null;
    var u = typeof bd.u === "string" && /^\/[A-Za-z0-9._\/-]*$/.test(bd.u) && bd.u.indexOf("//") < 0 ? bd.u.slice(1) : "";
    return {body: "الـ " + fmtN(bd.b) + " جنيه بتوعك بقت تجيب " + g.toLocaleString("en-US", {maximumFractionDigits: 2}) + " جرام دهب عيار 24.\nجرام عيار 24: " + fmtN(j.k24.sell) + " جنيه\nدوس تشوف الحسبة بسعر النهارده.", url: self.registration.scope + u + "?src=pushb"};
  }catch(e){ return null; }
}
self.addEventListener("push", function(e){
  var base = self.registration.scope.replace(/\/gold\/$/, "/");
  var got = Promise.race([fetch(base + "api/gold", {cache:"no-store"}).then(function(r){ return r.json(); }), new Promise(function(ok){ setTimeout(function(){ ok(null); }, 6000); })]);
  e.waitUntil(Promise.all([got.catch(function(){ return null; }), zRead(), bRead()]).then(function(a){
    var j = a[0], zs = a[1] || {}, now = new Date(), day = calParts(now, "g").k, jobs = [];
    // اللي مختار الزكاة بس: أي إشارة قريبة من ميعاده تبقى هي التذكير (لو تقويم الموبايل فرق يوم عن السيرفر)
    var zDue = !!zs.z && zs.shown !== day && (zMatch(zs.z, now) || (zs.daily === false && (zMatch(zs.z, new Date(now.getTime() - 864e5)) || zMatch(zs.z, new Date(now.getTime() + 864e5)))));
    if (zDue) {
      hit("zak_shown"); zs.shown = day; jobs.push(zWrite(zs));
      var zb = zs.amt > 0 ? "آخر مرة حسبتها كانت حوالي " + fmtN(zs.amt) + " جنيه. ادخل احسب زكاة مالك بسعر النهارده وطلّعها." : "ادخل احسب زكاة مالك بسعر الدهب النهارده.";
      jobs.push(self.registration.showNotification("ميعاد زكاتك النهارده", {body: zb, icon: "/gold/icon-192.png", badge: "/gold/icon-192.png", tag: "gold-zakat", data: {url: self.registration.scope + "?src=pushz#zakat"}, dir: "rtl", lang: "ar"}));
    }
    if (zs.daily !== false || !zDue) {
      var body = "دوس تشوف سعر النهارده، وحسبتك وسبايكك بقت بكام.";
      if (j && j.ok && j.k24 && j.k21) body = "جرام عيار 21: " + fmtN(j.k21.sell) + " جنيه\nجرام عيار 24: " + fmtN(j.k24.sell) + " جنيه\nدوس تشوف حسبتك وسبايكك بقت بكام.";
      var bm = budMsg(a[2], j);
      hit("push_shown");
      if (bm) hit("pushb_shown");
      jobs.push(self.registration.showNotification("سعر الدهب النهارده", {body: bm ? bm.body : body, icon: "/gold/icon-192.png", badge: "/gold/icon-192.png", tag: "gold-daily", data: {url: bm ? bm.url : self.registration.scope + "?src=push"}, dir: "rtl", lang: "ar"}));
    }
    return Promise.all(jobs);
  }));
});
self.addEventListener("notificationclick", function(e){
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || "/?src=push";
  e.waitUntil(self.clients.matchAll({type: "window", includeUncontrolled: true}).then(function(cs){
    for (var i = 0; i < cs.length; i++) { if (cs[i].url.indexOf(self.registration.scope) === 0 && "navigate" in cs[i]) { return cs[i].navigate(url).then(function(c){ return c && c.focus(); }); } }
    return self.clients.openWindow(url);
  }));
});
