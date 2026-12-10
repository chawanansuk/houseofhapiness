/**
 * GET /api/data — ข้อมูลหลังบ้าน House of Happiness (สำหรับหน้า /admin)
 *
 * รวมข้อมูล 2 แหล่ง:
 *   1) Google Sheets (ผ่าน Apps Script Web App) — การจองจากอีเมล Booking.com + จองตรงจากเว็บ
 *   2) ปฏิทิน iCal ของ Booking.com (ตัวเสริม เปิดใช้เมื่อใส่ลิงก์)
 *
 * Environment variables (ตั้งใน Vercel → Project → Settings → Environment Variables):
 *   ADMIN_PASSWORD     รหัสผ่านเข้าหน้า /admin  (ยังไม่ตั้ง = โหมดตัวอย่าง ใช้รหัส demo1234)
 *   STAFF_PASSWORD     รหัสสำหรับพนักงาน (ไม่บังคับ) — เข้าได้เหมือนกันแต่มองไม่เห็นตัวเลขเงิน
 *   SHEET_WEBAPP_URL   URL ของ Apps Script Web App (ลงท้าย /exec)
 *   SHEET_TOKEN        รหัสลับ ต้องตรงกับค่า TOKEN ในสคริปต์
 *   BOOKING_ICAL_URLS  ลิงก์ iCal จาก Booking.com Extranet คั่นด้วยจุลภาค (ใส่ชื่อห้องได้: "ห้อง A|https://...")
 *
 * การยืนยันตัวตน: header "x-admin-key" เท่านั้น (ไม่รับ query string — กันรหัสรั่วเข้า log/referrer)
 * รหัสเจ้าของ → role "admin" / รหัสพนักงาน → role "staff" (ยอดเงินถูกตัดออกฝั่งเซิร์ฟเวอร์)
 */

const { dbEnabled, getStore, background } = require("./_store.js");
const { resolveRole } = require("./_auth.js");

