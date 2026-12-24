/* E2E หลังบ้าน 2.0 — รันด้วยเบราว์เซอร์จริง (Playwright)
   เสิร์ฟไฟล์จาก repo + จำลอง /api/data และ /api/update (backend จิ๋วที่ apply การแก้จริง)
   ตรวจ: ล็อกอิน/บทบาท · คิวงานวันนี้ (เช็คอินโดนบล็อกถ้าห้องสกปรก) · payload ทุก action
   ตรงกับของเดิม · โหมดจัดห้อง · รายการจอง (ซ่อนยกเลิก/ค้นหา) · ธีม · มือถือ tabbar
   วิธีรัน:  cd tests/e2e && npm install && node admin.e2e.js */
const http = require("http");
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");

const today = new Date().toISOString().slice(0, 10);
const d = (off) => new Date(Date.parse(today) + off * 86400000).toISOString().slice(0, 10);
const mkB = (id, name, ciOff, coOff, source, status, extra = {}) => ({
  id, source, name, checkin: ciOff === null ? "" : d(ciOff), checkout: coOff === null ? "" : d(coOff),
  nights: (ciOff !== null && coOff !== null) ? coOff - ciOff : "", guests: "2", rooms: 1, phone: "",
  amount: "2,400", status, note: "", created: "", room_no: "", ...extra,
});
// backend จิ๋ว: state ถูกแก้จริงเมื่อได้รับ /api/update — flow ต่อเนื่องเหมือนระบบจริง
let DB;
function resetDB(){
  DB = {
    rooms: ["701","702","703","704","705","706","707twin","708twin","709","710","713","714-จองตรง","715twin","716","717","718","งิ้ว2","งิ้ว3"]
      .map((r) => ({ room: r, clean: (r === "716" || r === "งิ้ว3") ? "รอทำความสะอาด" : "สะอาด", note: "" })),
    bookings: [
      mkB("BDC-2001", "Amara Okafor", 0, 4, "Booking.com", "ยืนยันแล้ว", { room_no: "716", note: "คำขอแขก: มาถึง 15:00" }),
      mkB("WEB-2002", "Daniel Lee", 0, 2, "เว็บไซต์ (จองตรง)", "ยืนยันแล้ว", { room_no: "708twin" }),
      mkB("BDC-2003", "Mei-Lin Chao", -1, 0, "Booking.com", "เข้าพักอยู่", { room_no: "703" }),
      mkB("BDC-2004", "Sofia Marchetti", 1, 3, "Booking.com", "ยืนยันแล้ว"),
      mkB("WEB-2005", "ธนากร พงษ์ไพศาล", 1, 4, "เว็บไซต์ (จองตรง)", "รอยืนยัน", { phone: "089-555-1122", amount: "2,700" }),
      mkB("BDC-2006", "Kenji Watanabe", -1, 6, "Booking.com", "เข้าพักอยู่", { room_no: "709" }),
      mkB("BDC-2007", "Tang Fangxue", 3, 8, "Booking.com", "ยกเลิก"),
      mkB("BDC-2008", "", 4, null, "Booking.com", "รอเติมชื่อจาก Pulse", { amount: "" }),
    ],
    expenses: [],
    activity: { days: 30, since: d(-40) + "T02:00:00.000Z", rows: [
      { day: d(-1), actor: "staff", kind: "checkin", n: 3, last: d(-1) + "T09:15:00.000Z" },
      { day: d(-1), actor: "staff", kind: "clean", n: 5, last: d(-1) + "T08:00:00.000Z" },
      { day: d(-3), actor: "staff", kind: "assign", n: 2, last: d(-3) + "T07:00:00.000Z" },
      { day: d(-2), actor: "admin", kind: "pay", n: 4, last: d(-2) + "T12:00:00.000Z" },
    ] },
    orders: [
      { id: "RS-1", created: today + " 08:00", name: "Mei-Lin Chao", room: "703", date: today, time: "09:30", items: "ผัดไทย (กุ้ง) × 2 — ฿200; ชาไทย × 1 — ฿40", total: "240", note: "", status: "ยืนยันแล้ว", paid: "", lang: "en", channel: "line" },
      { id: "RS-2", created: today + " 19:00", name: "Somchai Nobody", room: "709", date: d(1), time: "10:00", items: "มัสมั่น (ไก่) × 1 — ฿100", total: "100", note: "ไม่เผ็ด", status: "รอยืนยัน", paid: "", lang: "th", channel: "whatsapp" },
    ],
  };
}
resetDB();
const updates = [];
// จำลองพฤติกรรมจริงของ Apps Script: รอบอ่านถัดจากการเขียน room_no อาจได้ค่าเก่ากลับมา 1 ครั้ง
let staleNext = null;
// คุมเซิร์ฟเวอร์จำลอง: ตอบช้า (เทสต์กดซ้ำ) · ให้คำสั่งบางชนิดล้มเหลว (เทสต์แจ้งผลตรงความจริง)
let slowMs = 0;
const failActs = new Set();
const failIds = new Set(); // ให้การแก้รายการเลขนี้ล้มเหลว (เทสต์การย้อนกลับ)
const MIME = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".webmanifest":"application/json", ".woff2":"font/woff2" };
function apply(j){
  if (j.action === "update") { const b = DB.bookings.find((x) => x.id === j.id); if (b && j.fields) { if ("room_no" in j.fields) staleNext = { id: b.id, room_no: b.room_no }; Object.assign(b, j.fields); } }
  if (j.action === "roomclean") { const r = DB.rooms.find((x) => x.room === j.room); if (r) { r.clean = j.clean; if (j.note !== undefined) r.note = j.note; } }
  if (j.action === "add") DB.bookings.push({ ...j, id: j.id || "WEB-E2E-NEW", rooms: j.rooms || 1 });
  if (j.action === "expadd") DB.expenses.push({ ...j, id: "EXP-E2E-1" });
  if (j.action === "orderupdate") { const o = DB.orders.find((x) => x.id === j.id); if (o && j.fields) Object.assign(o, j.fields); }
}
// บัญชีพนักงานรายคน (จำลอง /api/auth): รหัสเก็บตรง ๆ ในหน่วยความจำของเทสต์เท่านั้น
const ACC = { users: [], sessions: {}, sharedOff: false, nextId: 1, calls: [], teamRows: null, master: "" };
// รหัสเจ้าของของเซิร์ฟเวอร์จำลอง: "x" จนกว่าเจ้าของจะเปลี่ยนในหลังบ้าน (masterset)
const ownerKey = () => ACC.master || "x";
const accUser = (key) => { const id = ACC.sessions[key]; const u = ACC.users.find((x) => x.id === id); return u && u.active ? u : null; };
const accPublic = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role, active: u.active, must_change: u.must_change, created_at: today + "T01:00:00.000Z", last_login: u.last_login || "" });
function handleAuth(key, j) {
  ACC.calls.push({ ...j, password: j.password ? "***" : undefined, current: j.current ? "***" : undefined, _raw: j });
  const no = (code, error) => ({ code, body: { ok: false, error } });
  if (j.action === "login") {
    const u = ACC.users.find((x) => x.email === String(j.email || "").trim().toLowerCase());
    if (!u || !u.active || u.password !== j.password) {
      // ใส่อีเมลมาด้วยแต่ใช้รหัสหลัก/รหัสรวม → เข้าแบบเดิม
      if (String(j.password || "").trim() === ownerKey()) return { code: 200, body: { ok: true, legacy: true, role: "admin" } };
      if (String(j.password || "").trim() === "staffpass" && !ACC.sharedOff) return { code: 200, body: { ok: true, legacy: true, role: "staff" } };
      return no(401, "bad-credentials");
    }
    const token = "s_tok" + Math.random().toString(36).slice(2); ACC.sessions[token] = u.id; u.last_login = today + "T02:00:00.000Z";
    return { code: 200, body: { ok: true, token, role: u.role, name: u.name, must_change: u.must_change } };
  }
  const me = accUser(key), role = key === ownerKey() ? "admin" : (key === "staffpass" && !ACC.sharedOff) ? "staff" : me ? me.role : null;
  if (!role) return no(401, "unauthorized");
  if (j.action === "logout") { delete ACC.sessions[key]; return { code: 200, body: { ok: true } }; }
  if (j.action === "password") {
    if (!me) return no(400, "no-personal-account");
    if (String(j.password || "").length < 8) return no(400, "password-too-short");
    if (j.current !== me.password) return no(401, "bad-credentials");
    if (j.password === me.password) return no(400, "password-same");
    me.password = j.password; me.must_change = false; return { code: 200, body: { ok: true } };
  }
  if (role !== "admin") return no(403, "owner-only");
  const temp = () => "tmp" + ACC.nextId + "-" + Math.random().toString(36).slice(2, 6);
  const ownerRow = ACC.users.find((x) => x.role === "admin");
  if (j.action === "masterset") {
    const p = String(j.password || "").trim();
    if (p.length < 8) return no(400, "password-too-short");
    if (p === "staffpass") return no(400, "same-as-staff");
    ACC.master = p; return { code: 200, body: { ok: true, rekey: !me } };
  }
  if (j.action === "ownerset") {
    const email = String(j.email || "").toLowerCase();
    if (ACC.users.some((x) => x.email === email && x !== ownerRow)) return no(409, "email-exists");
    if (j.password && ownerRow && me) return no(400, "use-change-password");
    if (!ownerRow && !j.password) return no(400, "password-too-short");
    if (j.password && String(j.password).length < 8) return no(400, "password-too-short");
    if (!ownerRow) { ACC.users.push({ id: ACC.nextId++, email, name: "เจ้าของ", role: "admin", active: true, must_change: false, password: j.password }); return { code: 200, body: { ok: true, created: true, email } }; }
    ownerRow.email = email; if (j.password) { ownerRow.password = j.password; Object.keys(ACC.sessions).forEach((t) => { if (ACC.sessions[t] === ownerRow.id) delete ACC.sessions[t]; }); }
    return { code: 200, body: { ok: true, created: false, email } };
  }
  if (j.action === "users") return { code: 200, body: { ok: true, users: ACC.users.filter((x) => x.role !== "admin").map(accPublic), owner: ownerRow ? { email: ownerRow.email, name: ownerRow.name, last_login: ownerRow.last_login || "" } : null, viaEmail: !!me, masterChanged: !!ACC.master, sharedStaff: { configured: true, off: ACC.sharedOff } } };
  if (j.action === "useradd") {
    const email = String(j.email || "").toLowerCase();
    if (ACC.users.some((x) => x.email === email)) return no(409, "email-exists");
    const u = { id: ACC.nextId++, email, name: j.name, role: j.role || "staff", active: true, must_change: true, password: temp() }; ACC.users.push(u);
    return { code: 200, body: { ok: true, id: u.id, email, tempPassword: u.password } };
  }
  const u = ACC.users.find((x) => x.id === Number(j.id));
  if (j.action === "sharedstaff") { ACC.sharedOff = !!j.off; return { code: 200, body: { ok: true, off: ACC.sharedOff } }; }
  if (!u) return no(404, "not-found");
  const kick = () => Object.keys(ACC.sessions).forEach((t) => { if (ACC.sessions[t] === u.id) delete ACC.sessions[t]; });
  if (j.action === "userset") { Object.assign(u, j.fields || {}); if (j.fields && (j.fields.active === false || "role" in j.fields)) kick(); return { code: 200, body: { ok: true } }; }
  if (j.action === "userreset") { u.password = temp() + "r"; u.must_change = true; kick(); return { code: 200, body: { ok: true, tempPassword: u.password } }; }
  if (j.action === "userdel") { ACC.users = ACC.users.filter((x) => x !== u); kick(); return { code: 200, body: { ok: true } }; }
  return no(400, "unknown-action");
}
const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  if (url === "/api/auth") {
    let body = ""; req.on("data", (c) => body += c);
    req.on("end", () => {
      let j = {}; try { j = JSON.parse(body); } catch {}
      const out = handleAuth(String(req.headers["x-admin-key"] || ""), j);
      res.statusCode = out.code; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(out.body));
    });
    return;
  }
  if (url === "/api/data") {
    const key = String(req.headers["x-admin-key"] || "");
    res.setHeader("Content-Type", "application/json");
    const acct = accUser(key);
    if (key !== ownerKey() && !(key === "staffpass" && !ACC.sharedOff) && !acct) { res.statusCode = 401; return res.end(JSON.stringify({ ok: false, error: "unauthorized", demo: false })); }
    const role = acct ? acct.role : key === "staffpass" ? "staff" : "admin";
    const acctMe = acct ? { name: acct.name, email: acct.email, role, must_change: acct.must_change } : null;
    if (acct && role !== "admin") {
      // บัญชีรายคน: ตอบแบบเดียวกับเซิร์ฟเวอร์จริง (พนักงานไม่เห็นเงิน · แม่บ้านไม่เห็นข้อมูลแขก)
      const hkReq = (n) => { const m = String(n || "").match(/คำขอแขก:[^|]*/); return m ? m[0].trim() : ""; };
      const rows = role === "housekeeper" ? DB.bookings.map((b) => ({ id: b.id, source: "", name: "", checkin: b.checkin, checkout: b.checkout, nights: b.nights, guests: b.guests, rooms: b.rooms, phone: "", amount: "", status: b.status, note: hkReq(b.note), created: "", room_no: b.room_no, paid: "", pay_status: "" }))
        : DB.bookings.map((b) => ({ ...b, amount: "", paid: "", pay_status: "" }));
      return res.end(JSON.stringify({ ok: true, demo: false, today, role, me: { name: acct.name, email: acct.email, role, must_change: acct.must_change }, bookings: rows, rooms: DB.rooms, ical: [], expenses: [], orders: role === "housekeeper" ? [] : DB.orders, audit: [], sources: { db: true, sheet: true, ical: false } }));
    }
    let bookings = DB.bookings.map((b) => role !== "admin" ? { ...b, amount: "", paid: "", pay_status: "" } : b);
    if (staleNext) { bookings = bookings.map((b) => b.id === staleNext.id ? { ...b, room_no: staleNext.room_no } : b); staleNext = null; }
    return res.end(JSON.stringify({ ok: true, demo: false, today, role, me: acctMe, bookings, rooms: DB.rooms, ical: [], expenses: role !== "admin" ? [] : DB.expenses, orders: DB.orders, audit: role === "admin" ? [{ at: today + "T07:30:00.000Z", actor: "staff", action: "update", target: "BDC-2001", fields: { room_no: "716" } }, { at: today + "T01:00:00.000Z", actor: "script", action: "add", target: "BDC-2001", fields: { source: "Booking.com" } }] : [], sources: { sheet: true, ical: false }, ...(role === "admin" ? { activity: DB.activity } : {}) }));
  }
  if (url === "/api/update") {
    let body = ""; req.on("data", (c) => body += c);
    req.on("end", () => {
      let j = {}; try { j = JSON.parse(body); } catch {}
      updates.push(j);
      if (failIds.has(String(j.id || ""))) { res.statusCode = 503; res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ ok: false, error: "db-unavailable" })); }
      if (failActs.has(j.action)) { res.statusCode = 503; res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ ok: false, error: "db-unavailable" })); }
      if (slowMs) { const wait = slowMs; return setTimeout(() => { apply(j); res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ ok: true, saved: true, id: j.id || "WEB-E2E-NEW" })); }, wait); }
      apply(j);
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ok: true, saved: true, id: j.id || "WEB-E2E-NEW" }));
    });
    return;
  }
  if (url.startsWith("/api/")) { res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ ok: true })); }
  let f = path.join(ROOT, url === "/admin" || url === "/admin/" ? "admin/index.html" : url);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end("nf"); }
  res.setHeader("Content-Type", MIME[path.extname(f)] || "application/octet-stream");
  res.end(fs.readFileSync(f));
});

