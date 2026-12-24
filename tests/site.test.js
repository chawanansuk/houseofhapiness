/**
 * Static regression checks for public pages, accessibility, analytics, and admin exports.
 * Run: node tests/site.test.js
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

const publicPages = ["index.html", "booking.html", "gallery.html", "attractions.html", "local.html", "services.html"];
for (const page of publicPages) {
  const html = read(page);
  assert.match(html, /<html lang="th">/, page + " must declare Thai document language");
  assert.match(html, /<meta name="description"/, page + " must have a meta description");
  assert.match(html, /<link rel="canonical"/, page + " must have a canonical URL");
  assert.match(html, /assets\/ui\.js/, page + " must load shared UI and page-view analytics");
}

const ui = read("assets/ui.js");
assert.match(ui, /\/_vercel\/insights\/script\.js/, "public analytics script must be injected");
assert.match(ui, /role", "dialog"/, "home lightbox must expose dialog semantics");
assert.match(ui, /img\.tabIndex = 0/, "home gallery images must be keyboard focusable");

const gallery = read("gallery.html");
assert.match(gallery, /role="button" tabindex="0"/, "gallery cards must be keyboard focusable");
assert.match(gallery, /e\.key === "Enter" \|\| e\.key === " "/, "gallery must open with keyboard");
assert.match(gallery, /lbTrigger.*focus/s, "gallery must restore focus after closing");

// Souvenir requests use guest chat. The kitchen endpoint only accepts food.
const services = read("services.html");
assert.match(services, /line\.me\/R\/oaMessage/);
assert.match(services, /wa\.me/);
assert.match(services, /ยาดมไทย/);
assert.doesNotMatch(services, /มัสมั่น|\/api\/order|In-Room Dining/);
const gifts = [...services.matchAll(/<article class="gift"[^>]*>/g)];
assert.equal(gifts.length, 15);
for (const page of [services, read("en/services.html")]) {
  const cards = [...page.matchAll(/<article class="gift" data-price="(\d+)"[^>]*>([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length, gifts.length);
  for (const [, amount, card] of cards) {
    assert.match(card, /<small class="profile" data-th="[^"]+" data-en="[A-Za-z][^"]+">/);
    if (card.includes('class="pack-label"')) {
      const each = (Number(amount) / 6).toFixed(2).replace(/\.00$/, "");
      assert.ok(card.includes("฿" + each + " per stick"));
    }
  }
}
assert.match(services, /แบบแผง 6 หลอด/);
assert.match(services, /Peppermint Field/);
for (const [, src] of services.matchAll(/src="(images\/gifts\/[^"]+)"/g)) {
  assert.ok(fs.existsSync(path.join(root, src)), src);
}

// นโยบาย rate parity: หน้าสาธารณะห้ามมีราคาห้อง/ข้อความเคลมเทียบ OTA — แขกถามราคาทาง LINE/WhatsApp
for (const page of ["index.html", "booking.html", "room-standard.html", "room-studio.html",
  "room-deluxe.html", "near-iconsiam.html", "near-chinatown.html", "loy-krathong.html", "new-year-countdown.html"]) {
  const html = read(page);
  assert.doesNotMatch(html, /฿700|฿800|฿850|700 บาท|priceRange/, page + " must not show room rates (rate parity policy)");
  assert.doesNotMatch(html, /ราคาดีที่สุด|ราคาดีกว่า|best rate|better rates/i, page + " must not claim better/best rates vs OTA");
  assert.doesNotMatch(html, /\bOTA\b|commission|คอมมิชชั่น|เว็บตัวกลาง|middleman|จองตรงถูกกว่า|cheaper booked direct/i, page + " must not compare against OTA / Booking.com");
  // ราคาที่ Google/Facebook อ่านได้ (og:description, JSON-LD offers.price) และคำเคลมเทียบราคา ก็ห้ามเช่นกัน
  assert.doesNotMatch(html, /\d{3} THB|THB\/night|"price":\s*"\d+"|"priceCurrency"|หาไม่ได้ในย่าน|won't find elsewhere|ราคาเดียวกัน|same-priced|\d+ บาทจากห้อง|฿\d+ more than|more than Standard/i,
    page + " must not expose room rates in meta/JSON-LD or make price-comparison claims");
}
assert.doesNotMatch(read("index.html"), /id="whydirect"|wbd-table/, "homepage must not carry the direct-vs-OTA comparison table");
assert.doesNotMatch(read("index.html"), /instead of Booking\.com/i, "homepage FAQ must not frame itself against Booking.com");
assert.doesNotMatch(read("assets/i18n.js"), /"wbd\.|\bOTA\b|คอมมิชชั่น|commission|ตัวกลาง/i, "shared i18n must not carry OTA comparison copy");
assert.match(read("assets/i18n.js").match(/"faq\.a4":[\s\S]*?\},/)[0], /LINE\/WhatsApp/, "direct-booking FAQ must point guests to ask rates in chat");
assert.doesNotMatch(read("assets/i18n.js"), /ราคาดีที่สุด|ราคาดีกว่า|best rate|better rates/i, "shared i18n must not carry rate-comparison claims");

// Prom Design pass 1: ไอคอนเส้นแทนอีโมจิ · hero ขายด้วยตัวเลข · ป้ายที่มาของรูป · เมนูไม่ล้นบน iPad
const home = read("index.html");
assert.doesNotMatch(home, /class="ico">[^<\s]/, "homepage icons must be line icons (data-icon), not emoji");
assert.ok((home.match(/data-icon="/g) || []).length >= 20, "homepage must paint icons via data-icon");
assert.match(read("assets/i18n.js").match(/"hero\.tagline":[\s\S]*?\},/)[0], /3 แบบ[\s\S]*~2 กม\.[\s\S]*3 layouts[\s\S]*~2 km/, "hero tagline must lead with real numbers, not adjectives");
assert.ok(home.indexOf('id="numbers"') < home.indexOf('id="rooms"'), "proof strip (numbers) must sit right under the hero, before rooms");
assert.match(home, /class="prov real"/, "own photos must carry the gold provenance chip");
assert.match(read("room-deluxe.html"), /class="credit real"/, "room hero (own photo) must carry the gold provenance chip");
assert.match(read("near-iconsiam.html"), /data-i18n="prov\.stock"/, "stock hero must be labelled as illustration");
assert.match(read("assets/style.css"), /@media \(max-width: 860px\) \{\n  \.navlinks \{ display: none; \}/, "nav links must collapse to the menu button below 860px (iPad portrait overflowed at 768)");
assert.match(read("assets/ui.js"), /const sweep = /, "reveal animation must have a failsafe so no section can stay blank");
assert.ok(fs.existsSync(path.join(__dirname, "..", ".claude", "skills", "prom-design", "SKILL.md")), "prom-design skill must be installed for future design work");
for (const sk of ["hoh-analyze-guest-reviews", "hoh-reply-review", "hoh-reply-guest-chat", "hoh-weekly-owner-digest", "hoh-write-area-guide"]) {
  const md = fs.readFileSync(path.join(__dirname, "..", ".claude", "skills", sk, "SKILL.md"), "utf8");
  assert.match(md, new RegExp("^---\\nname: " + sk + "\\ndescription: "), sk + " must have skill frontmatter");
  assert.match(md, /hoh-property-brief/, sk + " must load the property brief first");
  assert.match(md, /# RULES/, sk + " must carry the property rules section");
}

const admin = read("admin/index.html");
const adminJs = read("admin/app.js");
assert.doesNotMatch(adminJs, /URLSearchParams\(location\.search\).*get\("key"\)/s, "admin key must not be accepted from URL");
assert.doesNotMatch(admin + adminJs, /_vercel\/insights/, "admin must not load public analytics");
assert.match(admin, /role="dialog" aria-modal="true"/, "admin sheet must expose dialog semantics");
assert.match(adminJs, /function safeCsvCell/, "CSV exports must sanitize spreadsheet formulas");
assert.match(adminJs, /function exportSummaryCSV/, "monthly summary export must be available");
assert.match(adminJs, /visibilitychange/, "admin must re-sync when the tab becomes visible again (front-desk tablet stays open all day)");
assert.match(adminJs, /function buildDailySummary/, "admin must offer a daily summary text for the staff LINE group");
assert.match(admin, /id="pwEye"/, "login must have a show-password toggle");
assert.match(admin, /id="offlineBar"/, "admin must show an offline banner");
assert.match(admin, /app\.js\?v=78/, "admin cache-bust version must be bumped with app changes");
assert.match(read("admin/sw.js"), /hoh-admin-v57/, "service worker CACHE ต้องบัมป์คู่กับ ?v= (README หลังบ้าน)");
// เจ้าของยืนยัน (ก.ย. 2569): ไม่มีมัดจำกุญแจ ฿1,000 — ห้ามโผล่ที่ไหนอีก (เว็บ · ข้อความยืนยัน · ป้ายในห้อง · llms)
for (const f of ["index.html", "room-standard.html", "room-studio.html", "room-deluxe.html", "booking.html", "assets/i18n.js", "admin/app.js", "llms.txt", "print/guest-board.html"]) {
  assert.doesNotMatch(read(f), /มัดจำกุญแจ|key deposit|มัดจำ (<b>)?฿1,000|฿1,000<\/b> refundable deposit|฿1,000 (refundable )?deposit|มีมัดจำ 1,000/i, f + " must not mention the ฿1,000 key deposit (there is none)");
}
// บั๊กที่เคยเจอ: พนักงานแก้/เห็นข้อมูลการชำระเงินได้ · การจองหายเมื่อ id ชนกัน · ซิงก์ชีตหน่วง /api/data
assert.match(read("api/update.js"), /for \(const k of \["amount", "paid", "pay_status"\]\)/, "staff must not write any money field");
assert.match(read("api/data.js"), /amount: "", paid: "", pay_status: ""/, "staff must not read any money field");
assert.match(read("api/_store.js"), /insertWithFreshId/, "new rows must be inserted atomically (no silent drop on id collision)");
assert.doesNotMatch(read("api/data.js"), /await getStore\(\)\.syncFromSheetIfStale/, "sheet sync must not block /api/data");
assert.match(read("api/_store.js"), /to_regclass/, "schema check must short-circuit on warm databases");
assert.match(read("vercel.json"), /"regions": \["sin1"\]/, "functions must run next to the database and guests (Singapore)");
// ไฟล์ภายใน (รายงานตรวจ · เทสต์ · สคริปต์ · schema) ต้องไม่เปิดอ่านจากเว็บ — outputDirectory คือทั้ง repo จึงต้องกันด้วย redirect (ทำงานก่อนเช็คไฟล์)
{
  const internal = JSON.parse(read("vercel.json")).redirects.map((r) => r.source).join(" ");
  for (const dir of ["_review", "backoffice", "db", "docs", "scripts", "tests", "tools", "node_modules"]) assert.ok(internal.includes(dir), `vercel.json must block /${dir}/ from public access`);
  assert.ok(/package\\\.json/.test(internal) && /README/.test(internal), "vercel.json must block package.json and README files");
}
assert.match(adminJs, /function applyPending/, "admin must keep just-saved values when the sheet returns a stale read");
assert.match(adminJs, /INFLIGHT\.has\(fkey\)/, "admin must ignore repeated taps while a save is in flight");
assert.match(read("backoffice/apps-script.gs"), /SpreadsheetApp\.flush\(\);/, "Apps Script must flush writes before replying");
assert.match(read("api/data.js"), /&_ts=\$\{Date\.now\(\)\}/, "sheet reads must carry a cache-buster");
assert.doesNotMatch(admin, /id="view-clean"|data-view="clean"/, "housekeeping is a side card on the today view now, not a separate view");
assert.match(admin, /id="ordersCard"/, "today view must have the room-service orders card");
assert.match(adminJs, /function renderOrders/, "admin must render room-service orders");
assert.match(adminJs, /function payState/, "admin must track booking payment state");
assert.match(read("backoffice/apps-script.gs"), /ORDERS_SHEET = "Orders"/, "Apps Script must have the Orders tab");
assert.match(read("backoffice/apps-script.gs"), /"paid", "pay_status"\]/, "Apps Script bookings must carry payment columns");
assert.match(read("backoffice/apps-script.gs"), /action === "orderadd"|action === "orderupdate"/, "Apps Script must accept order actions");
assert.match(read("api/update.js"), /"orderupdate"/, "update API must allow order status changes");

// ── /api/site: ราคา 3 ห้อง + เรทเทศกาล ต้อง validate ก่อนส่งให้หน้าเว็บ ──
const site = require("../api/site.js");
function call(handler, { method = "GET" } = {}) {
  return new Promise((resolve, reject) => {
    const res = {
      code: 200,
      setHeader() {},
      status(c) { this.code = c; return this; },
      json(o) { resolve({ code: this.code, body: o }); },
    };
    Promise.resolve(handler({ method }, res)).catch(reject);
  });
}

module.exports = (async () => {
  // 1) ยังไม่ตั้งค่าชีต → ประกาศว่าง เว็บไม่พัง
  delete process.env.SHEET_WEBAPP_URL;
  let r = await call(site);
  assert.equal(r.code, 200);
  assert.deepEqual(r.body.ann, { th: "", en: "" });
  assert.equal(r.body.source, "default");

  // 2) อ่านประกาศจากชีต — และห้ามส่งราคาห้อง/เรทเทศกาลออกสาธารณะ (rate parity)
  process.env.SHEET_WEBAPP_URL = "https://sheet.fixture/exec";
  process.env.SHEET_TOKEN = "tok";
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      site: { price_per_night: "750", price_studio: "฿850", price_deluxe: "900 บาท", announcement_th: "ประกาศ", announcement_en: "Notice" },
      rates: [{ from: "2026-12-30", to: "2027-01-01", room: "all", price: "1,200", note: "ปีใหม่" }],
    }),
  });
  r = await call(site);
  assert.equal(r.body.source, "sheet");
  assert.equal(r.body.ann.th, "ประกาศ"); assert.equal(r.body.ann.en, "Notice");
  for (const k of ["price", "prices", "rates"]) assert.ok(!(k in r.body), `/api/site ห้ามส่ง ${k} ออกสาธารณะ (rate parity)`);
  assert.ok(!/750|850|900|1,?200/.test(JSON.stringify(r.body)), "ตัวเลขราคาห้องต้องไม่หลุดใน /api/site");

  // 3) ชีตล่ม → ตอบ default เว็บไม่พัง
  global.fetch = async () => { throw new Error("offline"); };
  r = await call(site);
  assert.equal(r.body.source, "default");

  // rate parity ครอบไฟล์สาธารณะที่ไม่ใช่ HTML ด้วย (llms.txt คือไฟล์ที่ AI อ่าน)
  const llms = read("llms.txt");
  assert.ok(!/฿\s?(700|750|800|850|900)\b|\b(700|800|850)\s?(บาท|THB|baht)|best rates?/i.test(llms), "llms.txt ห้ามมีราคาห้องหรือคำว่า best rate");

  // ไกด์เยาวราชกลางคืน: ไม่มีคำซ้ำผิด + หน้าไกด์พี่น้องลิงก์กลับมา (internal linking สองทาง)
{
  const yn = read("yaowarat-night-walk.html");
  assert.doesNotMatch(yn, /ต่างกันต่างกัน/, "night-walk page must not contain the duplicated word typo");
  assert.match(read("heritage-walk.html"), /href="yaowarat-night-walk\.html"/, "heritage walk must link to the night walk");
  assert.match(read("near-chinatown.html"), /href=\\?"yaowarat-night-walk\.html/, "near-chinatown must link to the night walk");
}
// ไล่ตรวจไกด์ (audit ก.ย. 2569): คำผิดที่แก้แล้วต้องไม่กลับมา + หน้าที่บางต้องมีรูปเพิ่ม
{
  assert.doesNotMatch(read("heritage-walk.html"), /ฮกเกี้ยว/, "heritage walk: Hokkien must be ฮกเกี้ยน not ฮกเกี้ยว");
  assert.doesNotMatch(read("near-iconsiam.html"), /เส้นทางเรียบถนน/, "near-iconsiam: must be เลียบถนน (walk along), not เรียบ");
  assert.doesNotMatch(read("local.html"), /Chua Jeab Ngon/, "local: romanisation must be Chua Jeab Nguan");
  assert.doesNotMatch(read("thonburi-one-day.html"), /~฿100 total transport|ค่าเดินทางรวม ~100 บาท/, "thonburi transport cost must be a realistic range");
  // หน้าไกด์ที่เคยมีรูปเดียว เติมแถวรูปแล้ว
  for (const [f, n] of [["thonburi-one-day.html", 4], ["loy-krathong.html", 2], ["new-year-countdown.html", 2]]) {
    assert.ok((read(f).match(/<img /g) || []).length > 1, f + " should have more than one image after enrichment");
    assert.match(read(f), /class="near-photos"/, f + " should carry the credited photo strip");
  }
  // local + attractions ต้องลิงก์กลับ hub ไกด์ (ไม่เป็นทางตัน)
  assert.match(read("local.html"), /href="guides\.html"/, "local must link back to the guides hub");
  assert.match(read("attractions.html"), /href="guides\.html"/, "attractions must link back to the guides hub");
}

// ── ตรวจทั้งระบบ 3 ต.ค. 2569 ──
{
  // รูปที่สร้างในสคริปต์ต้องใช้ path แบบเริ่มด้วย / — หน้า /en/ คัดลอกสคริปต์ไปตรง ๆ ถ้าเป็น "images/…" จะกลายเป็น /en/images/… (404)
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith(".html"))) {
    for (const m of read(f).matchAll(/<script(?![^>]*\bsrc=)(?![^>]*ld\+json)[^>]*>([\s\S]*?)<\/script>/g)) {
      const rel = m[1].match(/["'`]images\/[^"'`]*/g);
      assert.ok(!rel, `${f}: path รูปในสคริปต์ต้องขึ้นต้นด้วย /images/ (เจอ ${rel && rel[0]})`);
    }
  }
  // CSS ใน <style> และ style="" ก็เหมือนกัน: url(images/…) จะกลายเป็น /en/images/… ในหน้าอังกฤษ
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith(".html"))) {
    const rel = read(f).match(/url\(\s*["']?images\//g);
    assert.ok(!rel, `${f}: url() ของรูปใน CSS ต้องขึ้นต้นด้วย /images/`);
  }
  // แกลเลอรี: รูปย่อ WebP ต้องมีครบทุกรูป ไม่งั้น <picture> จะไม่ถอยไปใช้ JPG และรูปหายจากหน้า
  for (const m of read("gallery.html").matchAll(/f: "\/(images\/[^"]+)\.jpg"/g)) {
    assert.ok(fs.existsSync(path.join(root, m[1] + "-thumb.webp")), `gallery: ไม่มีรูปย่อ ${m[1]}-thumb.webp`);
  }
  // การ์ดหน้าที่เที่ยวใช้รูป 800 px (ไม่ใช่รูปเต็ม 1280 กับช่องเล็ก)
  assert.match(read("attractions.html"), /\$\{a\.slug\}-800\.webp 800w/, "attractions: การ์ดต้องใช้ -800.webp");
  // หน้าของฝากภาษาอังกฤษ: มีจริง ภาษา en และข้อความเมนูหลักเป็นอังกฤษ
  const enRs = read("en/services.html");
  assert.match(enRs, /<html lang="en"/, "en/services.html ต้องเป็น lang=en");
  assert.match(enRs, />Thai Inhalers</, "en/services.html หัวเรื่องต้องเป็นอังกฤษตั้งแต่ HTML");
  assert.match(enRs, /window\.HOH_LANG = "en"/, "en/services.html ต้องบังคับภาษาอังกฤษให้สคริปต์เมนู");
  assert.match(read("services.html"), /hreflang="en" href="https:\/\/houseofhappinessbangkok\.com\/en\/services\.html"/, "services.html ต้องมี hreflang ชี้หน้าอังกฤษ");
  // ไลบรารีแผนที่ต้องอยู่ในเว็บเอง ไม่โหลดสคริปต์จาก CDN ภายนอก
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith(".html"))) assert.ok(!/<script[^>]+src="https?:\/\/(unpkg|cdn\.jsdelivr|cdnjs)/.test(read(f)), `${f}: ห้ามโหลดสคริปต์จาก CDN ภายนอก`);
  assert.ok(fs.existsSync(path.join(root, "assets/vendor/leaflet/leaflet.js")), "ต้องมี Leaflet ในเว็บเอง");
  // header ความปลอดภัย: หลังบ้าน/หน้าพิมพ์ห้ามถูกฝังในเว็บอื่น
  const vc = JSON.parse(read("vercel.json"));
  const hdr = (src) => ((vc.headers.find((h) => h.source === src) || {}).headers || []).reduce((o, h) => (o[h.key] = h.value, o), {});
  assert.equal(hdr("/admin/(.*)")["X-Frame-Options"], "DENY", "/admin ต้องมี X-Frame-Options: DENY");
  assert.match(hdr("/admin/(.*)")["Content-Security-Policy"] || "", /frame-ancestors 'none'/, "/admin ต้องมี CSP frame-ancestors 'none'");
  assert.equal(hdr("/print/(.*)")["X-Frame-Options"], "DENY", "/print ต้องมี X-Frame-Options: DENY");
  assert.ok(!fs.existsSync(path.join(root, "admin/legacy.html")), "หลังบ้านรุ่นเก่าต้องถูกลบ");
  // หน้าแรก: ปุ่มจองตรงเป็นปุ่มหลัก Booking.com เป็นลิงก์รอง
  const home = read("index.html");
  assert.ok(!/class="btn[^"]*" href="https:\/\/www\.booking\.com/.test(home), "หน้าแรกต้องไม่มีปุ่มใหญ่ไป Booking.com (ใช้ .alt-link)");
  // ตรุษจีน 2570 ยืนยันแล้ว
  const cny = JSON.parse(read("assets/festivals.json")).festivals.find((x) => x.id === "chinese-new-year-2027");
  assert.equal(cny.start, "2027-02-06"); assert.equal(cny.confirmed, true);
  // ชื่อหน้าไม่ยาวเกิน 65 ตัวอักษร (Google ตัดทิ้ง)
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith(".html"))) {
    const t = (read(f).match(/<title>([^<]*)<\/title>/) || [])[1] || "";
    assert.ok(t.replace(/&amp;/g, "&").length <= 65, `${f}: title ยาว ${t.length} ตัวอักษร (เกิน 65)`);
  }
  // หลังบ้าน: ข้อความขอบคุณหลังเช็คเอาต์มีลิงก์รีวิว Google และชวนทักตรง
  const aj = read("admin/app.js");
  assert.match(aj, /function buildThanksMsg/, "หลังบ้านต้องมีข้อความขอบคุณหลังเช็คเอาต์");
  assert.match(aj, /GOOGLE_REVIEW_URL/, "ข้อความขอบคุณต้องมีลิงก์รีวิว Google");
  // ธ.ค. 2569: ข้อความขอบคุณมีลิงก์หน้าจองตรงทั้งไทยและอังกฤษ — ห้ามมีราคา ส่วนลด หรือคำเทียบราคากับ OTA (rate parity)
  const thx = aj.slice(aj.indexOf("function buildThanksMsg"), aj.indexOf("function openGuestMsg"));
  assert.ok(thx.includes("${SITE_URL}/booking.html?src=thanks") && thx.includes("${SITE_URL}/en/booking.html?src=thanks"), "ข้อความขอบคุณต้องมีลิงก์หน้าจองตรงทั้งสองภาษา");
  assert.ok(!/฿|บาท|ถูกกว่า|ส่วนลด|cheaper|discount|\d+\s*%|Booking\.com/i.test(thx), "ข้อความขอบคุณต้องไม่มีราคา ส่วนลด หรือคำเทียบกับ Booking.com");
}
console.log("AUDIT 2569-10 TESTS PASSED");
console.log("SITE TESTS PASSED");
  return "SITE TESTS PASSED";
})().catch((e) => {
  console.error("TEST FAILED:", e.message);
  process.exitCode = 1;
  throw e;
});

