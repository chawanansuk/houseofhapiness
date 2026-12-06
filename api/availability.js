/**
 * GET /api/availability?checkin=YYYY-MM-DD&checkout=YYYY-MM-DD
 *
 * เอนด์พอยต์สาธารณะสำหรับหน้าจอง — ตอบแค่ "เหลือกี่ห้อง" (ตัวเลขรวม)
 * ไม่มีข้อมูลแขกหลุดออกไปเด็ดขาด
 *
 * วิธีนับ: ต่อคืน occupied = จองตรง(ชีต) + max(จอง Booking.com ในชีต, ปฏิทิน iCal)
 * (กันนับซ้ำกรณีการจองเดียวกันโผล่ทั้งในชีตและ iCal)
 * available = ค่าต่ำสุดของ (ห้องทั้งหมด - occupied) ตลอดช่วงที่เลือก แล้วหัก SAFETY_BUFFER
 *
 * การจองที่ "ไม่รู้วันที่" (อีเมล Booking.com ไม่บอกวัน — checkin/checkout ว่าง)
 * นับแยกเป็น unknown และตอบ warning:"uncertain" ให้หน้าเว็บเปลี่ยนข้อความ
 * เป็น "ขอเช็คห้องว่างก่อน" แทนการยืนยันจำนวนห้องที่อาจไม่จริง
 *
 * env เสริม: SAFETY_BUFFER = จำนวนห้องที่กันไว้ไม่ขายผ่านเว็บ (ค่าเริ่มต้น 1)
 */

// ผังจริง ส.ค. 2026: เปลี่ยนชื่อห้องสองเตียง + ถอดงิ้ว1/งิ้ว4 ออกจากยอดห้องรวม
// (ชีตอาจยังเป็นชื่อเก่า จนกว่าเจ้าของจะรัน applyRealRoomList — no-op เมื่อชีตอัปเดตแล้ว)
const ROOM_RENAMES = { "707-สองเตียง": "707twin", "708-สองเตียง": "708twin", "715-สองเตียง": "715twin" };
const ROOM_REMOVED = ["งิ้ว1", "งิ้ว4", "จั่ว1", "จั่ว4"];
const { dbEnabled, getStore, background, INACTIVE_RE } = require("./_store.js");
const AVAIL_SYNC_MS = 5 * 60 * 1000;
function normalizeRooms(rooms) {
  const seen = new Set();
  const out = [];
  for (const r of rooms || []) {
    const s = String((r && r.room) == null ? "" : r.room).trim();
    const name = ROOM_RENAMES[s] || s;
    if (!name || ROOM_REMOVED.includes(name) || seen.has(name)) continue;
    seen.add(name);
    out.push({ ...r, room: name });
  }
  return out;
}

