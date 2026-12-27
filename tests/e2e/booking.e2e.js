/**
 * E2E test หน้าจอง — รันด้วยเบราว์เซอร์จริง (Playwright)
 *
 * เสิร์ฟไฟล์จาก repo + จำลอง /api/* (ไม่ยิงระบบจริง ไม่สร้างการจองจริง)
 * ตรวจ: นโยบายขั้นต่ำ 2 คืน, ปุ่มเลือกไว 2/3/5, การเปิดปุ่ม LINE/WhatsApp,
 *        ลิงก์ LINE ต้องเป็น @ ดิบ (ไม่ใช่ %40), และ /api/book ได้รับข้อมูลครบ
 *
 * วิธีรัน:  cd tests/e2e && npm install && node booking.e2e.js
 * (เครื่องที่ยังไม่มีเบราว์เซอร์: npx playwright install chromium)
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..", "..");
const PORT = 8931;
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };

const bookCalls = []; // เก็บทุก POST /api/book ที่หน้าเว็บยิงมา

const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split("?")[0]);
  if (p === "/api/availability") {
    const q = new URL(req.url, "http://x").searchParams;
    res.writeHead(200, { "Content-Type": "application/json" });
    // วันเต็ม (เช็คอิน +20) → ตอบ full พร้อมวันใกล้เคียง (+23 ถึง +25)
    if (q.get("checkin") === ymd(20)) return res.end(JSON.stringify({ ok: true, demo: false, total: 20, available: 0, nights: 2, full: true, alternatives: q.get("suggest") === "1" ? [{ checkin: ymd(23), checkout: ymd(25) }] : undefined }));
    // เหลือห้องเดียว (เช็คอิน +40) — ใช้ทดสอบคำเตือนเมื่อขอห้องมากกว่าที่ว่าง
    if (q.get("checkin") === ymd(40)) return res.end(JSON.stringify({ ok: true, demo: false, total: 15, available: 1, nights: 2, full: false }));
    return res.end(JSON.stringify({ ok: true, demo: false, total: 20, available: 9, nights: 2, full: false }));
  }
  if (p === "/api/site") {
    res.writeHead(200, { "Content-Type": "application/json" });
    // จำลองเรทเทศกาล: คืน ymd(9) ห้อง Standard คิด ฿1,200 (คืนอื่นราคาปกติ)
    return res.end(JSON.stringify({
      ok: true, price: 700, prices: { std: 700, stu: 800, dlx: 850 },
      rates: [{ from: ymd(9), to: ymd(9), room: "std", price: 1200, note: "เทศกาลทดสอบ" }],
      ann: { th: "", en: "" }, source: "sheet",
    }));
  }
  if (p === "/api/book") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      let j = null;
      try { j = JSON.parse(body); bookCalls.push(j); } catch { bookCalls.push({ parseError: body }); }
      if (j && j.name === "HANG") return; // จำลองเน็ตค้าง: ไม่ตอบเลย
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, saved: true, id: "WEB-E2E-" + bookCalls.length }));
    });
    return;
  }
  let f = p.endsWith("/") ? p + "index.html" : p;
  const file = path.join(ROOT, f);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end("nf"); }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
  res.end(fs.readFileSync(file));
});

const ymd = (offsetDays) => {
  const d = new Date(); d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

async function launch() {
  try { return await chromium.launch(); }
  catch { return await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" }); }
}

(async () => {
  await new Promise((r) => server.listen(PORT, r));
  const browser = await launch();
  const page = await browser.newPage();
  const BASE = `http://localhost:${PORT}`;
  let passed = 0;
  const ok = (name) => { passed++; console.log("  ✓", name); };

  // ── 1) หน้าจองโหลด + ปุ่มเลือกไวไม่มีตัวเลือก 1 คืน ──
  await page.goto(`${BASE}/booking.html`, { waitUntil: "networkidle" });
  assert.equal(await page.locator("#bookingForm").count(), 1);
  const chips = await page.locator(".chip-btn").evaluateAll((els) => els.map((e) => e.dataset.nights));
  assert.deepEqual(chips, ["2", "3", "5"], "ปุ่มเลือกไวต้องเป็น 2/3/5 เท่านั้น");
  assert.ok((await page.locator(".min-note").innerText()).length > 0, "ต้องมีโน้ตขั้นต่ำ 2 คืน");
  ok("โหลดหน้าจอง · ไม่มีตัวเลือก 1 คืน · มีโน้ตขั้นต่ำ 2 คืน");

  // ── 2) เลือกเช็คอินแล้ว เช็คเอาต์ต้องบังคับห่างอย่างน้อย 2 คืน ──
  await page.fill("#checkin", ymd(7));
  await page.dispatchEvent("#checkin", "change");
  assert.equal(await page.inputValue("#checkout") || await page.locator("#checkout").getAttribute("min"), ymd(9), "เช็คเอาต์เร็วสุดต้องเป็น +2 คืน");
  ok("เลือกเช็คอินแล้ว เช็คเอาต์เร็วสุด = +2 คืน");

  // ── 3) กดชิป 3 คืน → เช็คเอาต์ = +3 ──
  await page.click('.chip-btn[data-nights="3"]');
  assert.equal(await page.inputValue("#checkout"), ymd(10));
  ok("ชิป 3 คืนตั้งเช็คเอาต์ +3 วันถูกต้อง");

  // ── 4) เลือกห้อง + กรอกชื่อเบอร์ → ปุ่ม LINE เปิด และลิงก์ต้องเป็น @ ดิบ ──
  await page.check('input[name="room"][value="std"]');
  await page.fill("#name", "E2E ทดสอบ");
  await page.fill("#phone", "0812345678");
  await page.dispatchEvent("#phone", "input");
  assert.equal(await page.locator("#arrival option").count(), 7, "ช่องเวลามาถึงต้องมี 7 ตัวเลือก");
  assert.equal(await page.isHidden("#arrivalHint"), true, "ยังไม่เลือกเวลา ไม่ต้องมีคำอธิบาย");
  await page.selectOption("#arrival", "20-22");
  assert.ok((await page.locator("#arrivalHint").innerText()).length > 0, "เลือกหลัง 18:00 ต้องบอกเรื่องเช็คอินด้วยตัวเอง");
  await page.waitForFunction(() => document.getElementById("btnLine").getAttribute("aria-disabled") === "false");
  const lineHref = await page.getAttribute("#btnLine", "href");
  assert.ok(lineHref.includes("line.me/R/oaMessage/@060hvzok/"), "ลิงก์ LINE ต้องมี @ ดิบ");
  assert.ok(!lineHref.includes("%40"), "ห้าม encode @ เป็น %40 (ทำให้ LINE หา OA ไม่เจอ)");
  const waHref = await page.getAttribute("#btnWa", "href");
  assert.ok(waHref.startsWith("https://wa.me/66994419465?text="), "ลิงก์ WhatsApp ถูกต้อง");
  ok("ปุ่ม LINE/WhatsApp เปิดใช้ · ลิงก์ถูกต้อง (@ ดิบ ไม่ใช่ %40)");

  // ── 4.5) นโยบายไม่แสดงราคา (rate parity): ห้ามมีราคาห้อง/ยอดรวมโผล่ และข้อความจองต้องขอราคา ──
  const summaryText = await page.locator("#summary").innerText();
  assert.ok(!/฿[\d,]+/.test(summaryText), "สรุปการจองต้องไม่มีตัวเลขราคา: " + summaryText);
  const pageText = await page.locator("body").innerText();
  assert.ok(!pageText.includes("฿700") && !pageText.includes("฿800") && !pageText.includes("฿850"),
    "หน้าจองต้องไม่มีราคาห้องโผล่ที่ไหนเลย");
  const lineMsg = decodeURIComponent(await page.getAttribute("#btnLine", "href"));
  assert.ok(lineMsg.includes("รบกวนแจ้งราคารวม") || lineMsg.includes("total price"),
    "ข้อความจองต้องขอให้ที่พักแจ้งราคา");
  assert.ok(!/฿[\d,]+/.test(lineMsg), "ข้อความจองต้องไม่มีตัวเลขราคา");
  ok("ไม่มีราคาห้องบนหน้าจอง · ข้อความจองขอราคาจากที่พักแทน");

  // ── 5) กดปุ่ม LINE → ต้องยิง /api/book ครบถ้วน (กันเปิด line.me จริงด้วย preventDefault) ──
  assert.equal(await page.isHidden("#whileWait"), true, "ก่อนบันทึก บล็อก 'ระหว่างรอ' ต้องซ่อนอยู่");
  await page.evaluate(() => document.getElementById("btnLine").addEventListener("click", (e) => e.preventDefault()));
  await page.click("#btnLine");
  // รอจนระบบตอบกลับจริง (สถานะ "กำลังบันทึก" โผล่ก่อน แล้วค่อยเปลี่ยนเป็นเลขที่จอง — อ่านเร็วไปจะได้ข้อความกลาง ๆ)
  await page.waitForFunction(() => /WEB-E2E-1/.test(document.getElementById("bookingSaveStatus").textContent));
  assert.equal(bookCalls.length, 1, "ต้องยิง /api/book 1 ครั้ง");
  const b = bookCalls[0];
  assert.equal(b.name, "E2E ทดสอบ");
  assert.equal(b.checkin, ymd(7));
  assert.equal(b.checkout, ymd(10));
  assert.equal(b.arrival, "20-22", "ต้องส่งช่วงเวลามาถึงเข้าระบบ");
  assert.ok(lineMsg.includes("เวลามาถึง") || lineMsg.includes("Arrival time"), "ข้อความจองต้องมีเวลามาถึง");
  assert.equal(b.total, "", "โหมดไม่แสดงราคา: ยอดที่ส่งเข้าระบบต้องว่าง (ทีมงานใส่ราคาเองตอนคอนเฟิร์ม)");
  const savedText = await page.locator("#bookingSaveStatus").innerText();
  assert.ok(savedText.includes("WEB-E2E-1"), "ต้องแสดงเลขที่จองจากระบบ");
  ok("กดจองแล้วบันทึกเข้าระบบ + โชว์เลขที่จอง WEB-E2E-1");
  await page.waitForSelector("#whileWait:not([hidden])");
  const wwCards = await page.locator("#wwList .ww-card").count();
  assert.equal(wwCards, 3, "หลังบันทึกต้องมีการ์ดไกด์ 'ระหว่างรอ' 3 ใบ");
  const wwImgs = await page.$$eval("#wwList img", (els) => els.map((i) => i.complete && i.naturalWidth > 0));
  assert.ok(wwImgs.length === 3 && wwImgs.every(Boolean), "รูปการ์ด 'ระหว่างรอ' ต้องโหลดได้ครบ");
  ok("บล็อก 'ระหว่างรอเรายืนยัน' โผล่หลังบันทึก พร้อมไกด์ 3 ใบ รูปโหลดครบ");

  // ── 5.5) แขกไม่มี LINE/WhatsApp: ปุ่มส่งคำขอทางอีเมล เปิดเมื่อใส่อีเมลถูกรูปแบบเท่านั้น ──
  // ปิดกล่อง "ถ้า LINE ไม่เปิด" ที่เด้งจากขั้นก่อน
  if (await page.locator(".line-fb").count()) { await page.keyboard.press("Escape"); await page.waitForSelector(".line-fb", { state: "detached", timeout: 3000 }).catch(() => {}); }
  const mailDisabled = () => page.getAttribute("#btnMail", "aria-disabled");
  assert.equal(await mailDisabled(), "true", "ไม่มีอีเมล ปุ่มอีเมลต้องปิด");
  await page.dispatchEvent("#btnMail", "click"); // aria-disabled ยังกดได้จริง ต้องพาแขกไปช่องอีเมล
  assert.equal(bookCalls.length, 1, "กดปุ่มอีเมลตอนไม่มีอีเมล ต้องไม่ยิง /api/book");
  assert.equal(await page.evaluate(() => document.activeElement.id), "email", "ต้องพาไปช่องอีเมล");
  await page.fill("#email", "not-an-email");
  await page.dispatchEvent("#email", "input");
  assert.equal(await mailDisabled(), "true", "อีเมลผิดรูปแบบ ปุ่มต้องปิด");
  await page.fill("#email", "guest@example.com");
  await page.dispatchEvent("#email", "input");
  await page.waitForFunction(() => document.getElementById("btnMail").getAttribute("aria-disabled") === "false");
  await page.click("#btnMail");
  await page.waitForFunction(() => /guest@example\.com/.test(document.getElementById("bookingSaveStatus").textContent));
  assert.equal(bookCalls.length, 2, "ปุ่มอีเมลต้องยิง /api/book");
  assert.equal(bookCalls[1].email, "guest@example.com", "ต้องส่งอีเมลเข้าระบบ");
  ok("ปุ่มส่งคำขอทางอีเมล: ปิดจนกว่าอีเมลถูกต้อง · ส่งอีเมลเข้าระบบ · บอกแขกว่าจะตอบทางอีเมล");

  // ── 6) พรีฟิลจาก URL แบบ 1 คืน → ต้องไม่รับค่าเช็คเอาต์ (ต่ำกว่าขั้นต่ำ) ──
  await page.goto(`${BASE}/booking.html?checkin=${ymd(14)}&checkout=${ymd(15)}`, { waitUntil: "networkidle" });
  assert.equal(await page.inputValue("#checkin"), ymd(14));
  assert.notEqual(await page.inputValue("#checkout"), ymd(15), "เช็คเอาต์ 1 คืนจากลิงก์ต้องถูกปฏิเสธ");
  ok("พรีฟิลจากลิงก์แบบ 1 คืนถูกปฏิเสธ");

  // ── 7) หน้าแรก: กล่องเช็คห้องว่างก็บังคับ 2 คืน ──
  await page.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
  await page.fill("#hbIn", ymd(7));
  await page.dispatchEvent("#hbIn", "change");
  assert.equal(await page.locator("#hbOut").getAttribute("min"), ymd(9));
  ok("กล่องหน้าแรกบังคับขั้นต่ำ 2 คืน");

  // ── 8) ห้องเต็ม → ปุ่มวันใกล้เคียง กดแล้วเปลี่ยนวันและเช็คใหม่เป็นว่าง ──
  await page.goto(`${BASE}/booking.html?checkin=${ymd(20)}&checkout=${ymd(22)}`, { waitUntil: "networkidle" });
  await page.waitForSelector("#availBadge.full .alt-date");
  const altBtn = page.locator("#availBadge .alt-date").first();
  const box = await altBtn.boundingBox();
  assert.ok(box.height >= 44, "ปุ่มวันใกล้เคียงต้องสูง ≥ 44px");
  await altBtn.click();
  assert.equal(await page.inputValue("#checkin"), ymd(23));
  assert.equal(await page.inputValue("#checkout"), ymd(25));
  await page.waitForSelector("#availBadge.ok");
  ok("ห้องเต็ม: เสนอวันใกล้เคียง กดแล้วเปลี่ยนวันและเช็คใหม่เป็นว่าง");

  // ── วันย้อนหลัง · พักเกิน 30 คืน · ขอห้องมากกว่าที่ว่าง · คำขอฉบับแก้ไข · เน็ตค้าง · สลับภาษาไม่ทำข้อมูลหาย ──
  const v = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "th-TH" })).newPage();
  v.on("dialog", (dlg) => dlg.dismiss());
  await v.goto(`${BASE}/booking.html?room=std`, { waitUntil: "networkidle" });
  await v.fill("#name", "E2E ตรวจวัน"); await v.fill("#phone", "0812345678");
  const setDates = async (a, b) => { await v.fill("#checkin", a); await v.dispatchEvent("#checkin", "change"); await v.fill("#checkout", b); await v.dispatchEvent("#checkout", "change"); };
  await setDates(ymd(-3), ymd(1));
  assert.equal(await v.getAttribute("#btnLine", "aria-disabled"), "true", "วันเช็คอินย้อนหลังต้องส่งคำขอไม่ได้");
  assert.ok((await v.textContent("#readyHint")).includes("ผ่านมาแล้ว") && (await v.textContent("#availBadge")).includes("ผ่านมาแล้ว"), "ต้องบอกเหตุผลว่าวันเช็คอินผ่านมาแล้ว");
  await setDates(ymd(5), ymd(45));
  assert.equal(await v.getAttribute("#btnLine", "aria-disabled"), "true", "พักเกิน 30 คืนต้องส่งคำขอไม่ได้");
  assert.ok((await v.textContent("#availBadge")).includes("30 คืน"), "ต้องบอกว่ารับไม่เกิน 30 คืน ไม่ใช่ 'ระบบขัดข้อง'");
  ok("วันย้อนหลังและพักเกิน 30 คืน: ส่งไม่ได้ พร้อมบอกเหตุผล");
  await setDates(ymd(40), ymd(42));
  await v.waitForSelector("#availBadge.low");
  await v.selectOption("#rooms", "3");
  await v.waitForFunction(() => /เหลือ 1 ห้อง แต่คุณเลือก 3 ห้อง/.test(document.getElementById("roomsHint").textContent));
  assert.equal(await v.getAttribute("#btnLine", "aria-disabled"), "false", "ยังส่งคำขอได้ (เราช่วยจัดทางแชท)");
  await v.selectOption("#rooms", "1");
  assert.ok(!/เหลือ 1 ห้อง/.test(await v.textContent("#roomsHint")), "ลดจำนวนห้องแล้วคำเตือนต้องหาย");
  ok("ขอห้องมากกว่าที่ว่าง: เตือนใต้ช่องจำนวนห้อง");
  // ส่งคำขอ แล้วแก้หมายเหตุและส่งอีกครั้ง → คำขอที่สองต้องอ้างเลขคำขอแรก
  const before = bookCalls.length;
  await v.click("#btnCopy");
  await v.waitForFunction(() => /WEB-E2E-/.test(document.getElementById("bookingSaveStatus").textContent));
  const firstId = (await v.textContent("#bookingSaveStatus")).match(/WEB-E2E-\d+/)[0];
  await v.fill("#note", "ขอห้องชั้นบน");
  await v.dispatchEvent("#note", "input");
  await v.click("#btnCopy");
  await v.waitForTimeout(600);
  assert.equal(bookCalls.length, before + 2, "แก้ฟอร์มแล้วส่งอีกครั้ง = บันทึกฉบับแก้ไข 1 ครั้ง");
  assert.equal(bookCalls[before].replaces, "", "คำขอแรกไม่มีฉบับก่อนหน้า");
  assert.equal(bookCalls[before + 1].replaces, firstId, "คำขอฉบับแก้ไขต้องอ้างเลขคำขอก่อนหน้า ให้ระบบเลิกกันห้องของฉบับเก่า");
  ok("แก้ฟอร์มแล้วส่งอีกครั้ง: อ้างเลขคำขอเดิม (ไม่กันห้องซ้ำ)");
  // สลับภาษา: ข้อมูลที่กรอกและค่าใน URL ต้องตามไป · กดกลับเป็นไทยครั้งเดียวต้องได้หน้าไทย
  await v.click(".lang-toggle a[hreflang='en']");
  await v.waitForLoadState("networkidle");
  assert.ok(/\/en\/booking\.html\?room=std$/.test(v.url()), "สลับเป็นอังกฤษต้องพาค่าใน URL ไปด้วย (ได้ " + v.url() + ")");
  assert.deepEqual(await v.evaluate(() => [document.querySelector('input[name="room"]:checked')?.value, checkin.value !== "", document.getElementById("name").value, document.getElementById("phone").value, document.getElementById("note").value]),
    ["std", true, "E2E ตรวจวัน", "0812345678", "ขอห้องชั้นบน"], "ข้อมูลที่กรอกต้องไม่หายเมื่อสลับเป็นอังกฤษ");
  assert.equal(await v.inputValue("#checkin"), ymd(40));
  await v.click(".lang-toggle a[hreflang='th']");
  await v.waitForLoadState("networkidle");
  assert.ok((await v.textContent(".bk-hero h1")).includes("จองตรงกับ"), "กด 'ไทย' ครั้งเดียวต้องได้หน้าภาษาไทย");
  assert.equal(await v.inputValue("#name"), "E2E ตรวจวัน", "ข้อมูลต้องไม่หายเมื่อสลับกลับเป็นไทย");
  await v.goto(`${BASE}/booking.html`, { waitUntil: "networkidle" });
  assert.equal(await v.inputValue("#name"), "", "เปิดหน้าใหม่ตามปกติ ฟอร์มต้องว่าง (ไม่คืนค่าค้าง)");
  ok("สลับภาษา: ข้อมูลและค่าใน URL ตามไป · กดไทยครั้งเดียวเป็นไทย · เปิดใหม่ฟอร์มว่าง");
  // เน็ตค้าง: 15 วินาทีต้องขึ้นว่าบันทึกไม่สำเร็จและกดซ้ำได้
  await v.check('input[name="room"][value="std"]');
  await setDates(ymd(50), ymd(52));
  await v.fill("#name", "HANG"); await v.fill("#phone", "0800000000"); await v.dispatchEvent("#phone", "input");
  await v.click("#btnCopy");
  await v.waitForSelector("#bookingSaveStatus.failed", { timeout: 20000 });
  ok("เน็ตค้าง: ตัดที่ 15 วินาที แจ้งว่าบันทึกไม่สำเร็จ");
  // หน้าแรกจอคอม: ปุ่มกลับขึ้นบนต้องไม่ทับปุ่มแชท (มือถือไม่มีปุ่มกลมแล้ว แชทอยู่ในแถบล่าง — ดู site-ui.e2e.js)
  await v.setViewportSize({ width: 1280, height: 844 });
  await v.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
  await v.evaluate(() => scrollTo(0, 1500));
  await v.waitForSelector(".to-top:not([hidden])");
  const hit = await v.evaluate(() => { const f = document.querySelector(".fab-main").getBoundingClientRect(); const el = document.elementFromPoint(f.left + f.width / 2, f.top + f.height / 2); return !!(el && el.closest(".fab-wrap")); });
  assert.ok(hit, "ปุ่มแชทต้องกดได้ (ปุ่มกลับขึ้นบนต้องไม่ทับ)");
  await v.close();
  ok("หน้าแรก: ปุ่มกลับขึ้นบนอยู่เหนือปุ่มแชท (จอคอม) ไม่ทับกัน");

  // ── มือถือ 390px: ปุ่มเช็คห้องว่างในจอแรกของหน้าห้อง → หน้าจองเลือกห้องนั้นให้ · ฟอร์มขึ้นจอแรก · ห้องพักมาก่อนไกด์ ──
  const ph = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const pbox = (sel) => ph.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY, w: r.width, h: r.height }; }, sel);
  await ph.goto(`${BASE}/room-deluxe.html`, { waitUntil: "networkidle" });
  const heroCta = await pbox(".ld-hero-cta");
  assert.ok(heroCta && heroCta.bottom < 844 && heroCta.h >= 44, "หน้าห้อง: ปุ่มเช็คห้องว่างต้องอยู่ในจอแรกและสูง ≥ 44px");
  const cr = await pbox(".ld-hero.cover .credit"), fc = await pbox(".ld-hero.cover .ld-facts");
  assert.ok(cr.bottom <= fc.top || cr.top >= fc.bottom, "หน้าห้อง: ป้ายที่มาของรูปต้องไม่ทับรางข้อมูล");
  await ph.click(".ld-hero-cta");
  await ph.waitForLoadState("networkidle");
  assert.ok(/booking\.html\?room=dlx$/.test(ph.url()), "ปุ่มในหน้าห้อง Deluxe ต้องพาไปหน้าจองพร้อม ?room=dlx");
  assert.equal(await ph.evaluate(() => (document.querySelector('input[name="room"]:checked') || {}).value), "dlx", "หน้าจองต้องเลือกห้อง Deluxe ให้แล้ว");
  const firstRoom = await pbox("#roomList label, #roomList input");
  assert.ok(firstRoom.top < 600, `หน้าจอง: ตัวเลือกห้องแรกต้องอยู่ในจอแรก (อยู่ที่ ${Math.round(firstRoom.top)}px)`);
  const sb = await pbox(".bk-sticky .btn");
  assert.ok(sb.h <= 48, "แถบล่างหน้าจอง: ปุ่มต้องไม่ตัดสองบรรทัด");
  await ph.goto(`${BASE}/booking.html?room=nope`, { waitUntil: "networkidle" });
  assert.equal(await ph.locator('input[name="room"]:checked').count(), 0, "ค่า room ที่ไม่รู้จักต้องไม่เลือกห้องใด");
  await ph.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
  const rm = await pbox("#rooms"), f48 = await pbox("#first48");
  assert.ok(rm.top < f48.top && rm.top < 1300, `หน้าแรก: ห้องพักต้องมาก่อนไกด์และอยู่ไม่ลึกเกิน 1.5 จอ (อยู่ที่ ${Math.round(rm.top)}px)`);
  for (const sel of [".menu-btn", ".lang-toggle button, .lang-toggle a", "#rooms .price-box .btn"]) {
    const b = await pbox(sel);
    assert.ok(b && b.h >= 44, `${sel} ต้องสูง ≥ 44px (ได้ ${b && Math.round(b.h)})`);
  }
  assert.equal(await ph.evaluate(() => getComputedStyle(document.querySelector("#hbIn")).fontSize), "16px", "ช่องวันที่หน้าแรกต้อง 16px กัน iPhone ซูมเอง");
  assert.equal(await ph.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, "หน้าแรกต้องไม่ล้นแนวนอน");
  await ph.close();
  ok("มือถือ: ปุ่มเช็คห้องว่างในหน้าห้อง → เลือกห้องให้ · ฟอร์มจองขึ้นจอแรก · ห้องพักมาก่อนไกด์ · ปุ่มสูง ≥ 44px");

  // ── โซนเวลาอเมริกา: new Date("YYYY-MM-DD") เป็น UTC → เคยได้วันก่อนหน้า 1 วัน (ชิป 3 คืนกลายเป็น 2) ──
  const ny = await (await browser.newContext({ timezoneId: "America/New_York" })).newPage();
  await ny.goto(`${BASE}/booking.html`, { waitUntil: "networkidle" });
  await ny.fill("#checkin", ymd(10));
  await ny.dispatchEvent("#checkin", "change");
  assert.equal(await ny.locator("#checkout").getAttribute("min"), ymd(12), "นิวยอร์ก: เช็คเอาต์เร็วสุดต้อง +2 คืน");
  await ny.click('.chip-btn[data-nights="3"]');
  assert.equal(await ny.inputValue("#checkout"), ymd(13), "นิวยอร์ก: ชิป 3 คืนต้องได้ 3 คืน");
  ok("โซนเวลา America/New_York: ขั้นต่ำ 2 คืน และชิป 3 คืนถูกต้อง");
  // ── กลุ่มใหญ่: เลือกได้ถึง 10 ท่าน · ห้องพัก 2 ท่าน → ปรับเป็น 5 ห้องและบอกให้ทักแชท ──
  await ny.check('input[name="room"][value="std"]');
  await ny.selectOption("#guests", "10");
  assert.equal(await ny.inputValue("#rooms"), "5", "10 ท่าน ห้องละ 2 → 5 ห้อง");
  assert.ok(/10/.test(await ny.locator("#roomsHint").innerText()), "ต้องบอกแขกกลุ่มใหญ่ให้ทักแชท");
  await ny.goto(`${BASE}/booking.html?guests=6`, { waitUntil: "networkidle" });
  assert.equal(await ny.inputValue("#guests"), "6", "รับ guests=6 จากกล่องหน้าแรก");
  await ny.close();
  ok("กลุ่มใหญ่ 10 ท่าน → 5 ห้อง + ข้อความทักแชท · รับ guests จากหน้าแรก");

  await browser.close();
  server.close();
  console.log(`\nE2E BOOKING TESTS PASSED (${passed} checks)`);
})().catch((e) => { console.error("E2E FAILED:", e.message); process.exit(1); });
