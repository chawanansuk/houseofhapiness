/**
 * POST /api/book — บันทึกคำขอจองตรงจากหน้าเว็บลง Google Sheets (ผ่าน Apps Script)
 *
 * เรียกจาก booking.html แบบเงียบ ๆ ตอนลูกค้ากดปุ่มส่งคำขอจอง
 * ตอบว่าสำเร็จเฉพาะเมื่อ Apps Script ยืนยันว่าบันทึกและส่ง booking id กลับมาแล้ว
 */

// rate limit แบบเบา ๆ ต่ออินสแตนซ์ (กัน spam bot ยิงถี่ — ไม่ใช่กำแพงเหล็ก แต่พอกันมือบอน)
// เผื่อกรณีหลายคนจองจากไวไฟเดียวกัน (แขกในที่พัก/ร้านกาแฟ) แต่ยังกันบอทยิงรัว
const RATE_MAX = 12, RATE_WINDOW_MS = 60 * 60 * 1000;
const SHEET_TIMEOUT_MS = 12000;
const hits = new Map();
const { dbEnabled, getStore } = require("./_store.js");

function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (list.length >= RATE_MAX) { hits.set(ip, list); return true; }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear(); // กันหน่วยความจำบวมในอินสแตนซ์อายุยาว
  return false;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "method-not-allowed" });
  }

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) {
    console.warn(JSON.stringify({ event: "booking_rate_limited" }));
    return res.status(429).json({ ok: false, error: "too-many-requests" });
  }

  const url = (process.env.SHEET_WEBAPP_URL || "").trim();
  const token = (process.env.SHEET_TOKEN || "").trim();
  if (!dbEnabled() && (!url || !token)) {
    console.error(JSON.stringify({ event: "booking_storage_not_configured" }));
    return res.status(503).json({ ok: false, saved: false, error: "booking-service-not-configured" });
  }

  const b = (req.body && typeof req.body === "object") ? req.body : {};
  const clean = (v, max) => String(v == null ? "" : v).replace(/[\r\n]+/g, " ").trim().slice(0, max);
  const room = clean(b.room, 120);
  // ช่วงเวลามาถึงจากหน้าจอง — รับเฉพาะรหัสที่รู้จัก แล้วเก็บเป็นข้อความไทยไว้ต้นหมายเหตุ
  const ARRIVAL = { before14: "ก่อน 14:00", "14-16": "14:00–16:00", "16-18": "16:00–18:00", "18-20": "18:00–20:00", "20-22": "20:00–22:00", after22: "หลัง 22:00 (ต้องยืนยัน)" };
  const arrival = ARRIVAL[clean(b.arrival, 20)] || "";
  const note = clean(b.note, 500);
  // อีเมล (ไม่บังคับ) — แขกที่ไม่มี LINE/WhatsApp ขอให้ตอบทางอีเมล เก็บไว้ต้นหมายเหตุ หลังบ้านทำปุ่มตอบกลับให้
  const emailRaw = clean(b.email, 120);
  const email = /^[^\s@|·]+@[^\s@|·]+\.[^\s@|·]{2,}$/.test(emailRaw) ? emailRaw : "";
  const row = {
    action: "add",
    token,
    source: "เว็บไซต์ (จองตรง)",
    name: clean(b.name, 120),
    phone: clean(b.phone, 40),
    checkin: clean(b.checkin, 10),
    checkout: clean(b.checkout, 10),
    guests: clean(b.guests, 5),
    rooms: clean(b.rooms, 5) || "1",
    // ยอดเงินไม่รับจากหน้าเว็บ — ราคาตกลงกันในแชท เจ้าของใส่เองในหลังบ้าน
    amount: "",
    note: [arrival ? `มาถึง: ${arrival}` : "", email ? `อีเมล: ${email} (ตอบทางอีเมล)` : "", room ? `ประเภทห้อง: ${room}` : "", note].filter(Boolean).join(" · ").slice(0, 500),
    status: "รอยืนยัน",
  };

  // วันที่ต้องเป็นวันจริงในปฏิทิน (2026-99-99 หรือ 2027-02-30 ไม่ผ่าน) — ค่าที่เก็บลงไปถูกใช้คำนวณห้องว่างของทั้งเว็บ
  const isYMD = (s) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const t = Date.parse(s + "T00:00:00Z");
    return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
  };
  const shift = (ymd, n) => new Date(Date.parse(ymd + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const todayBkk = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  // ที่พักรับจองขั้นต่ำ 2 คืน · ไม่เกิน 30 คืนต่อคำขอ (เท่ากับที่ /api/availability รับ) — พักยาวกว่านั้นคุยในแชท
  const nights = (isYMD(row.checkin) && isYMD(row.checkout))
    ? Math.round((Date.parse(row.checkout) - Date.parse(row.checkin)) / 86400000) : 0;
  const intIn = (v, lo, hi) => /^\d{1,3}$/.test(v) && Number(v) >= lo && Number(v) <= hi;
  if (!row.name || !row.phone || !isYMD(row.checkin) || !isYMD(row.checkout) || nights < 2 || nights > 30
    // เมื่อวาน (เวลาไทย) ยังรับ: แขกฝั่งอเมริกา "วันนี้" ของเขาคือเมื่อวานของไทย · ล่วงหน้าไม่เกิน ~18 เดือน
    || row.checkin < shift(todayBkk, -1) || row.checkin > shift(todayBkk, 550)
    // จำนวนห้อง/ผู้เข้าพักตามที่ฟอร์มให้เลือก (1–5 ห้อง · 1–10 ท่าน) — ค่าเกินนี้ทำให้เว็บขึ้น "เต็ม" ทุกวันได้
    || !intIn(row.rooms, 1, 5) || (row.guests && !intIn(row.guests, 1, 10))) {
    return res.status(400).json({ ok: false, error: "invalid-input" });
  }

  if (dbEnabled()) {
    try {
      const id = await getStore().addBooking(row, "web");
      // คำขอนี้เป็นฉบับแก้ไขของคำขอก่อนหน้าจากหน้าเดียวกัน → เลิกกันห้องของฉบับเก่า (ล้มเหลวก็ไม่กระทบการบันทึกฉบับใหม่)
      const replaces = clean(b.replaces, 60);
      if (replaces) await getStore().supersedeWebRequest(replaces, id, { phone: row.phone, name: row.name }).catch(() => {});
      console.info(JSON.stringify({ event: "booking_saved", bookingId: String(id) }));
      return res.status(201).json({ ok: true, saved: true, id: String(id) });
    } catch (e) {
      console.error(JSON.stringify({ event: "booking_db_failed_fallback_sheet", reason: String((e && e.message) || "db").slice(0, 120) }));
      if (!url || !token) return res.status(502).json({ ok: false, saved: false, error: "booking-storage-unavailable" });
    }
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), SHEET_TIMEOUT_MS);
  try {
    // ส่งเป็น text/plain เพื่อให้ Apps Script อ่าน e.postData.contents ได้ตรง ๆ
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(row),
      redirect: "follow",
      signal: ctrl.signal,
    });
    const text = await r.text();
    let result;
    try { result = JSON.parse(text); } catch { result = null; }
    if (!r.ok || !result || result.ok !== true || !result.id) {
      console.error(JSON.stringify({
        event: "booking_storage_rejected",
        downstreamStatus: r.status || null,
        downstreamOk: r.ok,
        payloadOk: Boolean(result && result.ok === true),
        hasId: Boolean(result && result.id),
        downstreamError: result && result.error ? String(result.error).slice(0, 80) : null,
      }));
      return res.status(502).json({ ok: false, saved: false, error: "booking-storage-failed" });
    }
    console.info(JSON.stringify({ event: "booking_saved", bookingId: String(result.id) }));
    return res.status(201).json({ ok: true, saved: true, id: String(result.id) });
  } catch (e) {
    const timedOut = e && e.name === "AbortError";
    console.error(JSON.stringify({
      event: "booking_storage_unavailable",
      reason: timedOut ? "timeout" : String((e && e.message) || "unavailable").slice(0, 120),
    }));
    return res.status(timedOut ? 504 : 502).json({
      ok: false,
      saved: false,
      error: timedOut ? "booking-storage-timeout" : "booking-storage-unavailable",
    });
  } finally {
    clearTimeout(timer);
  }
};