module.exports = async (req, res) => {
  // error ห้ามแคช; จะตั้ง edge cache เฉพาะก่อนตอบสำเร็จ
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "method-not-allowed" });
  }

  const isYMD = (s) => {
    const value = String(s || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year
      && date.getUTCMonth() === month - 1
      && date.getUTCDate() === day;
  };
  const ci = String((req.query && req.query.checkin) || "");
  const co = String((req.query && req.query.checkout) || "");
  if (!isYMD(ci) || !isYMD(co) || co <= ci) {
    return res.status(400).json({ ok: false, error: "invalid-dates" });
  }
  const nights = Math.round((Date.parse(co) - Date.parse(ci)) / 86400000);
  if (nights > 30) return res.status(400).json({ ok: false, error: "range-too-long" });

  const demoMode = !(process.env.ADMIN_PASSWORD || "").trim();
  let bookings = [], rooms = [], ical = [];

  if (demoMode) {
    const today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    bookings = demoBookings(today);
    rooms = Array.from({ length: 18 }, (_, i) => ({ room: "R" + i })); // ผังจริงมี 18 ห้อง
  } else {
    let fromDb = false;
    if (dbEnabled()) {
      try {
        await getStore().bootstrapFromSheet();
        const d = await getStore().listAll();
        bookings = d.bookings; rooms = normalizeRooms(d.rooms); fromDb = true;
        // เดิมการจองใหม่/การยกเลิกจากอีเมล Booking.com เข้าฐานข้อมูลเฉพาะตอนมีคนเปิดหลังบ้าน
        // ช่วงกลางคืนที่ไม่มีใครเปิด เว็บแขกจึงโชว์ห้องว่างจากข้อมูลเก่าได้หลายชั่วโมง (ห้องที่ถูกยกเลิกยังถูกกัน · ห้องที่เพิ่งถูกจองยังดูว่าง)
        // ตอนนี้คำขอเช็คห้องว่างกระตุ้นการซิงก์เองได้ อย่างมากทุก 5 นาที ทำเบื้องหลัง ไม่ทำให้แขกรอ
        background(getStore().syncFromSheetIfStale({ minIntervalMs: AVAIL_SYNC_MS, via: "availability" }));
      } catch (e) {
        console.error(JSON.stringify({ event: "availability_db_failed_fallback_sheet", reason: String((e && e.message) || e).slice(0, 120) }));
      }
    }
    if (!fromDb) {
    const [sheet, ic] = await Promise.all([fetchSheet(), fetchIcal()]);
    if (!sheet.ok || !ic.ok) {
      console.error(JSON.stringify({
        event: "availability_upstream_failed",
        sheet: sheet.error || "ok",
        ical: ic.error || "ok",
      }));
      return res.status(503).json({ ok: false, error: "availability-unavailable", retryable: true });
    }
    bookings = sheet.rows;
    // ถอดห้องที่เลิกใช้ (งิ้ว1/งิ้ว4) ออกจากยอดรวม แม้ชีตยังไม่ได้ลบแถว
    // และกันชื่อซ้ำกรณีชีตมีทั้งชื่อเก่า (707-สองเตียง) และชื่อใหม่ (707twin)
    rooms = normalizeRooms(sheet.rooms);
    ical = ic.events;
    }
  }

  // ผังหลังบ้านมี 18 ช่อง แต่ขายจริง 15 ยูนิต (เจ้าของยืนยัน พ.ย. 2569) → เว็บไม่บอกแขกว่าว่างเกิน 15
  const sellable = Number(process.env.SELLABLE_ROOMS) > 0 ? Number(process.env.SELLABLE_ROOMS) : 15;
  const total = Math.min(rooms.length || sellable, sellable);
  // ยกเลิก / ไม่มา (no-show) / เก็บถาวร = ไม่กันห้อง (กฎเดียวกับ api/_store.js INACTIVE_RE)
  const notCancelled = bookings.filter((b) => !INACTIVE_RE.test(String(b.status || "")));
  const active = notCancelled.filter((b) => isYMD(b.checkin) && isYMD(b.checkout));
  // เช็คเอาต์ก่อนกำหนด: ห้องว่างตั้งแต่วันนี้ ไม่ต้องรอวันออกเดิม (หลังบ้านใช้กฎเดียวกันใน coversNight)
  const todayBkk = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  const isOut = (b) => /เช็คเอาต์|checked.?out/i.test(String(b.status || ""));
  // การจองที่ยังไม่รู้วันที่ = กันห้องอยู่ที่ไหนสักวันแต่ระบุไม่ได้ — ห้ามการันตีเลขห้องว่าง
  const unknown = notCancelled.length - active.length;
  const isBdc = (b) => /booking\.com/i.test(String(b.source || ""));
  const roomCount = (b) => {
    const count = Number(b && b.rooms);
    // การจองเดียวกินห้องได้ไม่เกินจำนวนห้องที่ขายจริง — ค่าเพี้ยน (เช่น 99999 จากอีเมลที่อ่านผิด) ต้องไม่ทำให้เต็มเกินจริง
    return Number.isFinite(count) && count >= 1 ? Math.min(Math.floor(count), total) : 1;
  };
  const countRooms = (entries) => entries.reduce((sum, booking) => sum + roomCount(booking), 0);

  const nightAvail = (d) => {
    const stay = active.filter((b) => b.checkin <= d && d < b.checkout && !(isOut(b) && d >= todayBkk));
    const direct = countRooms(stay.filter((b) => !isBdc(b)));
    const bdcSheet = countRooms(stay.filter(isBdc));
    const bdcIcal = ical.filter((e) => e.start <= d && d < e.end).length;
    const occupied = direct + Math.max(bdcSheet, bdcIcal);
    return Math.max(0, total - occupied);
  };
  const rawStr = (process.env.SAFETY_BUFFER || "").trim();
  const rawBuffer = rawStr === "" ? NaN : Number(rawStr); // ระวัง: Number("") = 0 ไม่ใช่ NaN
  const buffer = Number.isFinite(rawBuffer) && rawBuffer >= 0 ? Math.floor(rawBuffer) : 1;
  const rangeAvail = (from, to) => {
    let min = total;
    for (let d = from; d < to; d = shiftDate(d, 1)) min = Math.min(min, nightAvail(d));
    return Math.max(0, min - (demoMode ? 0 : buffer));
  };
  const available = rangeAvail(ci, co);

  const out = {
    ok: true, demo: demoMode, total, nights,
    available,
    full: available <= 0 && unknown === 0,
  };
  if (unknown > 0) { out.unknown = unknown; out.warning = "uncertain"; }
  // ห้องเต็ม → เสนอวันใกล้เคียง (จำนวนคืนเท่าเดิม เลื่อนไม่เกิน ±7 วัน ไม่ย้อนก่อนวันนี้) สูงสุด 3 ช่วง
  // ตอบแค่ช่วงวันที่ ไม่มีจำนวนห้องหรือข้อมูลแขก · ไม่เสนอเมื่อมีการจองไม่รู้วันที่ (ตัวเลขไม่แน่นอน)
  if (out.full && String((req.query && req.query.suggest) || "") === "1") {
    const today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    const alts = [];
    for (let k = 1; k <= 7 && alts.length < 3; k++) {
      for (const off of [k, -k]) {
        const a = shiftDate(ci, off);
        if (a < today || alts.length >= 3) continue;
        const b = shiftDate(co, off);
        if (rangeAvail(a, b) > 0) alts.push({ checkin: a, checkout: b });
      }
    }
    out.alternatives = alts;
  }
  res.setHeader("Cache-Control", "s-maxage=120, stale-while-revalidate=300");
  return res.status(200).json(out);
};