(async () => {
  await new Promise((r) => server.listen(8899, r));
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" }).catch(() => chromium.launch());
  const fails = [];
  const check = (name, cond) => { console.log((cond ? "PASS" : "FAIL") + " " + name); if (!cond) fails.push(name); };
  const login = async (page, pass) => {
    await page.goto("http://127.0.0.1:8899/admin/");
    await page.waitForSelector("#passInput", { state: "visible" });
    await page.fill("#passInput", pass);
    await page.click("#loginBtn");
    await page.waitForSelector("#appView", { state: "visible" });
    await page.waitForTimeout(400);
  };

  /* ── desktop: เจ้าของ ── */
  const dt = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "th-TH" })).newPage();
  const pageErrors = [];
  dt.on("pageerror", (e) => pageErrors.push(String(e)));
  await login(dt, "x");
  check("ล็อกอินแล้วเห็นหน้า 'วันนี้' พร้อม tiles 6 ใบ (รวมค้างชำระสำหรับเจ้าของ)", await dt.locator("#tiles .tile").count() === 6);
  check("คิวงานวันนี้มีแขกมาถึง (Amara)", (await dt.locator("#queue").innerText()).includes("Amara Okafor"));

  // 1) เช็คอินห้องสกปรกต้องถูกบล็อก (716 รอทำความสะอาด)
  const before = updates.length;
  check("ห้องยังไม่สะอาด: คิวงานไม่มีปุ่มเช็คอินเปล่า ๆ แต่เป็น 'สะอาดแล้ว + เช็คอิน'", await dt.locator('#g-arr [data-act="checkin"][data-id="BDC-2001"]').count() === 0 && (await dt.locator('#g-arr [data-act="clean-checkin"][data-id="BDC-2001"]').innerText()).includes("สะอาดแล้ว + เช็คอิน"));
  // เช็คอินจากแผงการจองโดยตรงยังต้องถูกบล็อก (ไม่ยืนยันว่าห้องสะอาด = เช็คอินไม่ได้)
  await dt.locator('#g-arr .q-row', { hasText: "Amara Okafor" }).locator(".q-name").click();
  await dt.waitForTimeout(300);
  await dt.locator('#sheet [data-act="checkin"]').click();
  await dt.waitForTimeout(400);
  check("เช็คอินห้องสกปรกโดนบล็อก (ไม่ยิง API + toast แดง)", updates.length === before && (await dt.locator("#toast").innerText()).includes("รอทำความสะอาด"));
  await dt.keyboard.press("Escape");
  await dt.waitForTimeout(200);

  // 2) แม่บ้านกดสะอาดแล้ว → payload roomclean สะอาด
  await dt.locator('#g-dirty [data-act="clean-done"][data-no="716"]').click();
  await dt.waitForTimeout(700);
  const cl = updates.find((u) => u.action === "roomclean" && u.room === "716");
  check("กดสะอาดแล้ว → {action:'roomclean', room:'716', clean:'สะอาด'}", !!cl && cl.clean === "สะอาด");

  // 3) คราวนี้เช็คอิน Amara ได้ → update status เข้าพักอยู่
  await dt.locator('#g-arr [data-act="checkin"][data-id="BDC-2001"]').first().click();
  await dt.waitForTimeout(700);
  const ci = updates.find((u) => u.action === "update" && u.id === "BDC-2001");
  check("เช็คอิน → {action:'update', fields:{status:'เข้าพักอยู่'}}", !!ci && ci.fields && ci.fields.status === "เข้าพักอยู่" && Object.keys(ci.fields).length === 1);

  // 4) เช็คเอาต์ Mei-Lin → update เช็คเอาต์แล้ว + roomclean 703 รอทำความสะอาด
  await dt.locator('#g-dep [data-act="checkout"][data-id="BDC-2003"]').click();
  await dt.waitForTimeout(700);
  const co = updates.find((u) => u.action === "update" && u.id === "BDC-2003");
  const co2 = updates.find((u) => u.action === "roomclean" && u.room === "703");
  check("เช็คเอาต์ → status เช็คเอาต์แล้ว + ห้องเดิมเข้าคิวทำความสะอาด", !!co && co.fields.status === "เช็คเอาต์แล้ว" && !!co2 && co2.clean === "รอทำความสะอาด");

  // 5) โหมดจัดห้อง (ผังห้อง): เลือก Sofia → แตะห้องว่าง → update room_no
  await dt.evaluate(() => { location.hash = "#rooms"; });
  await dt.waitForTimeout(400);
  await dt.locator('#unassignedList [data-act="assign"][data-id="BDC-2004"]').click();
  await dt.waitForTimeout(400);
  check("โหมดจัดห้อง: มี assign bar + ห้องว่างขึ้นเส้นประ", await dt.locator("#assignBar.on").count() === 1 && await dt.locator("#roomGrid .room.assignable").count() > 0);
  await dt.locator('#roomGrid .room.assignable[data-no="704"]').click();
  // กดรัวต่อทันทีที่ห้องอื่น (พฤติกรรมจริงของทีมตอนหน้าจอไม่เปลี่ยน) — ต้องไม่กลายเป็นการจัดห้องซ้ำ/ย้ายห้อง
  await dt.locator('#roomGrid .room[data-no="705"]').click().catch(() => {});
  await dt.waitForTimeout(900);
  const asgAll = updates.filter((u) => u.action === "update" && u.id === "BDC-2004" && u.fields && "room_no" in u.fields);
  check("จัดห้อง → {action:'update', fields:{room_no:'704'}} ครั้งเดียว แม้กดรัวต่อ", asgAll.length === 1 && asgAll[0].fields.room_no === "704");
  check("ออกจากโหมดจัดห้องทันทีหลังแตะ (assign bar หาย)", await dt.locator("#assignBar.on").count() === 0);
  await dt.keyboard.press("Escape");
  await dt.waitForTimeout(200);
  check("หน้าจอโชว์ Sofia ในห้อง 704 ทันที และไม่เด้งกลับแม้ชีตส่งค่าเก่ามาในรอบอ่านถัดไป", (await dt.locator('#roomGrid .room[data-no="704"]').innerText()).includes("Sofia"));
  await dt.locator("#refreshBtn").click();
  await dt.waitForTimeout(700);
  check("รีเฟรชอีกรอบ (ชีตตามทันแล้ว) ห้อง 704 ยังเป็น Sofia", (await dt.locator('#roomGrid .room[data-no="704"]').innerText()).includes("Sofia"));
  check("จำเครื่องนี้ไว้: รหัสอยู่ใน localStorage (ปิดแท็บแล้วเปิดใหม่ไม่ต้องล็อกอินซ้ำ)", (await dt.evaluate(() => localStorage.getItem("hoh-admin-key"))) === "x");

  // 6) รายการจอง: ค่าเริ่มต้นซ่อนที่ยกเลิก · toggle แล้วเห็น
  await dt.evaluate(() => { location.hash = "#bookings"; });
  await dt.waitForTimeout(400);
  const listText = await dt.locator("#bkList").innerText();
  check("ค่าเริ่มต้นซ่อนรายการที่ยกเลิก", !listText.includes("Tang Fangxue"));
  await dt.locator("#bkCancel").check();
  await dt.waitForTimeout(300);
  check("เปิด 'แสดงที่ยกเลิก' แล้วเห็นรายการขีดฆ่า", (await dt.locator("#bkList").innerText()).includes("Tang Fangxue"));
  await dt.locator("#bkCancel").uncheck();
  await dt.waitForTimeout(300);

  // 7) ค้นหาจากหน้าอื่นเด้งมารายการจองพร้อมกรอง
  await dt.evaluate(() => { location.hash = "#today"; });
  await dt.waitForTimeout(300);
  await dt.fill("#q", "Kenji");
  await dt.waitForTimeout(400);
  check("พิมพ์ค้นหาแล้วเด้งไปรายการจอง + เจอ Kenji", await dt.evaluate(() => location.hash) === "#bookings" && (await dt.locator("#bkList").innerText()).includes("Kenji Watanabe"));
  await dt.fill("#q", "");
  await dt.waitForTimeout(300);

  // 8) sheet การจอง: เปิดจากแถว → Esc ปิด
  await dt.locator('#bkList [data-act="open-booking"]').first().click();
  await dt.waitForTimeout(300);
  check("แตะแถวเปิด sheet รายละเอียด", await dt.locator("#sheet.on").count() === 1);
  await dt.keyboard.press("Escape");
  await dt.waitForTimeout(300);
  check("Esc ปิด sheet", await dt.locator("#sheet.on").count() === 0);

  // 8.5) ประวัติการแก้ (audit_log) ในแผงการจอง — เจ้าของเห็นว่าใครจัดห้องเมื่อไหร่
  await dt.locator('#bkList [data-act="open-booking"][data-id="BDC-2001"]').first().click();
  await dt.waitForTimeout(300);
  const sheetTxt = await dt.locator("#sheet").innerText();
  check("แผงการจองแสดง 'ประวัติการแก้' จาก audit_log", sheetTxt.includes("ประวัติการแก้"));
  check("ประวัติบอกว่าพนักงานจัดห้อง 716", /พนักงาน[^\n]*จัดห้อง 716/.test(sheetTxt));
  check("ประวัติบอกว่าระบบสร้างรายการจาก Booking.com", /ระบบ[^\n]*สร้างรายการ[^\n]*Booking\.com/.test(sheetTxt));
  await dt.keyboard.press("Escape");
  await dt.waitForTimeout(300);

  // 8.7) หน้ารายรับ: tile "จองตรง" บอกสัดส่วนและค่าคอมฯ ที่ไม่ต้องจ่าย
  await dt.evaluate(() => { location.hash = "#money"; });
  await dt.waitForTimeout(500);
  const moneyTxt = await dt.locator("#moneyTiles").innerText();
  check("tile จองตรงแสดงสัดส่วน % และจำนวนรายการ", /จองตรง[\s\S]*\d+%[\s\S]*จาก \d+ รายการ/.test(moneyTxt));
  check("tile จองตรงบอกค่าคอมฯ ที่ไม่ต้องจ่าย", moneyTxt.includes("ไม่เสียค่าคอมฯ"));
  await dt.evaluate(() => { location.hash = "#bookings"; });
  await dt.waitForTimeout(500);

  // 9) ยกเลิกการจองต้องกดสองครั้ง (ไม่ใช้ confirm())
  await dt.locator('#bkList [data-act="open-booking"][data-id="WEB-2002"]').first().click();
  await dt.waitForTimeout(300);
  const cbefore = updates.length;
  await dt.locator('#sheet [data-act="cancel"]').click();
  await dt.waitForTimeout(200);
  check("กดยกเลิกครั้งแรก = ยังไม่ยิง API (arm สองจังหวะ)", updates.length === cbefore && (await dt.locator('#sheet [data-act="cancel"]').innerText()).includes("อีกครั้ง"));
  await dt.locator('#sheet [data-act="cancel"]').click();
  await dt.waitForTimeout(700);
  const cc = updates.find((u) => u.action === "update" && u.id === "WEB-2002" && u.fields && u.fields.status === "ยกเลิก");
  check("กดครั้งที่สอง → {action:'update', fields:{status:'ยกเลิก'}}", !!cc);

  // 10) ไทม์ไลน์: แถบจอง + แตะช่องว่างเปิดจองใหม่ + จองใหม่ยิง action add
  await dt.evaluate(() => { location.hash = "#timeline"; });
  await dt.waitForTimeout(500);
  check("ไทม์ไลน์มีแถบการจอง", await dt.locator("#tl .bar").count() >= 2);
  check("ถาดรอจัดห้องแสดงจำนวน", (await dt.locator("#tlTray").innerText()).includes("รอจัดห้อง"));

  // แถบต้องลากถึง "กลางช่องวันเช็คเอาต์" ไม่ใช่หยุดที่คืนสุดท้าย
  // BDC-2006 Kenji ห้อง 709 เข้า -1 ออก +6 → แถบต้องจบกลางช่องวันที่ +6
  // เคยมีบั๊ก: จอง 17-21 วาดถึงแค่วันที่ 20 เจ้าของที่พักดูผังแล้วเข้าใจวันออกผิด
  const geo = await dt.evaluate(() => {
    const cell = Number(document.getElementById("tl").dataset.cell);
    const bar = document.querySelector('.tl-row[data-rowno="709"] .bar');
    if (!bar) return null;
    const track = bar.parentElement;
    const left = parseFloat(bar.style.left), width = parseFloat(bar.style.width);
    return { cell, left, right: left + width + 2, trackW: parseFloat(track.style.width) };
  });
  // tlStart = เมื่อวาน (TODAY-1) → วันเข้า -1 อยู่ช่อง 0, วันออก +6 อยู่ช่อง 7
  check("แถบเริ่มกลางช่องวันเช็คอิน", geo && Math.abs(geo.left - 0.5 * geo.cell) < 1.5);
  check("แถบจบกลางช่องวันเช็คเอาต์ (ไม่ใช่คืนสุดท้าย)", geo && Math.abs(geo.right - 7.5 * geo.cell) < 1.5);
  check("แถบไม่ล้นความกว้างราง", geo && geo.right <= geo.trackW + 1);

  // แถบจริงกับแถบพรีวิวตอนจัดห้อง ต้องยาวเท่ากัน ไม่งั้นจัดแล้วแถบหดดูสับสน
  const same = await dt.evaluate(() => {
    const cell = Number(document.getElementById("tl").dataset.cell);
    const bar = document.querySelector('.tl-row[data-rowno="709"] .bar');
    const left = parseFloat(bar.style.left), width = parseFloat(bar.style.width);
    // สูตรของ ghost: left = s*cell + cell*0.5, width = (e-s)*cell - 2
    const s = 0, e = 7;
    return Math.abs(left - (s * cell + cell * 0.5)) < 1.5 && Math.abs(width - ((e - s) * cell - 2)) < 1.5;
  });
  check("แถบจริงยาวเท่าแถบพรีวิวตอนจัดห้อง", same);
  await dt.locator('.tl-row[data-rowno="705"] .tl-cellbtn').first().click();
  await dt.waitForTimeout(300);
  check("แตะช่องว่างเปิด sheet จองใหม่ (prefill ห้อง)", (await dt.locator("#sheetTitle").innerText()).includes("จองใหม่"));
  await dt.fill("#fName", "E2E ทดสอบ");
  await dt.locator('#sheet [data-act="save-new"]').click();
  await dt.waitForTimeout(700);
  const add = updates.find((u) => u.action === "add" && u.name === "E2E ทดสอบ");
  check("บันทึกจองใหม่ → {action:'add', room_no:'705', ...}", !!add && add.room_no === "705" && !!add.checkin && !!add.checkout);

  // 11) รายจ่าย: บันทึก → action expadd payload เดิม
  await dt.evaluate(() => { location.hash = "#money"; });
  await dt.waitForTimeout(400);
  await dt.locator("#expAdd").click();
  await dt.waitForTimeout(300);
  await dt.fill("#eAmt", "500");
  await dt.fill("#eTo", "ร้านทดสอบ");
  await dt.locator('#sheet [data-act="save-expense"]').click();
  await dt.waitForTimeout(700);
  const ex = updates.find((u) => u.action === "expadd");
  check("บันทึกรายจ่าย → {action:'expadd', date, amount, category, method, vendor, note}", !!ex && ex.amount === "500" && ex.vendor === "ร้านทดสอบ" && "category" in ex && "method" in ex && "note" in ex);

  // 12) ธีม: สลับแล้ว data-theme เปลี่ยน + จำค่าไว้
  const t0 = await dt.evaluate(() => document.documentElement.getAttribute("data-theme"));
  await dt.locator("#themeBtn").click();
  await dt.waitForTimeout(200);
  const t1 = await dt.evaluate(() => document.documentElement.getAttribute("data-theme"));
  const saved = await dt.evaluate(() => localStorage.getItem("hoh-admin-theme"));
  check("สลับธีมแล้ว data-theme เปลี่ยนและถูกจำไว้", t0 !== t1 && saved === t1);

  check("ไม่มี JavaScript error ตลอดการใช้งาน", pageErrors.length === 0);
  if (pageErrors.length) console.log("  errors:", pageErrors.slice(0, 3));

  /* ── รอบปรับปรุง: สรุปส่ง LINE · ติดต่อแขก · คีย์ลัด · ป้ายซิงก์ · ออฟไลน์ ── */
  await dt.evaluate(() => { location.hash = "#today"; });
  await dt.waitForTimeout(300);
  await dt.locator('#queue [data-act="summary"]').click();
  await dt.waitForTimeout(300);
  const sum = await dt.inputValue("#sumBox");
  check("ปุ่ม 'สรุปส่ง LINE' สร้างข้อความสรุปวันนี้ (เช็คอิน/เช็คเอาต์/ห้องสกปรก/พักคืนนี้)", sum.includes("เช็คอินวันนี้") && sum.includes("รอทำความสะอาด") && sum.includes("พักคืนนี้") && sum.includes("งิ้ว3"));
  await dt.evaluate(() => { window.__copied = ""; navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); }; });
  await dt.locator('#sheet [data-act="copy-sum"]').click();
  await dt.waitForTimeout(200);
  check("กดคัดลอกแล้วข้อความสรุปเข้าคลิปบอร์ด", (await dt.evaluate(() => window.__copied)) === sum);
  await dt.keyboard.press("Escape");
  await dt.waitForTimeout(200);
  await dt.evaluate(() => { location.hash = "#bookings"; });
  await dt.waitForTimeout(300);
  await dt.locator('#bkList [data-act="open-booking"][data-id="WEB-2005"]').first().click();
  await dt.waitForTimeout(300);
  check("แขกที่มีเบอร์: ปุ่มโทร + WhatsApp (แปลง 089-555-1122 → wa.me/66895551122)", await dt.locator('#sheet a[href="https://wa.me/66895551122"]').count() === 1 && await dt.locator('#sheet a[href^="tel:"]').count() >= 1);
  await dt.keyboard.press("Escape");
  await dt.waitForTimeout(200);
  await dt.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  await dt.keyboard.press("n");
  await dt.waitForTimeout(300);
  check("คีย์ลัด N เปิดแผงจองใหม่", (await dt.locator("#sheetTitle").innerText()).includes("จองใหม่"));
  await dt.keyboard.press("Escape");
  await dt.waitForTimeout(200);
  await dt.keyboard.press("?");
  await dt.waitForTimeout(300);
  check("คีย์ลัด ? เปิดรายการคีย์ลัด", (await dt.locator("#sheetTitle").innerText()).includes("คีย์ลัด"));
  await dt.keyboard.press("Escape");
  await dt.waitForTimeout(200);
  await dt.keyboard.press("t");
  await dt.waitForTimeout(300);
  check("คีย์ลัด T กลับหน้า 'วันนี้'", (await dt.evaluate(() => location.hash)) === "#today");
  check("หัวหน้ามีป้ายเวลาซิงก์ล่าสุด", (await dt.locator("#syncChip").innerText()).trim().length >= 4);
  await dt.context().setOffline(true);
  await dt.waitForTimeout(400);
  check("ตัดเน็ตแล้วขึ้นแถบออฟไลน์", await dt.locator("#offlineBar:not([hidden])").count() === 1);
  const offBefore = updates.length;
  const offRes = await dt.evaluate(() => apiUpdate({ action: "roomclean", room: "702", clean: "สะอาด" }));
  await dt.waitForTimeout(200);
  check("ออฟไลน์อยู่ → ไม่ยิง API และแจ้งเตือนแดง", offRes === null && updates.length === offBefore && (await dt.locator("#toast").innerText()).includes("ออฟไลน์"));
  await dt.context().setOffline(false);
  await dt.waitForTimeout(600);
  check("เน็ตกลับมาแล้วแถบออฟไลน์หาย", await dt.locator("#offlineBar[hidden]").count() === 1);

  /* ── รูมเซอร์วิส (ออเดอร์จากเว็บ) + ชำระเงิน + แม่บ้านเป็นการ์ดข้าง ── */
  await dt.evaluate(() => { location.hash = "#today"; });
  await dt.waitForTimeout(300);
  check("หน้าวันนี้: การ์ดรูมเซอร์วิสแสดงออเดอร์วันนี้ (Mei-Lin ห้อง 703 ผัดไทย)", (await dt.locator("#ordersCard").innerText()).includes("ผัดไทย") && await dt.locator('#ordersCard .od-row[data-id="RS-1"]').count() === 1);
  check("ออเดอร์พรุ่งนี้ที่ชื่อไม่ตรงกับผู้จองห้อง 709 (Kenji) ขึ้นป้ายเตือน", (await dt.locator('#ordersCard .od-row[data-id="RS-2"]').innerText()).includes("ชื่อไม่ตรง"));
  check("ไม่มีหน้าแม่บ้านแยกแล้ว แต่มีการ์ดแม่บ้านในหน้าวันนี้ (ห้องงิ้ว3 รอทำความสะอาด)", await dt.locator('.nav a[data-view="clean"]').count() === 0 && (await dt.locator("#g-dirty").innerText()).includes("งิ้ว3"));
  await dt.locator('#ordersCard [data-act="order-done"][data-id="RS-1"]').click();
  await dt.waitForTimeout(700);
  const od1 = updates.find((u) => u.action === "orderupdate" && u.id === "RS-1");
  check("กด 'ส่งแล้ว · รับเงินสด' → {action:'orderupdate', fields:{status:'ส่งแล้ว', paid:'240'}}", !!od1 && od1.fields.status === "ส่งแล้ว" && od1.fields.paid === "240");
  await dt.locator('#ordersCard .od-row[data-id="RS-2"]').click();
  await dt.waitForTimeout(300);
  check("แตะออเดอร์เปิด sheet รายละเอียด + ปุ่มยืนยัน", (await dt.locator("#sheetTitle").innerText()).includes("709") && await dt.locator('#sheet [data-act="order-confirm"]').count() === 1);
  await dt.locator('#sheet [data-act="order-confirm"]').click();
  await dt.waitForTimeout(700);
  const od2 = updates.find((u) => u.action === "orderupdate" && u.id === "RS-2");
  check("ยืนยันออเดอร์ → {action:'orderupdate', fields:{status:'ยืนยันแล้ว'}}", !!od2 && od2.fields.status === "ยืนยันแล้ว");
  await dt.locator('#queue [data-act="summary"]').click();
  await dt.waitForTimeout(300);
  check("สรุปส่ง LINE มีรายการรูมเซอร์วิสวันนี้", (await dt.inputValue("#sumBox")).includes("รูมเซอร์วิสวันนี้"));
  await dt.keyboard.press("Escape");
  await dt.waitForTimeout(200);
  // ชำระเงิน: ธนากร (จองตรง ฿2,700 ยังไม่จ่าย) ต้องอยู่ในค้างชำระ → กดรับครบ
  check("tile ค้างชำระนับการจองที่มียอดแต่ยังไม่รับเงิน", (await dt.locator('#tiles [data-act="unpaid"]').innerText()).includes("ค้างชำระ"));
  await dt.locator('#tiles [data-act="unpaid"]').click();
  await dt.waitForTimeout(300);
  check("แผงค้างชำระมีธนากร ฿2,700", (await dt.locator("#sheetBody").innerText()).includes("ธนากร"));
  // แขก Booking.com มีปุ่ม "ผ่าน Booking" (จองตรงไม่มี) + ปุ่มตั้งทั้งหมดเมื่อมี ≥2 รายการ
  check("แถว Booking.com มีปุ่ม 'ผ่าน Booking' ส่วนจองตรงไม่มี", await dt.locator('#sheet [data-act="pay-ota"][data-id="BDC-2001"]').count() === 1 && await dt.locator('#sheet [data-act="pay-ota"][data-id="WEB-2005"]').count() === 0);
  check("มีปุ่มตั้ง Booking.com ทั้งหมดเป็นจ่ายผ่าน Booking", await dt.locator('#sheet [data-act="pay-ota-all"]').count() === 1);
  await dt.locator('#sheet [data-act="pay-ota"][data-id="BDC-2001"]').click();
  await dt.waitForTimeout(700);
  const ota = updates.find((u) => u.action === "update" && u.id === "BDC-2001" && u.fields && u.fields.pay_status === "จ่ายผ่าน Booking");
  check("กด 'ผ่าน Booking' ส่ง pay_status=จ่ายผ่าน Booking (ไม่แตะยอด)", Boolean(ota) && !("paid" in ota.fields) && !("amount" in ota.fields));
  await dt.waitForTimeout(400);
  if (!(await dt.locator("#sheet.on").count())) { await dt.locator('#tiles [data-act="unpaid"]').click(); await dt.waitForTimeout(300); }
  await dt.locator('#sheet [data-act="pay-full"][data-id="WEB-2005"]').click();
  await dt.waitForTimeout(700);
  const pay = updates.find((u) => u.action === "update" && u.id === "WEB-2005" && u.fields && u.fields.pay_status);
  check("รับเงินครบ → {action:'update', fields:{paid:'2700', pay_status:'จ่ายครบ'}}", !!pay && pay.fields.paid === "2700" && pay.fields.pay_status === "จ่ายครบ");
  await dt.evaluate(() => { location.hash = "#bookings"; });
  await dt.waitForTimeout(400);
  check("รายการจองแสดงป้ายสถานะชำระใต้ยอด", (await dt.locator('#bkList [data-id="WEB-2005"] .bk-amt').innerText()).includes("จ่ายครบ"));
  await dt.evaluate(() => { location.hash = "#money"; });
  await dt.waitForTimeout(400);
  check("รายรับเดือนนี้รวมรูมเซอร์วิสที่ส่งแล้ว (฿240)", (await dt.locator("#moneyTiles").innerText()).includes("รูมเซอร์วิส ฿240"));
  await dt.evaluate(() => { location.hash = "#clean"; });
  await dt.waitForTimeout(300);
  check("ลิงก์เก่า #clean เด้งไปหน้าวันนี้", await dt.locator("#view-today.on").count() === 1);

  /* ── พนักงาน: เมนูการเงินต้องหาย ── */
  resetDB();
  const stf = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "th-TH" })).newPage();
  await stf.goto("http://127.0.0.1:8899/admin/");
  await stf.waitForSelector("#passInput", { state: "visible" });
  await stf.fill("#passInput", "abc");
  await stf.click("#pwEye");
  check("หน้าล็อกอิน: ปุ่มตาสลับแสดง/ซ่อนรหัสผ่าน", (await stf.getAttribute("#passInput", "type")) === "text");
  await login(stf, "staffpass");
  check("พนักงาน: เมนูรายรับ-รายจ่ายถูกซ่อน", await stf.locator('.nav a[data-view="money"].hide').count() === 1);
  check("พนักงาน: ป้ายบทบาทเขียนว่า เจ้าหน้าที่ เท่านั้น (ไม่พูดเรื่องการเงิน)", (await stf.locator("#userRole").textContent()) === "เจ้าหน้าที่");
  check("พนักงาน: ไม่เห็น tile ค้างชำระ แต่เห็นออเดอร์รูมเซอร์วิส (ต้องส่งของ/รับเงินสด)", await stf.locator('#tiles [data-act="unpaid"]').count() === 0 && await stf.locator("#ordersCard .od-row").count() >= 1);
  await stf.evaluate(() => { location.hash = "#money"; });
  await stf.waitForTimeout(400);
  check("พนักงานเข้า #money แล้วเด้งกลับหน้า 'วันนี้'", await stf.evaluate(() => location.hash) === "#today");
  await stf.close();

  /* ── มือถือ: tabbar นำทาง + ไม่มี horizontal scroll ── */
  resetDB();
  /* ── คิวข้อความถึงแขก: พรุ่งนี้เข้า (ยืนยันแล้ว) + เช็คเอาต์วันนี้/เมื่อวาน ── */
  DB.bookings.push(mkB("WEB-2009", "สมหญิง ใจดี", -2, 0, "เว็บไซต์ (จองตรง)", "เช็คเอาต์แล้ว", { room_no: "701", phone: "081-234-5678" }));
  const gmCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "th-TH" });
  await gmCtx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://127.0.0.1:8899" });
  const gm = await gmCtx.newPage();
  gm.on("pageerror", (e) => pageErrors.push(String(e)));
  await login(gm, "x");
  const gmText = await gm.locator("#g-msg").innerText();
  check("คิวข้อความ: มีแขกพรุ่งนี้ (Sofia · ยืนยันแล้ว) และแขกเช็คเอาต์วันนี้ (สมหญิง)", gmText.includes("Sofia Marchetti") && gmText.includes("พรุ่งนี้เข้า") && gmText.includes("สมหญิง") && gmText.includes("ขอบคุณ + รีวิว"));
  check("คิวข้อความ: ไม่รวมการจองที่ยังรอยืนยัน (ธนากร)", !gmText.includes("ธนากร"));
  await gm.locator('#g-msg [data-act="guest-msg"][data-id="BDC-2004"]').click();
  await gm.waitForSelector("#msgBox");
  const preMsg = await gm.inputValue("#msgBox");
  check("ข้อความก่อนวันเข้าพัก: ชื่ออังกฤษ → อังกฤษ · มีเวลาเช็คอินและลิงก์ไกด์สนามบิน", preMsg.startsWith("See you tomorrow, Sofia Marchetti") && preMsg.includes("14:00") && preMsg.includes("/en/airport-guide.html?src=line"));
  check("แขก Booking.com ไม่มีเบอร์ → ไม่มีปุ่ม WhatsApp และบอกให้วางในแชท Booking.com", await gm.locator('[data-act="wa-msg"]').count() === 0 && (await gm.locator("body").innerText()).includes("คัดลอกไปวางในแชทของ Booking.com"));
  await gm.locator('[data-act="close-sheet"]').first().click();
  await gm.waitForTimeout(300);
  await gm.locator('#g-msg [data-act="guest-msg"][data-id="WEB-2009"]').click();
  await gm.waitForTimeout(300);
  check("ข้อความขอบคุณ: ชื่อไทยจองตรง → ภาษาไทย + มีปุ่ม WhatsApp", (await gm.inputValue("#msgBox")).startsWith("ขอบคุณที่มาพักกับเรา") && await gm.locator('[data-act="wa-msg"]').count() === 1);
  await gm.locator('[data-act="copy-msg"]').click();
  await gm.waitForTimeout(400);
  check("คัดลอกแล้ว → แถวขึ้น 'ส่งแล้ว' และจำไว้ในเครื่อง", (await gm.locator('#g-msg [data-act="guest-msg"][data-id="WEB-2009"]').innerText()).includes("ส่งแล้ว") && (await gm.evaluate(() => localStorage.getItem("hoh-msg-sent") || "")).includes("thx:WEB-2009"));
  const lateMsgs = await gm.evaluate(() => [buildPreArrivalMsg({ name: "เอ", checkin: "2026-10-08", note: "มาถึง: 20-22" }, "th"), buildPreArrivalMsg({ name: "A", checkin: "2026-10-08", note: "มาถึง: after22" }, "en"), buildPreArrivalMsg({ name: "บี", checkin: "2026-10-08", note: "" }, "th")]);
  check("ข้อความก่อนวันเข้าพักปรับตามเวลามาถึง (หลัง 18:00 → เช็คอินเอง · หลัง 22:00 → ขอเวลาจริง · ไม่ระบุ → ถามเวลา)", lateMsgs[0].includes("เช็คอินด้วยตัวเอง") && lateMsgs[0].includes("20:00–22:00") && lateMsgs[1].includes("after 10 PM") && lateMsgs[1].includes("22:00") && lateMsgs[2].includes("ถึงกี่โมงบอกเราได้เลย"));
  // ยืนยันจองตรง: ต้องติ๊ก "คุยกับแขกแล้ว" ก่อน · ยืนยันพลาดแล้วย้อนกลับเป็นรอยืนยันได้
  await gm.locator('[data-act="close-sheet"]').first().click();
  await gm.waitForTimeout(300);
  await gm.locator('#g-pend [data-act="confirm-open"][data-id="WEB-2005"]').click();
  await gm.waitForSelector("#cfAgree");
  const nUp = updates.length;
  check("ยืนยันจองตรง: ปุ่มยืนยันปิดอยู่จนกว่าจะติ๊กว่าคุยกับแขกแล้ว", await gm.locator('[data-act="confirm-save"]').isDisabled());
  await gm.locator("#cfAgree").check();
  check("ติ๊กแล้วปุ่มยืนยันเปิด", !(await gm.locator('[data-act="confirm-save"]').isDisabled()));
  await gm.locator('[data-act="confirm-save"]').click();
  await gm.waitForTimeout(600);
  const cu = updates.slice(nUp).find((u) => u.id === "WEB-2005");
  check("ยืนยันแล้วยิงสถานะ ยืนยันแล้ว", !!cu && cu.fields && cu.fields.status === "ยืนยันแล้ว");
  await gm.locator('[data-act="close-sheet"]').first().click();
  await gm.waitForTimeout(300);
  await gm.evaluate(() => openBooking("WEB-2005"));
  await gm.waitForSelector('[data-act="unconfirm"]');
  const nUp2 = updates.length;
  await gm.locator('[data-act="unconfirm"]').click();
  await gm.waitForTimeout(600);
  const uu = updates.slice(nUp2).find((u) => u.id === "WEB-2005");
  check("ยืนยันพลาด → กดกลับเป็นรอยืนยันได้", !!uu && uu.fields && uu.fields.status === "รอยืนยัน" && (await gm.locator("#g-pend").innerText()).includes("ธนากร"));
  check("คิวข้อความ: ไม่มี JavaScript error", pageErrors.length === 0);
  await gmCtx.close();
  DB.bookings = DB.bookings.filter((b) => b.id !== "WEB-2009");

  const mob = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "th-TH", hasTouch: true })).newPage();
  await login(mob, "x");
  check("มือถือ: เห็น tabbar 5 ปุ่ม", await mob.locator("#tabbar button").count() === 5);
  check("มือถือ: แถบล่างเรียง วันนี้ · ไทม์ไลน์ · แผนแม่บ้าน · รายการจอง · เพิ่มเติม", (await mob.locator("#tabbar button").evaluateAll((els) => els.map((e) => e.dataset.view).join(","))) === "today,timeline,plan,bookings,more");
  await mob.locator('#tabbar button[data-view="timeline"]').click();
  await mob.waitForTimeout(300);
  check("มือถือ: แตะแท็บไทม์ไลน์ → เปิดหน้าไทม์ไลน์ และแท็บถูกไฮไลต์", await mob.locator("#view-timeline.on").count() === 1 && await mob.locator('#tabbar button[data-view="timeline"].on').count() === 1);
  await mob.locator('#tabbar button[data-view="plan"]').click();
  await mob.waitForTimeout(300);
  check("มือถือ: แตะแท็บแผนแม่บ้าน → เปิดหน้าแผนแม่บ้าน", await mob.locator("#view-plan.on").count() === 1 && (await mob.locator("#tabPlanLbl").innerText()).trim() === "แผนแม่บ้าน");
  await mob.locator('#tabbar button[data-view="bookings"]').click();
  await mob.waitForTimeout(400);
  check("แตะแท็บรายการจอง (แทนแม่บ้านเดิม) แล้วเปิดหน้ารายการจอง", await mob.locator("#view-bookings.on").count() === 1);
  check("มือถือ: ป้ายรูมเซอร์วิสนับออเดอร์ค้าง 2 (RS-1 ยืนยันแล้ววันนี้ + RS-2 รอยืนยัน)", (await mob.locator("#tabOrdB").innerText()).trim() === "2");
  // รูมเซอร์วิสย้ายไปอยู่ในเมนู "เพิ่มเติม" — ป้ายออเดอร์ค้างติดที่ปุ่มเพิ่มเติม และในเมนูมีตัวเลขกำกับ
  check("มือถือ: ป้ายออเดอร์ค้างอยู่บนปุ่มเพิ่มเติม", await mob.locator('#tabbar button[data-view="more"] #tabOrdB').count() === 1);
  await mob.locator('#tabbar button[data-view="more"]').click();
  await mob.waitForTimeout(300);
  const moreTxt = await mob.locator("#sheetBody").innerText();
  check("เมนูเพิ่มเติม: มีรูมเซอร์วิส (บอกออเดอร์ค้าง 2) และผังห้อง (บอกห้องว่าง)", /รูมเซอร์วิส\s*2/.test(moreTxt) && /ผังห้อง\s*\d+ ว่าง/.test(moreTxt));
  check("เมนูเพิ่มเติม: ไม่ซ้ำกับแถบล่าง (ไม่มีไทม์ไลน์ แผนแม่บ้าน รายการจอง)", await mob.locator('#sheetBody [data-act="go"][data-v="timeline"], #sheetBody [data-act="go"][data-v="plan"], #sheetBody [data-act="go"][data-v="bookings"]').count() === 0);
  await mob.locator('#sheetBody [data-act="go"][data-v="rooms"]').click();
  await mob.waitForTimeout(300);
  check("เมนูเพิ่มเติม → ผังห้อง: เปิดหน้าผังห้อง และปุ่มเพิ่มเติมถูกไฮไลต์", await mob.locator("#view-rooms.on").count() === 1 && await mob.locator('#tabbar button[data-view="more"].on').count() === 1);
  await mob.locator('#tabbar button[data-view="more"]').click();
  await mob.waitForTimeout(300);
  await mob.locator('#sheetBody [data-act="go"][data-v="orders"]').click();
  await mob.waitForTimeout(400);
  if (process.env.SHOT) await mob.screenshot({ path: process.env.SHOT, fullPage: true });
  const ordTxt = await mob.locator("#ordersPage").innerText();
  check("แตะแท็บรูมเซอร์วิส → เปิดหน้าออเดอร์ เห็นทั้ง RS-1 และ RS-2 ในกลุ่มต้องทำ", await mob.locator("#view-orders.on").count() === 1 && await mob.locator('#ordersPage .od-row[data-id="RS-1"]').count() === 1 && await mob.locator('#ordersPage .od-row[data-id="RS-2"]').count() === 1 && ordTxt.includes("ต้องทำ"));
  await mob.locator('#ordersPage [data-act="order-done"][data-id="RS-1"]').click();
  await mob.waitForTimeout(600);
  check("กดส่งแล้ว → ป้ายลดเหลือ 1 และยอดเงินสดวันนี้ขึ้น ฿240", (await mob.locator("#tabOrdB").innerText()).trim() === "1" && (await mob.locator("#ordersPage").innerText()).includes("฿240"));
  await mob.locator('#tabbar button[data-view="more"]').click();
  await mob.waitForTimeout(300);
  check("แท็บ 'เพิ่มเติม' เปิด sheet เมนู (มีรายรับ-รายจ่ายสำหรับเจ้าของ)", (await mob.locator("#sheetBody").innerText()).includes("รายรับ-รายจ่าย"));
  check("เมนูเพิ่มเติม: ป้ายออเดอร์ค้างลดตามจริง (เหลือ 1)", /รูมเซอร์วิส\s*1/.test(await mob.locator("#sheetBody").innerText()));
  await mob.keyboard.press("Escape");
  await mob.waitForTimeout(200);
  let overflow = 0;
  for (const v of ["today", "orders", "timeline", "rooms", "calendar", "bookings"]) {
    await mob.evaluate((vv) => { location.hash = "#" + vv; }, v);
    await mob.waitForTimeout(300);
    overflow += await mob.evaluate(() => Math.max(0, document.documentElement.scrollWidth - (window.innerWidth + 1)));
  }
  check("มือถือ: ไม่มี horizontal scroll ทุกหน้า", overflow === 0);
  await mob.close();

  /* ── บั๊กรอบ ธ.ค.: แขกเลยวันออกยังถือห้อง · เก็บถาวรเฉพาะที่ไม่มีวันเข้า · ค่าใหม่ชนะค่าเก่า · สะอาดแล้ว+เช็คอิน · ขนาดปุ่มมือถือ ── */
  {
    resetDB();
    DB.bookings.push(
      mkB("BDC-6001", "Overdue Olga", -4, -1, "Booking.com", "เข้าพักอยู่", { room_no: "710" }),
      mkB("BDC-6002", "Unknown Uma", -2, null, "Booking.com", "เข้าพักอยู่", { room_no: "713" }),
      mkB("BDC-6003", "Future Fay", 10, null, "Booking.com", "ยืนยันแล้ว", { room_no: "705", created: d(-45) + " 10:00" }),
      mkB("BDC-6004", "", null, null, "Booking.com", "รอเติมชื่อจาก Pulse", { amount: "", created: d(-45) + " 10:00" }),
    );
    const bg = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "th-TH" })).newPage();
    const bgErr = []; bg.on("pageerror", (e) => bgErr.push(String(e)));
    await login(bg, "x");
    const cls = async (no) => (await bg.locator(`#house .mini-grid button[data-no="${no}"]`).getAttribute("class")) || "";
    check("แขกพักอยู่ที่เลยวันออก: ห้อง 710 ไม่ขึ้นว่าง (ขึ้นเป็นรอเช็คเอาต์)", (await cls("710")).includes("dep"));
    check("แขกพักอยู่ที่ไม่ทราบวันออก: ห้อง 713 ขึ้นว่ามีแขกพัก", (await cls("713")).includes("occ"));
    check("พักคืนนี้นับแขกที่เลยวันออก/ไม่ทราบวันออกด้วย (เดิม 3 ห้อง + 710 + 713 = 5)", (await bg.locator("#houseSub").innerText()).includes("พักคืนนี้ 5"));
    check("ห้อง 710 จัดแขกใหม่คืนนี้ไม่ได้จนกว่าจะเช็คเอาต์", await bg.evaluate(() => roomFreeFor("710", TODAY, addDays(TODAY, 2), "")) === false && await bg.evaluate(() => roomFreeFor("701", TODAY, addDays(TODAY, 2), "")) === true);
    await bg.locator('#g-info [data-act="archive-open"]').click();
    await bg.waitForTimeout(300);
    await bg.locator('[data-act="archive-days"][data-d="30"]').click();
    const arcTxt = await bg.locator("#archiveSummary").innerText();
    check("เก็บรายการเก่า: ไม่รวมรายการที่มีวันเข้า (Fay) หรือแขกที่กำลังพัก (Uma)", (await bg.locator("#archiveRun").innerText()).includes("เก็บ 1 รายการ") && arcTxt.includes("BDC-6004") && !arcTxt.includes("BDC-6003") && !arcTxt.includes("BDC-6002") && arcTxt.includes("ไม่เก็บ"));
    await bg.keyboard.press("Escape");
    await bg.waitForTimeout(200);
    // ย้ายห้องสองครั้งติดกัน ขณะที่รอบอ่านถัดไปยังได้ค่าเก่า — หน้าจอต้องจบที่ห้องล่าสุด
    const finalRoom = await bg.evaluate(async () => {
      await apiUpdate({ action: "update", id: "BDC-2004", fields: { room_no: "704" } });
      await apiUpdate({ action: "update", id: "BDC-2004", fields: { room_no: "706" } });
      await reload();
      return bookingById("BDC-2004").room_no;
    });
    check("ย้ายห้อง 704 → 706 ติดกัน: หน้าจอแสดง 706 (ค่าใหม่ชนะค่าที่ค้างในคิว)", finalRoom === "706");
    let cb = updates.length;
    await bg.locator('#g-arr [data-act="clean-checkin"][data-id="BDC-2001"]').click();
    await bg.waitForTimeout(900);
    const cu = updates.slice(cb);
    check("สะอาดแล้ว + เช็คอิน: ส่ง roomclean 716 สะอาด แล้ว update เข้าพักอยู่ ตามลำดับ", cu.length === 2 && cu[0].action === "roomclean" && cu[0].room === "716" && cu[0].clean === "สะอาด" && cu[1].action === "update" && cu[1].id === "BDC-2001" && cu[1].fields.status === "เข้าพักอยู่");
    check("ไม่มี JavaScript error", bgErr.length === 0);
    if (bgErr.length) console.log(bgErr.join("\n"));
    await bg.setViewportSize({ width: 390, height: 844 });
    await bg.waitForTimeout(300);
    const hBtn = await bg.locator("#queue .btn.sm").first().evaluate((el) => el.getBoundingClientRect().height);
    check("มือถือ: ปุ่มในคิวงานสูงอย่างน้อย 40px", hBtn >= 40);
    check("มือถือ: เห็นเวลาซิงก์ล่าสุด (แตะเพื่อรีเฟรช)", await bg.locator("#syncChip").isVisible());
    check("มือถือ: หน้าวันนี้ไม่มี horizontal scroll", await bg.evaluate(() => document.documentElement.scrollWidth - (window.innerWidth + 1)) <= 0);
    if (process.env.PSHOT) await bg.screenshot({ path: process.env.PSHOT + "-today-m.png" });
    await bg.close();
  }

  /* ── แผนแม่บ้านล่วงหน้า (พนักงานเปิดได้) ── */
  {
    resetDB();
    DB.bookings.push(mkB("WEB-4001", "Next Guest", 2, 5, "เว็บไซต์ (จองตรง)", "ยืนยันแล้ว", { room_no: "708twin" }));
    const pl = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "th-TH" })).newPage();
    const plErr = []; pl.on("pageerror", (e) => plErr.push(String(e)));
    await login(pl, "staffpass");
    await pl.locator('.nav a[data-view="plan"]').click();
    await pl.waitForTimeout(300);
    check("เมนูแผนแม่บ้านเปิดหน้าแผนล่วงหน้า 7 วัน (พนักงานเข้าได้)", await pl.locator("#view-plan.on").count() === 1 && await pl.locator("#planPage .plan-day").count() === 7);
    const dayNums = async (off) => (await pl.locator(`#planPage .plan-day[data-d="${d(off)}"] .plan-nums b`).allInnerTexts()).join("/");
    // ค่าเริ่มต้น: การจองที่ยังไม่จัดห้องไม่ถูกนับและไม่แสดง (เจ้าของขอ) · มีบรรทัดบอกจำนวนที่ไม่รวม · กด "แสดง" เพื่อดูแบบรวม
    const hid = await pl.evaluate(() => ({ chips: document.querySelectorAll("#planPage .plan-chip.none").length, note: (document.querySelector("#planPage .plan-none-note") || { innerText: "" }).innerText, line: /no room yet/i.test(buildPlanText("en")) || /ยังไม่จัดห้อง/.test(buildPlanText("th")), beds: document.querySelector("#planPage .plan-stats").innerText }));
    check("แผนแม่บ้าน: ค่าเริ่มต้นไม่แสดงและไม่นับการจองที่ยังไม่จัดห้อง (หน้า + ข้อความ LINE)", hid.chips === 0 && !hid.line && !hid.beds.includes("ยังไม่จัดห้อง") && (await dayNums(4)).startsWith("1/"));
    check("แผนแม่บ้าน: มีบรรทัดบอกจำนวนที่ไม่รวม พร้อมปุ่มแสดง", /ไม่รวมการจองที่ยังไม่จัดห้อง \d+ รายการ/.test(hid.note) && hid.note.includes("แสดง"));
    await pl.locator('#planPage [data-act="plan-none"]').click();
    await pl.waitForTimeout(200);
    check("แผนแม่บ้าน: กดแสดง → เห็นรายการที่ยังไม่จัดห้องและนับรวม", await pl.locator("#planPage .plan-chip.none").count() > 0 && (await dayNums(4)).startsWith("2/") && (await pl.locator("#planPage .plan-none-note").innerText()).includes("ซ่อน"));
    check("วันนี้: ออก 1 · เข้า 2 · พักต่อ 1", await dayNums(0) === "1/2/1");
    check("อีก 4 วัน: ออก 2 (716 + จองตรงที่ยังไม่จัดห้อง) · เข้า 1", await dayNums(4) === "2/1/2");
    const d2 = await pl.locator(`#planPage .plan-day[data-d="${d(2)}"]`).innerText();
    check("ห้องออกแล้วมีแขกเข้าต่อวันเดียวกัน → ป้ายเข้าต่อวันนี้ + ต้องเสร็จก่อน 14:00", d2.includes("708") && d2.includes("2 เตียง") && d2.includes("ทำก่อน") && d2.includes("ต้องเสร็จก่อน 14:00") && await pl.locator(`#planPage .plan-day[data-d="${d(2)}"] .plan-chip.rush`).count() === 1);
    const stats = await pl.locator("#planPage .plan-stats").innerText();
    check("สรุป 7 วัน: ห้องออกรวม 8 แยกเตียงใหญ่ 3 · 2 เตียง 2 · ยังไม่จัดห้อง 3", /^8\b/.test(stats.trim()) && stats.includes("เตียงใหญ่ 3") && stats.includes("2 เตียง 2") && stats.includes("ยังไม่จัดห้อง 3"));
    check("รายการที่ไม่ทราบวันออกติดป้ายบอก", (await pl.locator(`#planPage .plan-day[data-d="${d(5)}"]`).innerText()).includes("ไม่ทราบวันออก"));
    await pl.locator('#planPage [data-act="plan-days"][data-d="14"]').click();
    await pl.waitForTimeout(200);
    check("สลับเป็น 14 วัน", await pl.locator("#planPage .plan-day").count() === 14);
    await pl.locator('#planPage [data-act="plan-days"][data-d="7"]').click();
    await pl.locator('#planPage [data-act="plan-copy"]').click();
    await pl.waitForTimeout(300);
    const ptxt = await pl.inputValue("#sumBox");
    // ข้อความส่ง LINE = รายงานประจำวัน ภาษาอังกฤษเป็นค่าเริ่มต้น แม้หน้าจอเป็นภาษาไทย · ส่งตอนค่ำ อ่านเช้าวันถัดไป จึงใช้วันที่ ไม่ใช้คำว่า today/tomorrow
    const pl2 = ptxt.split("\n");
    check("ข้อความส่ง LINE: ค่าเริ่มต้นเป็นภาษาอังกฤษ (หน้าจอยังเป็นไทย) ขึ้นต้นด้วย Daily Report และวันที่ของวันนี้", /^Daily Report · (Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d+ \w+$/.test(pl2[0]) && !/[\u0E00-\u0E7F]/.test(ptxt) && (await pl.locator("#vTitle").innerText()) === "แผนแม่บ้าน");
    check("ข้อความส่ง LINE: มีแค่วันนี้กับวันถัดไป บอกเป็นวันที่ ไม่มีคำว่า today/tomorrow/Tmr", (ptxt.match(/^Plan for (Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d+ \w+$/gm) || []).length === 1 && (ptxt.match(/^Check-ins: /gm) || []).length === 2 && (ptxt.match(/^Check-outs: /gm) || []).length === 2 && !/today|tomorrow|tonight|tmr|CONFIRMED|ESTIMATE/i.test(ptxt));
    check("ข้อความส่ง LINE: บรรทัดสุดท้ายบอกว่ารายการวันถัดไปอาจเปลี่ยนถ้ามีการจองใหม่", /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d+ \w+ may change if new bookings come in\.$/.test(pl2[pl2.length - 1]));
    check("ข้อความส่ง LINE: จำนวนห้องกับเลขห้องอยู่บรรทัดเดียวกัน · มีจำนวนห้องที่มีแขกคืนนี้ · ไม่มีชื่อแขก", /^Check-outs: \d+ rooms? \([^\n]*703/m.test(ptxt) && /^Occupied rooms: \d+ rooms?$/m.test(ptxt) && !/Okafor|Lee|Chao/.test(ptxt));
    check("ข้อความส่ง LINE: ไม่มียอดรวม ไม่มีป้ายเตียง · ยาวไม่เกิน 11 บรรทัด", !/Total|no dates|Note:|twin|🧺/i.test(ptxt) && pl2.length <= 11);
    const occ = await pl.evaluate(() => { const t = planDay(TODAY); return { want: t.stay + t.ins.length, rush: planDay(addDays(TODAY, 1)).outs.filter((u) => u.rush && u.no).map((u) => u.label).join(", ") }; });
    check("ข้อความส่ง LINE: ห้องที่มีแขกคืนนี้ = พักต่อ + เข้าวันนี้ · ห้องที่ต้องทำก่อนขึ้นเฉพาะเมื่อมี", ptxt.includes("Occupied rooms: " + occ.want + (occ.want === 1 ? " room" : " rooms")) && (occ.rush ? ptxt.includes("Clean first: " + occ.rush + " (new guest the same day)") : !ptxt.includes("Clean first")));
    await pl.locator('#sheetBody [data-act="line-lang"][data-l="th"]').click();
    await pl.waitForTimeout(200);
    const ttxt = await pl.inputValue("#sumBox");
    check("ข้อความส่ง LINE: สลับเป็นไทยได้ในแผ่นคัดลอก (รูปแบบเดียวกัน)", ttxt.startsWith("รายงานประจำวัน · ") && /^แผนวัน /m.test(ttxt) && /^เช็คเอาต์: \d+ ห้อง \([^\n]*703/m.test(ttxt) && /^ห้องที่มีแขกพัก: \d+ ห้อง$/m.test(ttxt) && ttxt.trimEnd().endsWith("อาจเปลี่ยนถ้ามีการจองใหม่") && !/วันนี้|พรุ่งนี้|คืนนี้/.test(ttxt));
    await pl.locator('#sheetBody [data-act="line-lang"][data-l="en"]').click();
    await pl.waitForTimeout(200);
    check("ข้อความส่ง LINE: สลับกลับเป็นอังกฤษ และหน้าจอยังดู 7 วัน", (await pl.inputValue("#sumBox")).startsWith("Daily Report · ") && await pl.locator("#planPage .plan-day").count() === 7);
    await pl.keyboard.press("Escape");
    await pl.waitForTimeout(200);
    await pl.locator(`#planPage .plan-day[data-d="${d(0)}"] .plan-chip`).first().click();
    await pl.waitForTimeout(300);
    check("แตะเลขห้องเปิดรายละเอียดการจอง", await pl.locator("#sheet.on").count() === 1 && (await pl.locator("#sheetTitle").innerText()).includes("Mei-Lin"));
    await pl.keyboard.press("Escape");
    await pl.waitForTimeout(200);
    // ── สลับเป็นภาษาอังกฤษ: หน้าแผน · หัวข้อ · เมนู · ข้อความ LINE · จำไว้ในเครื่อง ──
    await pl.locator('#planPage [data-act="hk-lang"][data-l="en"]').click();
    await pl.waitForTimeout(300);
    const enPage = await pl.locator("#planPage").innerText();
    check("EN: หน้าแผนเป็นภาษาอังกฤษ (Out/In/Stay · Twin beds · No room yet · ready before 14:00)", /\bOut\b/.test(enPage) && /\bStay\b/.test(enPage) && enPage.includes("Twin beds") && enPage.includes("No room yet") && enPage.includes("ready before 14:00") && enPage.includes("Linen to change") && enPage.includes("Today") && enPage.includes("Tomorrow"));
    check("EN: ไม่เหลือข้อความไทยในหน้าแผน", !/[฀-๿]/.test(enPage.replace(/ไทย/g, "")));
    check("EN: หัวหน้าเปลี่ยนเป็น Housekeeping plan แต่เมนูซ้ายของเจ้าของ/เจ้าหน้าที่ยังเป็นไทย", (await pl.locator("#vTitle").innerText()) === "Housekeeping plan" && (await pl.locator("#navPlanLbl").innerText()) === "แผนแม่บ้าน");
    check("EN: วันที่เป็นแบบอังกฤษ", /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/.test((await pl.locator(`#planPage .plan-day[data-d="${d(0)}"] .plan-date b`).innerText()).trim()));
    check("EN: ตัวเลขเท่าเดิม (วันนี้ ออก 1 · เข้า 2 · พักต่อ 1)", await dayNums(0) === "1/2/1");
    await pl.locator('#planPage [data-act="plan-copy"]').click();
    await pl.waitForTimeout(300);
    const etxt = await pl.inputValue("#sumBox");
    // ห้องตึกงิ้วในโหมดอังกฤษ: งิ้ว3 → Niu3 (หน้าแผน · การ์ดแม่บ้าน · ข้อความ LINE) · โหมดไทยยังเป็นชื่อเดิม
    const niu = await pl.evaluate(() => {
      const en = hkRoom("งิ้ว3") + "," + hkRoom("งิ้ว2") + "," + hkRoom("705");
      const b = BOOKINGS.find((x) => x.id === "BDC-2003"), old = b.room_no; b.room_no = "งิ้ว3";
      const txtEn = buildPlanText("en"), txtTh = buildPlanText("th"); b.room_no = old;
      return { en, txtEn: /^Check-outs: \d+ rooms? \([^\n]*Niu3/m.test(txtEn) && !/[\u0E00-\u0E7F]/.test(txtEn), txtTh: /^เช็คเอาต์: \d+ ห้อง \([^\n]*งิ้ว3/m.test(txtTh) };
    });
    check("EN: ห้องตึกงิ้วเขียนเป็น Niu3 / Niu2 ในข้อความอังกฤษ (ไม่เหลืออักษรไทย) · ข้อความไทยยังเป็น งิ้ว3", niu.en === "Niu3,Niu2,705" && niu.txtEn && niu.txtTh);
    // แขกพัก 5 คืนขึ้นไปที่ออกวันถัดไป → มีบรรทัด Deep check และป้ายบนหน้าแผน · 4 คืนไม่ขึ้น
    const deep = await pl.evaluate(() => {
      const b = BOOKINGS.find((x) => x.id === "BDC-2003"), old = { checkin: b.checkin, checkout: b.checkout, status: b.status, room_no: b.room_no };
      const tmr = addDays(TODAY, 1);
      Object.assign(b, { checkin: addDays(TODAY, -4), checkout: tmr, status: "เข้าพักอยู่", room_no: "705" });
      const en5 = buildPlanText("en"), th5 = buildPlanText("th"); state.planOpen = {}; renderPlan();
      const chip = [...document.querySelectorAll(`#planPage .plan-day[data-d="${tmr}"] .plan-chip`)].map((c) => c.innerText.replace(/\s+/g, " ")).find((t) => t.includes("705")) || "";
      b.checkin = addDays(TODAY, -3);
      const en4 = buildPlanText("en");
      Object.assign(b, old); renderPlan();
      return { en5, th5, en4, chip };
    });
    check("แขกพัก 5 คืนขึ้นไป: ข้อความ LINE มีบรรทัด Deep check พร้อมเลขห้อง (ไทยด้วย) · พัก 4 คืนไม่ขึ้น", /^Deep check \(stayed 5\+ nights\): [^\n]*705/m.test(deep.en5) && /^ตรวจละเอียด \(พัก 5 คืนขึ้นไป\): [^\n]*705/m.test(deep.th5) && !/Deep check/.test(deep.en4));
    check("แขกพัก 5 คืนขึ้นไป: ห้องออกบนหน้าแผนมีป้ายให้ตรวจละเอียด (ป้ายสูงไม่เกิน 2 บรรทัด ไม่มีจำนวนคืน)", /^705 (Deep check|ตรวจละเอียด)$/.test(deep.chip.trim()));
    check("EN: ข้อความส่ง LINE เป็นอังกฤษ รูปแบบรายงานประจำวัน", etxt.startsWith("Daily Report · ") && /^Plan for /m.test(etxt) && /^Check-outs: \d+ rooms? \([^\n]*703/m.test(etxt) && /^Occupied rooms: \d+ rooms?$/m.test(etxt) && !/[\u0E00-\u0E7F]/.test(etxt));
    await pl.keyboard.press("Escape");
    await pl.waitForTimeout(200);
    check("EN: จำภาษาไว้ในเครื่อง", (await pl.evaluate(() => localStorage.getItem("hoh-hk-lang"))) === "en");
    await pl.evaluate(() => { location.hash = "#today"; });
    await pl.waitForTimeout(300);
    const hkCard = await pl.locator("#g-dirty").innerText();
    check("EN: การ์ดแม่บ้านหน้าวันนี้เป็นอังกฤษ (Housekeeping · rooms to clean · Cleaned)", hkCard.includes("Housekeeping") && hkCard.includes("2 rooms to clean") && hkCard.includes("Cleaned") && hkCard.includes("Plan ahead") && hkCard.includes("Flag room"));
    let hb = updates.length;
    await pl.locator('#hkList [data-act="clean-done"]').first().click();
    await pl.waitForTimeout(700);
    check("EN: กด Cleaned ยังส่งค่าเดิมเข้าระบบ (clean:'สะอาด') และ toast เป็นอังกฤษ", updates.slice(hb).some((u) => u.action === "roomclean" && u.clean === "สะอาด") && /is clean/.test(await pl.locator("#toast").innerText()));
    if (process.env.PSHOT) await pl.screenshot({ path: process.env.PSHOT + "-hk-en.png" });
    await pl.locator("#hkLangBtn").click();
    await pl.waitForTimeout(300);
    check("ปุ่มภาษาในการ์ดแม่บ้านสลับกลับเป็นไทย", (await pl.locator("#hkTitle").innerText()) === "แม่บ้าน" && (await pl.locator("#navPlanLbl").innerText()) === "แผนแม่บ้าน");
    await pl.locator("#hkLangBtn").click();
    await pl.evaluate(() => { location.hash = "#plan"; });
    await pl.waitForTimeout(300);
    if (process.env.PSHOT) { await pl.waitForTimeout(300); await pl.screenshot({ path: process.env.PSHOT + "-d.png", fullPage: true }); await pl.emulateMedia({ media: "print" }); await pl.screenshot({ path: process.env.PSHOT + "-p.png", fullPage: true }); await pl.emulateMedia({ media: "screen" }); }
    await pl.setViewportSize({ width: 390, height: 844 });
    await pl.waitForTimeout(300);
    // มือถือ: วันนี้อยู่ในจอแรก · วันที่ 4 เป็นต้นไปพับเลขห้องไว้ กดดูได้ · หัวหน้าจอไม่ดันปุ่มตกบรรทัด
    const pm = await pl.evaluate(() => {
      const days = [...document.querySelectorAll("#planPage .plan-day")], vis = (el) => !!el && el.offsetParent !== null;
      const chip = document.getElementById("syncChip").getBoundingClientRect(), h1 = document.getElementById("vTitle").getBoundingClientRect();
      return { firstTop: Math.round(days[0].getBoundingClientRect().top + scrollY), open: [0, 1, 2].every((i) => !days[i].classList.contains("fold")), folded: days.slice(3).every((d) => d.classList.contains("fold")),
        linesHidden: days.slice(3).every((d) => [...d.querySelectorAll(".plan-line")].every((l) => !vis(l))), bedsShown: days.slice(3).filter((d) => d.querySelector(".plan-beds")).every((d) => vis(d.querySelector(".plan-beds"))),
        sameRow: Math.abs(chip.top - h1.top) < 30, statsCols: getComputedStyle(document.querySelector(".plan-stats .team-stats")).gridTemplateColumns.split(" ").length };
    });
    check("มือถือ: รายการของวันนี้อยู่ในจอแรก", pm.firstTop < 520);
    check("มือถือ: วันนี้ พรุ่งนี้ มะรืน กางเลขห้อง · วันถัดไปพับไว้แต่ยังเห็นผ้าที่ต้องเปลี่ยน", pm.open && pm.folded && pm.linesHidden && pm.bedsShown);
    check("มือถือ: สรุป 3 ช่องอยู่แถวเดียว และปุ่มซิงก์อยู่บรรทัดเดียวกับชื่อหน้า", pm.statsCols === 3 && pm.sameRow);
    const foldBtn = pl.locator(`#planPage .plan-day[data-d="${d(4)}"] [data-act="plan-fold"]`);
    await foldBtn.click();
    await pl.waitForTimeout(300);
    check("มือถือ: กดดูเลขห้องของวันที่พับไว้ → เห็นเลขห้อง", await pl.locator(`#planPage .plan-day[data-d="${d(4)}"] .plan-line`).first().isVisible() && await pl.locator(`#planPage .plan-day[data-d="${d(4)}"]`).evaluate((e) => !e.classList.contains("fold")));
    check("มือถือ: หน้าแผนแม่บ้านไม่มี horizontal scroll", await pl.evaluate(() => document.documentElement.scrollWidth - (window.innerWidth + 1)) <= 0);
    if (process.env.PSHOT) await pl.screenshot({ path: process.env.PSHOT + "-m.png", fullPage: true });
    // ธ.ค. 2569 ภาพจากมือถือเจ้าของ: แถบล่างเป็นไทยทุกปุ่ม ยกเว้นปุ่มนี้ขึ้น "Housekeeping" เพราะมีคนกด EN ที่การ์ดแม่บ้าน → เมนูต้องเป็นไทยเสมอ
    check("มือถือ: เลือก EN ที่แผนแม่บ้านแล้ว แท็บบนแถบล่างยังเป็นไทยทุกปุ่ม", await pl.evaluate(() => hkLang) === "en" && (await pl.locator("#tabPlanLbl").innerText()).trim() === "แผนแม่บ้าน" && !/[A-Za-z]/.test(await pl.evaluate(() => [...document.querySelectorAll("#tabbar button")].filter((b) => b.getClientRects().length).map((b) => b.innerText).join(""))));
    check("หน้าแผนแม่บ้านไม่มี JavaScript error", plErr.length === 0);
    if (plErr.length) console.log(plErr.join("\n"));
    await pl.close();
  }

  /* ── การใช้งานของทีม (เจ้าของเท่านั้น) ── */
  {
    const tm = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "th-TH" })).newPage();
    const tmErr = []; tm.on("pageerror", (e) => tmErr.push(String(e)));
    resetDB();
    await login(tm, "x");
    const note = await tm.locator("#todayHints").innerText();
    check("หน้าวันนี้ (เจ้าของ) บอกพนักงานบันทึกล่าสุด + 7 วัน 10 ครั้ง", note.includes("พนักงานบันทึกงานล่าสุด") && note.includes("7 วัน 10 ครั้ง"));
    await tm.locator('#todayHints [data-act="team"]').click();
    await tm.waitForTimeout(300);
    const tb = await tm.locator("#sheetBody").innerText();
    check("แผงการใช้งานของทีม: วันที่ใช้ 2/14 + แยกประเภท เช็คอิน/แม่บ้าน/จัดห้อง/รับเงิน", (await tm.locator("#sheetTitle").innerText()).includes("การใช้งานของทีม") && tb.includes("2/14") && /เช็คอิน 3/.test(tb) && /แม่บ้าน 5/.test(tb) && tb.includes("จัด/ย้ายห้อง") && tb.includes("รับเงิน"));
    check("แผงการใช้งานของทีมไม่มี JavaScript error", tmErr.length === 0);
    await tm.close();
    const sf = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "th-TH" })).newPage();
    await login(sf, "staffpass");
    check("พนักงานไม่เห็นสรุปการใช้งานของทีม", !(await sf.locator("#todayHints").innerText()).includes("พนักงานบันทึก") && await sf.locator('[data-act="team"]').count() === 0);
    await sf.close();
  }

  /* ── เลยวันเข้า · ไม่มา · เก็บรายการเก่า · นำเข้าไฟล์ Extranet สร้างรายการที่อีเมลตกหล่น ── */
  resetDB();
  DB.bookings.push(
    mkB("BDC-3001", "Late Lucy", -1, 2, "Booking.com", "ยืนยันแล้ว", { room_no: "705" }),
    mkB("BDC-3002", "Forgot Fred", -4, -2, "Booking.com", "ยืนยันแล้ว", { room_no: "706" }),
    mkB("BDC-3003", "", null, null, "Booking.com", "รอเติมชื่อจาก Pulse", { amount: "", created: d(-60) + " 10:00" }),
    mkB("BDC-5550003004", "", null, null, "Booking.com", "รอเติมชื่อจาก Pulse", { amount: "", created: d(-1) + " 10:00" }),
  );
  const lt = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "th-TH" })).newPage();
  const ltErr = []; lt.on("pageerror", (e) => ltErr.push(String(e)));
  await login(lt, "x");
  const lateTxt = await lt.locator("#g-late").innerText().catch(() => "");
  check("กลุ่ม 'เลยวันเข้า' แสดงแขกที่ยังไม่กดเช็คอิน (Lucy + Fred)", lateTxt.includes("Late Lucy") && lateTxt.includes("Forgot Fred"));
  check("ยังอยู่ในช่วงพัก → ปุ่มเช็คอิน · พ้นวันออกแล้ว → ปุ่มพักแล้ว", await lt.locator('#g-late [data-act="checkin"][data-id="BDC-3001"]').count() === 1 && await lt.locator('#g-late [data-act="stayed"][data-id="BDC-3002"]').count() === 1);
  const infoTxt = await lt.locator("#g-info").innerText();
  check("รอเติมข้อมูล: นับเฉพาะรายการใหม่ใน 7 วัน + แถวสรุปรายการเก่า", (await lt.locator("#g-info .q-head .n").innerText()).trim() === "1" && infoTxt.includes("รายการเก่าที่ยังไม่มีข้อมูลครบ 2 รายการ"));
  let nb = updates.length;
  await lt.locator('#g-late [data-act="noshow"][data-id="BDC-3001"]').click();
  await lt.waitForTimeout(200);
  check("กดไม่มาครั้งแรก = ยังไม่ยิง API (arm สองจังหวะ)", updates.length === nb);
  await lt.locator('#g-late [data-act="noshow"][data-id="BDC-3001"]').click();
  await lt.waitForTimeout(700);
  const ns = updates.slice(nb).find((u) => u.id === "BDC-3001");
  check("กดครั้งที่สอง → {action:'update', fields:{status:'ไม่มา'}}", !!ns && ns.fields.status === "ไม่มา");
  nb = updates.length;
  await lt.locator('#g-late [data-act="stayed"][data-id="BDC-3002"]').click();
  await lt.waitForTimeout(700);
  const st = updates.slice(nb).find((u) => u.id === "BDC-3002");
  check("พักแล้ว → status เช็คเอาต์แล้ว และกลุ่มเลยวันเข้าหายไป", !!st && st.fields.status === "เช็คเอาต์แล้ว" && await lt.locator("#g-late").count() === 0);
  await lt.locator('#g-info [data-act="archive-open"]').click();
  await lt.waitForTimeout(300);
  await lt.locator('[data-act="archive-days"][data-d="30"]').click();
  check("เก็บรายการเก่า 30 วัน: เลือกเฉพาะรายการที่สร้างก่อน 30 วัน (1 รายการ)", (await lt.locator("#archiveRun").innerText()).includes("เก็บ 1 รายการ"));
  nb = updates.length;
  await lt.locator("#archiveRun").click();
  await lt.waitForTimeout(200);
  check("ปุ่มเก็บกดครั้งแรก = ยังไม่ยิง API", updates.length === nb);
  await lt.locator("#archiveRun").click();
  await lt.waitForTimeout(1200);
  const arc = updates.slice(nb);
  check("เก็บถาวร → update status 'เก็บถาวร' เฉพาะ BDC-3003", arc.length === 1 && arc[0].id === "BDC-3003" && arc[0].fields.status === "เก็บถาวร");
  // ไฟล์ Extranet: 1 รายการเก่าที่เติมวันได้ · 1 รายการใหม่ที่อีเมลตกหล่น · 1 รายการยกเลิกที่ไม่อยู่ในระบบ (ข้าม)
  const csv = [
    // หัวตารางและค่าแบบไฟล์ Extranet จริง (ธ.ค. 2569): มี "Booked by" แบบ "นามสกุล, ชื่อ" · บางแถวช่อง Guest name(s) ว่าง · จ่ายผ่าน Booking = "Payment via Booking.com"
    "Book number,Booked by,Guest name(s),Check-in,Check-out,Status,Price,Persons,Unit type,Payment status",
    `5550003004,"Rahman, Nadia",,${d(5)},${d(7)},ok,"2,100 THB",2,Standard Double,Payment via Booking.com`,
    `9876543210,"Becker, Lukas",Lukas Becker,${d(10)},${d(13)},ok,"3,000 THB",3,Deluxe Double Room,`,
    `9876543211,"Carl, Cancel",Cancel Carl,${d(10)},${d(12)},cancelled_by_guest,0,2,Standard,`,
  ].join("\n");
  await lt.locator('#g-info [data-act="open-import"]').click();
  await lt.waitForTimeout(400);
  check("เปิดหน้านำเข้า: บอกว่าจะเพิ่มรายการที่อีเมลตกหล่น", (await lt.locator("#sheetBody").innerText()).includes("เพิ่มรายการที่อีเมลตกหล่น"));
  nb = updates.length;
  await lt.setInputFiles("#importFile", { name: "extranet.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await lt.waitForTimeout(500);
  const impTxt = await lt.locator("#importProgress").innerText().catch(() => "") || await lt.locator("#toast").innerText();
  if (!/เพิ่มใหม่ 1/.test(impTxt)) console.log("import summary:", impTxt);
  check("สรุปก่อนนำเข้า: อัปเดต 1 · เพิ่มใหม่ 1 · ข้ามยกเลิก 1", /อัปเดต 1/.test(impTxt) && /เพิ่มใหม่ 1/.test(impTxt) && /ยกเลิก\/ไม่มา 1/.test(impTxt));
  await lt.locator('[data-act="run-import"]').click();
  await lt.waitForTimeout(1500);
  const imp = updates.slice(nb);
  const upd = imp.find((u) => u.action === "update" && u.id === "BDC-5550003004"), cre = imp.find((u) => u.action === "add");
  check("รายการที่มีอยู่: เติมชื่อ/วัน + รอเติม → ยืนยันแล้ว + จ่ายผ่าน Booking", !!upd && upd.fields.name === "Nadia Rahman" && upd.fields.checkin === d(5) && upd.fields.status === "ยืนยันแล้ว" && upd.fields.pay_status === "จ่ายผ่าน Booking");
  check("รายการที่มีอยู่และยังไม่มียอดเงิน: เติมยอดจากช่อง Price ของไฟล์ (2,100 THB → 2,100) · รายการใหม่ก็ได้ยอดด้วย", !!upd && upd.fields.amount === "2,100" && !!cre && cre.amount === "3,000");
  check("รายการที่ไม่อยู่ในระบบ → {action:'add', id:'BDC-9876543210', source:'Booking.com', ...}", !!cre && cre.id === "BDC-9876543210" && cre.source === "Booking.com" && cre.name === "Lukas Becker" && cre.checkin === d(10) && cre.checkout === d(13) && cre.status === "ยืนยันแล้ว" && cre.guests === "3" && /ประเภทห้อง: Deluxe Double Room/.test(cre.note));
  check("รายการยกเลิกที่ไม่อยู่ในระบบไม่ถูกสร้าง", !imp.some((u) => u.id === "BDC-9876543211"));
  check("หลังนำเข้า รายการใหม่โผล่ในรายการจอง", (await lt.locator("#bkList").innerText()).includes("Lukas Becker"));
  check("ไม่มี JavaScript error ใน flow เลยวันเข้า/เก็บถาวร/นำเข้า", ltErr.length === 0);
  if (ltErr.length) console.log(ltErr.join("\n"));
  await lt.close();

  /* ── รอบแก้บั๊กหลังบ้าน ข้อ 21–27 ── */
  resetDB(); staleNext = null;
  DB.bookings.find((b) => b.id === "BDC-2008").note = "อ่านวันที่จากอีเมลไม่ได้ — เปิดแอป Pulse ยืนยันวันจริง";
  // อีเมล Booking.com: ยกเลิกเมื่อวาน (ห้อง 710 ว่างกลับมา) · แจ้งแก้ไขการจอง · ยกเลิกเก่าเกิน 2 วัน (ไม่ต้องโชว์)
  DB.bookings.push(mkB("BDC-4001", "Mail Cancel", 1, 3, "Booking.com", "ยกเลิก", { room_no: "710", note: `แพ้ถั่ว | ยกเลิกตามอีเมล ${d(-1)} 09:10` }));
  DB.bookings.push(mkB("BDC-4002", "Old Cancel", 2, 4, "Booking.com", "ยกเลิก", { note: `ยกเลิกตามอีเมล ${d(-9)} 09:10` }));
  DB.bookings.find((b) => b.id === "BDC-2004").note = `มีการแก้ไขตามอีเมล ${d(-1)} 11:00`;
  DB.orders.push({ id: "RS-9", created: today + " 07:00", name: "Kenji Watanabe", room: "709", date: today, time: "08:00", items: "ชาไทย × 1 — ฿40", total: "40", paid: "40", note: "", status: "ส่งแล้ว" });
  const bx = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "th-TH", acceptDownloads: true })).newPage();
  const bxErr = [];
  bx.on("pageerror", (e) => bxErr.push(String(e)));
  await login(bx, "x");

  // 27) ตัวเลขห้องว่างใช้ 15 ห้องที่ขายจริงทุกจุด
  check("ข้อ 27: หัวการ์ดสถานะบ้านนับจาก 15 ห้อง", (await bx.locator("#houseSub").innerText()).includes("จาก 15 ห้อง"));
  check("ข้อ 27: แถบสัปดาห์นับ /15", /\/15/.test(await bx.locator("#week").innerText()) && !/\/18/.test(await bx.locator("#week").innerText()));
  const freeTxt = ((await bx.locator("#houseSub").innerText()).match(/ว่างคืนนี้ (\d+)/) || [])[1];
  check("ข้อ 27: เมนูข้างบอกห้องว่างเลขเดียวกับหัวการ์ด (ฐาน 15)", !!freeTxt && (await bx.locator("#navRoomsCnt").innerText()).trim() === `${freeTxt} ว่าง` && Number(freeTxt) <= 15);

  // อีเมลยกเลิก/แก้ไขจาก Booking.com ต้องเห็นในหน้าวันนี้
  const mcTxt = await bx.locator("#g-mailcancel").innerText().catch(() => "");
  check("อีเมลยกเลิก: หน้าวันนี้มีกลุ่ม 'Booking.com แจ้งยกเลิก' พร้อมรายการที่ยกเลิกเมื่อวาน", mcTxt.includes("Mail Cancel") && mcTxt.includes("ยกเลิกแล้ว"));
  check("อีเมลยกเลิก: รายการที่ยกเลิกเกิน 2 วันไม่ค้างในกลุ่ม", !mcTxt.includes("Old Cancel"));
  check("อีเมลยกเลิก: ห้อง 710 ที่เคยกันไว้ ไม่นับเป็นห้องมีแขกแล้ว", await bx.evaluate(() => roomFreeFor("710", TODAY, addDays(TODAY, 3), "")));
  check("อีเมลแก้ไข: รายการที่ Booking.com แจ้งแก้ไขมีป้ายให้ตรวจ Extranet", (await bx.locator("#queue").innerText()).includes("Booking.com แจ้งแก้ไข · ตรวจ Extranet"));

  // ปิดรายการเก่าที่เลยวันเข้า (เจ้าของ): ยืนยันแล้ว+พ้นวันออก → เช็คเอาต์แล้ว · รอยืนยัน+เลยวันเข้า → ยกเลิก · ไม่แตะรายการใน 7 วัน
  DB.bookings.push(mkB("BDC-5001", "Old Stay A", -30, -28, "Booking.com", "ยืนยันแล้ว", { room_no: "713" }));
  DB.bookings.push(mkB("BDC-5002", "Old Stay B", -12, -10, "Booking.com", "ยืนยันแล้ว"));
  DB.bookings.push(mkB("WEB-5003", "Old Request", -20, -18, "เว็บไซต์ (จองตรง)", "รอยืนยัน"));
  DB.bookings.push(mkB("BDC-5004", "Recent Late", -3, -1, "Booking.com", "ยืนยันแล้ว"));
  DB.bookings.push(mkB("BDC-5005", "Long Stay", -9, 5, "Booking.com", "ยืนยันแล้ว"));
  await bx.click("#refreshBtn");
  await bx.waitForTimeout(700);
  const lateHead = await bx.locator("#g-late .q-head").innerText();
  check("ปิดรายการเก่า: หัวกลุ่มบอกจำนวนรายการเก่า และเจ้าของมีปุ่มปิดรายการเก่า", /เก่ากว่า 7 วันอีก 4 รายการ/.test(lateHead) && await bx.locator('#g-late [data-act="closeold-open"]').count() === 1);
  await bx.locator('#g-late [data-act="closeold-open"]').click();
  await bx.waitForTimeout(300);
  const coTxt = await bx.locator("#sheetBody").innerText();
  check("ปิดรายการเก่า: หน้าสรุปแยก 2 พักแล้ว · 1 คำขอ · 1 ยังอยู่ในช่วงพัก", /พ้นวันออกแล้ว 2 รายการ/.test(coTxt) && /เลยวันเข้าแล้ว 1 รายการ/.test(coTxt) && /1 รายการที่ยังอยู่ในช่วงพัก/.test(coTxt));
  const c0 = updates.length;
  await bx.click("#closeOldRun");
  await bx.waitForTimeout(300);
  check("ปิดรายการเก่า: กดครั้งแรกยังไม่บันทึก (ต้องยืนยัน)", updates.length === c0);
  await bx.click("#closeOldRun");
  await bx.waitForTimeout(1800);
  const closed = updates.slice(c0).filter((u) => u.action === "update");
  const stOf = (bid) => (closed.find((u) => u.id === bid) || { fields: {} }).fields.status;
  check("ปิดรายการเก่า: ส่ง 3 รายการพอดี ไม่แตะรายการ 7 วันล่าสุดและรายการที่ยังพักอยู่", closed.length === 3 && stOf("BDC-5001") === "เช็คเอาต์แล้ว" && stOf("BDC-5002") === "เช็คเอาต์แล้ว" && stOf("WEB-5003") === "ยกเลิก" && !stOf("BDC-5004") && !stOf("BDC-5005"));

  // 24) ปิดแผ่นแล้วปุ่มในแผ่นต้องกดไม่ได้
  check("ข้อ 24: ตอนยังไม่เปิด แผ่นข้างเป็น inert", await bx.evaluate(() => document.getElementById("sheet").inert === true));
  await bx.evaluate(() => openRoom("709"));
  await bx.waitForTimeout(300);
  check("ข้อ 24: เปิดแผ่นแล้วโฟกัสอยู่ในแผ่น และแผ่นไม่ inert", await bx.evaluate(() => { const s = document.getElementById("sheet"); return !s.inert && s.contains(document.activeElement); }));
  await bx.locator('#sheet [data-act="checkout"]').focus();
  let b0 = updates.length;
  await bx.keyboard.press("Escape");
  await bx.waitForTimeout(300);
  await bx.keyboard.press("Enter");
  await bx.keyboard.press("Space");
  await bx.waitForTimeout(400);
  check("ข้อ 24: ปิดแผ่นแล้วกด Enter/Space ไม่เช็คเอาต์แขก", updates.length === b0);
  check("ข้อ 24: ปิดแล้วแผ่นกลับเป็น inert และโฟกัสไม่ค้างในแผ่น", await bx.evaluate(() => { const s = document.getElementById("sheet"); return s.inert && !s.contains(document.activeElement); }));

  // 21) กดสร้างซ้ำระหว่างรอ = ได้รายการเดียว
  slowMs = 500;
  await bx.click("#newBtn");
  await bx.waitForTimeout(300);
  await bx.fill("#fName", "Double Tap Guest");
  b0 = updates.length;
  await bx.evaluate(() => { const b = document.querySelector('[data-act="save-new"]'); b.click(); b.click(); b.click(); });
  await bx.waitForTimeout(1500);
  check("ข้อ 21: กดสร้างการจอง 3 ครั้งติด = ส่ง add ครั้งเดียว", updates.slice(b0).filter((u) => u.action === "add").length === 1);
  await bx.evaluate(() => { location.hash = "#money"; });
  await bx.waitForTimeout(400);
  await bx.click("#expAdd");
  await bx.waitForTimeout(300);
  await bx.fill("#eAmt", "99999");
  b0 = updates.length;
  await bx.evaluate(() => { const b = document.querySelector('[data-act="save-expense"]'); b.click(); b.click(); });
  await bx.waitForTimeout(1500);
  check("ข้อ 21: กดบันทึกรายจ่าย 2 ครั้งติด = ส่ง expadd ครั้งเดียว", updates.slice(b0).filter((u) => u.action === "expadd").length === 1);
  slowMs = 0;

  // 26) CSV สรุปเดือนตรงกับหน้าจอ
  check("ข้อ 26: เลขติดลบล้วนไม่ถูกเติม ' (รวมยอดใน Excel ได้) แต่ข้อความขึ้นต้น - หรือ = ยังถูกกัน",
    await bx.evaluate(() => safeCsvCell(-4200) === "-4200" && safeCsvCell("-12.5") === "-12.5" && safeCsvCell("-cmd|x") === "'-cmd|x" && safeCsvCell("=1+1") === "'=1+1"));
  const [dl] = await Promise.all([bx.waitForEvent("download"), bx.click("#sumCsv")]);
  const csvTxt = fs.readFileSync(await dl.path(), "utf8");
  const rowOf = (label) => (csvTxt.split("\r\n").find((l) => l.startsWith(label)) || "").split(",");
  const tileIncome = (await bx.locator("#moneyTiles .tile .val").first().innerText()).replace(/[^0-9-]/g, "");
  check("ข้อ 26: CSV มีรายรับรูมเซอร์วิส ฿40", rowOf("รายรับรูมเซอร์วิส")[2] === "40");
  check("ข้อ 26: รายรับรวมใน CSV เท่ากับตัวเลขบนหน้าจอ", rowOf("รายรับรวม")[2] === tileIncome && Number(tileIncome) > 40);
  check("ข้อ 26: คงเหลือติดลบเป็นตัวเลข ไม่มี ' นำหน้า", /^-\d+$/.test(rowOf("คงเหลือ")[2] || ""));
  check("ข้อ 26: CSV บอกคืนตามปฏิทินและอัตราเข้าพัก", csvTxt.includes("คืนที่มีแขกพักในเดือนนี้ (ตามปฏิทิน)") && csvTxt.includes("อัตราเข้าพัก (%)"));

  // 22) เติมชื่อ/วัน พร้อมพิมพ์โน้ต: โน้ตที่พิมพ์ต้องอยู่ ลบเฉพาะคำเตือนของระบบ
  await bx.evaluate(() => { location.hash = "#today"; });
  await bx.waitForTimeout(400);
  await bx.evaluate(() => openEdit("BDC-2008"));
  await bx.waitForTimeout(300);
  await bx.fill("#fName", "Nora Fix");
  await bx.fill("#fOut", d(6));
  await bx.fill("#fNote", "อ่านวันที่จากอีเมลไม่ได้ — เปิดแอป Pulse ยืนยันวันจริง | แพ้ถั่ว ขอห้องชั้นล่าง");
  b0 = updates.length;
  await bx.click('[data-act="save-edit"]');
  await bx.waitForTimeout(700);
  const ed = updates.slice(b0).find((u) => u.id === "BDC-2008");
  check("ข้อ 22: โน้ตที่พนักงานพิมพ์ยังอยู่ คำเตือนของระบบหายไป", !!ed && ed.fields.note === "แพ้ถั่ว ขอห้องชั้นล่าง" && ed.fields.status === "ยืนยันแล้ว");

  // 25) แจ้งคิวแม่บ้านล้มเหลวต้องบอกตามจริง
  failActs.add("roomclean");
  await bx.locator('#g-dep [data-act="checkout"][data-id="BDC-2003"]').click();
  await bx.waitForTimeout(900);
  const coToast = await bx.locator("#toast").innerText();
  check("ข้อ 25: เช็คเอาต์ได้แต่แจ้งคิวแม่บ้านพลาด → ข้อความบอกว่าไม่สำเร็จ (ไม่ขึ้นว่าเข้าคิวแล้ว)", /ไม่สำเร็จ/.test(coToast) && !/เข้าคิวทำความสะอาด/.test(coToast) && (await bx.locator("#toast").getAttribute("class")).includes("err"));
  const doneBtn = bx.locator('[data-act="clean-done"][data-no="716"]').first();
  await doneBtn.click();
  await bx.waitForTimeout(700);
  check("ข้อ 25: กดสะอาดแล้วไม่สำเร็จ → ปุ่มกลับมากดใหม่ได้", await doneBtn.isEnabled());
  failActs.clear();
  b0 = updates.length;
  await doneBtn.click();
  await bx.waitForTimeout(700);
  check("ข้อ 25: กดซ้ำหลังระบบกลับมา → บันทึกห้อง 716 สะอาด", updates.slice(b0).some((u) => u.action === "roomclean" && u.room === "716" && u.clean === "สะอาด"));

  // 23) ไทม์ไลน์: จับขอบขวาแล้วขยับนิดเดียวต้องไม่เปลี่ยนวันออก
  await bx.evaluate(() => { location.hash = "#timeline"; });
  await bx.waitForTimeout(500);
  const bar = bx.locator('#tl .bar[data-id="BDC-2006"]');
  await bar.scrollIntoViewIfNeeded();
  const cellW = await bx.evaluate(() => Number(document.getElementById("tl").dataset.cell));
  let bb = await bar.boundingBox();
  const rx = bb.x + bb.width - 5, ry = bb.y + bb.height / 2;
  b0 = updates.length;
  await bx.mouse.move(rx, ry); await bx.mouse.down(); await bx.mouse.move(rx + 10, ry, { steps: 4 }); await bx.mouse.up();
  await bx.waitForTimeout(500);
  check("ข้อ 23: ลากขอบขวาแค่ 10px → ไม่บันทึกอะไร", updates.length === b0);
  bb = await bar.boundingBox();
  const rx2 = bb.x + bb.width - 5;
  await bx.mouse.move(rx2, ry); await bx.mouse.down(); await bx.mouse.move(rx2 + cellW, ry, { steps: 8 });
  const tagTxt = await bx.locator(".drag-tag").innerText();
  await bx.mouse.up();
  await bx.waitForTimeout(700);
  const rz = updates.slice(b0).find((u) => u.id === "BDC-2006");
  check("ข้อ 23: ลากไป 1 ช่องวัน → วันออกเลื่อน 1 วันพอดี (ไม่ใช่ 2)", !!rz && rz.fields.checkout === d(7));
  check("ข้อ 23: ป้ายระหว่างลากบอกวันใหม่และวันเดิม", /เดิม/.test(tagTxt));
  check("ไม่มี JavaScript error ในรอบแก้บั๊กข้อ 21–27", bxErr.length === 0);
  if (bxErr.length) console.log(bxErr.join("\n"));
  await bx.close();

  /* ── หน้า "วันนี้" อ่านง่าย: งานวันนี้ขึ้นก่อน · กลุ่มยาวถูกย่อ · ป้ายแดงนับเฉพาะงานที่ทำได้วันนี้ ── */
  resetDB(); staleNext = null;
  DB.bookings = DB.bookings.filter((b) => b.id !== "WEB-2005"); // ไม่มีรายการรอยืนยัน
  for (let i = 0; i < 12; i++) DB.bookings.push(mkB("BDC-88000000" + (10 + i), "", i % 2 ? null : 9 + i, null, "Booking.com", "รอเติมชื่อจาก Pulse", { amount: "", created: d(-1) + " 09:00", note: "อ่านวันที่จากอีเมลไม่ได้ — เปิดแอป Pulse ยืนยันวันจริง" }));
  for (let i = 0; i < 6; i++) DB.bookings.push(mkB("BDC-8900000" + i, "Late " + i, -2 - (i % 4), -1, "Booking.com", "ยืนยันแล้ว"));
  const ty = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "th-TH", hasTouch: true })).newPage();
  const tyErr = []; ty.on("pageerror", (e) => tyErr.push(String(e)));
  await login(ty, "staffpass");
  const ids = await ty.locator("#queue .q-group").evaluateAll((els) => els.map((e) => e.id));
  check("วันนี้: เช็คอิน/เช็คเอาต์วันนี้อยู่ก่อนกลุ่มงานค้าง", ids.indexOf("g-arr") === 0 && ids.indexOf("g-dep") === 1 && ids.indexOf("g-late") > 1 && ids.indexOf("g-info") === ids.length - 1);
  check("วันนี้: กลุ่มที่ไม่มีรายการ (รอยืนยัน) ไม่กินพื้นที่", !ids.includes("g-pend"));
  const firstRowY = await ty.locator("#g-arr .q-row").first().evaluate((e) => e.getBoundingClientRect().top);
  check("วันนี้ (มือถือ): แขกเช็คอินคนแรกอยู่ในจอแรก ไม่ต้องเลื่อน", firstRowY > 0 && firstRowY < 600);
  check("วันนี้: กลุ่มรอเติมข้อมูลโชว์ 3 แถวแรก + ปุ่มดูอีก 9 รายการ", await ty.locator("#g-info .q-row:not(.info-old)").count() === 3 && (await ty.locator('#g-info [data-act="q-more"]').innerText()).includes("ดูอีก 9 รายการ"));
  check("วันนี้: หัวกลุ่มยังบอกจำนวนทั้งหมด (12)", (await ty.locator("#g-info .q-head .n").innerText()).trim() === "12");
  check("วันนี้: กลุ่มเลยวันเข้าโชว์ 3 แถว + ปุ่มดูอีก", await ty.locator("#g-late .q-row").count() === 3 && await ty.locator('#g-late [data-act="q-more"]').count() === 1);
  const infoRow = await ty.locator("#g-info .q-row").first().innerText();
  check("วันนี้: แถวรอเติมข้อมูลบอกเลขจองชัด และไม่ซ้ำคำเตือนของระบบทุกแถว", /#88000000\d\d/.test(infoRow) && !infoRow.includes("อ่านวันที่จากอีเมลไม่ได้") && infoRow.includes("ยังไม่มีชื่อ"));
  await ty.locator('#g-info [data-act="q-more"]').click();
  await ty.waitForTimeout(300);
  check("วันนี้: กดดูอีก → เห็นครบ 12 แถว และปุ่มเปลี่ยนเป็นย่อรายการ", await ty.locator("#g-info .q-row:not(.info-old)").count() === 12 && (await ty.locator('#g-info [data-act="q-more"]').innerText()).includes("ย่อรายการ"));
  await ty.locator('#g-info [data-act="q-more"]').click();
  await ty.waitForTimeout(300);
  check("วันนี้: กดย่อ → กลับเหลือ 3 แถว", await ty.locator("#g-info .q-row:not(.info-old)").count() === 3);
  const tabBadge = Number((await ty.locator("#tabTodayB").innerText()).trim());
  const qn = await ty.evaluate(() => { const q = todayQueue(); return { today: q.arrivals.length + q.departures.length + q.pending.length + q.dirty.length + q.overdue.length + q.late.length, info: q.needsInfoRecent.length }; });
  check("วันนี้: ป้ายแดงแท็บวันนี้ไม่รวมรอเติมข้อมูล (12)", tabBadge === qn.today && qn.info >= 12);
  const yOf = (sel) => ty.locator(sel).evaluate((e) => e.getBoundingClientRect().top + scrollY);
  const [yq, yhk, yord] = [await yOf("#queue"), await yOf("#g-dirty"), await yOf("#ordersCard")];
  check("วันนี้ (มือถือ): การ์ดแม่บ้านอยู่ถัดจากคิวงาน ก่อนรูมเซอร์วิส", yq < yhk && yhk < yord);
  check("วันนี้ (มือถือ): ไม่มีเลื่อนแนวนอน", await ty.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const arrRow = await ty.locator("#g-arr .q-row").first();
  const box = await arrRow.locator(".q-acts .btn").first().boundingBox();
  check("วันนี้ (มือถือ): ปุ่มในแถวเช็คอินสูงพอให้นิ้วกด (≥ 40px)", !!box && box.height >= 40);
  check("วันนี้: แถวเช็คอินบอกจำนวนคืนและวันออก", /คืน · ออก/.test(await arrRow.innerText()));
  check("ไม่มี JavaScript error ในหน้าวันนี้แบบใหม่", tyErr.length === 0);
  if (tyErr.length) console.log(tyErr.join("\n"));
  await ty.close();

  /* ── ไทม์ไลน์บนมือถือ: ตารางสูงพอดีจอ · หัววันที่ติดบน · ป้ายห้องไม่ทับแถบ ── */
  resetDB(); staleNext = null;
  DB.bookings.push(mkB("BDC-7101", "Twin Guest", -1, 2, "Booking.com", "เข้าพักอยู่", { room_no: "707twin" }));
  const tl = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "th-TH", hasTouch: true })).newPage();
  const tlErr = []; tl.on("pageerror", (e) => tlErr.push(String(e)));
  await login(tl, "staffpass");
  await tl.locator('#tabbar button[data-view="timeline"]').click();
  await tl.waitForTimeout(500);
  const tm0 = await tl.evaluate(() => {
    const w = document.getElementById("tl"), r = w.getBoundingClientRect(), tab = document.getElementById("tabbar").getBoundingClientRect();
    const cell = document.querySelector('.tl-row[data-rowno="707twin"] .tl-roomcell'), rn = cell.querySelector(".rn").getBoundingClientRect(), cr = cell.getBoundingClientRect();
    return { pageScroll: document.documentElement.scrollHeight - innerHeight, bottomGap: Math.round(tab.top - r.bottom), innerScroll: w.scrollHeight > w.clientHeight, days: (r.width - cr.width) / Number(w.dataset.cell),
      tagInside: rn.right <= cr.right + 0.5, tagText: cell.querySelector(".tag").textContent, seg: getComputedStyle(document.querySelector("#view-timeline .seg")).display, help: getComputedStyle(document.querySelector("#view-timeline .tl-help")).display,
      range: document.getElementById("tlRange").textContent, legendH: Math.round(document.querySelector("#view-timeline .legend").getBoundingClientRect().height) };
  });
  // โหมดภาพรวมบนมือถือ: ซ่อนหัวหน้าจอและแถบคำอธิบาย เหลือแถวปุ่มเลื่อนวัน ตารางเริ่มใกล้ขอบบนและเห็นได้ 15 ห้องขึ้นไป
  const ov = await tl.evaluate(() => {
    const w = document.getElementById("tl"), r = w.getBoundingClientRect(), vis = (el) => !!el && el.offsetParent !== null;
    const rows = [...document.querySelectorAll("#tl .tl-row")].filter((x) => { const q = x.getBoundingClientRect(); return q.top >= r.top && q.bottom <= r.bottom; }).length;
    return { vhead: vis(document.querySelector(".vhead")), top: Math.round(r.top), rows, trayHidden: !vis(document.getElementById("tlTray")), trayBtn: vis(document.getElementById("tlTrayBtn")), n: document.querySelector("#tlTrayBtn .n").textContent.trim(), foot: !!document.querySelector("#tl .tl-foot .legend"), toolsH: Math.round(document.querySelector("#view-timeline .tl-tools").getBoundingClientRect().height) };
  });
  check("ไทม์ไลน์ (มือถือ): ซ่อนหัวหน้าจอ เหลือแถวปุ่มแถวเดียว ตารางเริ่มไม่เกิน 70px จากขอบบน", !ov.vhead && ov.toolsH <= 48 && ov.top <= 70);
  check("ไทม์ไลน์ (มือถือ): เห็นเต็มแถวอย่างน้อย 15 ห้องในจอเดียว (เดิมราว 10)", ov.rows >= 15);
  check("ไทม์ไลน์ (มือถือ): ถาดรอจัดห้องซ่อนไว้ มีปุ่มบอกจำนวนในแถวเครื่องมือ · คำอธิบายสีอยู่ท้ายตาราง", ov.trayHidden && ov.trayBtn && /^\d+$/.test(ov.n) && ov.foot);
  check("ไทม์ไลน์ (มือถือ): ทั้งหน้าไม่ต้องเลื่อน เลื่อนเฉพาะในตาราง", tm0.pageScroll <= 0 && tm0.innerScroll);
  check("ไทม์ไลน์ (มือถือ): ตารางยาวถึงเหนือแถบเมนูล่างพอดี", tm0.bottomGap >= 0 && tm0.bottomGap <= 40);
  check("ไทม์ไลน์ (มือถือ): เห็นอย่างน้อย 4.5 วันต่อจอ", tm0.days >= 4.5);
  check("ไทม์ไลน์ (มือถือ): ป้าย TWIN อยู่ในช่องชื่อห้อง ไม่ล้นไปทับแถบ", tm0.tagInside && tm0.tagText === "TWIN");
  check("ไทม์ไลน์ (มือถือ): แถวเครื่องมือสั้นลง (ช่วงวันแบบย่อ · คำอธิบายสีบรรทัดเดียว · ซ่อนปุ่มช่วงเวลาและคำแนะนำสำหรับคอม)", !/\d{2}$/.test(tm0.range.trim()) && tm0.legendH <= 24 && tm0.seg === "none" && tm0.help === "none");
  await tl.evaluate(() => { document.getElementById("tl").scrollTop = 250; });
  await tl.waitForTimeout(200);
  const headOk = await tl.evaluate(() => { const w = document.getElementById("tl").getBoundingClientRect(), h = document.querySelector("#tl .tl-head").getBoundingClientRect(); return Math.abs(h.top - w.top) <= 2 && h.top > document.querySelector(".vhead").getBoundingClientRect().bottom - 1; });
  check("ไทม์ไลน์ (มือถือ): เลื่อนลงแล้วหัววันที่ยังติดอยู่บนตาราง ไม่ถูกแถบค้นหาบัง", headOk);
  // มือถือจริง: body สูงกว่าจอ (100vh รวมแถบที่อยู่ของเบราว์เซอร์) → หน้าเลื่อนได้เองอีก ~72px ตารางต้องยังยาวถึงแถบเมนูล่าง
  const gapWithTallBody = await tl.evaluate(() => {
    document.body.style.minHeight = (innerHeight + 72) + "px"; window.scrollTo(0, 0); fitTimeline();
    const gap = Math.round(document.getElementById("tabbar").getBoundingClientRect().top - document.getElementById("tl").getBoundingClientRect().bottom);
    document.body.style.minHeight = ""; fitTimeline(); return gap;
  });
  check("ไทม์ไลน์ (มือถือ): body สูงเกินจอ (แถบที่อยู่เบราว์เซอร์) ตารางก็ยังยาวถึงแถบเมนูล่าง ไม่เหลือที่ว่าง", gapWithTallBody >= 0 && gapWithTallBody <= 24);
  await tl.locator("#tlTrayBtn").click();
  await tl.waitForTimeout(400);
  check("ไทม์ไลน์ (มือถือ): กางถาดรอจัดห้องแล้วตารางยังไม่ล้นทับแถบเมนูล่าง", await tl.evaluate(() => document.getElementById("tabbar").getBoundingClientRect().top - document.getElementById("tl").getBoundingClientRect().bottom >= 0 || document.documentElement.scrollHeight > innerHeight));
  check("ไทม์ไลน์ (มือถือ): กดปุ่มรอจัดห้อง → ถาดกางออก", await tl.locator("#tlTray").isVisible());
  await tl.locator("#tlTrayBtn").click();
  await tl.waitForTimeout(300);
  await tl.locator('#tl .bar[data-id="BDC-7101"]').click();
  await tl.waitForTimeout(300);
  check("ไทม์ไลน์ (มือถือ): แตะแถบ → เปิดรายละเอียดการจอง", (await tl.locator("#sheetTitle").innerText()).includes("Twin Guest"));
  check("ไม่มี JavaScript error ในหน้าไทม์ไลน์แบบใหม่", tlErr.length === 0);
  if (tlErr.length) console.log(tlErr.join("\n"));
  await tl.close();

  // ── ไทม์ไลน์บอกงานที่ต้องทำ (ธ.ค. 2569 จากภาพ 21:10 น. ของเจ้าของ: 5 ห้องยังไม่เช็คเอาต์ แต่แถบเหมือนห้องที่พักต่อ) ──
  resetDB(); staleNext = null;
  DB.bookings.length = 0;
  DB.rooms.forEach((r) => { r.clean = r.room === "710" ? "รอทำความสะอาด" : "สะอาด"; });
  DB.bookings.push(
    mkB("BDC-9000000001", "Ido Leaving", -2, 0, "Booking.com", "เข้าพักอยู่", { room_no: "703" }),            // ออกวันนี้ ยังไม่เช็คเอาต์
    mkB("BDC-9000000002", "Carla Staying", -1, 3, "Booking.com", "เข้าพักอยู่", { room_no: "702" }),           // พักต่อ
    mkB("BDC-9000000003", "Olga Overstay", -4, -1, "Booking.com", "เข้าพักอยู่", { room_no: "704" }),          // เลยวันออก
    mkB("BDC-9000000004", "Kim Notin", -1, 2, "Booking.com", "ยืนยันแล้ว", { room_no: "718" }),                 // เลยวันเข้า ยังไม่เช็คอิน
    mkB("BDC-9000000005", "Gary Today", 0, 3, "Booking.com", "ยืนยันแล้ว", { room_no: "701" }),                 // เข้าวันนี้ (ไม่เตือน)
    mkB("BDC-9000000006", "Octave Out", -2, 0, "Booking.com", "เข้าพักอยู่", { room_no: "717" }),              // ออกวันนี้ + มีแขกใหม่เข้าวันนี้
    mkB("BDC-9000000007", "Ray In", 0, 2, "Booking.com", "ยืนยันแล้ว", { room_no: "717" }),
    mkB("BDC-9000000008", "Luke Long", -3, 2, "Booking.com", "เข้าพักอยู่", { room_no: "708twin" }),           // ออกอีก 2 วัน + มีแขกเข้าวันเดียวกัน
    mkB("BDC-9000000009", "Max Next", 2, 5, "Booking.com", "ยืนยันแล้ว", { room_no: "708twin" }),
    mkB("BDC-9000000010", "Sam Gone", -2, 0, "Booking.com", "เช็คเอาต์แล้ว", { room_no: "710" }),              // ออกแล้ว ห้องยังไม่สะอาด + แขกใหม่เข้าวันนี้
    mkB("BDC-9000000011", "Lena In", 0, 2, "Booking.com", "ยืนยันแล้ว", { room_no: "710" }),
    mkB("BDC-9000000012", "Pat Gone", -2, 0, "Booking.com", "เช็คเอาต์แล้ว", { room_no: "709" }),              // ออกแล้ว ห้องสะอาดแล้ว + แขกใหม่เข้าวันนี้ = ไม่ต้องเตือน
    mkB("BDC-9000000013", "Quin In", 0, 2, "Booking.com", "ยืนยันแล้ว", { room_no: "709" }),
    mkB("WEB-9000000014", "Dee Direct", 1, 3, "เว็บไซต์ (จองตรง)", "ยืนยันแล้ว", { room_no: "714-จองตรง" }),
    mkB("BDC-9000000015", "Una Noroom", 3, 5, "Booking.com", "ยืนยันแล้ว"),
    mkB("BDC-9000000016", "Gap Three", 3, 5, "Booking.com", "ยืนยันแล้ว", { room_no: "705" }),                 // ห้องว่าง 3 คืนก่อนแขกคนนี้
    mkB("BDC-9000000017", "Gap Four", 4, 6, "Booking.com", "ยืนยันแล้ว", { room_no: "706" }));                  // ว่าง 4 คืน = ไม่ทำป้าย
  DB.rooms.find((r) => r.room === "704").note = "แอร์มีน้ำหยด"; DB.rooms.find((r) => r.room === "710").note = "รีโมทหาย";
  const tw = await browser.newContext({ viewport: { width: 393, height: 800 }, locale: "th-TH", timezoneId: "Asia/Bangkok", hasTouch: true });
  const tk = await tw.newPage(); const tkErr = []; tk.on("pageerror", (e) => tkErr.push(String(e)));
  const readTl = () => tk.evaluate(() => {
    const cls = (id) => { const b = document.querySelector(`#tl .bar[data-id="${id}"]`); return b ? [...b.classList].filter((c) => /^(occ|dep|arr|done|pend|late)$/.test(c)).sort().join(" ") + (b.querySelector(".lt") ? " !" : "") : "none"; };
    const ids = ["BDC-9000000001", "BDC-9000000002", "BDC-9000000003", "BDC-9000000004", "BDC-9000000005", "BDC-9000000006"];
    const day = (ymd) => { const i = diffDays(state.tlStart, ymd), el = document.querySelectorAll("#tl .tl-day")[i]; return el ? el.querySelector(".oc").innerText.trim() + (el.querySelector(".oc").classList.contains("full") ? " [full]" : "") : ""; };
    return { bars: Object.fromEntries(ids.map((id) => [id.slice(-2), cls(id)])), aria: document.querySelector('#tl .bar[data-id="BDC-9000000001"]').getAttribute("aria-label"), ariaIn: document.querySelector('#tl .bar[data-id="BDC-9000000004"]').getAttribute("aria-label"),
      gaps: [...document.querySelectorAll("#tl .tl-track .tl-gap")].map((g) => g.closest(".tl-row").dataset.rowno + ":" + g.innerText.trim() + (g.classList.contains("one") ? "!" : "")).sort().join(","), gapClicks: getComputedStyle(document.querySelector("#tl .tl-track .tl-gap") || document.body).pointerEvents,
      turns: [...document.querySelectorAll("#tl .tl-track .tl-turn")].map((x) => x.closest(".tl-row").dataset.rowno + (x.classList.contains("now") ? "*" : "")).sort().join(","),
      dirtyRows: [...document.querySelectorAll("#tl .tl-row.is-dirty")].map((x) => x.dataset.rowno).join(","), dirtyCells: document.querySelectorAll("#tl .tl-dirty").length,
      today: day(TODAY), occ: occupiedOn(TODAY), sell: sellableRooms(), tag714: (document.querySelector('.tl-row[data-rowno="714-จองตรง"] .tag') || { innerText: "" }).innerText, tagNiu: !!document.querySelector('.tl-row[data-rowno="งิ้ว2"] .tag'),
      tray: document.getElementById("tlTrayBtn").innerText.replace(/\s+/g, " ").trim(), trayIc: getComputedStyle(document.querySelector("#tlTrayBtn .ic")).display, over: document.documentElement.scrollWidth - innerWidth,
      rangeFits: (() => { const r = document.getElementById("tlRange"); return r.scrollWidth <= r.clientWidth + 1; })(), legend: document.querySelector("#tl .tl-foot").innerText.replace(/\s+/g, " ") };
  });
  await tk.clock.setFixedTime(new Date(`${today}T04:30:00Z`)); // 11:30 น. เวลาไทย: ยังไม่ถึงเวลาเช็คเอาต์
  await login(tk, "staffpass");
  await tk.locator('#tabbar button[data-view="timeline"]').click(); await tk.waitForTimeout(500);
  const am = await readTl();
  check("ไทม์ไลน์: แขกที่ออกวันนี้เป็นแถบสีม่วง (dep) · แขกพักต่อยังเป็นสีฟ้า (occ) · แขกเข้าวันนี้เป็นกรอบเหลือง (arr)", am.bars["01"] === "dep" && am.bars["02"] === "occ" && am.bars["05"] === "arr" && am.bars["06"] === "dep");
  check("ไทม์ไลน์ 11:30 น.: ก่อนเวลาเช็คเอาต์ยังไม่เตือนห้องที่ออกวันนี้ · เตือนเฉพาะที่เลยวันออก และที่เลยวันเข้าแล้วยังไม่เช็คอิน", am.bars["03"] === "dep late !" && am.bars["04"] === "arr late !" && /เลยวันเข้าแล้ว ยังไม่ได้กดเช็คอิน/.test(am.ariaIn) && !/เลยเวลา/.test(am.aria));
  await tk.clock.setFixedTime(new Date(`${today}T14:10:00Z`)); // 21:10 น. เวลาไทย เหมือนภาพของเจ้าของ
  await tk.evaluate(() => renderTimeline()); await tk.waitForTimeout(200);
  const pm = await readTl();
  check("ไทม์ไลน์ 21:10 น.: ห้องที่ออกวันนี้แต่ยังไม่กดเช็คเอาต์ มีขอบแดงและเครื่องหมาย ! พร้อมคำบอกเหตุผล", pm.bars["01"] === "dep late !" && pm.bars["06"] === "dep late !" && /เลยเวลาเช็คเอาต์ 12:00 น\. ยังไม่ได้กดเช็คเอาต์/.test(pm.aria));
  check("ไทม์ไลน์ 21:10 น.: แขกที่เข้าวันนี้และแขกที่พักต่อไม่ถูกเตือน (เข้าหลัง 18:00 เช็คอินเอง)", pm.bars["05"] === "arr" && pm.bars["02"] === "occ");
  check("ไทม์ไลน์: ห้องที่ออกและเข้าวันเดียวกันมีเครื่องหมายที่รอยต่อ (วันนี้ = แดง: 717 ยังไม่ออก · 710 ออกแล้วห้องยังไม่สะอาด · วันถัดไป = 708) ห้องที่พร้อมแล้ว (709) ไม่มี", pm.turns === "708twin,710*,717*");
  check("ไทม์ไลน์: ห้องรอทำความสะอาดมีขีดแดงที่เลขห้องและพื้นแดงอ่อนในช่องวันนี้ แม้ห้องนั้นมีแขกเข้าวันนี้", pm.dirtyRows === "710" && pm.dirtyCells === 1);
  check("ไทม์ไลน์: เลขใต้วันที่บอกห้องที่ยังว่างคืนนั้น (ห้องที่ขาย ลบ ห้องที่มีแขก) มีคำว่า ว่าง กำกับบนมือถือ", pm.today === `ว่าง ${pm.sell - pm.occ}` && pm.sell - pm.occ > 0 && /ว่าง N ใต้วันที่ = ห้องที่ยังขายได้คืนนั้น/.test(pm.legend));
  check("ไทม์ไลน์ (มือถือ): ป้ายห้อง 714 เป็นคำสั้น \"ตรง\" ไม่ถูกตัด · ห้องงิ้วไม่มีป้ายซ้ำชื่อ", pm.tag714 === "ตรง" && !pm.tagNiu);
  check("ไทม์ไลน์ (มือถือ): ปุ่มรอจัดห้องเขียนว่า \"รอจัด 1\" แทนไอคอนอย่างเดียว · ช่วงวันที่ไม่ถูกบีบ · หน้าไม่ล้นจอ", pm.tray === "รอจัด 1" && pm.trayIc === "none" && pm.rangeFits && pm.over <= 0);
  check("ไทม์ไลน์: ช่องว่างก่อนแขกคนถัดไปมีป้ายบอกจำนวนคืน (3 คืน = ว่าง 3 คืน · คืนเดียว = 1 คืน สีเตือน) ว่าง 4 คืนขึ้นไปและห้องที่ไม่มีแขกถัดไปไม่มีป้าย", pm.gaps === "705:ว่าง 3 คืน,714-จองตรง:1 คืน!" && pm.gapClicks === "none" && /ช่องว่างก่อนแขกคนถัดไป/.test(pm.legend));
  check("ไทม์ไลน์: คำอธิบายท้ายตารางมี ออกวันนี้ · เลยเวลา · ออกและเข้าวันเดียวกัน", /ออกวันนี้/.test(pm.legend) && /เลยเวลา ยังไม่ได้กด/.test(pm.legend) && /ออกและเข้าวันเดียวกัน/.test(pm.legend));
  // เต็มทุกห้อง → "เต็ม" · จอแคบกว่า 380px ปุ่มรอจัดห้องกลับเป็นไอคอน · ช่วงวันข้ามเดือนยังไม่ล้น
  const edge = await tk.evaluate(() => {
    const saved = BOOKINGS.slice(), free = ROOMS.map((r) => r.no).filter((no) => !roomBookings(no).some((b) => coversNight(b, TODAY)));
    while (occupiedOn(TODAY) < sellableRooms() && free.length) BOOKINGS.push({ id: "T-FULL" + free.length, source: "", name: "Fill", checkin: TODAY, checkout: addDays(TODAY, 1), nights: "1", guests: "", rooms: 1, phone: "", amount: "", status: "ยืนยันแล้ว", note: "", created: "", room_no: free.pop(), paid: "", pay_status: "" });
    renderTimeline(); const el = document.querySelectorAll("#tl .tl-day")[diffDays(state.tlStart, TODAY)].querySelector(".oc"), full = el.innerText.trim() + "|" + el.classList.contains("full");
    BOOKINGS.length = 0; saved.forEach((b) => BOOKINGS.push(b));
    const s0 = state.tlStart; state.tlStart = "2026-12-28"; renderTimeline(); const r = document.getElementById("tlRange"), cross = { txt: r.textContent, fits: r.scrollWidth <= r.clientWidth + 1 };
    state.tlStart = s0; renderTimeline(); return { full, cross };
  });
  check("ไทม์ไลน์: คืนที่ไม่เหลือห้องขายขึ้นคำว่า เต็ม", edge.full === "เต็ม|true");
  check("ไทม์ไลน์ (มือถือ): ช่วงวันที่ข้ามเดือนยังอยู่ในบรรทัดเดียว ไม่ล้น", /ธ\.ค\..*ม\.ค\./.test(edge.cross.txt) && edge.cross.fits);
  await tk.setViewportSize({ width: 360, height: 760 }); await tk.evaluate(() => renderTimeline()); await tk.waitForTimeout(200);
  const narrow = await tk.evaluate(() => ({ lbl: getComputedStyle(document.querySelector("#tlTrayBtn .lbl")).display, ic: getComputedStyle(document.querySelector("#tlTrayBtn .ic")).display, over: document.documentElement.scrollWidth - innerWidth, fits: (() => { const r = document.getElementById("tlRange"); return r.scrollWidth <= r.clientWidth + 1; })() }));
  check("ไทม์ไลน์ (จอ 360px): ปุ่มรอจัดห้องกลับเป็นไอคอน ช่วงวันที่ไม่ล้น หน้าไม่ล้นจอ", narrow.lbl === "none" && narrow.ic !== "none" && narrow.fits && narrow.over <= 0);
  // ── บันทึกของห้องรวมไว้รายการเดียว (ธ.ค. 2569): เปิดจากเมนูเพิ่มเติม · กด "แก้แล้ว" 2 ครั้งจึงลบ ──
  await tk.setViewportSize({ width: 390, height: 780 });
  await tk.locator('#tabbar button[data-view="today"]').click(); await tk.waitForTimeout(400);
  const hintTxt = await tk.evaluate(() => { const b = document.querySelector('#todayHints [data-act="room-notes"]'); return b ? b.closest(".notebox2").innerText.replace(/\s+/g, " ") : ""; });
  await tk.locator('#tabbar button[data-view="more"]').click(); await tk.waitForTimeout(400);
  const noteItem = (await tk.locator('#sheetBody [data-act="room-notes"]').innerText()).replace(/\s+/g, " ").trim();
  await tk.locator('#sheetBody [data-act="room-notes"]').click(); await tk.waitForTimeout(400);
  const notes0 = await tk.evaluate(() => ({ title: document.getElementById("sheetTitle").innerText, rows: [...document.querySelectorAll("#sheetBody .rn-row")].map((r) => r.querySelector(".rn-no").innerText + ":" + r.querySelector(".rn-text").innerText).join("|"), btnH: Math.min(...[...document.querySelectorAll("#sheetBody .rn-row .btn")].map((b) => b.getBoundingClientRect().height)), over: document.documentElement.scrollWidth - innerWidth }));
  check("บันทึกของห้อง: หน้าวันนี้บอกจำนวนห้องที่มีบันทึก และเมนูเพิ่มเติมมีรายการพร้อมจำนวน", /มีบันทึกของห้อง 2 ห้อง/.test(hintTxt) && noteItem === "บันทึกของห้อง 2");
  check("บันทึกของห้อง: รายการรวมแสดงเลขห้องกับข้อความครบ ปุ่มสูงพอให้นิ้วกด ไม่ล้นจอ", notes0.title === "บันทึกของห้อง" && notes0.rows === "704:แอร์มีน้ำหยด|710:รีโมทหาย" && notes0.btnH >= 40 && notes0.over <= 0);
  const nu0 = updates.length, clr = tk.locator('#sheetBody .rn-row [data-act="note-clear"][data-no="704"]');
  await clr.click(); await tk.waitForTimeout(200);
  const armedNote = { txt: (await clr.innerText()).trim(), sent: updates.length - nu0 };
  await clr.click(); await tk.waitForTimeout(900);
  const nu = updates.slice(nu0), notes1 = await tk.evaluate(() => [...document.querySelectorAll("#sheetBody .rn-row .rn-no")].map((b) => b.innerText).join("|"));
  check("บันทึกของห้อง: กด แก้แล้ว ครั้งแรกยังไม่ลบ · ครั้งที่สองลบบันทึกของห้องนั้นโดยไม่เปลี่ยนสถานะความสะอาด และรายการเหลือห้องเดียว", armedNote.txt === "แตะอีกครั้ง" && armedNote.sent === 0 && nu.length === 1 && nu[0].action === "roomclean" && nu[0].room === "704" && nu[0].note === "" && nu[0].clean === "สะอาด" && notes1 === "710" && DB.rooms.find((r) => r.room === "704").note === "");
  await tk.locator("#sheetClose").click(); await tk.waitForTimeout(300);
  // ── ใช้เป็นแอปบนมือถือ (ธ.ค. 2569 รีวิว UI/UX): ช่องกรอก 16px · ปุ่มท้ายแผ่น 44px · ป้ายแถบล่าง 12px · เมนูติดตั้งเป็นแอป ──
  await tk.setViewportSize({ width: 390, height: 780 });
  await tk.locator('#tabbar button[data-view="today"]').click(); await tk.waitForTimeout(400);
  await tk.locator("#newBtn").click(); await tk.waitForTimeout(400);
  const formUi = await tk.evaluate(() => ({ fs: Math.min(...[...document.querySelectorAll("#sheetBody input, #sheetBody select, #sheetBody textarea")].map((e) => parseFloat(getComputedStyle(e).fontSize))), btnH: Math.min(...[...document.querySelectorAll("#sheetFoot .btn")].map((e) => e.getBoundingClientRect().height)), tab: parseFloat(getComputedStyle(document.querySelector("#tabbar button")).fontSize), over: document.documentElement.scrollWidth - innerWidth }));
  check("มือถือ: ช่องกรอกในแบบฟอร์มใช้ตัวอักษร 16px ขึ้นไป (iPhone ไม่ซูมหน้าเองตอนแตะช่อง) และปุ่มท้ายแผ่นสูง 44px ขึ้นไป", formUi.fs >= 16 && formUi.btnH >= 44 && formUi.over <= 0);
  check("มือถือ: ป้ายบนแถบล่างใช้ตัวอักษร 12px ขึ้นไป", formUi.tab >= 12);
  await tk.locator("#sheetClose").click(); await tk.waitForTimeout(300);
  await tk.locator('#tabbar button[data-view="more"]').click(); await tk.waitForTimeout(400);
  const moreInstall = await tk.locator('#sheetBody [data-act="install"]').innerText();
  await tk.locator('#sheetBody [data-act="install"]').click(); await tk.waitForTimeout(400);
  const inst = await tk.evaluate(() => ({ title: document.getElementById("sheetTitle").innerText, steps: [...document.querySelectorAll("#sheetBody .install-steps li")].map((l) => l.innerText) }));
  check("เมนูเพิ่มเติม: มีรายการ ติดตั้งเป็นแอป · เบราว์เซอร์ที่ไม่มีหน้าต่างติดตั้งให้ จะบอกขั้นตอนของ Chrome ทีละข้อ", moreInstall.trim() === "ติดตั้งเป็นแอป" && inst.title === "ติดตั้งเป็นแอป" && inst.steps.length === 3 && /เพิ่มลงในหน้าจอหลัก/.test(inst.steps[1]));
  await tk.locator("#sheetClose").click(); await tk.waitForTimeout(300);
  // เบราว์เซอร์ส่งหน้าต่างติดตั้งมาให้ (Android) → กดแล้วเรียกหน้าต่างนั้นทันที ไม่ต้องอ่านขั้นตอน
  await tk.evaluate(() => { window.__prompted = 0; const ev = new Event("beforeinstallprompt", { cancelable: true }); ev.prompt = () => { window.__prompted++; }; ev.userChoice = Promise.resolve({ outcome: "accepted" }); window.dispatchEvent(ev); });
  await tk.locator('#tabbar button[data-view="more"]').click(); await tk.waitForTimeout(400);
  await tk.locator('#sheetBody [data-act="install"]').click(); await tk.waitForTimeout(400);
  check("ติดตั้งเป็นแอป (Android): กดแล้วเรียกหน้าต่างติดตั้งของเบราว์เซอร์ และปิดเมนู", await tk.evaluate(() => window.__prompted === 1 && !document.getElementById("sheet").classList.contains("on")));
  // เปิดจากไอคอนแอปอยู่แล้ว (standalone) → ไม่มีรายการนี้ในเมนู
  await tk.evaluate(() => { const mm = window.matchMedia; window.matchMedia = (q) => /display-mode: standalone/.test(q) ? { matches: true, addEventListener() {}, removeEventListener() {} } : mm.call(window, q); });
  await tk.locator('#tabbar button[data-view="more"]').click(); await tk.waitForTimeout(400);
  check("เปิดจากไอคอนแอปอยู่แล้ว: เมนูเพิ่มเติมไม่มีรายการติดตั้ง", await tk.locator('#sheetBody [data-act="install"]').count() === 0 && await tk.locator('#sheetBody [data-act="logout"]').count() === 1);
  await tk.locator("#sheetClose").click(); await tk.waitForTimeout(200);
  check("ไม่มี JavaScript error ในไทม์ไลน์ที่บอกงาน", tkErr.length === 0);
  if (tkErr.length) console.log(tkErr.join("\n"));
  await tw.close();

  /* ── จัดห้อง: ไม่มีห้องว่างเลยในช่วงนั้น → หน้าจอต้องบอกเหตุผล (เดิมทุกห้องจางและกดไม่ติดเฉย ๆ) ── */
  resetDB(); staleNext = null;
  DB.bookings = DB.rooms.map((r, i) => mkB("FULL-" + i, "Guest " + i, -1, 3, "Booking.com", "เข้าพักอยู่", { room_no: r.room }));
  DB.bookings.push(mkB("BDC-9901", "No Room Left", 0, 2, "Booking.com", "ยืนยันแล้ว"));
  DB.bookings.push(mkB("BDC-9902", "Later Guest", 5, 7, "Booking.com", "ยืนยันแล้ว"));
  const nf = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "th-TH", hasTouch: true })).newPage();
  await login(nf, "staffpass");
  await nf.locator('#g-arr [data-act="assign"][data-id="BDC-9901"]').click();
  await nf.waitForTimeout(400);
  const nfBar = await nf.evaluate(() => ({ cls: document.getElementById("assignBar").className, txt: document.getElementById("assignBar").innerText, toast: document.getElementById("toast").innerText, free: document.querySelectorAll('#roomGrid [data-act="assign-to"]:not(.dim)').length }));
  check("จัดห้อง: ทุกห้องมีแขกอยู่ → แถบบอกว่าไม่มีห้องว่างและให้ตรวจรายการซ้ำ (ไม่ใช่เงียบ)", nfBar.free === 0 && nfBar.cls.includes("none-free") && nfBar.txt.includes("ไม่มีห้องว่าง") && nfBar.txt.includes("รายการที่ซ้ำ") && nfBar.toast.includes("ไม่มีห้องว่าง"));
  await nf.locator('#assignBar [data-act="cancel-assign"]').click();
  await nf.evaluate(() => startAssign("BDC-9902"));
  await nf.waitForTimeout(300);
  check("จัดห้อง: ช่วงที่มีห้องว่าง → ข้อความปกติ", await nf.evaluate(() => !document.getElementById("assignBar").className.includes("none-free") && document.getElementById("assignBar").innerText.includes("แตะห้องที่ขึ้นเส้นประ")));
  await nf.close();

  /* ── ตรวจรายการซ้ำ (เจ้าของ): จับคู่ให้ดู · รวมเมื่อกดยืนยัน · ย้อนกลับถ้าบันทึกพลาด · พนักงานใช้ได้ทีละคู่ ── */
  resetDB(); staleNext = null;
  DB.bookings.push(mkB("BDC-7700000001", "Luc Abbot-Davies", 0, 4, "Booking.com", "ยืนยันแล้ว", { amount: "5,600", note: "คำขอแขก: เตียงเสริม" }));
  DB.bookings.push(mkB("WEB-DUP-1", "luc abbot davies", 0, 4, "จองตรง", "เข้าพักอยู่", { room_no: "704", amount: "", paid: "1000", phone: "0811112222" }));
  DB.bookings.push(mkB("BDC-7700000002", "Maria Gómez", 1, 3, "Booking.com", "ยืนยันแล้ว"));
  DB.bookings.push(mkB("WEB-DUP-2", "Maria Gomez", 1, 3, "Walk-in", "ยืนยันแล้ว", { room_no: "705" }));
  DB.bookings.push(mkB("BDC-7700000003", "Twin Booker", 2, 4, "Booking.com", "ยืนยันแล้ว"));
  DB.bookings.push(mkB("BDC-7700000004", "Twin Booker", 2, 4, "Booking.com", "ยืนยันแล้ว", { room_no: "706" }));
  DB.bookings.push(mkB("BDC-7700000005", "Different Person", 0, 2, "Booking.com", "ยืนยันแล้ว"));
  const dp = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "th-TH" })).newPage();
  const dpErr = []; dp.on("pageerror", (e) => dpErr.push(String(e)));
  await login(dp, "x");
  check("รายการซ้ำ: หน้าวันนี้ (เจ้าของ) แจ้งว่าพบ 3 คู่", (await dp.locator("#todayNotes").innerText()).includes("พบรายการที่น่าจะซ้ำ 3 คู่"));
  await dp.locator('#todayNotes [data-act="dups"]').click();
  await dp.waitForTimeout(300);
  const cards = await dp.locator("#sheetBody .dup-card").evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, " ")));
  check("รายการซ้ำ: จับคู่ได้ 3 คู่ (ชื่อต่างตัวพิมพ์/เครื่องหมาย/สำเนียงก็จับได้) และไม่จับคนอื่น", cards.length === 3 && cards.some((c) => c.includes("BDC-7700000001") && c.includes("WEB-DUP-1")) && cards.some((c) => c.includes("BDC-7700000002") && c.includes("WEB-DUP-2")) && !cards.some((c) => c.includes("Different Person")));
  const lucCard = cards.find((c) => c.includes("WEB-DUP-1")), twinCard = cards.find((c) => c.includes("BDC-7700000003"));
  check("รายการซ้ำ: คู่ที่ลงมือซ้ำกับ Booking.com ติดป้ายมั่นใจ · เลขจอง Booking.com ทั้งคู่ติดป้ายอาจเป็น 2 ห้อง", lucCard.includes("ชื่อและวันเข้าตรงกัน") && twinCard.includes("อาจเป็นแขกจอง 2 ห้อง"));
  check("รายการซ้ำ: บอกผลหลังรวม (เก็บเลขจอง Booking.com · ได้ห้อง 704 · เข้าพักอยู่)", /หลังรวม: #BDC-7700000001 · ห้อง 704 · เข้าพักอยู่/.test(lucCard));
  check("รายการซ้ำ: ปุ่มรวมทีเดียวนับเฉพาะคู่ที่มั่นใจ (2 คู่)", (await dp.locator("#dupAll").innerText()).includes("รวมทั้ง 2 คู่"));
  // รวมคู่ของ Luc: กดครั้งแรกยังไม่บันทึก · ครั้งที่สอง = ยกเลิกตัวซ้ำก่อน แล้วย้ายห้อง/สถานะ/เงินเข้ารายการ Booking.com
  const lucIdx = await dp.locator("#sheetBody .dup-card").evaluateAll((els) => els.findIndex((e) => e.innerText.includes("WEB-DUP-1")));
  const lucBtn = dp.locator(`#sheetBody [data-act="dup-merge"][data-i="${lucIdx}"]`);
  let m0 = updates.length;
  await lucBtn.click();
  await dp.waitForTimeout(200);
  check("รายการซ้ำ: กดรวมครั้งแรกยังไม่บันทึก (ต้องยืนยัน)", updates.length === m0);
  await lucBtn.click();
  await dp.waitForTimeout(1200);
  const mu = updates.slice(m0).filter((u) => u.action === "update");
  check("รายการซ้ำ: ยกเลิกรายการที่ลงมือก่อน พร้อมโน้ตว่าเป็นรายการซ้ำของเลขไหน", mu.length === 2 && mu[0].id === "WEB-DUP-1" && mu[0].fields.status === "ยกเลิก" && mu[0].fields.note.includes("รายการซ้ำของ #BDC-7700000001"));
  check("รายการซ้ำ: รายการ Booking.com ได้ห้อง สถานะ เงินที่รับ เบอร์โทร และโน้ตเดิมอยู่ครบ", mu[1].id === "BDC-7700000001" && mu[1].merge_from === "WEB-DUP-1" && mu[1].fields.room_no === "704" && mu[1].fields.status === "เข้าพักอยู่" && mu[1].fields.paid === "1000" && mu[1].fields.phone === "0811112222" && mu[1].fields.note.includes("คำขอแขก: เตียงเสริม") && mu[1].fields.note.includes("รวมกับรายการซ้ำ #WEB-DUP-1") && !("amount" in mu[1].fields));
  check("รายการซ้ำ: รวมแล้วเหลือ 2 คู่ และแผ่นยังเปิดให้ทำต่อ", await dp.locator("#sheetBody .dup-card").count() === 2 && await dp.locator("#sheet.on").count() === 1);
  // บันทึกขั้นที่สองพลาด → คืนรายการที่ยกเลิกไปกลับตามเดิม
  failIds.add("BDC-7700000002");
  const mIdx = await dp.locator("#sheetBody .dup-card").evaluateAll((els) => els.findIndex((e) => e.innerText.includes("WEB-DUP-2")));
  const mBtn = dp.locator(`#sheetBody [data-act="dup-merge"][data-i="${mIdx}"]`);
  m0 = updates.length;
  await mBtn.click(); await dp.waitForTimeout(150); await mBtn.click();
  await dp.waitForTimeout(1500);
  const fu = updates.slice(m0).filter((u) => u.action === "update");
  check("รายการซ้ำ: บันทึกขั้นที่สองพลาด → คืนรายการเดิม (ไม่มีแขกหายจากผังห้อง)", fu.length === 3 && fu[0].id === "WEB-DUP-2" && fu[0].fields.status === "ยกเลิก" && fu[1].id === "BDC-7700000002" && fu[2].id === "WEB-DUP-2" && fu[2].fields.status === "ยืนยันแล้ว" && DB.bookings.find((b) => b.id === "WEB-DUP-2").status === "ยืนยันแล้ว" && (await dp.locator("#toast").innerText()).includes("คืนรายการเดิมแล้ว"));
  failIds.clear();
  // "ไม่ซ้ำ" → จำไว้ ไม่ถามคู่นี้อีก
  await dp.evaluate(() => openDups());
  await dp.waitForTimeout(300);
  const tIdx = await dp.locator("#sheetBody .dup-card").evaluateAll((els) => els.findIndex((e) => e.innerText.includes("BDC-7700000003")));
  m0 = updates.length;
  await dp.locator(`#sheetBody [data-act="dup-skip"][data-i="${tIdx}"]`).click();
  await dp.waitForTimeout(400);
  check("รายการซ้ำ: กดไม่ซ้ำ → คู่นั้นหายไป ไม่แก้ข้อมูล และจำไว้หลังโหลดใหม่", updates.length === m0 && await dp.locator("#sheetBody .dup-card").count() === 1 && await dp.evaluate(() => dupPairs().length) === 1);
  await dp.keyboard.press("Escape");
  await dp.reload(); await dp.waitForSelector("#appView", { state: "visible" }); await dp.waitForTimeout(500);
  check("รายการซ้ำ: หลังโหลดใหม่ยังเหลือ 1 คู่ (คู่ที่กดไม่ซ้ำไม่กลับมา)", await dp.evaluate(() => dupPairs().length) === 1);
  check("ไม่มี JavaScript error ในเครื่องมือรายการซ้ำ", dpErr.length === 0);
  if (dpErr.length) console.log(dpErr.join("\n"));
  await dp.close();
  // ปุ่มรวมทีเดียว: เฉพาะคู่ที่ชื่อและวันเข้าตรงกันทุกตัว และฝั่งหนึ่งเป็นรายการที่ลงมือ
  resetDB(); staleNext = null;
  for (const [i, nm] of [[1, "Anna Berg"], [2, "Bo Chen"]]) {
    DB.bookings.push(mkB("BDC-880000000" + i, nm, i, i + 2, "Booking.com", "ยืนยันแล้ว"));
    DB.bookings.push(mkB("WEB-ALL-" + i, nm, i, i + 2, "จองตรง", "ยืนยันแล้ว", { room_no: i === 1 ? "705" : "706" }));
  }
  DB.bookings.push(mkB("BDC-8800000009", "Cara", 1, 3, "Booking.com", "ยืนยันแล้ว"));
  DB.bookings.push(mkB("WEB-ALL-9", "Cara Diaz", 2, 4, "จองตรง", "ยืนยันแล้ว", { room_no: "710" })); // ชื่อไม่ครบ + วันเข้าห่าง 1 วัน = ไม่อยู่ในรวมทีเดียว
  const da = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "th-TH", hasTouch: true })).newPage();
  await login(da, "x");
  await da.evaluate(() => { try { localStorage.removeItem("hoh-dup-skip"); } catch (_) {} openDups(); });
  await da.waitForTimeout(300);
  check("รายการซ้ำ (มือถือ): 3 คู่ · ปุ่มรวมทีเดียวนับ 2 คู่ · ไม่มีเลื่อนแนวนอน", await da.locator("#sheetBody .dup-card").count() === 3 && (await da.locator("#dupAll").innerText()).includes("2 คู่") && await da.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const a0 = updates.length;
  await da.locator("#dupAll").click(); await da.waitForTimeout(150);
  check("รายการซ้ำ: รวมทีเดียวกดครั้งแรกยังไม่บันทึก", updates.length === a0);
  await da.locator("#dupAll").click();
  await da.waitForTimeout(2200);
  const au = updates.slice(a0).filter((u) => u.action === "update");
  check("รายการซ้ำ: รวมทีเดียว → ยกเลิกรายการลงมือ 2 รายการ ย้ายห้องเข้ารายการ Booking.com 2 รายการ เหลือคู่ที่ต้องดูเอง 1 คู่", au.length === 4 && au.filter((u) => u.fields.status === "ยกเลิก").map((u) => u.id).sort().join() === "WEB-ALL-1,WEB-ALL-2" && au.filter((u) => u.fields.room_no).map((u) => u.id + ":" + u.fields.room_no).sort().join() === "BDC-8800000001:705,BDC-8800000002:706" && await da.locator("#sheetBody .dup-card").count() === 1);
  await da.close();
  // พนักงาน: เห็นแจ้งเตือนและเมนู · รวมได้ทีละคู่ · ไม่มีปุ่มรวมทีเดียว · ไม่เห็นและไม่ส่งยอดเงิน (เซิร์ฟเวอร์ย้ายให้จาก merge_from)
  resetDB(); staleNext = null;
  DB.bookings.push(mkB("BDC-9900000001", "Stf One", 0, 2, "Booking.com", "ยืนยันแล้ว", { amount: "1,400" }));
  DB.bookings.push(mkB("WEB-STF-1", "stf one", 0, 2, "จองตรง", "เข้าพักอยู่", { room_no: "705", amount: "", paid: "500" }));
  DB.bookings.push(mkB("BDC-9900000002", "Stf Two", 1, 3, "Booking.com", "ยืนยันแล้ว"));
  DB.bookings.push(mkB("WEB-STF-2", "Stf Two", 1, 3, "จองตรง", "ยืนยันแล้ว", { room_no: "706" }));
  const ds = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "th-TH", hasTouch: true })).newPage();
  const dsErr = []; ds.on("pageerror", (e) => dsErr.push(String(e)));
  await login(ds, "staffpass");
  const stfNote = await ds.locator("#todayNotes").innerText();
  check("รายการซ้ำ (พนักงาน): หน้าวันนี้แจ้งว่าพบ 2 คู่ และไม่พูดเรื่องรายรับ", stfNote.includes("พบรายการที่น่าจะซ้ำ 2 คู่") && !stfNote.includes("รายรับ"));
  await ds.locator('#tabbar button[data-view="more"]').click();
  await ds.waitForTimeout(300);
  check("รายการซ้ำ (พนักงาน): เมนูเพิ่มเติมมีรายการตรวจรายการซ้ำพร้อมจำนวน แต่ไม่มีการใช้งานของทีม", (await ds.locator('#sheetBody [data-act="dups"]').innerText()).includes("2") && await ds.locator('#sheetBody [data-act="team"]').count() === 0);
  await ds.locator('#sheetBody [data-act="dups"]').click();
  await ds.waitForTimeout(300);
  const stfSheet = await ds.locator("#sheetBody").innerText();
  check("รายการซ้ำ (พนักงาน): เห็น 2 คู่ · ไม่มีปุ่มรวมทีเดียว · ไม่เห็นยอดเงิน", await ds.locator("#sheetBody .dup-card").count() === 2 && await ds.locator("#dupAll").count() === 0 && !stfSheet.includes("฿"));
  const sIdx = await ds.locator("#sheetBody .dup-card").evaluateAll((els) => els.findIndex((e) => e.innerText.includes("WEB-STF-1")));
  const sBtn = ds.locator(`#sheetBody [data-act="dup-merge"][data-i="${sIdx}"]`);
  const s0 = updates.length;
  await sBtn.click(); await ds.waitForTimeout(150);
  check("รายการซ้ำ (พนักงาน): กดรวมครั้งแรกยังไม่บันทึก", updates.length === s0);
  await sBtn.click(); await ds.waitForTimeout(1500);
  const su = updates.slice(s0).filter((u) => u.action === "update");
  check("รายการซ้ำ (พนักงาน): ยกเลิกรายการที่ลงมือ แล้วย้ายห้องและสถานะเข้ารายการ Booking.com พร้อมบอกเซิร์ฟเวอร์ว่ารวมจากรายการไหน", su.length === 2 && su[0].id === "WEB-STF-1" && su[0].fields.status === "ยกเลิก" && su[0].fields.note.includes("รายการซ้ำของ #BDC-9900000001") && su[1].id === "BDC-9900000001" && su[1].merge_from === "WEB-STF-1" && su[1].fields.room_no === "705" && su[1].fields.status === "เข้าพักอยู่");
  check("รายการซ้ำ (พนักงาน): ไม่ส่งยอดเงินจากเครื่องพนักงาน", !["amount", "paid", "pay_status"].some((k) => k in su[1].fields));
  check("รายการซ้ำ (พนักงาน): รวมแล้วเหลือ 1 คู่ และไม่มี JavaScript error", await ds.locator("#sheetBody .dup-card").count() === 1 && dsErr.length === 0);
  if (dsErr.length) console.log(dsErr.join("\n"));
  await ds.close();

  /* ── บัญชีทีมงาน: เจ้าของสร้างบัญชี → พนักงานเข้าด้วยอีเมล → ตั้งรหัสของตัวเอง → เจ้าของปิดรหัสรวม / ออกรหัสใหม่ / ปิด / ลบ ── */
  resetDB(); staleNext = null;
  DB.activity.rows.push({ day: d(0), actor: "staff", who: "Mew", kind: "checkin", n: 2, last: d(0) + "T03:00:00.000Z" }, { day: d(0), actor: "housekeeper", who: "Thunym", kind: "clean", n: 4, last: d(0) + "T04:00:00.000Z" });
  const ow = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "th-TH" })).newPage();
  const owErr = []; ow.on("pageerror", (e) => owErr.push(String(e)));
  await login(ow, "x");
  check("บัญชีทีมงาน: หน้าเข้าระบบเดิมยังใช้ได้ (เจ้าของเว้นอีเมลว่าง) และเมนูซ้ายมีปุ่มบัญชีทีมงาน", await ow.locator('.sidebar [data-act="accounts"]:visible').count() === 1 && await ow.locator('.sidebar [data-act="change-pw"]:visible').count() === 0);
  await ow.locator('.sidebar [data-act="accounts"]').click();
  await ow.waitForSelector("#sheetBody #acName");
  let acTxt = await ow.locator("#sheetBody").innerText();
  check("บัญชีทีมงาน: ยังไม่มีบัญชี → บอกให้เพิ่มคนแรก · รหัสรวมยังใช้ได้และยังปิดไม่ได้", acTxt.includes("ยังไม่มีบัญชีพนักงาน") && acTxt.includes("รหัสรวมของพนักงาน: ยังใช้ได้") && await ow.locator('#sheetBody [data-act="acct-shared"]').isDisabled());
  // ตรวจข้อมูลก่อนส่ง
  const acC0 = ACC.calls.length;
  await ow.locator('#sheetBody [data-act="acct-add"]').click(); await ow.waitForTimeout(200);
  await ow.fill("#acName", "Mew"); await ow.fill("#acEmail", "not-an-email");
  await ow.locator('#sheetBody [data-act="acct-add"]').click(); await ow.waitForTimeout(200);
  check("บัญชีทีมงาน: ชื่อว่างหรืออีเมลผิดรูป ไม่ส่งไปเซิร์ฟเวอร์ และบอกเหตุผล", ACC.calls.slice(acC0).every((c) => c.action !== "useradd") && (await ow.locator("#toast").innerText()).includes("อีเมลไม่ถูกต้อง"));
  await ow.fill("#acEmail", "MEW@Example.com");
  await ow.locator('#sheetBody [data-act="acct-add"]').click();
  await ow.waitForSelector("#sheetBody #acctMsg");
  const mewTemp = ACC.users[0].password;
  const acMsg = await ow.inputValue("#acctMsg");
  acTxt = await ow.locator("#sheetBody").innerText();
  check("บัญชีทีมงาน: สร้างแล้วได้ข้อความพร้อมส่ง มีลิงก์ อีเมลตัวเล็ก และรหัสชั่วคราว", acMsg.includes("/admin/") && acMsg.includes("อีเมล: mew@example.com") && acMsg.includes("รหัสชั่วคราว: " + mewTemp) && acTxt.includes("แสดงครั้งเดียว"));
  check("บัญชีทีมงาน: รายชื่อแสดง Mew · เจ้าหน้าที่ · ยังไม่ได้ตั้งรหัสของตัวเอง · ยังไม่เคยเข้า", acTxt.includes("Mew") && acTxt.includes("mew@example.com · เจ้าหน้าที่") && acTxt.includes("ยังไม่ได้ตั้งรหัสของตัวเอง") && acTxt.includes("ยังไม่เคยเข้า"));
  await ow.fill("#acName", "Mew สอง"); await ow.fill("#acEmail", "mew@example.com");
  await ow.locator('#sheetBody [data-act="acct-add"]').click(); await ow.waitForTimeout(300);
  check("บัญชีทีมงาน: อีเมลซ้ำ → บอกว่ามีบัญชีอยู่แล้ว ไม่สร้างซ้ำ", (await ow.locator("#toast").innerText()).includes("อีเมลนี้มีบัญชีอยู่แล้ว") && ACC.users.length === 1);

  // พนักงาน (มือถือ): เข้าด้วยอีเมล + รหัสชั่วคราว → ต้องตั้งรหัสของตัวเองก่อน
  const mw = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "th-TH", hasTouch: true })).newPage();
  const mwErr = []; mw.on("pageerror", (e) => mwErr.push(String(e)));
  await mw.goto("http://127.0.0.1:8899/admin/");
  await mw.waitForSelector("#emailInput", { state: "visible" });
  check("เข้าด้วยอีเมล: หน้าเข้าระบบมีช่องอีเมลพร้อมป้ายและคำอธิบายสำหรับเจ้าของ · ไม่มีเลื่อนแนวนอน", (await mw.locator('label[for="emailInput"]').innerText()) === "อีเมล" && (await mw.locator("#emailHelp").innerText()).includes("เจ้าของ") && await mw.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.activeElement.id === "emailInput"));
  await mw.fill("#emailInput", "Mew@example.com"); await mw.fill("#passInput", "wrong-password");
  await mw.click("#loginBtn"); await mw.waitForTimeout(400);
  check("เข้าด้วยอีเมล: รหัสผิด → บอกว่าอีเมลหรือรหัสผ่านไม่ถูกต้อง และยังอยู่หน้าเข้าระบบ", (await mw.locator("#loginErr").innerText()) === "อีเมลหรือรหัสผ่านไม่ถูกต้อง" && await mw.locator("#appView:visible").count() === 0);
  await mw.fill("#passInput", mewTemp);
  await mw.click("#loginBtn");
  await mw.waitForSelector("#pwView", { state: "visible" });
  const pwS1 = await mw.evaluate(() => ({ app: getComputedStyle(document.getElementById("appView")).display, tab: getComputedStyle(document.getElementById("tabbar")).display, title: document.getElementById("pwTitle").innerText, sub: document.getElementById("pwSub").innerText, cur: document.getElementById("pwCur").value, cancel: document.getElementById("pwCancel").innerText, key: localStorage.getItem("hoh-admin-key") || "", noScroll: document.documentElement.scrollWidth <= innerWidth }));
  check("ตั้งรหัสครั้งแรก: เข้าแอปยังไม่ได้ ต้องตั้งรหัสก่อน · รหัสชั่วคราวเติมให้แล้ว · ปุ่มรองคือออกจากระบบ", pwS1.app === "none" && pwS1.tab === "none" && pwS1.title === "ตั้งรหัสผ่านของคุณ" && pwS1.sub.includes("Mew") && pwS1.cur === mewTemp && pwS1.cancel === "ออกจากระบบ" && pwS1.noScroll);
  check("ตั้งรหัสครั้งแรก: เครื่องเก็บโทเค็นเซสชัน ไม่ได้เก็บรหัสผ่าน", /^s_/.test(pwS1.key) && pwS1.key !== mewTemp);
  await mw.fill("#pwNew", "short"); await mw.fill("#pwNew2", "short"); await mw.click("#pwBtn"); await mw.waitForTimeout(200);
  const pwE1 = await mw.locator("#pwErr").innerText();
  await mw.fill("#pwNew", "my-own-pass-1"); await mw.fill("#pwNew2", "my-own-pass-2"); await mw.click("#pwBtn"); await mw.waitForTimeout(200);
  const pwE2 = await mw.locator("#pwErr").innerText();
  check("ตั้งรหัสครั้งแรก: รหัสสั้นเกิน / สองช่องไม่ตรงกัน → บอกเหตุผล ไม่ส่งไปเซิร์ฟเวอร์", pwE1.includes("อย่างน้อย 8 ตัว") && pwE2.includes("ไม่ตรงกัน") && !ACC.calls.some((c) => c.action === "password"));
  await mw.fill("#pwNew2", "my-own-pass-1"); await mw.click("#pwBtn");
  await mw.waitForSelector("#appView", { state: "visible" }); await mw.waitForTimeout(400);
  check("ตั้งรหัสครั้งแรก: บันทึกแล้วเข้าแอปได้ทันที และรหัสบนเซิร์ฟเวอร์เปลี่ยนจริง", ACC.users[0].password === "my-own-pass-1" && ACC.users[0].must_change === false && await mw.locator("#pwView:visible").count() === 0 && (await mw.locator("#toast").innerText()).includes("ตั้งรหัสผ่านใหม่แล้ว"));
  check("บัญชีรายคน: มุมจอแสดงชื่อคนที่เข้าอยู่ (Mew · เจ้าหน้าที่) และไม่เห็นเมนูการเงิน", (await mw.locator("#userRole").textContent()) === "Mew · เจ้าหน้าที่" && (await mw.locator("#userAvatar").textContent()) === "M" && await mw.locator('.nav a[data-view="money"].hide').count() === 1);
  await mw.locator('#tabbar button[data-view="more"]').click(); await mw.waitForTimeout(300);
  check("เมนูเพิ่มเติม: บรรทัดบนบอกว่าเครื่องนี้เข้าอยู่ในฐานะใคร (Mew · เจ้าหน้าที่)", (await mw.locator("#moreWho").innerText()) === "เข้าอยู่ในฐานะ: Mew · เจ้าหน้าที่");
  check("บัญชีรายคน: เมนูเพิ่มเติมมีเปลี่ยนรหัสผ่าน แต่ไม่มีบัญชีทีมงาน", await mw.locator('#sheetBody [data-act="change-pw"]').count() === 1 && await mw.locator('#sheetBody [data-act="accounts"]').count() === 0);
  await mw.locator('#sheetBody [data-act="change-pw"]').click();
  await mw.waitForSelector("#pwView", { state: "visible" });
  const pwS2 = await mw.evaluate(() => ({ title: document.getElementById("pwTitle").innerText, cur: document.getElementById("pwCur").value, cancel: document.getElementById("pwCancel").innerText }));
  await mw.click("#pwCancel"); await mw.waitForSelector("#appView", { state: "visible" });
  check("เปลี่ยนรหัสเอง: ช่องรหัสปัจจุบันว่าง (ไม่จำรหัสไว้) และกดยกเลิกกลับเข้าแอปได้", pwS2.title === "เปลี่ยนรหัสผ่าน" && pwS2.cur === "" && pwS2.cancel === "ยกเลิก" && await mw.locator("#appView:visible").count() === 1);
  await mw.reload(); await mw.waitForSelector("#appView", { state: "visible" }); await mw.waitForTimeout(300);
  check("บัญชีรายคน: เปิดหน้าใหม่ยังอยู่ในระบบ ไม่ถามรหัสอีก", await mw.locator("#pwView:visible").count() === 0 && (await mw.locator("#userRole").textContent()) === "Mew · เจ้าหน้าที่");

  // เครื่องที่เข้าด้วยรหัสรวม (ยังใช้ได้อยู่)
  const shd = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "th-TH" })).newPage();
  await login(shd, "staffpass");
  await shd.locator('#tabbar button[data-view="more"]').click(); await shd.waitForTimeout(300);
  check("เมนูเพิ่มเติม (รหัสรวม): บอกว่าเข้าอยู่ในฐานะเจ้าหน้าที่ และไม่มีเมนูบัญชีทีมงาน", (await shd.locator("#moreWho").innerText()) === "เข้าอยู่ในฐานะ: เจ้าหน้าที่" && await shd.locator('#sheetBody [data-act="accounts"]').count() === 0);
  await shd.locator("#sheetClose").click(); await shd.waitForTimeout(200);
  check("รหัสรวม: ยังเข้าได้ และป้ายเขียนว่า เจ้าหน้าที่ (ไม่มีชื่อ) · ไม่มีปุ่มเปลี่ยนรหัสผ่าน", (await shd.locator("#userRole").textContent()) === "เจ้าหน้าที่" && await shd.evaluate(() => !me()));

  // เจ้าของ: Mew ตั้งรหัสแล้ว → ปิดรหัสรวมได้ (กดสองครั้ง)
  await ow.locator("#sheetClose").click(); await ow.waitForTimeout(200);
  await ow.locator('.sidebar [data-act="accounts"]').click(); await ow.waitForSelector("#sheetBody .acct");
  acTxt = await ow.locator("#sheetBody").innerText();
  check("บัญชีทีมงาน: Mew ตั้งรหัสแล้ว → สถานะใช้งานอยู่ มีเวลาเข้าล่าสุด และไม่แสดงรหัสชั่วคราวอีก", acTxt.includes("ใช้งานอยู่") && acTxt.includes("เข้าล่าสุด") && await ow.locator("#acctMsg").count() === 0 && !acTxt.includes(mewTemp));
  const shBtn = ow.locator('#sheetBody [data-act="acct-shared"]');
  await shBtn.click(); await ow.waitForTimeout(150);
  check("ปิดรหัสรวม: กดครั้งแรกยังไม่ปิด (ต้องยืนยัน)", ACC.sharedOff === false && (await shBtn.innerText()).includes("แตะอีกครั้ง"));
  await shBtn.click(); await ow.waitForTimeout(500);
  check("ปิดรหัสรวม: ยืนยันแล้วปิดจริง และหน้าจอบอกว่าปิดแล้ว", ACC.sharedOff === true && (await ow.locator("#sheetBody").innerText()).includes("รหัสรวมของพนักงาน: ปิดแล้ว"));
  await shd.evaluate(() => doRefresh()); await shd.waitForSelector("#loginView", { state: "visible" });
  check("ปิดรหัสรวม: เครื่องที่เข้าด้วยรหัสรวมหลุดกลับหน้าเข้าระบบ · บัญชีรายคนยังใช้ได้", await shd.locator("#appView:visible").count() === 0 && (await mw.evaluate(() => reload())) === "ok");
  await shd.fill("#passInput", "staffpass"); await shd.click("#loginBtn"); await shd.waitForTimeout(400);
  check("ปิดรหัสรวม: รหัสรวมเข้าไม่ได้ และคำแนะนำบอกให้ใส่อีเมล", (await shd.locator("#loginErr").innerText()).includes("ใส่อีเมลด้วย") && await shd.locator("#appView:visible").count() === 0);
  await shd.close();

  // ประวัติและสรุปการใช้งานบอกชื่อคน
  await ow.locator("#sheetClose").click(); await ow.waitForTimeout(200);
  await ow.evaluate(() => openTeam()); await ow.waitForTimeout(300);
  const teamTxt = await ow.locator("#sheetBody").innerText();
  check("การใช้งานของทีม: มีตารางรายคน (Mew · Thunym) และแถวรหัสรวมสำหรับงานที่ไม่รู้ว่าใครกด", teamTxt.includes("รายคน") && /Mew\s+2\s+2/.test(teamTxt) && /Thunym\s+4\s+4/.test(teamTxt) && teamTxt.includes("รหัสรวม (ไม่รู้ว่าใคร)"));
  const audName = await ow.evaluate(() => [actorName({ actor: "staff", who: "Mew" }), actorName({ actor: "staff", who: "" }), actorName({ actor: "housekeeper" })].join("|"));
  check("ประวัติการแก้: มีชื่อคนกดเมื่อมาจากบัญชีรายคน ไม่มีชื่อก็บอกบทบาท", audName === "Mew|พนักงาน|แม่บ้าน");

  // ออกรหัสใหม่ → เครื่องของ Mew หลุด ต้องเข้าด้วยรหัสชั่วคราวใหม่
  await ow.locator("#sheetClose").click(); await ow.waitForTimeout(200);
  await ow.locator('.sidebar [data-act="accounts"]').click(); await ow.waitForSelector("#sheetBody .acct");
  const rsBtn = ow.locator('#sheetBody [data-act="acct-reset"]');
  await rsBtn.click(); await ow.waitForTimeout(150);
  check("ออกรหัสใหม่: กดครั้งแรกยังไม่เปลี่ยน (ต้องยืนยัน)", ACC.users[0].password === "my-own-pass-1");
  await rsBtn.click(); await ow.waitForSelector("#sheetBody #acctMsg");
  const mewTemp2 = ACC.users[0].password;
  check("ออกรหัสใหม่: ได้รหัสชั่วคราวใหม่ในข้อความพร้อมส่ง และสถานะกลับเป็นยังไม่ได้ตั้งรหัส", mewTemp2 !== "my-own-pass-1" && (await ow.inputValue("#acctMsg")).includes(mewTemp2) && (await ow.locator("#sheetBody .acct").innerText()).includes("ยังไม่ได้ตั้งรหัสของตัวเอง"));
  await mw.evaluate(() => doRefresh()); await mw.waitForSelector("#loginView", { state: "visible" });
  check("ออกรหัสใหม่: เครื่องเดิมของ Mew หลุดออก · หน้าเข้าระบบจำอีเมลไว้ให้ ไม่จำรหัส", (await mw.inputValue("#emailInput")) === "mew@example.com" && (await mw.inputValue("#passInput")) === "" && await mw.evaluate(() => !localStorage.getItem("hoh-admin-key")));

  // ปิดบัญชี → เข้าไม่ได้ · ลบได้เฉพาะบัญชีที่ปิดแล้ว (กดสองครั้ง)
  check("ปิดบัญชี: บัญชีที่ยังเปิดอยู่ไม่มีปุ่มลบ", await ow.locator('#sheetBody [data-act="acct-del"]').count() === 0);
  await ow.locator('#sheetBody [data-act="acct-toggle"]').click(); await ow.waitForTimeout(500);
  check("ปิดบัญชี: สถานะเป็นปิดอยู่ และมีปุ่มเปิดบัญชีกับลบ", ACC.users[0].active === false && (await ow.locator("#sheetBody .acct").innerText()).includes("ปิดอยู่") && (await ow.locator('#sheetBody [data-act="acct-toggle"]').innerText()) === "เปิดบัญชี" && await ow.locator('#sheetBody [data-act="acct-del"]').count() === 1);
  await mw.fill("#passInput", mewTemp2); await mw.click("#loginBtn"); await mw.waitForTimeout(400);
  check("ปิดบัญชี: เข้าด้วยอีเมลและรหัสที่ถูกต้องก็เข้าไม่ได้", (await mw.locator("#loginErr").innerText()) === "อีเมลหรือรหัสผ่านไม่ถูกต้อง");
  const delBtn = ow.locator('#sheetBody [data-act="acct-del"]');
  await delBtn.click(); await ow.waitForTimeout(150);
  check("ลบบัญชี: กดครั้งแรกยังไม่ลบ", ACC.users.length === 1);
  await delBtn.click(); await ow.waitForTimeout(500);
  check("ลบบัญชี: ยืนยันแล้วบัญชีหายจากรายชื่อ", ACC.users.length === 0 && (await ow.locator("#sheetBody").innerText()).includes("ยังไม่มีบัญชีพนักงาน"));
  check("บัญชีทีมงาน: รหัสผ่านไม่ถูกเก็บในเครื่องหรือแคชข้อมูล", await ow.evaluate((t) => !JSON.stringify(Object.assign({}, localStorage, sessionStorage)).includes(t), mewTemp2));
  check("ไม่มี JavaScript error ในระบบบัญชีทีมงาน", owErr.length === 0 && mwErr.length === 0);
  if (owErr.length || mwErr.length) console.log(owErr.concat(mwErr).join("\n"));
  ACC.sharedOff = false;
  await mw.close();

  /* ── บทบาทแม่บ้าน: เจ้าของสร้างบัญชีแม่บ้าน → แม่บ้านเห็นเฉพาะห้องที่ต้องทำกับแผนแม่บ้าน ไม่มีชื่อแขก · หน้าเข้าระบบสองภาษา ── */
  resetDB(); staleNext = null;
  DB.rooms.find((r) => r.room === "705").clean = "รอทำความสะอาด";
  await ow.locator("#sheetClose").click().catch(() => {}); await ow.waitForTimeout(200);
  await ow.locator('.sidebar [data-act="accounts"]').click(); await ow.waitForSelector("#sheetBody #acRole");
  check("บัญชีทีมงาน: เลือกบทบาทได้ 3 แบบ (เจ้าหน้าที่ · ผู้ช่วยเจ้าหน้าที่ · แม่บ้าน) พร้อมคำอธิบายว่าเห็นอะไร", (await ow.locator("#acRole option").allInnerTexts()).join("|") === "เจ้าหน้าที่ · ทุกเมนูยกเว้นการเงิน|ผู้ช่วยเจ้าหน้าที่ · ดูได้เท่าเจ้าหน้าที่ แต่แก้ไขไม่ได้|แม่บ้าน · เห็นเฉพาะห้องที่ต้องทำและแผนแม่บ้าน ไม่เห็นชื่อแขก");
  await ow.fill("#acName", "Thunym"); await ow.fill("#acEmail", "thunym@example.com"); await ow.selectOption("#acRole", "housekeeper");
  await ow.locator('#sheetBody [data-act="acct-add"]').click(); await ow.waitForSelector("#sheetBody #acctMsg");
  const hkUser = ACC.users.find((u) => u.email === "thunym@example.com"), hkTemp = hkUser.password;
  check("บัญชีทีมงาน: สร้างบัญชีแม่บ้านแล้วรายชื่อบอกบทบาท และมีปุ่มเปลี่ยนเป็นเจ้าหน้าที่", hkUser.role === "housekeeper" && (await ow.locator("#sheetBody .acct").innerText()).includes("thunym@example.com · แม่บ้าน") && (await ow.locator('#sheetBody [data-act="acct-role"]').allInnerTexts()).join("|") === "เปลี่ยนเป็นเจ้าหน้าที่|เปลี่ยนเป็นผู้ช่วยเจ้าหน้าที่");

  // เครื่องของแม่บ้านตั้งภาษาอังกฤษ → หน้าเข้าระบบเป็นอังกฤษเอง และสลับเป็นไทยได้
  const hkc = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-US", hasTouch: true });
  const hp = await hkc.newPage();
  const hpErr = []; hp.on("pageerror", (e) => hpErr.push(String(e)));
  await hp.goto("http://127.0.0.1:8899/admin/");
  await hp.waitForSelector("#emailInput", { state: "visible" }); await hp.waitForTimeout(200);
  const en1 = await hp.evaluate(() => ({ t: document.getElementById("loginTitle").innerText, e: document.getElementById("emailLbl").innerText, b: document.getElementById("loginBtn").innerText, ph: document.getElementById("passInput").placeholder, sw: document.querySelector("#loginView [data-auth-lang]").innerText, thai: /[฀-๿]/.test(document.querySelector("#loginView .login-card").innerText.replace("ภาษาไทย", "")), w: document.documentElement.scrollWidth <= innerWidth }));
  check("หน้าเข้าระบบ: เครื่องภาษาอังกฤษได้หน้าอังกฤษทั้งหน้า และมีปุ่มสลับเป็นภาษาไทย", en1.t === "Back office sign in" && en1.e === "Email" && en1.b === "Sign in" && en1.ph === "Password" && en1.sw === "ภาษาไทย" && !en1.thai && en1.w);
  await hp.locator("#loginView [data-auth-lang]").click(); await hp.waitForTimeout(150);
  const th1 = await hp.evaluate(() => document.getElementById("loginBtn").innerText + "|" + document.querySelector("#loginView [data-auth-lang]").innerText);
  await hp.locator("#loginView [data-auth-lang]").click(); await hp.waitForTimeout(150);
  check("หน้าเข้าระบบ: กดสลับเป็นไทยและกลับเป็นอังกฤษได้", th1 === "เข้าสู่ระบบ|English" && (await hp.locator("#loginBtn").innerText()) === "Sign in");
  await hp.fill("#emailInput", "thunym@example.com"); await hp.fill("#passInput", "bad-guess"); await hp.click("#loginBtn"); await hp.waitForTimeout(400);
  check("หน้าเข้าระบบ (อังกฤษ): รหัสผิดบอกเป็นอังกฤษ", (await hp.locator("#loginErr").innerText()) === "Wrong email or password");
  await hp.fill("#passInput", hkTemp); await hp.click("#loginBtn");
  await hp.waitForSelector("#pwView", { state: "visible" }); await hp.waitForTimeout(200);
  const pwEn = await hp.evaluate(() => ({ t: document.getElementById("pwTitle").innerText, cur: document.getElementById("pwCurLbl").innerText, btn: document.getElementById("pwBtn").innerText, out: document.getElementById("pwCancel").innerText, thai: /[฀-๿]/.test(document.querySelector("#pwView .login-card").innerText.replace("ภาษาไทย", "")) }));
  await hp.fill("#pwNew", "abc"); await hp.fill("#pwNew2", "abc"); await hp.click("#pwBtn"); await hp.waitForTimeout(150);
  const pwEnErr = await hp.locator("#pwErr").innerText();
  check("ตั้งรหัสครั้งแรก (อังกฤษ): หน้า ป้าย ปุ่ม และข้อความผิดพลาดเป็นอังกฤษ", pwEn.t === "Set your password" && pwEn.cur === "Temporary password you received" && pwEn.btn === "Save new password" && pwEn.out === "Sign out" && !pwEn.thai && pwEnErr.includes("at least 8 characters"));
  await hp.fill("#pwNew", "hk-own-pass-9"); await hp.fill("#pwNew2", "hk-own-pass-9"); await hp.click("#pwBtn");
  await hp.waitForSelector("#appView", { state: "visible" }); await hp.waitForTimeout(500);
  const hk1 = await hp.evaluate(() => {
    const vis = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden");
    return {
      mode: document.body.classList.contains("hk-mode"), title: document.getElementById("vTitle").innerText, role: document.getElementById("userRole").textContent,
      tabs: vis("#tabbar button").map((b) => b.dataset.view).join(","), tabTxt: vis("#tabbar button").map((b) => b.innerText.replace(/\d+/g, "").trim()).join("|"), tabIcons: ["today", "plan"].map((v) => document.querySelector(`#tabbar button[data-view="${v}"] .ic`).dataset.cur).join(","),
      tiles: vis("#tiles .tile").length, queue: vis("#queue").length, orders: vis("#ordersCard").length, search: vis(".vhead .search").length, add: vis("#newBtn").length,
      hkCard: vis("#g-dirty").length, hkRooms: vis("#hkList .hk-card").map((c) => c.innerText.replace(/\s+/g, " ")).join(" / "), hkN: vis("#hkList .hk-card:not(.pending)").length, badge: document.getElementById("tabTodayB").textContent,
      names: /Okafor|Lee|Chao|Somchai|Watanabe/.test(document.body.innerText), data: /Okafor|Lee|Chao|Somchai|Watanabe|08\d{8}/.test(JSON.stringify(BOOKINGS)),
      lang: hkLang, w: document.documentElement.scrollWidth <= innerWidth,
    };
  });
  check("แม่บ้าน: เข้าแล้วเป็นโหมดแม่บ้าน หัวข้อและป้ายเป็นอังกฤษตามเครื่อง ชื่อมุมจอบอกบทบาท", hk1.mode && hk1.title === "Rooms to clean today" && hk1.role === "Thunym · Housekeeper" && hk1.lang === "en" && hk1.w);
  check("แม่บ้าน: แถบล่างเหลือ 3 ปุ่ม (ห้อง · แผนแม่บ้าน · เพิ่มเติม)", hk1.tabs === "today,plan,more" && hk1.tabTxt === "To clean|Plan|More" && hk1.tabIcons === "broom,calendar");
  check("แม่บ้าน: หน้าแรกมีแต่การ์ดแม่บ้าน — ไม่มีตัวเลขสรุป คิวงาน รูมเซอร์วิส ช่องค้นหา หรือปุ่มจองใหม่", hk1.hkCard === 1 && hk1.tiles === 0 && hk1.queue === 0 && hk1.orders === 0 && hk1.search === 0 && hk1.add === 0);
  check("แม่บ้าน: เห็นห้อง 705 รอทำความสะอาด และป้ายแดงนับเฉพาะห้องที่ต้องทำ", hk1.hkRooms.includes("705") && hk1.hkN >= 1 && hk1.badge === String(hk1.hkN));
  check("แม่บ้าน: ไม่มีชื่อแขกหรือเบอร์โทรทั้งบนจอและในข้อมูลที่เครื่องได้รับ", !hk1.names && !hk1.data);
  // เปิดหน้าอื่นไม่ได้ (พิมพ์ลิงก์เอง / คีย์ลัด)
  const guard = await hp.evaluate(() => { const out = []; for (const v of ["bookings", "timeline", "rooms", "orders", "calendar", "money"]) { go(v); out.push(state.view); } go("plan"); out.push(state.view); go("today"); return out.join(","); });
  await hp.keyboard.press("n"); await hp.waitForTimeout(200);
  check("แม่บ้าน: เปิดหน้ารายการจอง ไทม์ไลน์ ผังห้อง รูมเซอร์วิส ปฏิทิน การเงินไม่ได้ · กด N ไม่เปิดฟอร์มจอง", guard === "today,today,today,today,today,today,plan" && await hp.locator("#sheet.on").count() === 0);
  // แผ่นห้อง: มีแค่ปุ่มสะอาดแล้ว + บันทึกของห้อง
  // หน้าตาหน้าแรกของแม่บ้าน: ตัวเลขของวันนี้ · ปุ่มสะอาดแล้วอยู่แถวเดียวกับเลขห้อง · หัวการ์ดเดิม (ปุ่มภาษา/แผนล่วงหน้า) ไม่แสดง
  const hkUi = await hp.evaluate(() => {
    const vis = (el) => !!el && el.getClientRects().length > 0, mid = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
    const c = document.querySelector("#hkList .hk-card:not(.pending)"), btn = c.querySelector(".hk-done").getBoundingClientRect();
    return { sum: [...document.querySelectorAll("#hkList .hk-sum b")].map((b) => b.textContent).join("/"), sumLbl: [...document.querySelectorAll("#hkList .hk-sum span")].map((b) => b.textContent).join("|"), n: document.querySelectorAll("#hkList .hk-card:not(.pending)").length,
      sameRow: Math.abs(mid(c.querySelector(".hk-no")) - mid(c.querySelector(".hk-done"))) < 14, btnH: Math.round(btn.height), right: btn.right <= innerWidth,
      head: vis(document.querySelector("#g-dirty .card-h")), add: vis(document.querySelector('#hkList .hk-add[data-act="hk-toggle"]')), flagHidden: document.getElementById("hkFlag").classList.contains("hide") };
  });
  check("แม่บ้าน: หน้าแรกมีตัวเลขของวันนี้ 3 ตัว (รอทำ · ออกวันนี้ · เข้าวันนี้) และตัวแรกตรงกับจำนวนห้องในรายการ", hkUi.sumLbl === "To clean|Out today|In today" && hkUi.sum.split("/").length === 3 && hkUi.sum.split("/")[0] === String(hkUi.n));
  check("แม่บ้าน: ปุ่ม Cleaned อยู่แถวเดียวกับเลขห้อง สูงพอให้นิ้วกด และไม่ล้นจอ", hkUi.sameRow && hkUi.btnH >= 44 && hkUi.right);
  check("แม่บ้าน: ไม่มีหัวการ์ดเดิม (ปุ่มภาษา · แผนล่วงหน้า) · ปุ่มแจ้งห้องเพิ่มอยู่ท้ายรายการ", !hkUi.head && hkUi.add && hkUi.flagHidden);
  await hp.locator("#hkList .hk-add").click(); await hp.waitForTimeout(200);
  check("แม่บ้าน: กดแจ้งห้องเพิ่ม → เห็นตารางเลขห้องให้แตะ", await hp.locator("#hkFlag .hk-clean button").first().isVisible());
  check("แตะ 2 ครั้งเร็ว ๆ ไม่ทำให้จอซูม (touch-action: manipulation) และหน้ายังยอมให้ซูมด้วยสองนิ้ว", await hp.evaluate(() => getComputedStyle(document.documentElement).touchAction === "manipulation" && !/user-scalable\s*=\s*no|maximum-scale\s*=\s*1/.test(document.querySelector('meta[name="viewport"]').content)));
  // แตะครั้งแรก = รอยืนยัน: ข้อความต้องอยู่ในปุ่ม ไม่ล้นขอบ (เดิม "Tap again to confirm" ยาว 3 บรรทัดล้นปุ่มสูง 44px)
  const u0 = updates.length;
  await hp.locator("#hkFlag .hk-clean button").first().click(); await hp.waitForTimeout(200);
  const armed = await hp.evaluate(() => { const b = document.querySelector("#hkFlag .hk-clean button[data-armed]"); if (!b) return null; const r = b.getBoundingClientRect(), s = b.querySelector("small").getBoundingClientRect(); return { txt: b.innerText.replace(/\s+/g, " "), fits: s.top >= r.top && s.bottom <= r.bottom && s.left >= r.left - 1 && s.right <= r.right + 1 }; });
  check("แม่บ้าน: แจ้งห้อง แตะครั้งแรกยังไม่บันทึก ขึ้น Tap again และข้อความไม่ล้นปุ่ม", !!armed && /Tap again$/.test(armed.txt) && armed.fits && updates.length === u0);
  await hp.waitForTimeout(3200);
  await hp.locator("#hkList .hk-add").click(); await hp.waitForTimeout(150);
  // ห้องที่แขกคนล่าสุดพัก 5 คืนขึ้นไป → มีป้ายตรวจละเอียดในรายการห้องที่ต้องทำ (4 คืนไม่ขึ้น)
  const hkDeep = await hp.evaluate(() => {
    const no = (document.querySelector("#hkList .hk-card:not(.pending)") || { dataset: {} }).dataset.no, row = () => (document.querySelector(`#hkList .hk-card[data-no="${no}"]`) || { innerText: "" }).innerText.replace(/\s+/g, " ");
    const b = { id: "T-DEEP", source: "", name: "", checkin: addDays(TODAY, -6), checkout: addDays(TODAY, -1), nights: "5", guests: "2", rooms: 1, phone: "", amount: "", status: "เช็คเอาต์แล้ว", note: "", created: "", room_no: no, paid: "", pay_status: "" };
    BOOKINGS.push(b); renderHK(); const five = row();
    b.checkin = addDays(TODAY, -5); renderHK(); const four = row();
    BOOKINGS.splice(BOOKINGS.indexOf(b), 1); renderHK();
    return { five, four };
  });
  check("แม่บ้าน: ห้องที่แขกเพิ่งออกพัก 5 คืนขึ้นไปมีป้าย Deep check พร้อมจำนวนคืน · พัก 4 คืนไม่ขึ้น", /Deep check 5 nights/.test(hkDeep.five) && !/Deep check/.test(hkDeep.four));
  // ห้องออกวันนี้ที่ยังไม่ได้กดเช็คเอาต์: อยู่ในแผนของวันเป็นการ์ดในกลุ่มเดียวกับห้องรอทำ (ธ.ค. 2569 เจ้าของ: หน้าจอจริงไม่เหมือนคู่มือ เพราะห้องยังไม่ถูกกดเช็คเอาต์)
  const hkLater = await hp.evaluate(() => {
    const mk = (id, no, ci, co, st) => ({ id, source: "", name: "", checkin: addDays(TODAY, ci), checkout: addDays(TODAY, co), nights: String(co - ci), guests: "", rooms: 1, phone: "", amount: "", status: st, note: "", created: "", room_no: no, paid: "", pay_status: "" });
    const free = ROOMS.map((r) => r.no).filter((no) => !roomBookings(no).length && CLEAN[no] !== "dirty");
    const add = [mk("T-L1", free[0], -6, 0, "เข้าพักอยู่"), mk("T-L2", free[1], -1, 0, "เข้าพักอยู่"), mk("T-L3", free[1], 0, 2, "ยืนยันแล้ว")];
    add.forEach((b) => BOOKINGS.push(b)); renderHK();
    const all = [...document.querySelectorAll("#hkList .hk-card")];
    const cards = all.filter((c) => c.classList.contains("pending")).map((c) => ({ no: c.dataset.no, rush: c.classList.contains("urgent"), txt: c.innerText.replace(/\s+/g, " "), btn: c.querySelector(".hk-done").innerText.trim(), act: c.querySelector(".hk-done").dataset.act, tile: getComputedStyle(c.querySelector(".hk-no")).backgroundColor + "/" + getComputedStyle(c.querySelector(".hk-no")).color, btnBg: getComputedStyle(c.querySelector(".hk-done")).backgroundColor, h: Math.round(c.querySelector(".hk-done").getBoundingClientRect().height), right: c.querySelector(".hk-done").getBoundingClientRect().right <= innerWidth, sec: (() => { let p = c.previousElementSibling; while (p && !p.classList.contains("hk-sec")) p = p.previousElementSibling; return p ? p.innerText.replace(/\s+/g, " ").trim().replace(/\s*\d+$/, "") : ""; })() }));
    return { free: free.slice(0, 2), cards, chips: document.querySelectorAll("#hkList .hk-later").length, sumN: document.querySelector("#hkList .hk-sum b").textContent, ready: all.length - cards.length, badge: document.getElementById("tabTodayB").textContent, empty: document.querySelectorAll("#hkList .q-empty").length, ids: add.map((b) => b.id) };
  });
  const lFirst = hkLater.cards.find((c) => c.no === hkLater.free[1]) || {}, lPlain = hkLater.cards.find((c) => c.no === hkLater.free[0]) || {};
  check("แม่บ้าน: ห้องออกวันนี้ที่ยังไม่เช็คเอาต์ เป็นการ์ดในแผนของวัน · ห้องที่มีแขกใหม่เข้าวันเดียวกันอยู่กลุ่ม Clean first ที่เหลืออยู่กลุ่ม Can wait", hkLater.chips === 0 && lFirst.rush && lFirst.sec === "Clean first" && /Guest arrives today/.test(lFirst.txt) && lPlain.rush === false && lPlain.sec === "Can wait" && hkLater.cards.every((c) => /Guest not checked out yet/.test(c.txt)));
  check("แม่บ้าน: การ์ดห้องที่ยังไม่เช็คเอาต์มีปุ่ม Guest left (ไม่ใช่ Cleaned) สูงพอให้นิ้วกด ไม่ล้นจอ · แขกพัก 6 คืนมีป้าย Deep check", hkLater.cards.length >= 2 && hkLater.cards.every((c) => c.btn === "Guest left" && c.act === "clean-flag" && c.h >= 44 && c.right) && /Deep check 6 nights/.test(lPlain.txt) && !/Deep check/.test(lFirst.txt));
  check("แม่บ้าน: การ์ดห้องที่ยังไม่เช็คเอาต์ใช้สีเข้ม ตัวเลขขาว (ทำก่อน = แดง · ที่เหลือ = ม่วง) และปุ่ม Guest left มีสีพื้นม่วงอ่อน ไม่ใช่ขาว", lFirst.tile === "rgb(214, 69, 69)/rgb(255, 255, 255)" && lPlain.tile === "rgb(124, 92, 214)/rgb(255, 255, 255)" && lFirst.btnBg === "rgb(238, 233, 251)");
  check("แม่บ้าน: ตัวเลข To clean และป้ายแดงนับเฉพาะห้องที่แจ้งรอทำแล้ว ไม่รวมห้องที่ยังไม่เช็คเอาต์ · ไม่มีข้อความว่าไม่มีห้องรอทำ", hkLater.sumN === String(hkLater.ready) && (hkLater.badge || "0") === String(hkLater.ready) && hkLater.empty === 0);
  await hp.locator(`#hkList .hk-card.pending[data-no="${hkLater.free[1]}"] .hk-no`).click(); await hp.waitForTimeout(300);
  const laterSheet = await hp.evaluate(() => ({ on: document.getElementById("sheet").classList.contains("on"), sub: document.getElementById("sheetSub").innerText, title: document.getElementById("sheetTitle").innerText, acts: [...document.querySelectorAll("#sheetBody [data-act], #sheetFoot [data-act]")].map((b) => b.dataset.act).join(",") }));
  check("แม่บ้าน: แตะการ์ดห้องนั้น → เปิดแผ่นห้อง (แจ้งรอทำความสะอาด · บันทึกของห้อง) ไม่เปิดข้อมูลการจอง", laterSheet.on && laterSheet.acts === "clean-flag,save-room-note,close-sheet");
  check("แม่บ้าน: แผ่นห้องของห้องนั้นบอกว่าออกวันนี้ มีแขกใหม่เข้าวันนี้ และเรียกเตียงแบบเดียวกับรายการ", /Checks out today/.test(laterSheet.sub) && /Guest arrives today/.test(laterSheet.sub) && /Double bed|Twin beds/.test(laterSheet.title));
  await hp.locator("#sheetClose").click(); await hp.waitForTimeout(200);
  // กด Guest left 2 ครั้ง → ห้องเข้ารายการรอทำ (ปุ่มเปลี่ยนเป็น Cleaned) · ครั้งแรกยังไม่บันทึก
  const lu0 = updates.length, leftBtn = hp.locator(`#hkList .hk-card.pending[data-no="${hkLater.free[1]}"] .hk-left`);
  await leftBtn.click(); await hp.waitForTimeout(200);
  const leftArmed = { txt: (await leftBtn.innerText()).trim(), sent: updates.length - lu0, sheet: await hp.evaluate(() => document.getElementById("sheet").classList.contains("on")) };
  await leftBtn.click(); await hp.waitForTimeout(900);
  const lu = updates.slice(lu0), leftNow = await hp.evaluate((no) => { const c = document.querySelector(`#hkList .hk-card[data-no="${no}"]`); return c ? { pending: c.classList.contains("pending"), act: c.querySelector(".hk-done").dataset.act, txt: c.innerText.replace(/\s+/g, " ") } : {}; }, hkLater.free[1]);
  check("แม่บ้าน: กด Guest left ครั้งแรกขึ้น Tap again และยังไม่บันทึก ไม่เปิดแผ่นห้อง", leftArmed.txt === "Tap again" && leftArmed.sent === 0 && !leftArmed.sheet);
  check("แม่บ้าน: กด Guest left ครั้งที่สอง → แจ้งห้องรอทำความสะอาด การ์ดของห้องนั้นเปลี่ยนเป็นปุ่ม Cleaned", lu.length === 1 && lu[0].action === "roomclean" && lu[0].room === hkLater.free[1] && lu[0].clean === "รอทำความสะอาด" && leftNow.pending === false && leftNow.act === "clean-done" && !/not checked out/.test(leftNow.txt));
  await hp.evaluate(async ({ ids, no }) => { for (const id of ids) { const i = BOOKINGS.findIndex((b) => b.id === id); if (i >= 0) BOOKINGS.splice(i, 1); } await setClean(no, false); renderHK(); }, { ids: hkLater.ids, no: hkLater.free[1] });
  await hp.waitForTimeout(900);
  // ลำดับการทำ (แบบ A): แขกเข้าวันนี้เรียงตามเวลามาถึง → ป้ายเขียว (แขกพักอยู่ขอให้ทำ) → ทำทีหลังได้ เรียงตามวันที่แขกถัดไปเข้า · งานเกิน 6 ห้องมีคำเตือน
  const hkOrder = await hp.evaluate(() => {
    const savedB = BOOKINGS.slice(), savedC = Object.assign({}, CLEAN);
    const mk = (id, no, ci, co, st, note) => ({ id, source: "", name: "", checkin: addDays(TODAY, ci), checkout: addDays(TODAY, co), nights: String(co - ci), guests: "", rooms: 1, phone: "", amount: "", status: st, note: note || "", created: "", room_no: no, paid: "", pay_status: "" });
    const R = ROOMS.slice(0, 8).map((r) => r.no), L = (no) => hkRoom(roomLabel(no));
    BOOKINGS.length = 0; Object.keys(CLEAN).forEach((k) => delete CLEAN[k]);
    const OUT = "เช็คเอาต์แล้ว", IN = "เข้าพักอยู่", OK = "ยืนยันแล้ว";
    [0, 1, 2, 4, 5, 6].forEach((i) => BOOKINGS.push(mk("P" + i, R[i], -2, 0, OUT)));
    BOOKINGS.push(mk("N0", R[0], 0, 2, OK), mk("N1", R[1], 0, 2, OK, "คำขอแขก: Approximate time of arrival: 08:00"), mk("N2", R[2], 0, 2, OK, "มาถึง: 20:00–22:00"));
    BOOKINGS.push(mk("G3", R[3], -1, 2, IN), mk("N4", R[4], 1, 3, OK), mk("N5", R[5], 3, 5, OK), mk("L7", R[7], -2, 0, IN));
    [0, 1, 2, 3, 4, 5, 6].forEach((i) => { CLEAN[R[i]] = "dirty"; });
    const read = () => ({ order: [...document.querySelectorAll("#hkList .hk-card")].map((c) => c.dataset.no), secs: [...document.querySelectorAll("#hkList .hk-sec")].map((s) => s.innerText.replace(/\s+/g, " ").trim()).join(" | "),
      titles: [...document.querySelectorAll("#hkList .hk-card .hk-title")].map((t) => t.innerText).join(" | "), cap: (document.querySelector("#hkList .hk-cap") || { innerText: "" }).innerText.replace(/\s+/g, " ").trim(), over: !!document.querySelector("#hkList .hk-cap.over"), green: document.querySelectorAll("#hkList .hk-card.green").length });
    renderHK(); const a = read();
    delete CLEAN[R[5]]; delete CLEAN[R[6]]; renderHK(); const six = read();
    delete CLEAN[R[4]]; renderHK(); const five = read();
    BOOKINGS.length = 0; savedB.forEach((b) => BOOKINGS.push(b)); Object.keys(CLEAN).forEach((k) => delete CLEAN[k]); Object.assign(CLEAN, savedC); renderHK();
    return { a, six, five, want: [1, 0, 2, 3, 4, 5, 6, 7].map((i) => R[i]), waitNames: [L(R[6]), L(R[7])].join(", ") };
  });
  check("แม่บ้าน: ห้องที่แขกเข้าวันนี้เรียงตามเวลามาถึง (08:00 → ไม่แจ้ง=14:00 → 20:00) แล้วตามด้วยป้ายเขียว และห้องที่ทำทีหลังได้", hkOrder.a.order.join(",") === hkOrder.want.join(",") && hkOrder.a.secs === "Clean first 3 | Green tag · guest in room 1 | Can wait 4");
  check("แม่บ้าน: หัวข้อบอกเวลาที่แขกมาถึง และห้องป้ายเขียวเขียนว่า Guest asked for cleaning", hkOrder.a.titles.startsWith("Guest arrives 08:00 | Guest arrives today | Guest arrives 20:00 | Guest asked for cleaning | Next guest tomorrow") && hkOrder.a.green === 1);
  check("แม่บ้าน: งาน 8 ห้อง (เกิน 6) มีคำเตือน บอกห้องที่เลื่อนไปพรุ่งนี้ได้ 2 ห้อง โดยไม่รวมห้องที่แขกเข้าวันนี้/พรุ่งนี้ และป้ายเขียว", hkOrder.a.over && hkOrder.a.cap === `8 rooms today. The team can do 5 to 6. Can wait until tomorrow: ${hkOrder.waitNames}.`);
  check("แม่บ้าน: งาน 6 ห้อง = เต็มกำลังพอดี (ไม่ใช่คำเตือน) · 5 ห้องไม่มีข้อความ", hkOrder.six.cap === "6 rooms today: a full day." && !hkOrder.six.over && hkOrder.five.cap === "");
  const hkBefore = await hp.locator("#hkList .hk-card:not(.pending)").count();
  await hp.locator('#hkList .hk-card[data-no="705"]').click(); await hp.waitForTimeout(300);
  const roomSheet = await hp.evaluate(() => ({ title: document.getElementById("sheetTitle").innerText, acts: [...document.querySelectorAll("#sheetBody [data-act], #sheetFoot [data-act]")].map((b) => b.dataset.act).join(","), txt: document.getElementById("sheet").innerText }));
  check("แม่บ้าน: แผ่นห้องมีแค่สะอาดแล้ว บันทึกของห้อง และปิด — ไม่มีเช็คอิน เช็คเอาต์ หรือจองห้อง", roomSheet.title.includes("Room 705") && roomSheet.acts === "clean-done,save-room-note,close-sheet" && roomSheet.txt.includes("Needs cleaning") && !/เช็คอิน|เช็คเอาต์|จองห้องนี้/.test(roomSheet.txt));
  const hu0 = updates.length;
  await hp.locator('#sheetBody [data-act="clean-done"]').click(); await hp.waitForTimeout(900);
  const hu = updates.slice(hu0);
  check("แม่บ้าน: กดสะอาดแล้ว → บันทึกสถานะห้อง 705 เป็นสะอาด และห้องหายจากรายการ", hu.length === 1 && hu[0].action === "roomclean" && hu[0].room === "705" && hu[0].clean === "สะอาด" && await hp.locator('#hkList .hk-card[data-no="705"]').count() === 0 && await hp.locator("#hkList .hk-card:not(.pending)").count() === hkBefore - 1);
  // แผนแม่บ้าน: ดูได้ คัดลอกข้อความได้ แตะเลขห้องไม่เปิดการจอง
  await hp.locator("#sheetClose").click().catch(() => {}); await hp.waitForTimeout(200);
  await hp.locator('#tabbar button[data-view="plan"]').click(); await hp.waitForTimeout(400);
  const chipN = await hp.locator("#planPage .plan-chip").count();
  if (chipN) { await hp.locator("#planPage .plan-chip").first().click(); await hp.waitForTimeout(250); }
  check("แม่บ้าน: หน้าแผนแม่บ้านใช้ได้ มีเลขห้อง และแตะเลขห้องแล้วไม่เปิดข้อมูลการจอง", (await hp.locator("#vTitle").innerText()) === "Housekeeping plan" && chipN > 0 && await hp.locator("#sheet.on").count() === 0);
  const hkPlan = await hp.evaluate(() => {
    const ctx = document.getElementById("vCtx"), ws = [...document.querySelectorAll("#planPage .plan-day .chips")].map((g) => [...g.querySelectorAll(".plan-chip:not(.many)")].map((c) => Math.round(c.getBoundingClientRect().width))).filter((a) => a.length > 1);
    return { sub: ctx.innerText, cut: ctx.scrollWidth > ctx.clientWidth + 1, topCopy: document.querySelectorAll('#planPage .plan-tools [data-act="plan-copy"], #planPage .plan-tools [data-act="plan-print"], #planPage .plan-tools [data-act="hk-lang"]').length,
      botCopy: document.querySelectorAll('#planPage .plan-acts [data-act="plan-copy"]').length, range: document.querySelectorAll('#planPage .plan-tools [data-act="plan-days"]').length,
      even: ws.every((a) => Math.max(...a) - Math.min(...a) <= 1), w: document.documentElement.scrollWidth <= innerWidth };
  });
  check("แม่บ้าน: หน้าแผน คำอธิบายใต้หัวข้อสั้นไม่ถูกตัด · ด้านบนเหลือแค่ปุ่มช่วงวัน · ปุ่มคัดลอกย้ายไปท้ายหน้า", hkPlan.sub === "Check-outs and arrivals" && !hkPlan.cut && hkPlan.topCopy === 0 && hkPlan.range === 2 && hkPlan.botCopy === 1);
  check("แม่บ้าน: ป้ายเลขห้องในแต่ละกลุ่มกว้างเท่ากัน และหน้าไม่ล้นจอ", hkPlan.even && hkPlan.w);
  const hkEmpty = await hp.evaluate(() => { const e = [...document.querySelectorAll("#planPage .plan-day.nomove")], f = [...document.querySelectorAll("#planPage .plan-day:not(.nomove)")];
    return { n: e.length, hidden: e.every((d) => d.querySelector(".plan-rooms").getClientRects().length === 0), nums: e.every((d) => d.querySelector(".plan-nums").innerText.replace(/\s+/g, " ").startsWith("0 Out 0 In")), shorter: !e.length || !f.length || Math.max(...e.map((d) => d.offsetHeight)) < Math.min(...f.map((d) => d.offsetHeight)) }; });
  check("แม่บ้าน: วันที่ไม่มีห้องเข้า-ออกเป็นแถวเตี้ย เหลือตัวเลข 0 ไม่มีบรรทัดซ้ำ", hkEmpty.hidden && hkEmpty.nums && hkEmpty.shorter);
  await hp.locator('#planPage [data-act="plan-copy"]').click(); await hp.waitForTimeout(300);
  check("แม่บ้าน: คัดลอกรายงานส่ง LINE ได้ และไม่มีชื่อแขก", (await hp.inputValue("#sumBox")).startsWith("Daily Report · ") && !/Okafor|Lee|Chao/.test(await hp.inputValue("#sumBox")));
  await hp.locator("#sheetClose").click(); await hp.waitForTimeout(200);
  await hp.locator('#tabbar button[data-view="more"]').click(); await hp.waitForTimeout(300);
  const moreHk = await hp.evaluate(() => [...document.querySelectorAll("#sheetBody .item")].map((b) => b.dataset.act + ":" + b.innerText.trim()).join("|"));
  check("แม่บ้าน: เมนูเพิ่มเติมมีแค่เปลี่ยนรหัส ภาษา ติดตั้งเป็นแอป ธีม รีเฟรช ออกจากระบบ (เป็นอังกฤษ)", moreHk === "change-pw:Change password|hk-lang:ภาษาไทย|install:Install as an app|theme:Light / dark mode|refresh:Refresh|logout:Sign out");
  await hp.locator('#sheetBody [data-act="hk-lang"]').click(); await hp.waitForTimeout(300);
  check("แม่บ้าน: สลับเป็นภาษาไทยได้จากเมนูเพิ่มเติม", (await hp.locator("#tabTodayLbl").innerText()) === "ห้องรอทำ" && (await hp.locator("#tabPlanLbl").innerText()) === "แผน" && (await hp.locator("#tabMoreLbl").innerText()) === "เพิ่มเติม");
  await hp.goto("http://127.0.0.1:8899/admin/#bookings"); await hp.waitForSelector("#appView", { state: "visible" }); await hp.waitForTimeout(300);
  check("แม่บ้าน: เปิดลิงก์ตรงไปหน้ารายการจองก็ได้หน้าห้องที่ต้องทำแทน", await hp.evaluate(() => state.view === "today" && document.body.classList.contains("hk-mode")));
  // แม่บ้านที่ใช้มือถือภาษาไทย: หลังเข้าระบบต้องเป็นอังกฤษเลย (เจ้าของกำหนด) · เลือกไทยเองได้และเครื่องจำไว้ · พนักงานที่เข้าต่อในเครื่องเดียวกันยังเป็นไทย
  ACC.users.push({ id: ACC.nextId++, email: "saint@example.com", name: "Saint", role: "housekeeper", active: true, must_change: true, password: "tmp-saint-1" });
  DB.rooms.find((r) => r.room === "706").clean = "รอทำความสะอาด";
  const hd = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-US" })).newPage();
  await hd.goto("http://127.0.0.1:8899/admin/"); await hd.waitForSelector("#emailInput", { state: "visible" });
  await hd.fill("#emailInput", "thunym@example.com"); await hd.fill("#passInput", "hk-own-pass-9"); await hd.click("#loginBtn");
  await hd.waitForSelector("#appView", { state: "visible" }); await hd.waitForTimeout(500);
  const hdSide = await hd.evaluate(() => [...document.querySelectorAll(".sidebar .side-act")].filter((b) => b.getClientRects().length).map((b) => b.innerText.trim()).join("|") + " / " + document.querySelector(".sidebar .brand-sub").innerText + " / " + document.getElementById("userRole").innerText);
  check("แม่บ้าน (จอคอม อังกฤษ): ป้ายแถบข้างด้านล่างเป็นอังกฤษ ไม่มีอักษรไทย", !/[\u0E00-\u0E7F]/.test(hdSide) && /Change password/.test(hdSide) && /Sign out/.test(hdSide) && /Housekeeper/.test(hdSide));
  await hd.context().close();
  const ht = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "th-TH", hasTouch: true })).newPage();
  const htErr = []; ht.on("pageerror", (e) => htErr.push(String(e)));
  await ht.goto("http://127.0.0.1:8899/admin/"); await ht.waitForSelector("#emailInput", { state: "visible" });
  const htLogin = await ht.locator("#loginBtn").innerText();
  await ht.fill("#emailInput", "saint@example.com"); await ht.fill("#passInput", "tmp-saint-1"); await ht.click("#loginBtn");
  await ht.waitForSelector("#pwView", { state: "visible" }); await ht.waitForTimeout(200);
  const htPw = await ht.evaluate(() => document.getElementById("pwTitle").innerText + "|" + document.getElementById("pwBtn").innerText + "|" + document.getElementById("pwCurLbl").innerText);
  check("แม่บ้าน (มือถือภาษาไทย): หน้าเข้าระบบเป็นไทยตามเครื่อง แต่พอรู้ว่าเป็นแม่บ้าน หน้าตั้งรหัสเป็นอังกฤษ", htLogin === "เข้าสู่ระบบ" && htPw === "Set your password|Save new password|Temporary password you received");
  await ht.fill("#pwNew", "saint-own-pass-1"); await ht.fill("#pwNew2", "saint-own-pass-1"); await ht.click("#pwBtn");
  await ht.waitForSelector("#appView", { state: "visible" }); await ht.waitForTimeout(500);
  const ht1 = await ht.evaluate(() => ({ title: document.getElementById("vTitle").innerText, tabs: [...document.querySelectorAll("#tabbar button")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\d+/g, "").trim()).join("|"), card: document.getElementById("hkTitle").innerText + "|" + document.getElementById("hkSub").innerText, thai: /[฀-๿]/.test(document.getElementById("view-today").innerText.replace(/ไทย/g, "").replace(/⚠[^\n]*/g, "")), lang: hkLang }));
  // ข้อความหลัง ⚠ คือคำขอของแขก (ข้อมูล ไม่ใช่ป้ายของระบบ) จึงไม่นับ
  check("แม่บ้าน (มือถือภาษาไทย): เข้าแล้วหน้าจอเป็นอังกฤษทั้งหน้า ไม่ต้องกดสลับเอง", ht1.lang === "en" && ht1.title === "Rooms to clean today" && ht1.tabs === "To clean|Plan|More" && ht1.card.startsWith("Housekeeping|") && /rooms? to clean/.test(ht1.card) && !ht1.thai);
  await ht.locator('#hkList .hk-card[data-no="706"] [data-act="clean-done"]').click(); await ht.waitForTimeout(700);
  check("แม่บ้าน (อังกฤษ): ข้อความแจ้งผลหลังกดสะอาดแล้วเป็นอังกฤษ", (await ht.locator("#toast").innerText()) === "Room 706 is clean ✓");
  await ht.evaluate(() => doRefresh()); await ht.waitForTimeout(500);
  check("แม่บ้าน (อังกฤษ): ข้อความรีเฟรชเป็นอังกฤษ", (await ht.locator("#toast").innerText()) === "Up to date");
  await ht.locator('#tabbar button[data-view="plan"]').click(); await ht.waitForTimeout(300);
  await ht.locator('#planPage [data-act="plan-copy"]').click(); await ht.waitForTimeout(300);
  await ht.locator('#sheetFoot [data-act="copy-sum"]').click(); await ht.waitForTimeout(300);
  const htCopy = await ht.locator("#toast").innerText();
  check("แม่บ้าน (อังกฤษ): ข้อความหลังคัดลอกรายงานไม่มีอักษรไทย", !/[฀-๿]/.test(htCopy) && htCopy.length > 0);
  await ht.locator("#sheetClose").click(); await ht.waitForTimeout(200);
  // เลือกไทยเอง → จำไว้หลังเปิดใหม่
  await ht.locator('#tabbar button[data-view="more"]').click(); await ht.waitForTimeout(300);
  await ht.locator('#sheetBody [data-act="hk-lang"]').click(); await ht.waitForTimeout(300);
  await ht.reload(); await ht.waitForSelector("#appView", { state: "visible" }); await ht.waitForTimeout(400);
  check("แม่บ้าน: กดเลือกภาษาไทยเองแล้ว เปิดใหม่ยังเป็นไทย", await ht.evaluate(() => hkLang === "th" && document.getElementById("tabTodayLbl").innerText === "ห้องรอทำ"));
  // ออกจากระบบ แล้วพนักงานเข้าต่อในเครื่องเดียวกันด้วยรหัสรวม → ป้ายงานแม่บ้านของพนักงานเป็นไทยตามเดิม
  await ht.evaluate(() => { localStorage.setItem("hoh-hk-role-lang", "en"); logout(); });
  await ht.waitForSelector("#loginView", { state: "visible" });
  await ht.fill("#emailInput", ""); await ht.fill("#passInput", "staffpass"); await ht.click("#loginBtn");
  await ht.waitForSelector("#appView", { state: "visible" }); await ht.waitForTimeout(400);
  check("เครื่องเดียวกัน: พนักงานที่เข้าต่อจากแม่บ้านยังได้หน้าจอไทย (ภาษาของแม่บ้านไม่ติดมา)", await ht.evaluate(() => hkLang === "th" && document.getElementById("tabPlanLbl").innerText === "แผนแม่บ้าน" && document.getElementById("tabTodayLbl").innerText === "วันนี้" && !document.body.classList.contains("hk-mode") && document.querySelector('#tabbar button[data-view="today"] .ic').dataset.cur === "sun" && document.querySelector('#tabbar button[data-view="plan"] .ic').dataset.cur === "broom"));
  check("ไม่มี JavaScript error ในแม่บ้านบนมือถือภาษาไทย", htErr.length === 0);
  if (htErr.length) console.log(htErr.join("\n"));
  await ht.close();
  ACC.users = ACC.users.filter((u) => u.email !== "saint@example.com");
  // เจ้าของเปลี่ยนบทบาทเป็นเจ้าหน้าที่ → เครื่องของคนนี้ต้องเข้าใหม่
  await ow.locator('#sheetBody [data-act="acct-role"][data-role="staff"]').click(); await ow.waitForTimeout(500);
  check("เปลี่ยนบทบาท: บัญชีกลายเป็นเจ้าหน้าที่ และเครื่องเดิมถูกให้เข้าระบบใหม่", hkUser.role === "staff" && (await ow.locator("#sheetBody .acct").innerText()).includes("thunym@example.com · เจ้าหน้าที่") && (await hp.evaluate(() => reload())) === "auth");
  // ── ผู้ช่วยเจ้าหน้าที่ (ธ.ค. 2569): เห็นเท่าเจ้าหน้าที่ แต่แก้ไขอะไรไม่ได้ ──
  resetDB(); staleNext = null;
  ACC.users.push({ id: ACC.nextId++, email: "aide@example.com", name: "Aide", role: "assistant", active: true, must_change: false, password: "aide-pass-1" });
  const ro = await (await browser.newContext({ viewport: { width: 390, height: 780 }, locale: "th-TH", hasTouch: true })).newPage(); const roErr = []; ro.on("pageerror", (e) => roErr.push(String(e)));
  await ro.goto("http://127.0.0.1:8899/admin/"); await ro.waitForSelector("#emailInput", { state: "visible" });
  await ro.fill("#emailInput", "aide@example.com"); await ro.fill("#passInput", "aide-pass-1"); await ro.click("#loginBtn");
  await ro.waitForSelector("#appView", { state: "visible" }); await ro.waitForTimeout(600);
  const visActs = () => ro.evaluate(() => [...document.querySelectorAll("[data-act]")].filter((e) => e.getClientRects().length && RO_ACTS.includes(e.dataset.act)).map((e) => e.dataset.act));
  const ro1 = await ro.evaluate(() => ({ role: role(), label: document.getElementById("userRole").textContent, names: /Amara Okafor/.test(document.getElementById("queue").innerText), tabs: [...document.querySelectorAll("#tabbar button")].filter((b) => b.getClientRects().length).map((b) => b.dataset.view).join(","), newBtn: !!document.getElementById("newBtn").getClientRects().length, money: !!document.querySelector('.nav a[data-view="money"]:not(.hide)') }));
  check("ผู้ช่วยเจ้าหน้าที่: เห็นหน้าและชื่อแขกเท่าเจ้าหน้าที่ มีแท็บครบ ไม่เห็นการเงิน", ro1.role === "assistant" && ro1.names && ro1.tabs === "today,timeline,plan,bookings,more" && !ro1.money && /ผู้ช่วยเจ้าหน้าที่/.test(ro1.label));
  check("ผู้ช่วยเจ้าหน้าที่: หน้าวันนี้ไม่มีปุ่มเช็คอิน เช็คเอาต์ จัดห้อง สะอาดแล้ว หรือปุ่มจองใหม่", (await visActs()).length === 0 && !ro1.newBtn);
  await ro.locator('#queue .q-row[data-act="open-booking"]').first().click({ position: { x: 150, y: 12 } }); await ro.waitForTimeout(400);
  const roSheet = await ro.evaluate(() => ({ on: document.getElementById("sheet").classList.contains("on"), txt: document.getElementById("sheet").innerText, acts: [...document.querySelectorAll("#sheetBody [data-act], #sheetFoot [data-act]")].filter((e) => e.getClientRects().length).map((e) => e.dataset.act).join(",") }));
  check("ผู้ช่วยเจ้าหน้าที่: เปิดดูรายละเอียดการจองได้ แต่ไม่มีปุ่มแก้ไข ยกเลิก ย้ายห้อง หรือเช็คอิน", roSheet.on && /Amara Okafor/.test(roSheet.txt) && !/checkin|edit|cancel|noshow|assign/.test(roSheet.acts) && /close-sheet/.test(roSheet.acts));
  await ro.locator("#sheetClose").click(); await ro.waitForTimeout(300);
  let roActs = [];
  for (const v of ["timeline", "plan", "bookings"]) { await ro.locator(`#tabbar button[data-view="${v}"]`).click(); await ro.waitForTimeout(400); roActs = roActs.concat(await visActs()); }
  for (const v of ["rooms", "orders"]) { await ro.evaluate((v) => { location.hash = "#" + v; }, v); await ro.waitForTimeout(400); roActs = roActs.concat(await visActs()); }
  check("ผู้ช่วยเจ้าหน้าที่: ไทม์ไลน์ แผนแม่บ้าน รายการจอง ผังห้อง รูมเซอร์วิส ไม่มีปุ่มที่บันทึกข้อมูล", roActs.length === 0 && await ro.locator("#importBtn").isHidden());
  const ru0 = updates.length;
  const roTry = await ro.evaluate(async () => { const r = await apiUpdate({ action: "roomclean", room: "702", clean: "รอทำความสะอาด" }); return { r, toast: document.getElementById("toast").innerText }; });
  check("ผู้ช่วยเจ้าหน้าที่: ถึงเรียกคำสั่งบันทึกตรง ๆ ก็ไม่ส่งอะไรไปเซิร์ฟเวอร์ และบอกเหตุผล", roTry.r === null && updates.length === ru0 && /ดูได้อย่างเดียว/.test(roTry.toast));
  check("ไม่มี JavaScript error ในบทบาทผู้ช่วยเจ้าหน้าที่", roErr.length === 0);
  if (roErr.length) console.log(roErr.join("\n"));
  await ro.close();
  check("ไม่มี JavaScript error ในบทบาทแม่บ้าน", hpErr.length === 0 && owErr.length === 0);
  if (hpErr.length || owErr.length) console.log(hpErr.concat(owErr).join("\n"));
  ACC.users = []; ACC.sessions = {};
  await hp.close();

  /* ── บัญชีเจ้าของ: เจ้าของตั้งอีเมลและรหัสเองในหน้าบัญชีทีมงาน แล้วเข้าด้วยอีเมลได้ · รหัสเจ้าของเดิมยังใช้ได้ ── */
  resetDB(); staleNext = null;
  await ow.locator("#sheetClose").click().catch(() => {}); await ow.waitForTimeout(200);
  await ow.locator('.sidebar [data-act="accounts"]').click(); await ow.waitForSelector("#sheetBody #owEmail");
  let owTxt = await ow.locator("#sheetBody .acct-owner:not(.acct-master)").innerText();
  check("บัญชีเจ้าของ: ยังไม่ได้ตั้ง → มีช่องอีเมล รหัส ยืนยันรหัส และบอกว่ารหัสเจ้าของเดิมยังใช้ได้", owTxt.includes("ยังไม่ได้ตั้ง") && owTxt.includes("รหัสเจ้าของเดิมยังใช้ได้เสมอ") && await ow.locator("#owPass").count() === 1 && await ow.locator("#owPass2").count() === 1 && (await ow.getAttribute("#owPass", "type")) === "password");
  const o0 = ACC.calls.length;
  await ow.fill("#owEmail", "Owner@Example.com"); await ow.fill("#owPass", "owner-pass-1"); await ow.fill("#owPass2", "owner-pass-X");
  await ow.locator('#sheetBody [data-act="owner-save"]').click(); await ow.waitForTimeout(250);
  const owErr1 = await ow.locator("#toast").innerText();
  await ow.fill("#owPass", "short"); await ow.fill("#owPass2", "short");
  await ow.locator('#sheetBody [data-act="owner-save"]').click(); await ow.waitForTimeout(250);
  check("บัญชีเจ้าของ: รหัสสองช่องไม่ตรงกัน / สั้นเกิน → บอกเหตุผล ไม่ส่งไปเซิร์ฟเวอร์", owErr1.includes("ไม่ตรงกัน") && (await ow.locator("#toast").innerText()).includes("อย่างน้อย 8 ตัว") && !ACC.calls.slice(o0).some((c) => c.action === "ownerset"));
  await ow.fill("#owPass", "owner-pass-1"); await ow.fill("#owPass2", "owner-pass-1");
  await ow.locator('#sheetBody [data-act="owner-save"]').click(); await ow.waitForTimeout(600);
  owTxt = await ow.locator("#sheetBody .acct-owner:not(.acct-master)").innerText();
  const ownerRowT = ACC.users.find((u) => u.role === "admin");
  check("บัญชีเจ้าของ: บันทึกแล้วหน้าจอบอกอีเมลที่ใช้เข้า (ตัวเล็ก) และไม่อยู่ในรายชื่อพนักงาน", ownerRowT && ownerRowT.email === "owner@example.com" && owTxt.includes("เข้าด้วยอีเมล owner@example.com") && (await ow.locator("#toast").innerText()).includes("ตั้งบัญชีเจ้าของแล้ว") && await ow.locator("#sheetBody .acct").count() === 0);
  check("บัญชีเจ้าของ: รหัสที่พิมพ์ไม่ค้างอยู่บนหน้าจอหรือในเครื่อง", (await ow.inputValue("#owPass")) === "" && await ow.evaluate(() => !JSON.stringify(Object.assign({}, localStorage, sessionStorage)).includes("owner-pass-1")));

  // เครื่องใหม่: เจ้าของเข้าด้วยอีเมล + รหัสที่ตั้ง → สิทธิ์เจ้าของเต็ม
  const oe = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "th-TH", hasTouch: true })).newPage();
  const oeErr = []; oe.on("pageerror", (e) => oeErr.push(String(e)));
  await oe.goto("http://127.0.0.1:8899/admin/"); await oe.waitForSelector("#emailInput", { state: "visible" });
  check("หน้าเข้าระบบ: คำอธิบายใต้ช่องอีเมลบอกว่าเจ้าของที่ยังไม่ได้ตั้งอีเมลเว้นว่างได้", (await oe.locator("#emailHelp").innerText()) === "เจ้าของที่ยังไม่ได้ตั้งอีเมล: เว้นช่องนี้ว่างได้");
  await oe.fill("#emailInput", "owner@example.com"); await oe.fill("#passInput", "owner-pass-1"); await oe.click("#loginBtn");
  await oe.waitForSelector("#appView", { state: "visible" }); await oe.waitForTimeout(400);
  const oe1 = await oe.evaluate(() => ({ role: document.getElementById("userRole").textContent, admin: role() === "admin", staffMode: document.body.classList.contains("staff-mode"), key: localStorage.getItem("hoh-admin-key") || "", pw: document.getElementById("pwView").style.display, money: !document.querySelector('.nav a[data-view="money"]').classList.contains("hide") }));
  check("เจ้าของเข้าด้วยอีเมล: ได้สิทธิ์เจ้าของเต็ม เห็นเมนูการเงิน ไม่ถูกบังคับตั้งรหัสใหม่ และมุมจอบอกอีเมล", oe1.admin && !oe1.staffMode && oe1.money && oe1.pw === "none" && oe1.role === "owner@example.com · เจ้าของ" && /^s_/.test(oe1.key));
  await oe.locator('#tabbar button[data-view="more"]').click(); await oe.waitForTimeout(300);
  check("เมนูเพิ่มเติม: เจ้าของเห็นว่าเข้าอยู่ในฐานะเจ้าของ", (await oe.locator("#moreWho").innerText()) === "เข้าอยู่ในฐานะ: owner@example.com · เจ้าของ");
  check("เจ้าของเข้าด้วยอีเมล: เมนูเพิ่มเติมมีบัญชีทีมงานและเปลี่ยนรหัสผ่าน", await oe.locator('#sheetBody [data-act="accounts"]').count() === 1 && await oe.locator('#sheetBody [data-act="change-pw"]').count() === 1);
  await oe.locator('#sheetBody [data-act="accounts"]').click(); await oe.waitForSelector("#sheetBody #owEmail");
  check("เจ้าของเข้าด้วยอีเมล: หน้าบัญชีเจ้าของไม่มีช่องตั้งรหัส (ต้องไปทางเปลี่ยนรหัสผ่านที่ถามรหัสปัจจุบัน) · แก้อีเมลได้", await oe.locator("#owPass").count() === 0 && (await oe.locator("#sheetBody .acct-owner:not(.acct-master)").innerText()).includes("เปลี่ยนรหัสผ่าน") && (await oe.inputValue("#owEmail")) === "owner@example.com");
  await oe.fill("#owEmail", "owner.new@example.com"); await oe.locator('#sheetBody [data-act="owner-save"]').click(); await oe.waitForTimeout(600);
  check("เจ้าของเข้าด้วยอีเมล: เปลี่ยนอีเมลแล้วยังอยู่ในระบบ", ownerRowT.email === "owner.new@example.com" && (await oe.evaluate(() => reload())) === "ok");
  // ใส่อีเมลมาด้วยแต่ใช้รหัสเจ้าของเดิม → เข้าได้เหมือนเว้นช่องอีเมล
  const ol = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "th-TH" })).newPage();
  await ol.goto("http://127.0.0.1:8899/admin/"); await ol.waitForSelector("#emailInput", { state: "visible" });
  await ol.fill("#emailInput", "owner.new@example.com"); await ol.fill("#passInput", "x"); await ol.click("#loginBtn");
  await ol.waitForSelector("#appView", { state: "visible" }); await ol.waitForTimeout(300);
  check("รหัสเจ้าของเดิม: ใส่อีเมลมาด้วยก็เข้าได้ และยังเป็นสิทธิ์เจ้าของ", await ol.evaluate(() => role() === "admin" && localStorage.getItem("hoh-admin-key") === "x" && !me()));
  // เข้าด้วยรหัสเจ้าของเดิม → ตั้งรหัสใหม่ให้บัญชีเจ้าของได้ (กรณีลืมรหัส) และเครื่องที่ค้างด้วยรหัสเก่าหลุด
  await ol.evaluate(() => openAccounts()); await ol.waitForSelector("#sheetBody #owPass");
  await ol.fill("#owPass", "recovered-pass-2"); await ol.fill("#owPass2", "recovered-pass-2");
  await ol.locator('#sheetBody [data-act="owner-save"]').click(); await ol.waitForTimeout(600);
  check("ลืมรหัส: เข้าด้วยรหัสเจ้าของเดิมแล้วตั้งรหัสใหม่ได้ · เครื่องที่เข้าด้วยรหัสเก่าต้องเข้าใหม่", ownerRowT.password === "recovered-pass-2" && (await oe.evaluate(() => reload())) === "auth");
  // เปลี่ยนรหัสเจ้าของ (รหัสหลัก) ในหลังบ้าน: รหัสเดิมใช้ไม่ได้ทันที · เครื่องที่เข้าด้วยรหัสเดิมไม่หลุด (เปลี่ยนกุญแจให้เอง)
  await ol.waitForSelector("#sheetBody #mpNew");
  const mstTxt = await ol.locator("#sheetBody").innerText();
  check("รหัสเจ้าของ: หน้าบัญชีทีมงานมีส่วนเปลี่ยนรหัสเจ้าของ พร้อมคำอธิบายว่ารหัสเดิมจะใช้ไม่ได้", mstTxt.includes("รหัสเจ้าของใหม่") && mstTxt.includes("รหัสเดิมใช้ไม่ได้ทันที") && mstTxt.includes("ตอนนี้ใช้รหัสที่ตั้งมาจากระบบ") && (await ol.getAttribute("#mpNew", "type")) === "password");
  const mst0 = ACC.calls.length;
  await ol.fill("#mpNew", "short"); await ol.fill("#mpNew2", "short"); await ol.locator('#sheetBody [data-act="master-save"]').click(); await ol.waitForTimeout(250);
  const mstE1 = await ol.locator("#toast").innerText();
  await ol.fill("#mpNew", "my-new-owner-1"); await ol.fill("#mpNew2", "my-new-owner-2"); await ol.locator('#sheetBody [data-act="master-save"]').click(); await ol.waitForTimeout(250);
  check("รหัสเจ้าของ: สั้นเกิน / สองช่องไม่ตรงกัน → บอกเหตุผล ไม่ส่งไปเซิร์ฟเวอร์", mstE1.includes("อย่างน้อย 8 ตัว") && (await ol.locator("#toast").innerText()).includes("ไม่ตรงกัน") && !ACC.calls.slice(mst0).some((c) => c.action === "masterset"));
  await ol.fill("#mpNew", "staffpass"); await ol.fill("#mpNew2", "staffpass"); await ol.locator('#sheetBody [data-act="master-save"]').click(); await ol.waitForTimeout(400);
  check("รหัสเจ้าของ: ตั้งเหมือนรหัสของพนักงานไม่ได้", (await ol.locator("#toast").innerText()).includes("ห้ามตั้งเหมือนรหัสของพนักงาน") && ACC.master === "");
  await ol.fill("#mpNew", "my-new-owner-1"); await ol.fill("#mpNew2", "my-new-owner-1"); await ol.locator('#sheetBody [data-act="master-save"]').click(); await ol.waitForTimeout(700);
  check("รหัสเจ้าของ: เปลี่ยนแล้วเครื่องนี้ยังอยู่ในระบบด้วยรหัสใหม่ และหน้าจอบอกว่าใช้รหัสที่ตั้งในหน้านี้", ACC.master === "my-new-owner-1" && (await ol.evaluate(() => reload())) === "ok" && await ol.evaluate(() => localStorage.getItem("hoh-admin-key") === "my-new-owner-1") && (await ol.locator("#sheetBody").innerText()).includes("ตอนนี้ใช้รหัสที่ตั้งในหน้านี้") && (await ol.inputValue("#mpNew")) === "");
  const oldKey = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "th-TH" })).newPage();
  await oldKey.goto("http://127.0.0.1:8899/admin/"); await oldKey.waitForSelector("#passInput", { state: "visible" });
  await oldKey.fill("#passInput", "x"); await oldKey.click("#loginBtn"); await oldKey.waitForTimeout(500);
  const oldKeyDenied = await oldKey.locator("#appView:visible").count() === 0;
  await oldKey.fill("#passInput", "my-new-owner-1"); await oldKey.click("#loginBtn"); await oldKey.waitForSelector("#appView", { state: "visible" });
  check("รหัสเจ้าของ: รหัสเดิมเข้าไม่ได้อีก · รหัสใหม่เข้าได้และเป็นเจ้าของ", oldKeyDenied && await oldKey.evaluate(() => role() === "admin"));
  await oldKey.close();
  ACC.master = "";
  check("ไม่มี JavaScript error ในบัญชีเจ้าของ", oeErr.length === 0 && owErr.length === 0);
  if (oeErr.length || owErr.length) console.log(oeErr.concat(owErr).join("\n"));
  ACC.users = []; ACC.sessions = {};
  await ol.close(); await oe.close(); await ow.close();

  await dt.close();
  await browser.close();
  server.close();
  console.log(fails.length ? `\n❌ ${fails.length} failed` : "\n✅ all passed");
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error("ERROR", e); process.exit(1); });
