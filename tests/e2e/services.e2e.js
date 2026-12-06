/* E2E รูมเซอร์วิส + กล่องเช็คห้องว่างหน้าแรก — รันด้วยเบราว์เซอร์จริง (Playwright)
   ตรวจบั๊กที่เคยเกิด:
   - ตัวเลือกเนื้อสัตว์จำต่อเมนู ไม่ใช่ต่อรายการ (หมู 1 + ไก่ 1 กลายเป็นไก่ 2)
   - บนคอม กล่อง "LINE เปิดไม่ได้?" เปิดอยู่หลังแผงออเดอร์ และปุ่มคัดลอกขึ้นเป็นรหัส lf.copied
   - ฟอร์มยังกรอกไม่ครบ แต่กล่อง LINE เปิดทับข้อความเตือน
   - /api/order ตอบผิดพลาดแล้วเงียบ และกดส่งซ้ำไม่ส่ง · วันที่ย้อนหลังผ่านการตรวจ
   - หน้าแรก: เครื่องโซนเวลาอเมริกาได้ขั้นต่ำ 1 คืน
   วิธีรัน:  cd tests/e2e && node services.e2e.js */
const http = require("http"); const fs = require("fs"); const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const PORT = 8941;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/json", ".woff2": "font/woff2" };
let orders = [], orderStatus = 201;
const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  if (url === "/api/order") {
    let body = ""; req.on("data", (c) => body += c);
    req.on("end", () => { try { orders.push(JSON.parse(body)); } catch { orders.push(null); } res.statusCode = orderStatus; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(orderStatus < 300 ? { ok: true, id: "RS-E2E" } : { ok: false, error: "order-storage-failed" })); });
    return;
  }
  if (url.startsWith("/api/")) { res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ ok: true, ann: { th: "", en: "" }, source: "sheet" })); }
  const f = path.join(ROOT, url === "/" ? "index.html" : url);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end("nf"); }
  res.setHeader("Content-Type", MIME[path.extname(f)] || "application/octet-stream"); res.end(fs.readFileSync(f));
});