// หน้าแรกมือถือแบบกะทัดรัด (Prom Design item 4): รางเลื่อน + ส่วนพับ + i18n ครบ — desktop ต้องไม่เปลี่ยน
{
  const idx = read("index.html"), css = read("assets/style.css"), ui = read("assets/ui.js"), i18n = read("assets/i18n.js");
  assert.match(idx, /<div class="room-rail rail" id="roomRail">/, "room cards must sit inside .room-rail");
  assert.equal((idx.match(/<div class="room-card">/g) || []).length, 3, "3 room cards, no inline margin-top");
  assert.match(idx, /<div class="gallery rail" id="galleryRail">/, "gallery is a rail on mobile");
  assert.equal((idx.match(/<details class="m-fold" open>/g) || []).length, 2, "hand map + getting-here folds (open by default for desktop/no-JS)");
  assert.equal((idx.match(/class="rail-cue m-only"/g) || []).length, 2, "swipe cues for rooms + gallery");
  assert.match(css, /\.room-rail \{ display: contents; \}/, "desktop: .room-rail must not change layout");
  assert.match(css, /details\.m-fold \{ background: none; border: 0;/, "m-fold must not inherit FAQ card box");
  assert.match(css, /\.gallery figcaption, \.gallery figure \.prov \{ z-index: 2; \}/, "gallery captions above image");
  assert.match(css, /@media \(max-width: 640px\) \{\s*\.m-only \{ display: block; \}/, "mobile compaction block");
  assert.match(ui, /details\.m-fold\[open\]"\)\.forEach\(\(d\) => d\.removeAttribute\("open"\)\)/, "ui.js closes folds on mobile");
  for (const k of ["rail.cue", "rail.cue2", "loc.foldmap", "gh.fold"]) assert.match(i18n, new RegExp(`"${k.replace(".", "\\.")}":\\s*\\{ th: "[^"]+", en: "[^"]+" \\}`), "i18n key " + k);
}

// ── รูปภาพ: ทุก <img> ที่ชี้ .jpg ต้องมี .webp คู่กันและถูกห่อด้วย <picture> ──
// กันไม่ให้มีคนเพิ่มรูปใหม่แล้วลืมสร้าง WebP (node tools/make-webp.js ทำให้อัตโนมัติ)
{
  const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith(".html"));
  let wrapped = 0;
  for (const f of htmlFiles) {
    const raw = read(f);
    const re = /<img\b[^>]*\bsrc="(images\/[^"]+\.jpg)"[^>]*>/g;
    let m;
    while ((m = re.exec(raw))) {
      const jpg = m[1];
      if (jpg.includes("${")) continue; // สร้างจาก JS — เช็กด้วยเทสต์อื่น
      const webp = jpg.replace(/\.jpg$/, ".webp");
      assert.ok(fs.existsSync(path.join(root, webp)), `${f}: ${jpg} ยังไม่มีไฟล์ ${webp} — รัน python3 tools/make-webp.py`);
      const before = raw.slice(Math.max(0, m.index - 420), m.index); // ปกที่มี source มือถือ + source ปกติ ยาวเกิน 260
      assert.ok(/<picture\b[^>]*>\s*(<source[^>]*>\s*)+$/.test(before),
        `${f}: <img src="${jpg}"> ต้องอยู่ใน <picture> พร้อม <source type="image/webp">`);
      wrapped++;
    }
  }
  assert.ok(wrapped >= 100, `คาดว่ามีรูปที่ห่อ <picture> อย่างน้อย 100 รูป แต่เจอ ${wrapped}`);
  // ทุกไฟล์ที่อ้างใน srcset ต้องมีจริง — ถ้า <source> โหลดไม่ได้ เบราว์เซอร์จะไม่ถอยไปใช้ <img> ให้
  for (const f of htmlFiles) {
    for (const m of read(f).matchAll(/srcset="([^"]+)"/g)) {
      for (const cand of m[1].split(",")) {
        const url = cand.trim().split(/\s+/)[0];
        if (!url || url.includes("${")) continue;
        assert.ok(fs.existsSync(path.join(root, url)), `${f}: srcset ชี้ไปที่ ${url} ซึ่งไม่มีไฟล์จริง`);
      }
    }
  }
  assert.match(read("assets/style.css"), /picture \{ display: contents; \}/,
    "ต้องมี picture { display: contents; } ไม่งั้นตัวห่อจะดันเลย์เอาต์");
  // hero ต้องมีคำอธิบายรูปสองภาษา ไม่ใช่ alt=""
  const i18nSrc = read("assets/i18n.js");
  for (const f of htmlFiles) {
    const raw = read(f);
    const hero = raw.match(/<img class="bg"[^>]*>/) || raw.match(/<img[^>]*class="bg"[^>]*>/);
    if (!hero || !/images\/attractions\//.test(hero[0])) continue;
    const key = (hero[0].match(/data-i18n="(ph\.[a-z0-9]+)"/) || [])[1];
    assert.ok(key, `${f}: hero ต้องมี data-i18n="ph.*" สำหรับ alt สองภาษา`);
    assert.ok(new RegExp(`"${key.replace(".", "\\.")}":`).test(i18nSrc), `i18n.js ขาดคีย์ ${key}`);
    assert.match(hero[0], /data-i18n-attr="alt"/, `${f}: hero ต้องมี data-i18n-attr="alt"`);
  }
}
console.log("IMAGE PIPELINE TESTS PASSED");

