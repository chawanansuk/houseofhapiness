// รูปประกอบคู่มือเจ้าของ: ถ่ายจากหน้าหลังบ้านจริงในโฟลเดอร์ admin/ ด้วยบัญชีเจ้าของและข้อมูลจำลอง (ชื่อ อีเมล ยอดเงิน สมมติทั้งหมด)
// วิธีวางเลขกำกับและกรอบมือถือเหมือน staff-guide/tools/staff_shots.js
// ใช้: NODE_PATH=<โฟลเดอร์ที่มี playwright> node backoffice/owner-guide/tools/owner_shots.js
const path = require("path");
const { server, today } = require(path.join(__dirname, "owner_srv.js"));
const OUT = path.join(__dirname, "../img/");
const CLOCK = "9:30";
const W = 390, STATUS = 47, NAV = 47, H = 844, APP_H = H - STATUS - NAV;

// แถบบนแบบ Android: เวลา ซ้าย · สัญญาณ wifi แบตเตอรี่ ขวา · แถบล่าง: ปุ่มสี่เหลี่ยม วงกลม สามเหลี่ยม
const statusBar = (CLOCK) => `<div style="height:${STATUS}px;background:#15110D;color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 22px 0 26px;font:600 17px/1 system-ui,sans-serif">
  <span>${CLOCK}</span>
  <span style="display:flex;align-items:center;gap:7px">
    <svg width="20" height="14" viewBox="0 0 20 14"><rect x="0" y="10" width="3" height="4" rx="1" fill="#fff"/><rect x="5" y="7" width="3" height="7" rx="1" fill="#fff"/><rect x="10" y="4" width="3" height="10" rx="1" fill="#fff"/><rect x="15" y="0" width="3" height="14" rx="1" fill="#fff" opacity=".45"/></svg>
    <svg width="18" height="14" viewBox="0 0 18 14"><path d="M9 13.5 0.8 4.6a11.8 11.8 0 0 1 16.4 0Z" fill="#fff"/></svg>
    <span style="display:inline-flex;align-items:center;gap:1px"><span style="display:inline-grid;place-items:center;min-width:30px;height:16px;border-radius:4px;background:#fff;color:#15110D;font:700 12px/1 system-ui">62</span><span style="width:2px;height:6px;background:#fff;border-radius:1px"></span></span>
  </span></div>`;
const navBar = `<div style="height:${NAV}px;background:#F1ECE5;display:flex;align-items:center;justify-content:space-around;padding:0 60px">
  <span style="width:15px;height:15px;border-radius:3px;background:#5E5852"></span>
  <span style="width:19px;height:19px;border-radius:50%;border:2.5px solid #5E5852;display:grid;place-items:center"><span style="width:9px;height:9px;border-radius:50%;background:#5E5852"></span></span>
  <span style="width:0;height:0;border-top:9px solid transparent;border-bottom:9px solid transparent;border-right:14px solid #5E5852"></span></div>`;