// ผังจริง ส.ค. 2026: เปลี่ยนชื่อห้องสองเตียง + ถอดงิ้ว1/งิ้ว4 ออก
// ชีตอาจยังใช้ชื่อเก่าอยู่ (จนกว่าเจ้าของจะรัน applyRealRoomList ในสคริปต์ใหม่)
// — แปลงตรงนี้ให้หน้า /admin เห็นผังใหม่ทันที และเป็น no-op เมื่อชีตอัปเดตแล้ว
const ROOM_RENAMES = { "707-สองเตียง": "707twin", "708-สองเตียง": "708twin", "715-สองเตียง": "715twin" };
const ROOM_REMOVED = ["งิ้ว1", "งิ้ว4", "จั่ว1", "จั่ว4"];
const roomName = (n) => {
  const s = String(n == null ? "" : n).trim();
  return ROOM_RENAMES[s] || s;
};
function normalizeRooms(rooms) {
  const seen = new Set();
  const out = [];
  for (const r of rooms || []) {
    const name = roomName(r && r.room);
    if (!name || ROOM_REMOVED.includes(name) || seen.has(name)) continue;
    seen.add(name);
    out.push({ ...r, room: name });
  }
  return out;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "method-not-allowed" });
  }

  const { role, demoMode, blocked, unavailable, user } = await resolveRole(req);
  if (!role) {
    if (blocked) return res.status(429).json({ ok: false, error: "too-many-attempts", demo: demoMode });
    // ตรวจเซสชันไม่ได้ชั่วคราว (ฐานข้อมูลสะดุด) — ไม่ใช่ 401 หน้าเว็บจะได้ไม่เตะพนักงานออก
    if (unavailable) return res.status(503).json({ ok: false, error: "db-unavailable" });
    // demo: true บอกหน้า login ว่ายังไม่ได้ตั้งรหัสจริง จะได้แสดงคำใบ้โหมดตัวอย่าง
    return res.status(401).json({ ok: false, error: "unauthorized", demo: demoMode });
  }

  const today = bangkokToday();
  // พนักงานไม่เห็นยอดเงิน — ตัดออกตั้งแต่ฝั่งเซิร์ฟเวอร์ ไม่ใช่แค่ซ่อนใน UI
  // แม่บ้านเห็นแค่ที่ใช้ทำห้อง: วันเข้า-ออก เลขห้อง จำนวนคน สถานะ และคำขอของแขก — ไม่มีชื่อ เบอร์โทร ช่องทางจอง ยอดเงิน หรือโน้ตอื่น
  // + ช่วงเวลาที่แขกจะมาถึงของการจองตรง ("มาถึง: 14:00–16:00") — ใช้เรียงว่าห้องไหนต้องเสร็จก่อน
  const guestReq = (note) => [/คำขอแขก:[^|]*/, /มาถึง:[^|]*/].map((re) => { const m = String(note || "").match(re); return m ? m[0].trim() : ""; }).filter(Boolean).join(" | ");
  const forRole = (rows) => role === "admin" ? rows
    : role === "housekeeper" ? rows.map((b) => ({ id: b.id, source: "", name: "", checkin: b.checkin, checkout: b.checkout, nights: b.nights, guests: b.guests, rooms: b.rooms, phone: "", amount: "", status: b.status, note: guestReq(b.note), created: "", room_no: b.room_no, paid: "", pay_status: "" }))
    : rows.map((b) => ({ ...b, amount: "", paid: "", pay_status: "" }));
  const notOwner = role !== "admin";
  // บัญชีรายคน: ชื่อไว้แสดงมุมจอ · must_change ให้หน้าเว็บบังคับตั้งรหัสใหม่เมื่อยังใช้รหัสชั่วคราว
  const me = user ? { name: user.name, email: user.email, role: user.role, must_change: !!user.must_change } : null;

  if (demoMode) {
    return res.status(200).json({
      ok: true, demo: true, today, role,
      bookings: forRole(demoBookings(today)),
      rooms: demoRooms(),
      ical: demoIcal(today),
      expenses: notOwner ? [] : demoExpenses(today),
      orders: demoOrders(today),
      sources: { sheet: false, ical: false },
    });
  }

  // ฐานข้อมูล Postgres (Supabase) เมื่อตั้ง DATABASE_URL — เร็วและอ่านได้ค่าล่าสุดเสมอ
  let dbDown = false;
  if (dbEnabled()) {
    try {
      await getStore().bootstrapFromSheet(); // ครั้งแรกเท่านั้น (ฐานข้อมูลว่าง) — ดึงข้อมูลเดิมจากชีตมาให้เอง
      // ซิงก์ชีตทำเบื้องหลัง ไม่ await — ไม่งั้นคำขอที่โชคร้ายทุก 2 นาทีจะช้าเท่าชีต (1-3 วิ) ซึ่งเป็นสิ่งที่เราย้ายมาเพื่อหนี
      background(getStore().syncFromSheetIfStale());
      const [d, audit, activity] = await Promise.all([
        getStore().listAll(),
        role === "admin" ? getStore().listAudit(400).catch(() => []) : Promise.resolve([]),
        role === "admin" ? getStore().teamActivity(30).catch(() => null) : Promise.resolve(null),
      ]);
      return res.status(200).json({
        ok: true, demo: false, today, role, me,
        bookings: forRole(d.bookings.map((b) => ({ ...b, room_no: roomName(b.room_no) }))),
        rooms: normalizeRooms(d.rooms),
        ical: [],
        expenses: notOwner ? [] : d.expenses,
        // แม่บ้านไม่เกี่ยวกับรูมเซอร์วิส (มีชื่อแขกและรายการที่สั่ง)
        orders: role === "housekeeper" ? [] : d.orders,
        // ประวัติการแก้ (ใครทำอะไรเมื่อไหร่) — เจ้าของเท่านั้น
        audit,
        // การใช้งานของทีมรายวัน (จำนวนครั้งต่อประเภทงาน) — เจ้าของเท่านั้น
        ...(activity ? { activity } : {}),
        sources: { db: true, sheet: true, ical: false },
      });
    } catch (e) {
      // ฐานข้อมูลต่อไม่ได้ → แสดงข้อมูลสำรองจากชีตไปก่อน (หลังบ้านต้องไม่ล่ม) พร้อมธง dbDown ให้หน้าจอเตือน
      // ว่าข้อมูลนี้ไม่ครบ (ไม่มีห้องที่จัด/สถานะเช็คอินที่ทำในหลังบ้าน) และการแก้ไขจะบันทึกไม่ได้จนกว่าฐานข้อมูลกลับมา
      console.error(JSON.stringify({ event: "db_read_failed_fallback_sheet", reason: String((e && e.message) || e).slice(0, 160) }));
      dbDown = true;
    }
  }
  const [sheet, ical] = await Promise.all([fetchSheet(), fetchIcal()]);
  return res.status(200).json({
    ok: true, demo: false, today, role, me,
    // ชื่อห้องในการจองเก่าแปลงเป็นชื่อใหม่ด้วย จะได้ไม่หายจากตารางไทม์ไลน์
    bookings: forRole(sheet.rows.map((b) => ({ ...b, room_no: roomName(b.room_no) }))),
    rooms: normalizeRooms(sheet.rooms),
    ical: ical.events,
    // รายจ่ายเป็นเรื่องเงินล้วน ๆ — พนักงานไม่ได้รับข้อมูลเลย
    expenses: notOwner ? [] : sheet.expenses,
    // ออเดอร์รูมเซอร์วิส (ยอดอาหารเป็นราคาหน้าเมนู ไม่ใช่ความลับ — พนักงานต้องเห็นเพื่อส่งของ/รับเงินสด)
    orders: role === "housekeeper" ? [] : sheet.orders,
    sources: { sheet: sheet.ok, ical: ical.ok, sheetError: sheet.error, icalError: ical.error, ...(dbDown ? { dbDown: true } : {}) },
  });
};

