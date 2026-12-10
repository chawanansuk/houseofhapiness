// รูปประกอบคู่มือแม่บ้าน (ข้อมูลจำลอง) — มือถือ 390px · ใส่เลขกำกับบนจอ
const { server } = require(__dirname + "/guide_srv.js");
const OUT = "/home/user/houseofhapiness/backoffice/housekeeper-guide/img/";
(async () => {
  await new Promise((r) => server.listen(0, r)); const port = server.address().port;
  const { chromium } = require("playwright");
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "en-US", hasTouch: true, serviceWorkers: "block" });
  const p = await ctx.newPage(); p.on("pageerror", (e) => console.log("ERR", String(e)));
  // เลขกำกับ: วงกลมสีส้มเข้มติดมุมซ้ายบนของสิ่งที่ชี้ (ไม่บังข้อความ)
  const mark = (items) => p.evaluate((items) => {
    document.querySelectorAll(".gmark").forEach((e) => e.remove());
    for (const [sel, n, dx, dy] of items) {
      const el = typeof sel === "string" ? document.querySelector(sel) : null; if (!el) { console.log("no", sel); continue; }
      const r = el.getBoundingClientRect(), m = document.createElement("div");
      m.className = "gmark"; m.textContent = n;
      // dx = "L" ซ้ายนอกกล่องกึ่งกลางแนวตั้ง · "R" ขวานอกกล่อง · "TR" มุมขวาบน · ตัวเลข = มุมซ้ายบนเลื่อนตามค่า
      let x = r.left + (+dx || 0) - 11, y = r.top + (dy || 0) - 11;
      if (dx === "L") { x = r.left - 30; y = r.top + r.height / 2 - 13; }
      if (dx === "R") { x = r.right + 6; y = r.top + r.height / 2 - 13; }
      if (dx === "TR") { x = r.right - 15; y = r.top - 11; }
      x = Math.max(3, Math.min(innerWidth - 29, x));
      Object.assign(m.style, { position: "fixed", zIndex: 99999, left: x + "px", top: y + "px", width: "26px", height: "26px", borderRadius: "50%", background: "#C2410C", color: "#fff", font: "700 14px/26px system-ui", textAlign: "center", boxShadow: "0 0 0 3px #fff, 0 2px 6px rgba(0,0,0,.35)" });
      document.body.appendChild(m);
    }
  }, items);
  const shot = async (name, clip) => { await p.waitForTimeout(250); await p.screenshot({ path: OUT + name + ".jpg", type: "jpeg", quality: 82, clip }); await p.evaluate(() => document.querySelectorAll(".gmark").forEach((e) => e.remove())); };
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
  await mark([[".hk-sum", 1, 6, 6], [".hk-sec.first", 2, "L"], ['#hkList .hk-card[data-no="709"] .hk-done', 3, 0, 0], ['#hkList .hk-card[data-no="712"] .tg.deep', 4, "R"], [".hk-later span", 5, "L"], [".hk-add .ic", 6, "L"], ['#tabbar button[data-view="today"]', 7, 30, 4]]);
  await shot("03-to-clean");
  // 4) แผ่นห้อง (แตะเลขห้อง)
  await p.locator('#hkList .hk-card[data-no="716"] .hk-no').click(); await p.waitForTimeout(400);
  await mark([["#sheet .pill", 1, "L"], ['#sheetBody [data-act="clean-done"]', 2, "R"], ["#roomNote", 3, "TR"], ['#sheetFoot [data-act="save-room-note"]', 4, "L"]]);
  await shot("04-room-sheet");
  await p.locator("#sheetClose").click(); await p.waitForTimeout(300);
  // 5) กด Cleaned แล้ว
  await p.locator('#hkList .hk-card[data-no="709"] .hk-done').click(); await p.waitForTimeout(500);
  await mark([["#toast", 1, "TR"]]);
  await shot("05-cleaned");
  await p.waitForTimeout(2600);
  // 6) แจ้งห้องเพิ่ม (แตะครั้งแรก = รอยืนยัน)
  await p.locator(".hk-add").click(); await p.waitForTimeout(300);
  await p.locator('#hkFlag .hk-clean button[data-no="702"]').click(); await p.waitForTimeout(250);
  await p.evaluate(() => { const g = document.getElementById("hkFlag"); window.scrollTo(0, g.getBoundingClientRect().top + scrollY - 180); });
  await mark([[".hk-add .ic", 1, "L"], ['#hkFlag .hk-clean button[data-no="702"]', 2, "TR"]]);
  await shot("06-add-room");
  await p.locator('#hkFlag .hk-clean button[data-no="702"]').click(); await p.waitForTimeout(3600);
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
