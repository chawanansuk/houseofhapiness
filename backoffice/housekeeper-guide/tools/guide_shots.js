// รูปประกอบคู่มือแม่บ้าน: ถ่ายจากหน้าหลังบ้านจริงในโฟลเดอร์ admin/ ด้วยข้อมูลจำลองที่ตรงกับห้องจริง
// แล้วประกอบแถบสถานะและแถบปุ่มของมือถือ Android ให้เหมือนภาพหน้าจอจริงของพนักงาน
// ใช้: NODE_PATH=<โฟลเดอร์ที่มี playwright> node backoffice/housekeeper-guide/tools/guide_shots.js
const path = require("path");
const { server, today } = require(path.join(__dirname, "guide_srv.js"));
const OUT = path.join(__dirname, "../img/");
const CLOCK = "9:30";
const W = 390, STATUS = 47, NAV = 47, H = 844, APP_H = H - STATUS - NAV;

// แถบบนแบบ Android: เวลา ซ้าย · สัญญาณ wifi แบตเตอรี่ ขวา · แถบล่าง: ปุ่มสี่เหลี่ยม วงกลม สามเหลี่ยม
const statusBar = `<div style="height:${STATUS}px;background:#15110D;color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 22px 0 26px;font:600 17px/1 system-ui,sans-serif">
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
  const ctx = await b.newContext({ viewport: { width: W, height: APP_H }, deviceScaleFactor: 2, locale: "en-US", timezoneId: "Asia/Bangkok", hasTouch: true, serviceWorkers: "block" });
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
  const shot = async (name) => {
    await p.waitForTimeout(250);
    const app = await p.screenshot({ type: "png" });
    await p.evaluate(() => document.querySelectorAll(".gmark").forEach((e) => e.remove()));
    await cp.setContent(`<body style="margin:0;width:${W}px;height:${H}px;overflow:hidden">${statusBar}<img src="data:image/png;base64,${app.toString("base64")}" style="display:block;width:${W}px;height:${APP_H}px">${navBar}</body>`);
    await cp.waitForTimeout(100);
    await cp.screenshot({ path: OUT + name + ".jpg", type: "jpeg", quality: 82 });
  };
  // 1) เข้าระบบ
  await p.goto(`http://127.0.0.1:${port}/admin/`); await p.waitForSelector("#emailInput", { state: "visible" });
  await p.fill("#emailInput", "your.name@example.com"); await p.fill("#passInput", "xxxxxxxx");
  await mark([["#emailInput", 1, "L"], ["#passInput", 2, "L"], ["#loginBtn", 3, "L"]]);
  await shot("01-login");
  // 2) ตั้งรหัสครั้งแรก
  await p.click("#loginBtn"); await p.waitForSelector("#pwView", { state: "visible" }); await p.waitForTimeout(300);
  await mark([["#pwCur", 1, "L"], ["#pwNew", 2, "L"], ["#pwNew2", 3, "L"], ["#pwBtn", 4, "L"]]);
  await shot("02-set-password");
  await p.fill("#pwCur", "temp-1234"); await p.fill("#pwNew", "my-own-pass-1"); await p.fill("#pwNew2", "my-own-pass-1"); await p.click("#pwBtn");
  await p.waitForSelector("#appView", { state: "visible" }); await p.waitForTimeout(3600);
  // 3) หน้า To clean
  await mark([[".hk-sum", 1, 6, 6], [".hk-cap", 2, "TR"], [".hk-sec.first", 3, "L"], ['#hkList .hk-card[data-no="717"] .hk-done', 4, 0, 0], [".hk-sec.green", 5, "L"], ['#tabbar button[data-view="today"]', 6, 30, 4]]);
  await shot("03-to-clean");
  // 3b) เลื่อนลง: ทำทีหลังได้ · ตรวจละเอียด · ห้องที่ยังไม่เช็คเอาต์ (ปุ่ม Guest left) · แจ้งห้องเพิ่ม
  await p.evaluate(() => { const h = document.querySelector("#hkList .hk-sec:not(.first):not(.green)"); scrollTo(0, h.getBoundingClientRect().top + scrollY - 110); });
  await mark([["#hkList .hk-sec:not(.first):not(.green)", 1, "L"], ['#hkList .hk-card[data-no="701"] .tg.deep', 2, -14, 12], ['#hkList .hk-card.pending .hk-left', 3, 0, 0], [".hk-add .ic", 4, "L"]]);
  await shot("03b-to-clean-more");
  await p.evaluate(() => scrollTo(0, 0));
  // 4) แผ่นห้อง (แตะเลขห้อง)
  await p.locator('#hkList .hk-card[data-no="716"] .hk-no').click(); await p.waitForTimeout(400);
  await mark([["#sheet .pill", 1, "L"], ['#sheetBody [data-act="clean-done"]', 2, "R"], ["#roomNote", 3, "TR"], ['#sheetFoot [data-act="save-room-note"]', 4, "L"]]);
  await shot("04-room-sheet");
  await p.locator("#sheetClose").click(); await p.waitForTimeout(300);
  // 5) กด Cleaned แล้ว
  await p.locator('#hkList .hk-card[data-no="709"] .hk-done').click(); await p.waitForTimeout(500);
  await mark([["#toast", 1, "TR"]]);
  await shot("05-cleaned");
  await p.waitForTimeout(3200);
  // 6) แจ้งห้องเพิ่ม (แตะครั้งแรก = รอยืนยัน)
  await p.locator(".hk-add").click(); await p.waitForTimeout(300);
  await p.locator('#hkFlag .hk-clean button[data-no="702"]').click(); await p.waitForTimeout(250);
  await p.evaluate(() => { const g = document.getElementById("hkFlag"); window.scrollTo(0, g.getBoundingClientRect().top + scrollY - 200); });
  await mark([[".hk-add .ic", 1, "L"], ['#hkFlag .hk-clean button[data-no="702"]', 2, "TR"]]);
  await shot("06-add-room");
  await p.waitForTimeout(3300);
  await p.locator(".hk-add").click(); await p.waitForTimeout(200);
  await p.evaluate(() => scrollTo(0, 0));
  // 7) หน้าแผน
  await p.locator('#tabbar button[data-view="plan"]').click(); await p.waitForTimeout(600);
  await mark([['#planPage .plan-tools .seg', 1, "R"], ['#planPage .plan-day .plan-nums', 2, 0, 0], ['#planPage .plan-day .plan-line.out .lbl', 3, "L"], ['#planPage .plan-day .plan-chip.rush', 4, "TR"], ['#planPage .plan-day .plan-chip.deep', 5, "TR"], ['#planPage .plan-day .plan-line.in .lbl', 6, "L"], ['#planPage .plan-day .plan-beds', 7, "L"]]);
  await shot("07-plan");
  // 8) วันถัดไปที่พับไว้
  await p.evaluate(() => { const d = document.querySelectorAll("#planPage .plan-day")[3]; scrollTo(0, d.getBoundingClientRect().top + scrollY - 140); });
  await mark([['#planPage .plan-day:nth-child(4) .plan-fold', 1, "R"]]);
  await shot("08-plan-later");
  await p.evaluate(() => scrollTo(0, 0));
  // 9) เมนู More
  await p.locator('#tabbar button[data-view="more"]').click(); await p.waitForTimeout(400);
  await mark([['#sheetBody [data-act="change-pw"] .ic', 1, "L"], ['#sheetBody [data-act="hk-lang"] .ic', 2, "L"], ['#sheetBody [data-act="theme"] .ic', 3, "L"], ['#sheetBody [data-act="refresh"] .ic', 4, "L"], ['#sheetBody [data-act="logout"] .ic', 5, "L"]]);
  await shot("09-more");
  await b.close(); server.close();
})();