/* ───────── เวลาไทย ───────── */

function bangkokToday() {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

/* ───────── Google Sheets (ผ่าน Apps Script) ───────── */

async function fetchSheet() {
  const url = (process.env.SHEET_WEBAPP_URL || "").trim();
  const token = (process.env.SHEET_TOKEN || "").trim();
  if (!url) return { ok: false, rows: [], rooms: [], expenses: [], orders: [], error: "ยังไม่ได้ตั้ง SHEET_WEBAPP_URL" };
  try {
    const sep = url.includes("?") ? "&" : "?";
    // _ts กันแคชระหว่างทางของ Apps Script web app (อ่านหลังเขียนแล้วได้ค่าเก่า)
    const r = await fetch(`${url}${sep}action=list&token=${encodeURIComponent(token)}&_ts=${Date.now()}`, {
      redirect: "follow",
    });
    if (!r.ok) return { ok: false, rows: [], rooms: [], expenses: [], orders: [], error: `ชีตตอบ HTTP ${r.status}` };
    const j = await r.json();
    if (j && j.error) return { ok: false, rows: [], rooms: [], expenses: [], orders: [], error: String(j.error) };
    return {
      ok: true,
      rows: Array.isArray(j && j.bookings) ? j.bookings : [],
      rooms: Array.isArray(j && j.rooms) ? j.rooms : [],
      expenses: Array.isArray(j && j.expenses) ? j.expenses : [],
      orders: Array.isArray(j && j.orders) ? j.orders : [],
    };
  } catch (e) {
    return { ok: false, rows: [], rooms: [], expenses: [], orders: [], error: String((e && e.message) || e) };
  }
}

/* ───────── iCal ของ Booking.com ───────── */

async function fetchIcal() {
  const raw = (process.env.BOOKING_ICAL_URLS || "").trim();
  if (!raw) return { ok: false, events: [], error: "ยังไม่ได้ตั้ง BOOKING_ICAL_URLS" };
  const entries = raw.split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
    const bar = s.indexOf("|");
    return bar > 0
      ? { label: s.slice(0, bar).trim(), url: s.slice(bar + 1).trim() }
      : { label: "", url: s };
  });
  const events = [];
  const errors = [];
  await Promise.all(entries.map(async ({ label, url }) => {
    try {
      const r = await fetch(url, { redirect: "follow" });
      if (!r.ok) { errors.push(`${label || url}: HTTP ${r.status}`); return; }
      const text = await r.text();
      for (const ev of parseICS(text)) events.push({ ...ev, room: label });
    } catch (e) {
      errors.push(`${label || url}: ${String((e && e.message) || e)}`);
    }
  }));
  events.sort((a, b) => (a.start < b.start ? -1 : 1));
  return { ok: errors.length === 0, events, error: errors.join(" / ") || undefined };
}

// พาร์ส .ics แบบเบา ๆ — คลี่บรรทัดต่อเนื่อง (ขึ้นต้นด้วยช่องว่าง) ก่อน แล้วเก็บ DTSTART/DTEND/SUMMARY/UID
function parseICS(text) {
  const lines = String(text).replace(/\r\n[ \t]/g, "").split(/\r?\n/);
  const events = [];
  let cur = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") { cur = {}; continue; }
    if (line === "END:VEVENT") {
      if (cur && cur.start && cur.end) events.push(cur);
      cur = null;
      continue;
    }
    if (!cur) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).split(";")[0].toUpperCase();
    const val = line.slice(idx + 1).trim();
    if (key === "DTSTART") cur.start = icsDate(val);
    else if (key === "DTEND") cur.end = icsDate(val);
    else if (key === "SUMMARY") cur.summary = val;
    else if (key === "UID") cur.uid = val;
  }
  return events;
}