// ── Phase 2: UX ทั้งเว็บ ──
{
  const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith(".html"));
  const css = read("assets/style.css"), ui = read("assets/ui.js"), i18n = read("assets/i18n.js");

  // 1) เนื้อหาต้องไม่หายถ้า JS ไม่ทำงาน
  // attribute hidden ต้องชนะกฎ display ของ class ไม่งั้นของที่สั่งซ่อนจะเหลือเป็นกล่องว่างค้างจอ
  assert.match(css, /\[hidden\] \{ display: none !important; \}/,
    "style.css ต้องมีกฎ [hidden] { display: none !important } ครอบทั้งเว็บ");
  assert.match(css, /html\.js \.reveal \{ opacity: 0;/,
    ".reveal ต้องถูกซ่อนเฉพาะตอน html มีคลาส js ไม่งั้น JS พังแล้วหน้าจะว่าง");
  assert.ok(!/^\.reveal \{ opacity: 0;/m.test(css), "ห้ามมีกฎ .reveal ที่ซ่อนเนื้อหาโดยไม่ดูว่า JS ทำงานไหม");
  // กฎที่ทำให้โผล่ต้องเจาะจงเท่ากฎที่ซ่อน ไม่งั้นกฎซ่อนชนะแล้วทั้งเว็บไม่มีอะไรโผล่เลย
  assert.match(css, /html\.js \.reveal\.visible \{ opacity: 1;/,
    "กฎ .visible ต้องขึ้นต้นด้วย html.js ให้ specificity เท่ากับกฎที่ซ่อน");
  assert.ok(!/^\.reveal\.visible \{/m.test(css), "ห้ามเหลือกฎ .reveal.visible ที่ specificity ต่ำกว่ากฎซ่อน");
  for (const f of htmlFiles) {
    assert.match(read(f), /<script>document\.documentElement\.classList\.add\("js"\);<\/script>/,
      `${f}: ต้องมีสคริปต์บรรทัดเดียวใน <head> ที่ใส่คลาส js`);
  }
  assert.match(ui, /rootMargin: "220px 0px"/, "observer ต้องเริ่มแสดงก่อนถึงจอ");
  assert.match(ui, /if \(!fired\) showAll\(\)/, "ต้องมีตัวจับว่า observer ไม่เคยทำงาน");

  // 2) ลิงก์ไกด์ต้องอยู่ในเมนูบนของทุกหน้า (ยกเว้นหน้าไกด์เองกับ 404)
  for (const f of htmlFiles) {
    if (f === "guides.html" || f === "404.html") continue;
    const nav = (read(f).match(/<div class="navlinks">[\s\S]*?<\/div>/) || [""])[0];
    assert.match(nav, /href="guides\.html"/, `${f}: เมนูบนต้องมีลิงก์ไปหน้ารวมไกด์`);
  }
  assert.match(ui, /href="guides\.html" data-i18n="nav\.guides"/, "เมนู ☰ มือถือต้องมีลิงก์ไกด์");

  // 3) hero มือถือต้องไม่กินจอ และย่อหน้านำต้องย้ายออกมานอก hero แล้ว
  assert.match(css, /\.ld-hero\.cover \{ border-radius: 0 0 20px 20px; min-height: 360px; max-height: 70vh; \}/,
    "hero บนมือถือต้องสูงไม่เกิน 70vh");
  for (const f of htmlFiles) {
    const raw = read(f);
    if (!raw.includes('<header class="ld-hero cover">')) continue;
    const head = raw.slice(raw.indexOf('<header class="ld-hero cover">'), raw.indexOf("</header>"));
    assert.ok(!/<p class="sub"/.test(head), `${f}: ย่อหน้านำต้องอยู่นอก hero (ใน .ld-intro)`);
    assert.match(raw, /<div class="ld-intro"><p class="lead"/, `${f}: ต้องมี .ld-intro ต่อจาก hero`);
  }

  // 4) แถบปุ่มติดขอบล่างของหน้าบทความ
  assert.match(ui, /bar\.className = "ld-bar"/, "ui.js ต้องสร้างแถบปุ่มให้หน้าบทความ");
  assert.match(ui, /page === "booking\.html"/, "หน้า booking ไม่ต้องมีแถบซ้ำ");
  assert.match(ui, /ctaIn = e\.isIntersecting/, "แถบต้องหลบให้ปุ่ม CTA ท้ายบทความ");
  assert.match(css, /@media \(max-width: 640px\) \{ \.ld-bar \{ display: flex; \} \}/, "แถบนี้เฉพาะมือถือ");
  for (const k of ["sb.rates", "sb.line"]) {
    assert.ok(new RegExp(`"${k.replace(".", "\\.")}":`).test(i18n), `i18n.js ขาดคีย์ ${k}`);
  }

  // 5) หัวข้อกลุ่มในหน้า attractions ห้าม nowrap บนจอแคบ (ภาษาอังกฤษยาวกว่าไทยจนหน้าเลื่อนได้)
  assert.match(read("attractions.html"), /@media \(max-width:640px\)\{\.atr-group h2\{white-space:normal\}\}/,
    "attractions.html ต้องปล่อยให้หัวข้อตัดบรรทัดบนมือถือ");
}
// สคริปต์ในหน้าทุกก้อนต้อง parse ได้ — ถ้าข้อความใน I18N มีเครื่องหมายคำพูดที่ไม่ได้ escape ทั้งบล็อกจะพัง
// แล้วทุกข้อความของหน้านั้นหายเงียบ ๆ (เคยเกิดกับหมายเหตุในคู่มือเรือ ก.ย. 2569)
{
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith(".html"))) {
    for (const m of read(f).matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)) {
      assert.doesNotThrow(() => new Function(m[1]), `${f}: มีสคริปต์ในหน้าที่ parse ไม่ได้ (เช็กเครื่องหมายคำพูดในข้อความ I18N)`);
    }
  }
}
console.log("UX TESTS PASSED");