/* ── helpers (สำเนาย่อจาก data.js — แต่ละ function ต้อง standalone) ── */

function shiftDate(ymd, days) {
  const d = new Date(ymd + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function fetchSheet() {
  const url = (process.env.SHEET_WEBAPP_URL || "").trim();
  const token = (process.env.SHEET_TOKEN || "").trim();
  if (!url || !token) return { ok: false, rows: [], rooms: [], error: "not-configured" };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const sep = url.includes("?") ? "&" : "?";
    const r = await fetch(`${url}${sep}action=list&token=${encodeURIComponent(token)}`, {
      redirect: "follow", signal: ctrl.signal,
    });
    if (!r.ok) return { ok: false, rows: [], rooms: [], error: `http-${r.status || "error"}` };
    const j = await r.json();
    if (!Array.isArray(j && j.bookings)) {
      return { ok: false, rows: [], rooms: [], error: "invalid-response" };
    }
    return {
      ok: true,
      rows: j.bookings,
      // รองรับ Apps Script deployment รุ่นเก่าที่ยังไม่ส่ง rooms;
      // ตัวคำนวณมี fallback จำนวนห้องอยู่แล้ว
      rooms: Array.isArray(j.rooms) ? j.rooms : [],
    };
  } catch (e) {
    return { ok: false, rows: [], rooms: [], error: e && e.name === "AbortError" ? "timeout" : "unavailable" };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchIcal() {
  const raw = (process.env.BOOKING_ICAL_URLS || "").trim();
  if (!raw) return { ok: true, events: [] };
  const entries = raw.split(",").map((s) => s.trim()).filter(Boolean)
    .map((s) => { const i = s.indexOf("|"); return i > 0 ? s.slice(i + 1).trim() : s; });
  const events = [];
  let failures = 0;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    await Promise.all(entries.map(async (url) => {
      try {
        const r = await fetch(url, { redirect: "follow", signal: ctrl.signal });
      if (!r.ok) { failures++; return; }
      const lines = String(await r.text()).replace(/\r\n[ \t]/g, "").split(/\r?\n/);
      let cur = null;
      for (const line of lines) {
        if (line === "BEGIN:VEVENT") { cur = {}; continue; }
        if (line === "END:VEVENT") { if (cur && cur.start && cur.end) events.push(cur); cur = null; continue; }
        if (!cur) continue;
        const idx = line.indexOf(":");
        if (idx < 0) continue;
        const key = line.slice(0, idx).split(";")[0].toUpperCase();
        const m = line.slice(idx + 1).trim().match(/^(\d{4})(\d{2})(\d{2})/);
        if (key === "DTSTART" && m) cur.start = `${m[1]}-${m[2]}-${m[3]}`;
        else if (key === "DTEND" && m) cur.end = `${m[1]}-${m[2]}-${m[3]}`;
      }
      } catch { failures++; }
    }));
  } finally {
    clearTimeout(timer);
  }
  return failures > 0
    ? { ok: false, events, error: "feed-unavailable" }
    : { ok: true, events };
}

function demoBookings(today) {
  const mk = (inOff, outOff, source) => ({
    source, status: "ยืนยันแล้ว",
    checkin: shiftDate(today, inOff), checkout: shiftDate(today, outOff),
  });
  return [
    mk(-2, 1, "Booking.com"), mk(-1, 3, "Booking.com"), mk(0, 2, "Booking.com"),
    mk(0, 4, "Booking.com"), mk(1, 2, "เว็บไซต์ (จองตรง)"), mk(2, 5, "Booking.com"),
    mk(3, 6, "เว็บไซต์ (จองตรง)"), mk(5, 8, "Booking.com"),
  ];
}