function icsDate(v) {
  const m = String(v).match(/^(\d{4})(\d{2})(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/* ───────── ข้อมูลตัวอย่าง (โหมด demo — ยังไม่ตั้ง ADMIN_PASSWORD) ───────── */

function shiftDate(ymd, days) {
  const d = new Date(ymd + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function demoBookings(today) {
  const mk = (name, inOff, outOff, source, status, guests, phone, amount, room_no) => ({
    id: "DEMO-" + name.replace(/\s+/g, ""),
    source, name,
    checkin: shiftDate(today, inOff),
    checkout: shiftDate(today, outOff),
    guests, rooms: 1, phone, amount,
    status, note: "ข้อมูลตัวอย่าง", created: "", room_no: room_no || "",
  });
  return [
    mk("คุณสมชาย ใจดี", -2, 1, "Booking.com", "เข้าพักอยู่", 2, "081-111-2233", "2,400", "701"),
    mk("Ms. Emma Wilson", -1, 3, "Booking.com", "เข้าพักอยู่", 2, "", "3,200", "703"),
    mk("คุณวราภรณ์ ศรีสุข", 0, 2, "Booking.com", "ยืนยันแล้ว", 1, "089-555-6677", "1,600", "705"),
    mk("Mr. Kenji Tanaka", 0, 4, "Booking.com", "ยืนยันแล้ว", 2, "", "3,200"),
    mk("คุณอนันต์ พูนสุข", 1, 2, "เว็บไซต์ (จองตรง)", "รอยืนยัน", 2, "086-999-0011", "800", "714-จองตรง"),
    mk("Mr. Liam O'Connor", 2, 5, "Booking.com", "ยืนยันแล้ว", 3, "", "2,400", "707twin"),
    mk("คุณพิมพ์ชนก แก้วใส", 3, 6, "เว็บไซต์ (จองตรง)", "รอยืนยัน", 2, "092-333-4455", "2,400"),
    mk("Ms. Sofia Rossi", 5, 8, "Booking.com", "ยืนยันแล้ว", 2, "", "2,400", "710"),
    mk("คุณธนา รุ่งเรือง", -6, -4, "Booking.com", "เช็คเอาต์แล้ว", 2, "084-777-8899", "1,600", "702"),
    mk("Mr. David Chen", 7, 9, "Booking.com", "ยกเลิก", 2, "", "1,600"),
  ];
}

// ผังห้องจริง เรียงตามที่พนักงานคุ้นจาก AzHotel
const REAL_ROOMS = ["701", "702", "703", "704", "705", "706", "707twin", "708twin",
  "709", "710", "713", "714-จองตรง", "715twin", "716", "717", "718",
  "งิ้ว2", "งิ้ว3"];

function demoRooms() {
  return REAL_ROOMS.map((no) => ({
    room: no, clean: (no === "702" || no === "708twin") ? "รอทำความสะอาด" : "สะอาด", note: "",
  }));
}

function demoExpenses(today) {
  const ym = today.slice(0, 7);
  return [
    { id: "EXP-D1", date: ym + "-02", category: "ค่าไฟ", amount: "4,850", vendor: "การไฟฟ้านครหลวง", method: "โอน", note: "" },
    { id: "EXP-D2", date: ym + "-02", category: "ค่าน้ำ", amount: "980", vendor: "การประปานครหลวง", method: "โอน", note: "" },
    { id: "EXP-D3", date: ym + "-05", category: "แม่บ้าน/ของใช้", amount: "1,200", vendor: "แม็คโคร", method: "เงินสด", note: "น้ำยา+ผ้าปู" },
    { id: "EXP-D4", date: ym + "-10", category: "ซ่อมบำรุง", amount: "650", vendor: "ช่างแอร์", method: "เงินสด", note: "ล้างแอร์ 108" },
    { id: "EXP-D5", date: ym + "-15", category: "เน็ต/เคเบิล", amount: "1,070", vendor: "AIS Fibre", method: "โอน", note: "" },
  ];
}

function demoOrders(today) {
  const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
  return [
    { id: "RS-D1", created: today + " 08:10", name: "Emma Wilson", room: "701", date: today, time: "09:30", items: "ผัดไทย (กุ้ง) × 2 — ฿200; ชาไทย × 2 — ฿80", total: "280", note: "", status: "ยืนยันแล้ว", paid: "", lang: "en", channel: "line" },
    { id: "RS-D2", created: today + " 19:40", name: "สมชาย ใจดี", room: "705", date: tomorrow, time: "10:00", items: "มัสมั่น (ไก่) × 1 — ฿100; ข้าวผัด (หมู) × 1 — ฿80", total: "180", note: "ไม่เผ็ด", status: "รอยืนยัน", paid: "", lang: "th", channel: "whatsapp" },
  ];
}

function demoIcal(today) {
  return [
    { start: shiftDate(today, -2), end: shiftDate(today, 1), summary: "CLOSED - Not available", room: "ห้อง 701" },
    { start: shiftDate(today, 0), end: shiftDate(today, 4), summary: "CLOSED - Not available", room: "ห้อง 702" },
    { start: shiftDate(today, 2), end: shiftDate(today, 5), summary: "CLOSED - Not available", room: "ห้อง 703" },
  ];
}