// ── Phase 3: หน้ารวมไกด์ + ส่วนไกด์ในหน้าแรก ──
{
  const gd = read("guides.html");
  // เลขนับต้องมาจาก DOM ไม่ใช่พิมพ์ทิ้งไว้
  assert.ok(!/<span class="cnt">\d/.test(gd), "guides.html ห้ามมีเลขนับคงที่ใน HTML — ให้ JS นับจากการ์ดจริง");
  assert.match(gd, /cnt\.textContent = String\(n\)/, "ต้องมีโค้ดเขียนเลขนับจากจำนวนการ์ดจริง");
  assert.equal((gd.match(/<section class="gd-sec" data-cat="/g) || []).length, 5, "หมวดไกด์ 5 หมวด ต้องมี data-cat ครบ");
  const cards = (gd.match(/<a class="gd-card(?: lg)?"/g) || []).length + (gd.match(/<a class="gd-feat"/g) || []).length;
  assert.ok(cards >= 24, `คาดว่ามีการ์ดไกด์อย่างน้อย 24 ใบ เจอ ${cards}`);
  // ข้อความจำนวนไกด์ต้องตรงกับจำนวนการ์ดในหมวดจริง (ไม่นับการ์ดของฝาก)
  const inCats = [...gd.matchAll(/<section class="gd-sec" data-cat="[^"]+">([\s\S]*?)<\/section>/g)]
    .reduce((n, m) => n + (m[1].match(/<a class="gd-card(?: lg)?"/g) || []).length, 0) + 1;
  assert.ok(new RegExp(`✍️ ${inCats} ไกด์`).test(gd), `ข้อความสถิติต้องบอก ${inCats} ไกด์ ให้ตรงกับการ์ดจริง`);
  const pracSec = (gd.match(/<section class="gd-sec" data-cat="prac">([\s\S]*?)<\/section>/) || [])[1] || "";
  assert.ok(pracSec && !pracSec.includes("services.html"), "ของฝากต้องไม่อยู่ในหมวดไกด์แล้ว");
  assert.match(gd, /<section class="gd-rs" id="gdRs">/, "ต้องมีบล็อกของฝากแยกท้ายหน้า");
  assert.match(gd, /id="gdFilter"/, "ต้องมีแถบตัวกรอง");
  assert.match(gd, /id="gdSearch"/, "ต้องมีช่องค้นหา");
  assert.match(gd, /id="gdStart"/, "ต้องมีบล็อก เริ่มจาก 3 อันนี้");
  assert.match(gd, /id="gdFest"/, "ต้องมีแถบเทศกาล");
  assert.match(gd, /class="gd-ask-map"/, "กล่องถามต้องมีแผนที่วาดมือ");
  assert.equal((gd.match(/data-f="/g) || []).length, 6, "ปุ่มกรอง 6 ปุ่ม (ทั้งหมด + 5 หมวด)");

  // festivals.json ต้องอ่านได้ และทุกวันที่ที่ยังไม่ยืนยันต้องมีโน้ต TODO-OWNER
  const fest = JSON.parse(read("assets/festivals.json"));
  assert.ok(Array.isArray(fest.festivals) && fest.festivals.length, "festivals.json ต้องมีรายการ");
  for (const f of fest.festivals) {
    assert.ok(f.id && f.slug && f.label && f.label.th && f.label.en, `festival ${f.id} ข้อมูลไม่ครบ`);
    assert.ok(fs.existsSync(path.join(root, f.slug)), `festival ${f.id} ชี้ไปหน้า ${f.slug} ที่ไม่มีอยู่`);
    if (!f.confirmed) assert.match(f.todo, /TODO-OWNER/, `festival ${f.id} ยังไม่ยืนยัน ต้องมีโน้ต TODO-OWNER`);
    if (f.start) assert.match(f.start, /^\d{4}-\d{2}-\d{2}$/, `festival ${f.id} รูปแบบวันที่ผิด`);
  }

  // หน้าแรกต้องมีส่วนไกด์ + ลิงก์ไปหน้ารวม
  const idx = read("index.html");
  assert.match(idx, /<section id="guides" class="reveal">/, "หน้าแรกต้องมีส่วนไกด์เที่ยว");
  assert.equal((idx.match(/<a class="hg-card"/g) || []).length, 3, "ส่วนไกด์ในหน้าแรกมี 3 การ์ด");
  assert.match(idx, /href="guides\.html" data-i18n="hg\.all"/, "ต้องมีปุ่มไปหน้ารวมไกด์");

  // ลำดับหน้าแรก (เจ้าของอนุมัติ ธ.ค. 2569): ตัวเลขรีวิว → ห้องพัก → ไกด์ 48 ชั่วโมงแรก → รีวิว
  // เดิมไกด์อยู่ก่อนห้องพัก ทำให้บนมือถือห้องพักอยู่ลึก 2.5 จอ · แถบไกด์ยังต้องมี 3 การ์ด (ใบที่ 3 สลับตามฤดู)
  const f48 = idx.indexOf('<section id="first48"');
  assert.ok(f48 > -1 && idx.indexOf('<section id="rooms"') < f48 && f48 < idx.indexOf('<section id="reviews"'), "หน้าแรก: ห้องพักต้องมาก่อน #first48 และ #first48 ต้องอยู่ก่อนรีวิว");
  assert.match(idx, /id="f48Season"/, "การ์ดใบที่ 3 ใน #first48 ต้องสลับตามฤดูได้ (id=f48Season)");
  // ทุกการ์ดในหน้ารวมไกด์ที่ชี้ไปบทความต้องมีเวลาอ่าน/วันที่ (ฝังโดย build-guides-meta ตรวจด้วย --check แล้ว)
  for (const m of gd.matchAll(/<a class="gd-card(?: lg)?" href="([^"]+)">([\s\S]*?)<\/a>/g)) {
    if (/<p class="ld-stamp">/.test(read(m[1]))) assert.ok(m[2].includes('class="gd-rt"'), `การ์ด ${m[1]} ต้องมีเวลาอ่าน/วันที่ปรับปรุง`);
  }
  assert.match(gd, /\.gd-card\.lg\{grid-column:span 2/, "การ์ดชั้นหนึ่ง (lg) ต้องกินสองคอลัมน์บนจอใหญ่");
  assert.ok((gd.match(/class="gd-card lg"/g) || []).length >= 4, "ต้องมีการ์ดชั้นหนึ่งอย่างน้อย 4 ใบ");
  // หน้าจอง: บล็อก "ระหว่างรอ" ต้องซ่อนไว้ก่อน แล้วค่อยโชว์หลังบันทึกสำเร็จ (ตรวจพฤติกรรมใน e2e)
  const bk = read("booking.html");
  assert.match(bk, /<div class="while-wait" id="whileWait" hidden>/, "หน้าจองต้องมี #whileWait ที่ซ่อนไว้ก่อน");
  assert.match(bk, /renderWhileWait\(bookingSaveState === "saved"\)/, "#whileWait ต้องเปิดเฉพาะเมื่อบันทึกสำเร็จ");
  // หน้าห้องทั้ง 3 ต้องมีบล็อกไกด์ และหน้าบทความต้องประกาศเสียงผู้เขียน (data-voice) ให้ ui.js ใส่บรรทัดใต้ชื่อเรื่อง
  for (const r of ["room-standard.html", "room-studio.html", "room-deluxe.html"]) {
    assert.ok((read(r).match(/<a class="ld-room" href="[^"]+\.html">/g) || []).length >= 3, `${r} ต้องมีการ์ดไกด์อย่างน้อย 3 ใบ`);
  }
  const voiced = fs.readdirSync(root).filter((x) => x.endsWith(".html") && /<body data-voice="(walk|prac)">/.test(read(x)));
  assert.ok(voiced.length >= 25, `หน้าบทความที่มี data-voice ต้องมีอย่างน้อย 25 หน้า เจอ ${voiced.length}`);
  const i18n = read("assets/i18n.js");
  for (const k of ["st.voice.walk", "st.voice.prac", "sb.share", "f48.t", "rm.go.t", "bk.ww.t", "gd.rt", "gd.now.t"]) assert.ok(i18n.includes(`"${k}":`) || gd.includes(`"${k}":`), `ขาดคีย์ภาษา ${k}`);
  // V2 — ของที่ไม่ต้องรอเจ้าของ: ลิงก์ไกด์ในข้อความยืนยันหลังบ้าน · การ์ด QR A6 · กล่อง "เขียนโดย" · ตัวนับ ?src=
  const adminJs2 = read("admin/app.js");
  for (const slug of ["airport-guide", "getting-around-bangkok", "heritage-walk"]) assert.ok(adminJs2.includes(`g('${slug}')`), `ข้อความยืนยันหลังบ้านต้องมีลิงก์ไกด์ ${slug}`);
  assert.match(adminJs2, /\?src=line/, "ลิงก์ไกด์ในข้อความยืนยันต้องมี ?src=line ให้นับที่มาได้");
  const qrCard = read("print/guides-qr-card.html");
  assert.match(qrCard, /<meta name="robots" content="noindex, nofollow">/, "การ์ด QR ต้อง noindex");
  assert.ok((qrCard.match(/<svg /g) || []).length === 4, "การ์ด QR A6 ต้องมี QR 4 ใบ (4 การ์ดต่อ A4)");
  assert.match(qrCard, /guides\.html\?src=room/, "การ์ด QR ต้องบอกว่า QR ชี้ไป guides.html?src=room");
  const uiJs = read("assets/ui.js");
  assert.match(uiJs, /hohTrack\("guide_src"/, "ui.js ต้องนับ ?src= เป็นเหตุการณ์ guide_src");
  assert.match(uiJs, /className = "ld-author"/, "ui.js ต้องฉีดกล่อง 'เขียนโดย' ท้ายบทความ");
  for (const k of ["au.name", "au.body", "au.line", "au.all"]) assert.ok(i18n.includes(`"${k}":`), `ขาดคีย์ภาษา ${k}`);
  assert.match(read("assets/style.css"), /\.ld-author \{/, "ต้องมีสไตล์ .ld-author");
}
  // Google ไม่ให้ดาวกับคะแนนที่ธุรกิจใส่เอง (self-serving reviews) — ห้ามใส่ aggregateRating ใน schema ของโรงแรม
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith(".html"))) assert.ok(!read(f).includes('"aggregateRating"'), `${f}: ห้ามมี aggregateRating ใน JSON-LD`);
console.log("GUIDES HUB TESTS PASSED");

// ── Phase 4: เทมเพลตบทความ ──
{
  const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith(".html"));
  const ui = read("assets/ui.js"), css = read("assets/style.css"), i18n = read("assets/i18n.js");

  // สารบัญสร้างจาก ui.js และผูก id กับคีย์ภาษา ไม่ใช่ข้อความ (สลับภาษาแล้วลิงก์ต้องไม่พัง)
  assert.match(ui, /nav\.className = "ld-toc"/, "ui.js ต้องสร้างสารบัญ");
  assert.match(ui, /heads\.length < 4/, "สารบัญขึ้นเฉพาะหน้าที่มีหัวข้อ 4 อันขึ้นไป");
  assert.match(ui, /h\.id = "s-" \+ \(\(h\.dataset\.i18n/, "id หัวข้อต้องมาจากคีย์ภาษา");
  assert.match(css, /\.ld-toc \{/, "ต้องมีสไตล์สารบัญ");

  // ทุกหน้าบทความต้องมีบรรทัดผู้เขียน + วันที่ และวันที่ต้องเป็น ISO ใน datetime
  const articlePages = htmlFiles.filter((f) => read(f).includes('<div class="ld-wrap">'));
  assert.ok(articlePages.length >= 25, `คาดว่ามีหน้าบทความอย่างน้อย 25 หน้า เจอ ${articlePages.length}`);
  for (const f of articlePages) {
    const raw = read(f);
    assert.match(raw, /<p class="ld-stamp">/, `${f}: ต้องมีบรรทัดผู้เขียน/วันที่ปรับปรุง`);
    assert.match(raw, /<time datetime="\d{4}-\d{2}-\d{2}">/, `${f}: วันที่ต้องอยู่ในรูป ISO ใน datetime`);
  }
  assert.match(ui, /MON_TH = \["ม\.ค\."/, "ต้องแปลงวันที่เป็นรูปแบบไทย (พ.ศ.) ตอนแสดงผล");

  // บล็อกจุดบนแผนที่: ทุกลิงก์ต้องเป็น Google Maps API url และชื่อสถานที่ต้องมาจาก schema ของหน้านั้น
  let placePages = 0;
  for (const f of htmlFiles) {
    const raw = read(f);
    if (!raw.includes('class="ld-sec ld-places"')) continue;
    placePages++;
    const schema = [...raw.matchAll(/<script type="application\/ld\+json">\s*(\{[\s\S]*?\})\s*<\/script>/g)]
      .map((m) => { try { return JSON.parse(m[1]); } catch (e) { return null; } })
      .find((d) => d && d["@type"] === "Article");
    assert.ok(schema && Array.isArray(schema.about), `${f}: บล็อกแผนที่ต้องมี schema Article ที่มี about`);
    const declared = new Set(schema.about.filter((a) => a["@type"] === "Place").map((a) => a.name));
    for (const m of raw.matchAll(/<a href="(https:\/\/www\.google\.com\/maps\/search[^"]+)" target="_blank" rel="noopener">📍 ([^<]+)<\/a>/g)) {
      assert.ok(declared.has(m[2]), `${f}: ชื่อสถานที่ "${m[2]}" ไม่ได้ประกาศไว้ใน schema — ห้ามตั้งเอง`);
    }
    assert.match(raw, /class="ld-plroute" href="https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=/,
      `${f}: ต้องมีลิงก์เปิดเส้นทางทั้งหมด`);
    assert.ok(!/@-?\d+\.\d+,/.test(raw.match(/class="ld-plroute" href="([^"]+)"/)[1]),
      `${f}: ห้ามฝังพิกัดที่ไม่ได้ตรวจสอบในลิงก์แผนที่`);
  }
  assert.ok(placePages >= 12, `คาดว่ามีหน้าที่มีบล็อกแผนที่อย่างน้อย 12 หน้า เจอ ${placePages}`);

  // ลิงก์ไกด์ที่เกี่ยวกันทุกอันต้องมีรูป และรูปในบล็อกเดียวกันต้องไม่ซ้ำ
  for (const f of htmlFiles) {
    const raw = read(f);
    for (const block of raw.match(/<div class="ld-rooms">[\s\S]*?<\/div>/g) || []) {
      const seen = new Set();
      for (const m of block.matchAll(/<a class="ld-room" href="([^"]+)">(<picture>|<img\b)?/g)) {
        assert.ok(m[2], `${f}: ลิงก์ไกด์ที่เกี่ยวกัน ${m[1]} ยังไม่มีรูป`);
      }
      // รูปซ้ำในบล็อกเดียวยอมได้ (หลายไกด์ใช้รูปปกเดียวกันจริง เพราะรูปสถานที่มีแค่ 9 ไฟล์)
      // แต่รูปผิดเรื่องยอมไม่ได้ — เคยหลุดเป็นรูปเตียงบนการ์ด "เที่ยวเยาวราชกลางคืน" มาแล้ว
      for (const m of block.matchAll(/<a class="ld-room" href="([^"]+)">(?:<picture><source[^>]*>)?<img\b[^>]*\bsrc="([^"]+)"[^>]*\balt="([^"]*)"/g)) {
        const [, href, src, alt] = m;
        // รูปต้องเป็นรูปปกของหน้าปลายทางเอง หรือรูปในคลังภาพประกอบเนื้อหา
        // (รูปห้องพักที่ติดมาจากบล็อกอื่นในหน้านั้น ไม่นับ)
        const target = fs.existsSync(path.join(root, href)) ? read(href) : "";
        const isHeroOfTarget = new RegExp(`<img[^>]*class="[^"]*\\bbg\\b[^"]*"[^>]*src="${src.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"|<img[^>]*src="${src.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*class="[^"]*\\bbg\\b`).test(target);
        const isTopical = /^images\/(attractions|local|services)\//.test(src);
        assert.ok(isHeroOfTarget || isTopical,
          `${f}: การ์ด ${href} ใช้รูป ${src} ซึ่งไม่ใช่รูปปกของหน้านั้นและไม่ใช่ภาพประกอบเนื้อหา`);
        assert.ok(alt, `${f}: รูปบนการ์ด ${href} ไม่มีคำอธิบาย`);
        seen.add(src);
      }
    }
  }
  // หน้าบทความทุกหน้าต้องไม่เป็นทางตัน
  for (const f of articlePages) {
    assert.match(read(f), /<div class="ld-rooms">/, `${f}: ต้องมีบล็อกไกด์ที่เกี่ยวกัน`);
  }

  // twitter card + Article schema
  for (const f of htmlFiles) {
    if (f === "404.html") continue;
    const raw = read(f);
    if (!raw.includes('property="og:image"')) continue;
    assert.match(raw, /<meta name="twitter:card" content="summary_large_image">/, `${f}: ขาด twitter:card`);
    assert.match(raw, /<meta name="twitter:image"/, `${f}: ขาด twitter:image`);
  }
  for (const f of ["airport-guide.html", "attractions.html", "local.html", "loy-krathong.html", "new-year-countdown.html"]) {
    assert.match(read(f), /"@type": "Article"/, `${f}: ต้องมี schema Article`);
  }
  // ld+json ทุกก้อนในเว็บต้อง parse ได้
  for (const f of htmlFiles) {
    for (const m of read(f).matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)) {
      assert.doesNotThrow(() => JSON.parse(m[1]), `${f}: มี ld+json ที่ parse ไม่ได้`);
    }
  }
  for (const k of ["pl.t", "pl.d", "pl.route", "st.by", "st.on", "toc.t", "rel.t"]) {
    assert.ok(new RegExp(`"${k.replace(".", "\\.")}":`).test(i18n), `i18n.js ขาดคีย์ ${k}`);
  }
}
/* ── V2 ชั้นที่ 1: contrast ที่วัดได้จริง ไม่ใช่ความรู้สึก ──
   ทุกค่าคำนวณด้วยสูตร WCAG relative luminance ในเทสต์นี้เอง ถ้าใครแก้สีแล้วตก เทสต์จะบอกตัวเลข */
{
  const css = read("assets/style.css");

  const lum = (hex) => {
    const h = hex.replace("#", "");
    const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  const tokenOf = (name) => {
    const m = css.match(new RegExp("--" + name + ":\\s*(#[0-9a-fA-F]{6})"));
    assert.ok(m, "style.css ต้องมี token --" + name);
    return m[1].toLowerCase();
  };

  const cream = tokenOf("cream");
  const card = tokenOf("card");

  // ข้อความรอง: ต้องผ่าน WCAG 1.4.3 (4.5:1) บนพื้นที่ใช้คู่กันจริง
  const muted = tokenOf("muted");
  for (const [bg, label] of [[cream, "--cream"], [card, "--card"], ["#ffffff", "white"]]) {
    const r = ratio(muted, bg);
    assert.ok(r >= 4.5, `--muted (${muted}) บน ${label} ได้ ${r.toFixed(2)}:1 ต้อง >= 4.5`);
  }

  // ขอบ control: WCAG 1.4.11 กำหนด 3:1 — ช่องกรอกพื้นขาว
  const ctrl = tokenOf("border-control");
  for (const [bg, label] of [["#ffffff", "พื้นช่องกรอก"], [card, "--card"], [cream, "--cream"]]) {
    const r = ratio(ctrl, bg);
    assert.ok(r >= 3, `--border-control (${ctrl}) บน ${label} ได้ ${r.toFixed(2)}:1 ต้อง >= 3`);
  }

  // โทนเดิมเก็บไว้ได้ แต่ห้ามเอากลับมาใช้เป็น --muted
  assert.notEqual(muted, "#8d7f70", "#8d7f70 ได้ 3.46:1 บนครีม ห้ามใช้เป็นสีข้อความรอง");
  assert.match(css, /--muted-decor:\s*#8d7f70/, "เก็บโทนเดิมไว้เป็น --muted-decor สำหรับของตกแต่ง");

  // ช่องกรอกต้องไม่ถูกลบ outline ทิ้ง — ของเดิมใช้ outline:none + วงแหวน 1.26:1 ซึ่งมองไม่เห็น
  assert.ok(!/outline:\s*none/.test(css.replace(/\/\*[\s\S]*?\*\//g, "")),
    "ห้ามมี outline:none ใน style.css — ถ้าจะลบต้องมีตัวแทนที่มองเห็นได้");
  assert.match(css, /input:focus-visible[^{]*\{[^}]*outline:\s*2px solid/,
    "ช่องกรอกต้องมี outline 2px ตอนโฟกัสด้วยคีย์บอร์ด");
  assert.match(css, /:focus-visible\s*\{\s*outline:\s*2px solid/,
    "ต้องคงกฎ :focus-visible รวมสำหรับลิงก์และปุ่มไว้");

  // ขอบช่องกรอกต้องผูกกับ token ไม่ใช่ค่าดิบ (#ddcdb6 ของเดิมได้ 1.56:1)
  assert.ok(!/#ddcdb6/.test(css), "#ddcdb6 ได้ 1.56:1 บนพื้นขาว เอาออกแล้วใช้ --border-control");

  // ปุ่มแชท: ตัวอักษรบนเขียว LINE / WhatsApp ต้องอ่านออก (ตัวหนา ~16px = ข้อความปกติ ต้อง 4.5:1)
  const dark = tokenOf("dark");
  const green = tokenOf("green");
  assert.match(css, /\.btn-line\s*\{[^}]*color:\s*var\(--dark\)/, ".btn-line ต้องใช้ตัวอักษรสีเข้ม");
  assert.match(css, /\.btn-wa\s*\{[^}]*color:\s*var\(--dark\)/, ".btn-wa ต้องใช้ตัวอักษรสีเข้ม");
  for (const [bg, label] of [[green, "LINE"], ["#25d366", "WhatsApp"]]) {
    const r = ratio(dark, bg);
    assert.ok(r >= 4.5, `ตัวอักษรบนปุ่ม ${label} ได้ ${r.toFixed(2)}:1 ต้อง >= 4.5`);
  }

  // ความกว้างอ่านบทความ: ไทย 720px อังกฤษ 620px (วัดแล้ว 842px ได้ 90 / 108 ตัวอักษรต่อบรรทัด)
  assert.match(css, /\.ld-wrap\s*\{\s*max-width:\s*720px/, ".ld-wrap ต้องกว้างไม่เกิน 720px");
  assert.match(css, /html\[lang="en"\] \.ld-wrap\s*\{\s*max-width:\s*620px/, "หน้าอังกฤษต้องแคบกว่าเป็น 620px");
}
console.log("CONTRAST TESTS PASSED");

console.log("ARTICLE TEMPLATE TESTS PASSED");

// ความจุห้องบนหน้าจอง: Standard/Studio ห้องละ 2 ท่าน, Deluxe 3 ท่าน — เกินต้องจองเพิ่มห้อง
{
  const bk = read("booking.html");
  for (const [id, n] of [["std", 2], ["stu", 2], ["dlx", 3]]) {
    assert.match(bk, new RegExp(`id: "${id}",\\s*sleeps: ${n},`), `booking.html: ห้อง ${id} ต้องพักได้ ${n} ท่าน`);
  }
  assert.match(bk, /Math\.ceil\(guests \/ room\.sleeps\)/, "จำนวนห้องต้องคำนวณจากผู้เข้าพัก ÷ ความจุห้อง");
  assert.doesNotMatch(bk + read("room-studio.html"), /Studio[^\n]{0,80}(สูงสุด 3|max 3)|"maxValue":3[^\n]*Studio/, "Studio พักได้ 2 ท่านเท่านั้น");
  console.log("ROOM CAPACITY TESTS PASSED");
}

// หัวเรื่องบทความบนมือถือไม่ควรเกิน ~3 บรรทัด — ส่วนขยายยาว ๆ อยู่ใน og:title / Article headline ได้
{
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith(".html"))) {
    const raw = read(f);
    if (!raw.includes('<div class="ld-wrap">')) continue;
    const h1 = (raw.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || "";
    const text = h1.replace(/<[^>]+>/g, "").trim();
    assert.ok(text.length <= 75, `${f}: หัวเรื่อง h1 ยาว ${text.length} ตัวอักษร (ไม่ควรเกิน 75)`);
  }
  console.log("ARTICLE H1 LENGTH TESTS PASSED");
}

// ไอคอนแอปหลังบ้าน (ธ.ค. 2569): icon-512 เดิมเป็นรูป 180px วางมุมซ้ายบนของพื้น 512px → ไอคอนบน Android เป็นบ้านจิ๋วมุมจอ
// ไฟล์ต้องมีขนาดจริงตรงกับที่ manifest ประกาศ และต้องมี 192, 512 และแบบ maskable
{
  const man = JSON.parse(read("admin/manifest.webmanifest"));
  const pngSize = (p) => { const b = fs.readFileSync(path.join(__dirname, "..", p)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
  for (const ic of man.icons) assert.strictEqual(pngSize(ic.src.replace(/^\//, "")), ic.sizes, `icon ${ic.src} must really be ${ic.sizes}`);
  assert.ok(man.icons.some((i) => i.sizes === "192x192") && man.icons.some((i) => i.sizes === "512x512" && i.purpose === "any") && man.icons.some((i) => i.purpose === "maskable"), "manifest needs 192, 512 and a maskable icon");
  assert.strictEqual(man.display, "standalone");
  // ภาพ 512 ต้องมีเนื้อหากลางภาพ ไม่ใช่พื้นเปล่า (ไฟล์เดิมหนัก 2.7KB เพราะเกือบทั้งภาพเป็นสีพื้น)
  assert.ok(fs.statSync(path.join(__dirname, "..", "images/icon-512.png")).size > 10000, "icon-512 looks empty");
}
