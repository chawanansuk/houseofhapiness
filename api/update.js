/**
 * POST /api/update — write admin actions to Google Sheets through Apps Script.
 */

const SHEET_TIMEOUT_MS = 12000;
const { dbEnabled, getStore } = require("./_store.js");
const { resolveRole } = require("./_auth.js");

// ชื่อห้องใหม่ → ชื่อเดิมในชีต: ชีตที่ยังไม่ได้รัน applyRealRoomList ใช้ชื่อเก่าอยู่
// ถ้าอัปเดตสถานะห้องด้วยชื่อใหม่ไม่เจอ จะลองชื่อเดิมให้อีกครั้งอัตโนมัติ
const ROOM_OLD_NAMES = { "707twin": "707-สองเตียง", "708twin": "708-สองเตียง", "715twin": "715-สองเตียง" };

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "method-not-allowed" });
  }

  const { role, demoMode, blocked, unavailable, user } = await resolveRole(req);
  if (!role) {
    if (blocked) return res.status(429).json({ ok: false, error: "too-many-attempts", demo: demoMode });
    if (unavailable) return res.status(503).json({ ok: false, saved: false, error: "db-unavailable" });
    return res.status(401).json({ ok: false, error: "unauthorized", demo: demoMode });
  }
  // ผู้กด: บทบาท + ชื่อ (เมื่อเข้าด้วยบัญชีของตัวเอง) — เก็บลงประวัติการแก้ไข
  const actor = { role, who: user ? (user.name || user.email) : "" };

  const b = (req.body && typeof req.body === "object") ? req.body : {};
  const action = String(b.action || "");
  if (!["update", "roomclean", "add", "expadd", "expdel", "orderupdate"].includes(action)) {
    return res.status(400).json({ ok: false, error: "unknown-action" });
  }

  // ผู้ช่วยเจ้าหน้าที่: ดูได้อย่างเดียว — ปฏิเสธทุกคำสั่งที่ฝั่งเซิร์ฟเวอร์ ไม่ใช่แค่ซ่อนปุ่มในหน้าจอ
  if (role === "assistant") {
    return res.status(403).json({ ok: false, error: "read-only" });
  }
  // แม่บ้าน: เปลี่ยนได้อย่างเดียวคือสถานะความสะอาดของห้อง
  if (role === "housekeeper" && action !== "roomclean") {
    return res.status(403).json({ ok: false, error: "staff-not-allowed" });
  }
  if (role !== "admin") {
    if (action === "expadd" || action === "expdel") {
      return res.status(403).json({ ok: false, error: "staff-not-allowed" });
    }
    // เงินทุกช่อง ไม่ใช่แค่ยอดรวม — พนักงานแก้สถานะการชำระ/ยอดที่รับแล้วไม่ได้
    for (const k of ["amount", "paid", "pay_status"]) {
      delete b[k];
      if (b.fields && typeof b.fields === "object") delete b.fields[k];
    }
  }

  // สร้างการจองสถานะ "เข้าพักอยู่" ต้องมีห้อง — ไม่งั้นแขกถูกนับว่าพักแต่ไม่อยู่ในผังห้องใด
  if (action === "add" && /เข้าพัก/.test(String(b.status || "")) && !String(b.room_no || "").trim()) {
    return res.status(400).json({ ok: false, saved: false, error: "room-required" });
  }

  if (demoMode) {
    return res.status(200).json({ ok: true, demo: true, saved: false });
  }

  // ฐานข้อมูล Postgres เมื่อตั้ง DATABASE_URL — เขียนตรง ไม่ผ่าน Apps Script
  if (dbEnabled()) {
    try {
      const st = getStore();
      let out;
      if (action === "update") {
        // รวมรายการซ้ำ: ยอดเงินของรายการที่ถูกยกเลิกตามเข้ามาเอง (ค่าที่เจ้าของส่งมาเองยังชนะ · ของพนักงานถูกตัดไปแล้วข้างบน)
        let fields = (b.fields && typeof b.fields === "object") ? b.fields : {};
        if (b.merge_from && typeof st.mergeMoney === "function") fields = { ...(await st.mergeMoney(b.id, b.merge_from)), ...fields };
        out = await st.updateBooking(b.id, fields, actor);
      }
      else if (action === "roomclean") out = await st.setRoomClean(b.room, b.clean, b.note, actor);
      else if (action === "add") out = { ok: true, id: await st.addBooking({ ...b, source: b.source || "เว็บไซต์ (จองตรง)" }, actor) };
      else if (action === "expadd") out = (!b.amount || !b.date) ? { ok: false, error: "missing-fields" } : { ok: true, id: await st.addExpense(b, actor) };
      else if (action === "expdel") out = await st.deleteExpense(b.id, actor);
      else if (action === "orderupdate") out = await st.updateOrder(b.id, b.fields || {}, actor);
      // ห้องชนกับการจองอื่น → 409 พร้อมบอกว่าชนกับใคร (ฝั่งหลังบ้านแสดงข้อความให้ผู้ใช้)
      if (out && out.error === "room-taken") return res.status(409).json({ ok: false, saved: false, error: "room-taken", conflict: out.conflict || null });
      if (!out || out.ok !== true) return res.status(502).json({ ok: false, saved: false, error: (out && out.error) || "update-storage-failed" });
      return res.status(200).json({ ok: true, saved: true, id: out.id });
    } catch (e) {
      // เพิ่มการจองพร้อมระบุห้องที่ชนกับรายการอื่น → ไม่ใช่ความผิดพลาดของฐานข้อมูล ห้ามไหลไปเขียนชีต
      if (e && e.code === "room-taken") return res.status(409).json({ ok: false, saved: false, error: "room-taken", conflict: e.conflict ? { id: e.conflict.id, name: e.conflict.name, checkin: e.conflict.checkin, checkout: e.conflict.checkout } : null });
      console.error(JSON.stringify({ event: "db_write_failed", action, reason: String((e && e.message) || e).slice(0, 160) }));
      // ฐานข้อมูลเขียนไม่ได้: การแก้ไข (จัดห้อง/เช็คอิน/แม่บ้าน/ออเดอร์/ลบรายจ่าย) ห้ามไปเขียนชีตแล้วตอบว่าสำเร็จ
      // เพราะการซิงก์จากชีตรับเฉพาะแถวใหม่ — ค่าที่แก้ในชีตจะไม่กลับเข้าฐานข้อมูลอีกเลย ให้ผู้ใช้กดใหม่แทน
      // (เฉพาะ "add"/"expadd" ที่เป็นแถวใหม่เท่านั้นที่ซิงก์กลับได้ จึงยังเขียนชีตสำรองได้)
      if (action !== "add" && action !== "expadd") return res.status(503).json({ ok: false, saved: false, error: "db-unavailable" });
    }
  }

  const url = (process.env.SHEET_WEBAPP_URL || "").trim();
  const token = (process.env.SHEET_TOKEN || "").trim();
  if (!url || !token) {
    console.error(JSON.stringify({ event: "admin_update_storage_not_configured" }));
    return res.status(503).json({ ok: false, saved: false, error: "update-service-not-configured" });
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), SHEET_TIMEOUT_MS);
  try {
    const send = async (payload) => {
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ ...payload, token }),
        redirect: "follow",
        signal: ctrl.signal,
      });
      const text = await resp.text();
      let parsed;
      try { parsed = JSON.parse(text); } catch { parsed = null; }
      return { r: resp, result: parsed };
    };

    let { r, result } = await send(b);
    // ชีตเก่ายังไม่รู้จักชื่อห้องใหม่ (707twin ฯลฯ) — ลองชื่อเดิมอีกครั้ง
    if (action === "roomclean" && result && result.error === "room-not-found" && ROOM_OLD_NAMES[String(b.room || "")]) {
      ({ r, result } = await send({ ...b, room: ROOM_OLD_NAMES[String(b.room)] }));
    }

    if (!r.ok || !result || result.ok !== true) {
      console.error(JSON.stringify({
        event: "admin_update_storage_rejected",
        downstreamStatus: r.status || null,
        downstreamOk: r.ok,
        payloadOk: Boolean(result && result.ok === true),
        downstreamError: result && result.error ? String(result.error).slice(0, 80) : null,
      }));
      return res.status(502).json({ ok: false, saved: false, error: "update-storage-failed" });
    }

    return res.status(200).json({ ok: true, saved: true, id: result.id });
  } catch (e) {
    const timedOut = e && e.name === "AbortError";
    console.error(JSON.stringify({
      event: "admin_update_storage_unavailable",
      reason: timedOut ? "timeout" : String((e && e.message) || "unavailable").slice(0, 120),
    }));
    return res.status(timedOut ? 504 : 502).json({
      ok: false,
      saved: false,
      error: timedOut ? "update-storage-timeout" : "update-storage-unavailable",
    });
  } finally {
    clearTimeout(timer);
  }
};
