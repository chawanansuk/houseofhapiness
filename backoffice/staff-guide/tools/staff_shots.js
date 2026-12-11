// รูปประกอบคู่มือเจ้าหน้าที่: ถ่ายจากหน้าหลังบ้านจริงในโฟลเดอร์ admin/ ด้วยบัญชีเจ้าหน้าที่และข้อมูลจำลอง (ชื่อแขกสมมติ)
// แล้วประกอบแถบสถานะและแถบปุ่มของมือถือ Android · วิธีวางเลขกำกับเหมือน housekeeper-guide/tools/guide_shots.js
// ใช้: NODE_PATH=<โฟลเดอร์ที่มี playwright> node backoffice/staff-guide/tools/staff_shots.js
const path = require("path");
const { server, today } = require(path.join(__dirname, "staff_srv.js"));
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
  const top = (sel, off) => p.evaluate(({ sel, off }) => { const h = document.querySelector(sel); scrollTo(0, h.getBoundingClientRect().top + scrollY - (off || 120)); }, { sel, off });
  const closeSheet = async () => { if (await p.locator("#sheet.on").count()) { await p.locator("#sheetClose").click(); await p.waitForTimeout(350); } };
  const goToday = async () => { await p.locator('#tabbar button[data-view="today"]').click(); await p.waitForTimeout(500); await p.evaluate(() => scrollTo(0, 0)); };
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
  // 3) หน้า "วันนี้"
  await mark([["#tiles", 1, 6, 6], ["#todayNotes .notebox2", 2, "TR"], ["#queue .card-h", 3, 6, 6], ["#newBtn", 4, -8, 30], ['#tabbar button[data-view="today"]', 5, 30, 4]]);
  await shot("03-today");
  // 4) คิวเช็คอินวันนี้: เช็คอินได้เลย · ห้องยังไม่สะอาด · ยังไม่จัดห้อง
  await top("#g-arr");
  await mark([['#g-arr [data-id="BDC-6000006101"] [data-act="checkin"]', 1, 0, 0], ['#g-arr [data-id="WEB-6103"] [data-act="clean-checkin"]', 2, 0, 0], ['#g-arr [data-id="BDC-6000006102"] [data-act="assign"]', 3, 0, 0]]);
  await shot("04-checkin-queue");
  // 5) จัดห้อง: แตะ "จัดห้อง" → ผังห้อง ห้องที่จัดได้ขึ้นเส้นประ
  await p.locator('#g-arr [data-id="BDC-6000006102"] [data-act="assign"]').click(); await p.waitForTimeout(3800);
  await mark([['#roomGrid .room.assignable', 1, "TR"], ["#assignBar", 2, 6, 6], ['#assignBar [data-act="cancel-assign"]', 3, "TR"]]);
  await shot("05-assign");
  await p.locator('#roomGrid [data-no="701"]').click(); await p.waitForTimeout(700);
  await mark([["#toast", 4, "TR"]]);
  await shot("05b-assigned");
  await p.waitForTimeout(3300); await closeSheet();
  // 6) กดเช็คอิน
  await goToday(); await top("#g-arr");
  await p.locator('#g-arr [data-id="BDC-6000006101"] [data-act="checkin"]').click(); await p.waitForTimeout(700);
  await mark([["#toast", 5, "TR"]]);
  await shot("06-checked-in");
  await p.waitForTimeout(3300); await closeSheet();
  // 7) เช็คเอาต์
  await top("#g-dep");
  await mark([['#g-dep [data-id="BDC-6000006090"] [data-act="checkout"]', 1, 0, 0]]);
  await shot("07-checkout");
  await p.locator('#g-dep [data-id="BDC-6000006090"] [data-act="checkout"]').click(); await p.waitForTimeout(700);
  await mark([["#toast", 2, "TR"]]);
  await shot("07b-checked-out");
  await p.waitForTimeout(3300); await closeSheet();
  // 8) แผ่นรายละเอียดการจอง
  await top("#g-arr");
  await p.locator('#g-arr .q-row[data-id="BDC-6000006102"]').click({ position: { x: 150, y: 14 } }); await p.waitForTimeout(500);
  await mark([['#sheetBody [data-act="checkin"]', 1, 0, 0], ['#sheetBody [data-act="noshow"]', 2, 0, 0], ['#sheetBody [data-act="assign"]', 3, 0, 0], ['#sheetBody [data-act="msg"]', 4, 0, 0], ['#sheetBody [data-act="edit"]', 5, 0, 0], ['#sheetBody [data-act="cancel"]', 6, 0, 0]]);
  await shot("08-booking");
  // 9) แก้ไขการจอง
  await p.locator('#sheetBody [data-act="edit"]').click(); await p.waitForTimeout(500);
  await mark([["#fName", 1, "TR"], ["#fIn", 2, "TR"], ["#fOut", 3, "TR"], ["#fRoom", 4, "TR"], ['#sheetFoot [data-act="save-edit"]', 5, 0, 0]]);
  await shot("09-edit");
  await closeSheet(); await closeSheet();
  // 10) จองใหม่
  await p.evaluate(() => scrollTo(0, 0));
  await p.locator("#newBtn").click(); await p.waitForTimeout(500);
  await p.fill("#fName", "สมศักดิ์ ตัวอย่าง");
  await mark([["#fSrc", 1, "TR"], ["#fStatus", 2, "TR"], ["#fName", 3, "TR"], ["#fIn", 4, "TR"], ["#fOut", 5, "TR"]]);
  await shot("10-new");
  await p.selectOption("#fRoom", { index: 1 }).catch(() => {}); await p.fill("#fPhone", "081-000-0020");
  await p.evaluate(() => document.querySelector("#sheet .sheet-b").scrollTo(0, 9999)); await p.waitForTimeout(200);
  await mark([["#fRoom", 6, "TR"], ["#fGuests", 7, "TR"], ["#fPhone", 8, "TR"], ['#sheetFoot [data-act="save-new"]', 9, 0, 0]]);
  await shot("10b-new-more");
  await closeSheet();
  // 11) ผังห้อง
  await p.evaluate(() => { location.hash = "#rooms"; }); await p.waitForTimeout(600); await p.evaluate(() => scrollTo(0, 0));
  await mark([["#roomFilters", 1, 6, 4], ['#roomGrid [data-no="701"]', 2, "TR"], ['#roomGrid [data-no="702"]', 3, "TR"], ['#roomGrid [data-no="703"]', 4, "TR"]]);
  await shot("11-rooms");
  // 12) ไทม์ไลน์ — ถ่ายตอน 13:05 น. (เลยเวลาเช็คเอาต์ 12:00) เพื่อให้เห็นแถบเตือนของห้องที่ยังไม่ได้กดเช็คเอาต์ แล้วตั้งเวลากลับ
  await p.locator('#tabbar button[data-view="timeline"]').click(); await p.waitForTimeout(700);
  await ctx.clock.setFixedTime(new Date(`${today}T13:05:00+07:00`)); await p.evaluate(() => renderTimeline()); await p.waitForTimeout(250);
  await mark([["#tl .tl-day.today .oc", 1, -9, 32], ["#tlTrayBtn", 2, -2, 0], ['#tl .bar[data-id="BDC-6000006070"]', 3, 150, -4], ['#tl .bar[data-id="BDC-6000006091"]', 4, 0, -14], ['#tl .bar[data-id="BDC-6000006110"]', 5, 100, -4], ['#tl .tl-row[data-rowno="716"] .tl-turn', 6, 2, -22]]);
  await shot("12-timeline", "13:05");
  await ctx.clock.setFixedTime(new Date(`${today}T09:30:00+07:00`));
  // 13) การ์ดแม่บ้านในหน้า "วันนี้"
  await goToday(); await p.locator("#hkToggle").click(); await p.waitForTimeout(300); await top("#g-dirty", 110);
  await mark([['#hkList .hk-card .hk-done', 1, 0, 0], ["#hkToggle", 2, 0, 0], ['#hkFlag .hk-clean button.occ-now', 3, "TR"]]);
  await shot("13-housekeeping");
  await p.locator("#hkToggle").click(); await p.waitForTimeout(200);
  // 14) แผนแม่บ้าน (เจ้าของยกเลิกการส่ง Daily Report เข้า LINE ธ.ค. 2569 แม่บ้านดูแผนเองในแอป จึงไม่ชี้ปุ่มคัดลอก)
  await p.locator('#tabbar button[data-view="plan"]').click(); await p.waitForTimeout(700); await p.evaluate(() => scrollTo(0, 0));
  await mark([["#planPage .plan-day.today .plan-nums", 1, 0, 0], ["#planPage .plan-day.today .plan-chip.rush", 2, "TR"]]);
  await shot("14-plan");
  // 15) รูมเซอร์วิส
  await p.evaluate(() => { location.hash = "#orders"; }); await p.waitForTimeout(600); await p.evaluate(() => scrollTo(0, 0));
  await mark([['#ordersPage .od-row.pending .q-acts [data-act]', 1, 0, 0], ['#ordersPage .od-row.confirmed .q-acts [data-act]', 2, 0, 0]]);
  await shot("15-orders");
  // 16) ตรวจรายการซ้ำ
  await goToday(); await p.locator('#todayNotes [data-act="dups"]').click(); await p.waitForTimeout(500);
  await mark([['#sheetBody [data-act="dup-merge"]', 1, 0, 0], ['#sheetBody [data-act="dup-skip"]', 2, "TR"]]);
  await shot("16-dups");
  await closeSheet();
  // 17) ข้อความถึงแขก
  await p.evaluate(() => document.querySelector('#queue [data-act="guest-msg"]').scrollIntoView({ block: "center" }));
  await p.locator('#queue [data-act="guest-msg"]').first().click(); await p.waitForTimeout(500);
  await mark([['#sheetBody [data-act="msg-lang"]', 1, 0, 0], ["#msgBox", 2, "TR"], ['#sheetFoot [data-act="copy-msg"]', 3, 0, 0]]);
  await shot("17-message");
  await closeSheet();
  // 18) รายการจอง: ค้นหา
  await p.locator('#tabbar button[data-view="bookings"]').click(); await p.waitForTimeout(600); await p.evaluate(() => scrollTo(0, 0));
  await mark([["#q", 1, "TR"], ["#bkStatusChips", 2, 6, 4], ["#bkCancel", 3, 0, 0]]);
  await shot("18-bookings");
  // 19) เมนูเพิ่มเติม
  await p.locator('#tabbar button[data-view="more"]').click(); await p.waitForTimeout(500);
  await mark([['#sheetBody [data-act="go"][data-v="orders"] .ic', 1, "L"], ['#sheetBody [data-act="go"][data-v="rooms"] .ic', 2, "L"], ['#sheetBody [data-act="dups"] .ic', 3, "L"], ['#sheetBody [data-act="change-pw"] .ic', 4, "L"], ['#sheetBody [data-act="refresh"] .ic', 5, "L"], ['#sheetBody [data-act="logout"] .ic', 6, "L"]]);
  await shot("19-more");
  await b.close(); server.close();
})();