(async () => {
  await new Promise((r) => server.listen(PORT, r));
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" }).catch(() => chromium.launch());
  const fails = []; const check = (n, c) => { console.log((c ? "PASS" : "FAIL") + " " + n); if (!c) fails.push(n); };
  const BASE = `http://localhost:${PORT}`;
  const ymd = (off) => { const d = new Date(Date.now() + off * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "th-TH", permissions: ["clipboard-read", "clipboard-write"] });
  const p = await desk.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(`${BASE}/services.html`, { waitUntil: "networkidle" });
  const card = '.rs-card[data-id="fried-rice"]';
  // วางการ์ดไว้กลางจอ ไม่ให้ปุ่มไปอยู่ใต้แถบเมนูที่ตรึงด้านบน (เทสต์กดไม่ได้ ทั้งที่ผู้ใช้เลื่อนเองได้)
  const centre = (pg) => pg.locator(card).evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
  await centre(p);

  // ── ตัวเลือกเนื้อสัตว์ต่อรายการ: หมู 1 แล้วเปลี่ยนเป็นไก่ + 2 ──
  await p.selectOption(`${card} .rs-var`, "0");
  await p.click(`${card} .qplus`);
  await p.selectOption(`${card} .rs-var`, "1");
  check("เปลี่ยนเป็นไก่แล้วตัวเลขบนการ์ดกลับเป็น 0 (เป็นรายการใหม่)", (await p.textContent(`${card} .qn`)).trim() === "0");
  await p.click(`${card} .qplus`); await p.click(`${card} .qplus`);
  await p.selectOption(`${card} .rs-var`, "0");
  check("สลับกลับเป็นหมู ตัวเลขยังเป็น 1", (await p.textContent(`${card} .qn`)).trim() === "1");
  check("แถบล่างนับรวม 3 รายการ ฿240", /3 รายการ/.test(await p.textContent("#rsBarQty")) && (await p.textContent("#rsBarQty")).includes("฿240"));
  await p.click("#rsBarBtn");
  const itemsTxt = await p.textContent("#rsItems");
  check("สรุปออเดอร์แยกบรรทัด ข้าวผัด (หมู) × 1 และ ข้าวผัด (ไก่) × 2", itemsTxt.includes("ข้าวผัด (หมู) × 1") && itemsTxt.includes("ข้าวผัด (ไก่) × 2"));

  // ── ยังกรอกไม่ครบ: ต้องเห็นข้อความเตือน และกล่อง LINE ต้องไม่เปิดทับ ──
  await p.click("#rsSend");
  await p.waitForTimeout(300);
  check("กรอกไม่ครบ → ข้อความเตือนขึ้น · กล่อง LINE ไม่เปิด · ไม่ส่งออเดอร์", await p.isVisible("#rsErr") && !(await p.isVisible(".line-fb-card")) && orders.length === 0);

  // ── วันที่ย้อนหลัง (พิมพ์เอง) ต้องไม่ผ่าน ──
  await p.fill("#rsName", "E2E Guest"); await p.fill("#rsRoom", "701");
  await p.selectOption("#rsTime", "09:30");
  await p.fill("#rsDate", ymd(-3));
  await p.click("#rsSend");
  await p.waitForTimeout(300);
  check("วันที่ย้อนหลังไม่ผ่านการตรวจ · ไม่ส่งออเดอร์", await p.isVisible("#rsErr") && orders.length === 0 && await p.locator("#rsDate.miss").count() === 1);

  // ── เซิร์ฟเวอร์ตอบ 502: ต้องบอกแขก และกดซ้ำต้องส่งใหม่ ──
  await p.fill("#rsDate", ymd(2));
  orderStatus = 502;
  await p.click("#rsSend");
  await p.waitForSelector(".line-fb-card", { state: "visible", timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(400);
  check("บันทึกไม่สำเร็จ → บอกแขกว่าครัวยังไม่ได้รับ ให้ส่งข้อความในแชท", (await p.textContent("#rsErr")).includes("ระบบครัวยังไม่ได้รับออเดอร์นี้") && !(await p.$eval("#rsErr", (e) => e.hidden)));
  check("ออเดอร์ที่ส่งมี 2 รายการแยกตัวเลือก (หมู 1 · ไก่ 2)", orders.length === 1 && orders[0].items.length === 2 && orders[0].items.some((i) => i.id === "fried-rice" && i.variant === "หมู" && i.qty === 1) && orders[0].items.some((i) => i.id === "fried-rice" && i.variant === "ไก่" && i.qty === 2));

  // ── กล่อง LINE บนคอมต้องอยู่เหนือแผงออเดอร์ และปุ่มคัดลอกต้องเป็นคำ ไม่ใช่รหัส ──
  const onTop = await p.evaluate(() => { const b = document.querySelector(".line-fb-x").getBoundingClientRect(); const el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!(el && el.closest(".line-fb")); });
  check("กล่อง LINE อยู่เหนือแผงออเดอร์ (กดปุ่มปิดของกล่องได้)", await p.isVisible(".line-fb-card") && onTop);
  check("ข้อความออเดอร์ในกล่องมีทั้งหมูและไก่", (await p.inputValue(".line-fb-msg textarea")).includes("ข้าวผัด (หมู) × 1") && (await p.inputValue(".line-fb-msg textarea")).includes("ข้าวผัด (ไก่) × 2"));
  await p.click(".line-fb-copymsg");
  await p.waitForTimeout(200);
  const copyTxt = (await p.textContent(".line-fb-copymsg")).trim();
  check("ปุ่มคัดลอกขึ้นคำว่า 'คัดลอกแล้ว' ไม่ใช่รหัส lf.copied", copyTxt === "คัดลอกแล้ว");
  check("หัวเรื่องอีเมลเป็นข้อความจริง", !/lf\.mailsub|undefined/.test(decodeURIComponent(await p.getAttribute(".line-fb-alt a[href^='mailto:']", "href") || "lf.mailsub")));
  await p.click(".line-fb-x");
  orderStatus = 201;
  await p.click("#rsSend");
  await p.waitForTimeout(500);
  check("กดส่งซ้ำหลังล้มเหลว → ส่งออเดอร์อีกครั้ง", orders.length === 2);
  check("ไม่มี JavaScript error ในหน้ารูมเซอร์วิส", errs.length === 0);
  if (errs.length) console.log(errs.join("\n"));
  await p.close();

  // ── หน้าอังกฤษ: ปุ่มคัดลอกต้องไม่ขึ้น undefined ──
  const pe = await desk.newPage();
  await pe.goto(`${BASE}/en/services.html`, { waitUntil: "networkidle" });
  await centre(pe);
  await pe.click(`${card} .qplus`); await pe.click(`${card} .qplus`);
  await pe.click("#rsBarBtn");
  await pe.fill("#rsName", "E2E Guest"); await pe.fill("#rsRoom", "701"); await pe.selectOption("#rsTime", "10:00");
  await pe.click("#rsSend");
  await pe.waitForSelector(".line-fb-card", { state: "visible", timeout: 3000 }).catch(() => {});
  await pe.click(".line-fb-copymsg");
  await pe.waitForTimeout(200);
  check("EN: ปุ่มคัดลอกขึ้น 'Copied' ไม่ใช่ undefined", /copied/i.test(await pe.textContent(".line-fb-copymsg")));
  await pe.close();

  // ── หน้าแรก โซนเวลาอเมริกา: ขั้นต่ำต้องยังเป็น 2 คืน ──
  const la = await (await browser.newContext({ timezoneId: "America/Los_Angeles", viewport: { width: 1280, height: 900 } })).newPage();
  await la.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
  const laDay = (off) => la.evaluate((o) => { const d = new Date(); d.setDate(d.getDate() + o); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }, off);
  await la.fill("#hbIn", await laDay(7));
  await la.dispatchEvent("#hbIn", "change");
  check("หน้าแรก (Los Angeles): เช็คเอาต์เร็วสุด = +2 คืน", (await la.getAttribute("#hbOut", "min")) === await laDay(9));
  await la.close();

  await browser.close(); server.close();
  console.log(fails.length ? `\n❌ ${fails.length} failed` : "\n✅ all passed");
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error("ERROR", e); process.exit(1); });