(async () => {
  await new Promise((r) => server.listen(0, r)); const port = server.address().port;
  const { chromium } = require("playwright");
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: APP_H }, deviceScaleFactor: 2, locale: "th-TH", timezoneId: "Asia/Bangkok", hasTouch: true, serviceWorkers: "block" });
  await ctx.clock.setFixedTime(new Date(`${today}T09:30:00+07:00`));
  const p = await ctx.newPage(); p.on("pageerror", (e) => console.log("ERR", String(e)));
  const cp = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  // เลขกำกับ: วงกลมสีส้มเข้ม "L" ซ้ายนอกกล่อง · "R" ขวานอกกล่อง · "TR" มุมขวาบน · ตัวเลข = มุมซ้ายบนเลื่อนตามค่า
  const mark = (items) => p.evaluate((items) => {
    document.querySelectorAll(".gmark").forEach((e) => e.remove());
    for (const [sel, n, dx, dy] of items) {
      const el = document.querySelector(sel); if (!el) { console.log("missing marker target", sel); continue; }
      const r = el.getBoundingClientRect(), m = document.createElement("div");
      m.className = "gmark"; m.textContent = n;
      let x = r.left + (+dx || 0) - 11, y = r.top + (dy || 0) - 11;
      if (dx === "L") { x = r.left - 30; y = r.top + r.height / 2 - 13; }
      if (dx === "R") { x = r.right + 6; y = r.top + r.height / 2 - 13; }
      if (dx === "TR") { x = r.right - 15; y = r.top - 11; }
      x = Math.max(3, Math.min(innerWidth - 29, x));
      Object.assign(m.style, { position: "fixed", zIndex: 99999, left: x + "px", top: y + "px", width: "26px", height: "26px", borderRadius: "50%", background: "#C2410C", color: "#fff", font: "700 14px/26px system-ui", textAlign: "center", boxShadow: "0 0 0 3px #fff, 0 2px 6px rgba(0,0,0,.35)" });
      document.body.appendChild(m);
    }
  }, items);
  p.on("console", (m) => { if (/missing marker/.test(m.text())) console.log(m.text()); });
  const shot = async (name, clock) => {
    await p.waitForTimeout(250);
    const app = await p.screenshot({ type: "png" });
    await p.evaluate(() => document.querySelectorAll(".gmark").forEach((e) => e.remove()));
    await cp.setContent(`<body style="margin:0;width:${W}px;height:${H}px;overflow:hidden">${statusBar(clock || CLOCK)}<img src="data:image/png;base64,${app.toString("base64")}" style="display:block;width:${W}px;height:${APP_H}px">${navBar}</body>`);
    await cp.waitForTimeout(100);
    await cp.screenshot({ path: OUT + name + ".jpg", type: "jpeg", quality: 82 });
  };
  const closeSheet = async () => { if (await p.locator("#sheet.on").count()) { await p.locator("#sheetClose").click(); await p.waitForTimeout(350); } };
  const goToday = async () => { await p.locator('#tabbar button[data-view="today"]').click(); await p.waitForTimeout(500); await p.evaluate(() => scrollTo(0, 0)); };
  // เลื่อนในแผ่น (sheet) ให้หัวข้อที่ต้องการขึ้นมาอยู่บนสุด
  const sheetTo = (text, off) => p.evaluate(({ text, off }) => { const sb = document.querySelector("#sheet .sheet-b"), h = [...sb.querySelectorAll("h3, b")].find((x) => x.innerText.trim().startsWith(text)); if (h) sb.scrollTo(0, sb.scrollTop + h.getBoundingClientRect().top - sb.getBoundingClientRect().top - (off || 14)); }, { text, off });
  const openAccounts = async () => { await p.locator('#tabbar button[data-view="more"]').click(); await p.waitForTimeout(350); await p.locator('#sheetBody [data-act="accounts"]').click(); await p.waitForTimeout(800); };
  await p.goto(`http://127.0.0.1:${port}/admin/`); await p.waitForSelector("#emailInput", { state: "visible" });
  await p.fill("#emailInput", "owner@example.com"); await p.fill("#passInput", "xxxxxxxx"); await p.click("#loginBtn");
  await p.waitForSelector("#appView", { state: "visible" }); await p.waitForTimeout(3600);
  // 1) เมนูของเจ้าของ
  await p.locator('#tabbar button[data-view="more"]').click(); await p.waitForTimeout(450);
  await mark([['#sheetBody [data-act="go"][data-v="money"] .ic', 1, "L"], ['#sheetBody [data-act="dups"] .ic', 2, "L"], ['#sheetBody [data-act="room-notes"] .ic', 3, "L"], ['#sheetBody [data-act="accounts"] .ic', 4, "L"], ['#sheetBody [data-act="team"] .ic', 5, "L"]]);
  await shot("01-more");
  await closeSheet();
  // 2-4) บัญชีทีมงาน — ถ่ายส่วนของเจ้าของและรายชื่อก่อน แล้วค่อยเพิ่มพนักงาน (กล่องรหัสชั่วคราวจะขึ้นบนสุดของแผ่นหลังสร้างบัญชี)
  await openAccounts();
  await mark([["#owEmail", 1, "TR"], ['#sheetBody [data-act="owner-save"]', 2, 0, 0]]);
  await shot("04-owner");
  await sheetTo("รหัสเจ้าของ");
  await mark([["#mpNew", 1, "TR"], ["#mpNew2", 2, "TR"], ['#sheetBody [data-act="master-save"]', 3, 0, 0]]);
  await shot("04b-master");
  await sheetTo("พนักงาน");
  await mark([['#sheetBody .acct [data-act="acct-reset"]', 1, 0, 0], ['#sheetBody .acct [data-act="acct-role"]', 2, 0, 0], ['#sheetBody .acct [data-act="acct-toggle"]', 3, 0, 0]]);
  await shot("03-list");
  await sheetTo("รหัสรวมของพนักงาน", 20);
  await mark([['#sheetBody [data-act="acct-shared"]', 1, 0, 0]]);
  await shot("03b-shared");
  await sheetTo("เพิ่มพนักงาน");
  await p.fill("#acName", "Ploy"); await p.fill("#acEmail", "ploy@example.com"); await p.selectOption("#acRole", "assistant");
  await mark([["#acName", 1, "TR"], ["#acEmail", 2, "TR"], ["#acRole", 3, "TR"], ['#sheetBody [data-act="acct-add"]', 4, 0, 0]]);
  await shot("02-add");
  await p.locator('#sheetBody [data-act="acct-add"]').click(); await p.waitForSelector("#sheetBody #acctMsg"); await p.waitForTimeout(3800);
  // ข้อความจริงใช้ที่อยู่ของเว็บที่เปิดอยู่ — ตอนถ่ายรูปเป็นเซิร์ฟเวอร์จำลองในเครื่อง จึงแทนด้วยที่อยู่จริงของหลังบ้าน
  await p.evaluate(() => { const t = document.getElementById("acctMsg"); t.value = t.value.replace(/https?:\/\/127\.0\.0\.1:\d+/g, "https://houseofhappinessbangkok.com"); const sb = document.querySelector("#sheet .sheet-b"), m = document.querySelector("#sheetBody .acct-temp"); sb.scrollTo(0, sb.scrollTop + m.getBoundingClientRect().top - sb.getBoundingClientRect().top - 14); });
  await mark([["#acctMsg", 1, "TR"], ['#sheetBody [data-act="acct-copy"]', 2, 0, 0]]);
  await shot("02b-temp");
  await closeSheet();
  // 5) นำเข้าไฟล์ Booking.com
  await p.locator('#tabbar button[data-view="bookings"]').click(); await p.waitForTimeout(500);
  await mark([["#importBtn", 1, 0, 0]]);
  await shot("05-import-btn");
  await p.locator("#importBtn").click(); await p.waitForTimeout(500);
  await mark([['#sheetBody [data-act="pick-file"]', 1, 6, 6], ['#sheetFoot [data-act="pick-file"]', 2, 0, 0]]);
  await shot("05b-import");
  await closeSheet();
  // 6) รายรับ-รายจ่าย
  await p.evaluate(() => { location.hash = "#money"; }); await p.waitForTimeout(700); await p.evaluate(() => scrollTo(0, 0));
  await mark([["#expPrev", 1, 0, 0], ["#moneyTiles", 2, 6, 6], ["#sumCsv", 3, 0, 0]]);
  await shot("06-money");
  await p.evaluate(() => { const h = document.getElementById("expTitle"); scrollTo(0, h.getBoundingClientRect().top + scrollY - 130); });
  await mark([["#expAdd", 1, 0, 0], ["#expCsv", 2, 0, 0]]);
  await shot("06b-expenses");
  // 7) รวมรายการซ้ำ
  await goToday(); await p.locator('#todayNotes [data-act="dups"]').click(); await p.waitForTimeout(500);
  await mark([['#sheetBody [data-act="dup-merge"]', 1, 0, 0], ['#sheetBody [data-act="dup-skip"]', 2, "TR"]]);
  await shot("07-dups");
  await closeSheet();
  // 8) ปิดรายการเก่า
  await p.evaluate(() => document.querySelector('[data-act="closeold-open"]').scrollIntoView({ block: "center" }));
  await mark([['[data-act="closeold-open"]', 1, 0, 0]]);
  await shot("08-closeold-btn");
  await p.locator('[data-act="closeold-open"]').first().click(); await p.waitForTimeout(500);
  await mark([['#sheetFoot [data-act="closeold-run"]', 1, 0, 0]]);
  await shot("08b-closeold");
  await closeSheet();
  // 9) การใช้งานของทีม
  await p.evaluate(() => scrollTo(0, 0));
  await p.locator('#tabbar button[data-view="more"]').click(); await p.waitForTimeout(350); await p.locator('#sheetBody [data-act="team"]').click(); await p.waitForTimeout(500);
  await shot("09-team");
  await b.close(); server.close();
})();
