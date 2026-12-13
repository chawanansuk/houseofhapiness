/**
 * ทดสอบ API ทุกตัวในโหมดฐานข้อมูล (DATABASE_URL ตั้งแล้ว) ด้วย PGlite — เส้นทางเดียวกับที่รันบน Vercel หลังสลับระบบ
 * รัน: node tests/api-db.test.js
 */
const assert = require("assert");
const { PGlite } = require("@electric-sql/pglite");

process.env.ADMIN_PASSWORD = "test-admin";
process.env.STAFF_PASSWORD = "test-staff";
process.env.DATABASE_URL = "postgres://test";          // แค่ให้ dbEnabled() จริง — pool จริงถูกแทนด้วย PGlite ด้านล่าง
process.env.SHEET_WEBAPP_URL = "";                      // ต้องไม่ถูกเรียกเลยในโหมดนี้
process.env.SHEET_TOKEN = "";
process.env.BOOKING_ICAL_URLS = "";
global.fetch = async () => { throw new Error("fetch must not be called in db mode"); };

const store = require("../api/_store.js");
const db = new PGlite();
store.__setStore(store.createStore(async (sql, params) => { const r = await db.query(sql, params); return { rows: r.rows, rowCount: r.affectedRows != null ? r.affectedRows : r.rows.length }; }));

const data = require("../api/data.js");
const update = require("../api/update.js");
const book = require("../api/book.js");
const order = require("../api/order.js");
const site = require("../api/site.js");
const availability = require("../api/availability.js");
const health = require("../api/health.js");
const migrate = require("../api/migrate.js");
const authApi = require("../api/auth.js");
const authLib = require("../api/_auth.js");

function call(handler, { method = "GET", query = {}, headers = {}, body = {} } = {}) {
  return new Promise((resolve, reject) => {
    const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(o) { resolve({ code: this.code, body: o }); }, end() { resolve({ code: this.code, body: null }); } };
    Promise.resolve(handler({ method, query, headers, body }, res)).catch(reject);
  });
}
const admin = { "x-admin-key": "test-admin" }, staff = { "x-admin-key": "test-staff" };
const d = (off) => new Date(Date.now() + off * 86400000).toISOString().slice(0, 10);

(async () => {
  // 1) /api/data ว่างเปล่าแต่มีห้อง 18 ช่อง · sources.db
  let r = await call(data, { headers: admin });
  assert.equal(r.code, 200); assert.equal(r.body.rooms.length, 18); assert.equal(r.body.sources.db, true); assert.deepEqual(r.body.orders, []);

  // 2) จองตรงจากเว็บ → บันทึกในฐานข้อมูล
  r = await call(book, { method: "POST", body: { name: "Somchai Web", phone: "0812345678", checkin: d(5), checkout: d(7), guests: "2", rooms: "1", room: "Standard", note: "มาถึง 15:00", total: "", email: "guest@example.com", arrival: "18-20" } });
  assert.equal(r.code, 201); assert.match(r.body.id, /^WEB-/);
  const webId = r.body.id;

  // 3) รูมเซอร์วิสจากเว็บ
  r = await call(order, { method: "POST", headers: { "x-forwarded-for": "1.2.3.4" }, body: { name: "Somchai Web", room: "701", date: d(1), time: "09:30", lang: "th", channel: "line", items: [{ th: "ผัดไทย", variant: "กุ้ง", qty: 2, price: 100 }] } });
  assert.equal(r.code, 201); assert.match(r.body.id, /^RS-/);
  const rsId = r.body.id;

  // 4) หลังบ้าน: จัดห้อง (staff) / เช็คอิน / รับเงิน (admin) / ห้องสกปรก / ออเดอร์ส่งแล้ว
  r = await call(update, { method: "POST", headers: staff, body: { action: "update", id: webId, fields: { room_no: "704", amount: "9999" } } });
  assert.equal(r.code, 200); assert.equal(r.body.saved, true);
  r = await call(update, { method: "POST", headers: admin, body: { action: "update", id: webId, fields: { status: "เข้าพักอยู่", amount: "1400", paid: "1400", pay_status: "จ่ายครบ" } } });
  assert.equal(r.code, 200);
  r = await call(update, { method: "POST", headers: staff, body: { action: "roomclean", room: "704", clean: "รอทำความสะอาด" } });
  assert.equal(r.code, 200);
  r = await call(update, { method: "POST", headers: staff, body: { action: "orderupdate", id: rsId, fields: { status: "ส่งแล้ว", paid: "200" } } });
  assert.equal(r.code, 200);
  r = await call(update, { method: "POST", headers: staff, body: { action: "expadd", date: d(0), amount: "500", category: "ของใช้" } });
  assert.equal(r.code, 403, "พนักงานห้ามบันทึกรายจ่าย");
  r = await call(update, { method: "POST", headers: admin, body: { action: "expadd", date: d(0), amount: "500", category: "ของใช้", vendor: "แม็คโคร", method: "เงินสด", note: "" } });
  assert.equal(r.code, 200); const expId = r.body.id; assert.match(expId, /^EXP-/);
  r = await call(update, { method: "POST", headers: admin, body: { action: "update", id: "NOPE", fields: { status: "x" } } });
  assert.equal(r.code, 502, "ไม่พบรายการ → 502 เหมือนเดิม");
  r = await call(update, { method: "POST", headers: admin, body: { action: "add", name: "Walk-in", checkin: d(1), checkout: d(3), room_no: "705", source: "จองตรง", status: "เข้าพักอยู่", amount: "1400", guests: "2" } });
  assert.equal(r.code, 200); assert.match(r.body.id, /^WEB-/);

  // 5) /api/data สะท้อนทุกอย่าง — และพนักงานไม่เห็นยอดเงิน/รายจ่าย
  r = await call(data, { headers: admin });
  const b = r.body.bookings.find((x) => x.id === webId);
  assert.equal(b.room_no, "704"); assert.equal(b.status, "เข้าพักอยู่"); assert.equal(b.amount, "1400", "พนักงานส่ง amount มาต้องถูกตัดออก ค่าที่เจ้าของใส่ต้องอยู่"); assert.equal(b.pay_status, "จ่ายครบ");
  assert.equal(r.body.rooms.find((x) => x.room === "704").clean, "รอทำความสะอาด");
  assert.match(b.note, /^มาถึง: 18:00–20:00 · อีเมล: guest@example\.com \(ตอบทางอีเมล\) · ประเภทห้อง: Standard · มาถึง 15:00$/, "เวลามาถึงและอีเมลแขกต้องอยู่ต้นหมายเหตุ");
  assert.equal(r.body.orders[0].status, "ส่งแล้ว");
  assert.equal(r.body.expenses.length, 1);
  assert.ok(r.body.activity && Array.isArray(r.body.activity.rows) && r.body.activity.rows.some((x) => x.actor === "staff"), "เจ้าของเห็นสรุปการใช้งานของพนักงาน");
  r = await call(data, { headers: staff });
  assert.equal(r.body.activity, undefined, "พนักงานไม่เห็นสรุปการใช้งานของทีม");
  assert.equal(r.body.bookings.find((x) => x.id === webId).amount, ""); assert.deepEqual(r.body.expenses, []); assert.equal(r.body.orders.length, 1, "พนักงานต้องเห็นออเดอร์อาหาร");
  r = await call(data, { headers: { "x-admin-key": "wrong" } });
  assert.equal(r.code, 401);

  // 6) ห้องว่างสาธารณะคำนวณจากฐานข้อมูล: ผัง 18 ช่อง แต่ขายจริง 15 · webId ห้อง 704 ใช้ช่วง d(5)-d(7) → 15-1-buffer1 = 13
  r = await call(availability, { query: { checkin: d(5), checkout: d(7) } });
  assert.equal(r.code, 200); assert.equal(r.body.total, 15); assert.equal(r.body.available, 13);

  // 7) /api/site จากฐานข้อมูล
  r = await call(site);
  assert.equal(r.body.source, "db"); assert.ok(r.body.ann && !("prices" in r.body), "ฐานข้อมูล: ส่งเฉพาะประกาศ ไม่ส่งราคา");

  // 8) health ตัดสินจากฐานข้อมูล
  r = await call(health);
  assert.equal(r.code, 200); assert.equal(r.body.checks.db, "ok");

  // 9) /api/migrate: สถานะ + ต้องเป็นเจ้าของ
  r = await call(migrate, { headers: admin });
  assert.equal(r.code, 200); assert.equal(r.body.counts.bookings, 2);
  r = await call(migrate, { headers: staff });
  assert.equal(r.code, 401);

  // 10) ลบรายจ่าย
  r = await call(update, { method: "POST", headers: admin, body: { action: "expdel", id: expId } });
  assert.equal(r.code, 200);
  r = await call(data, { headers: admin });
  assert.equal(r.body.expenses.length, 0);

  // 11) พนักงานห้ามแตะข้อมูลการเงินทุกช่อง (ไม่ใช่แค่ยอดรวม)
  r = await call(update, { method: "POST", headers: staff, body: { action: "update", id: webId, fields: { room_no: "706", paid: "0", pay_status: "ค้างชำระ" } } });
  assert.equal(r.code, 200);
  r = await call(data, { headers: admin });
  const afterStaff = r.body.bookings.find((x) => x.id === webId);
  assert.equal(afterStaff.room_no, "706", "พนักงานย้ายห้องได้ตามปกติ");
  assert.equal(afterStaff.paid, "1400", "พนักงานต้องแก้ยอดที่รับแล้วไม่ได้");
  assert.equal(afterStaff.pay_status, "จ่ายครบ", "พนักงานต้องแก้สถานะการชำระไม่ได้");
  r = await call(data, { headers: staff });
  const seenByStaff = r.body.bookings.find((x) => x.id === webId);
  assert.equal(seenByStaff.paid, "", "พนักงานต้องไม่เห็นยอดที่รับแล้ว");
  assert.equal(seenByStaff.pay_status, "", "พนักงานต้องไม่เห็นสถานะการชำระ");

  // 11.5) พนักงานกดรวมรายการซ้ำ: ส่งยอดเงินเองไม่ได้ แต่ยอดที่รับแล้วของรายการที่ถูกยกเลิกต้องตามเข้ารายการที่เก็บไว้
  r = await call(update, { method: "POST", headers: admin, body: { action: "add", id: "BDC-8300000001", source: "Booking.com", name: "Merge Guest", checkin: d(40), checkout: d(42), status: "ยืนยันแล้ว" } });
  assert.equal(r.code, 200);
  r = await call(update, { method: "POST", headers: admin, body: { action: "add", source: "จองตรง", name: "merge guest", checkin: d(40), checkout: d(42), room_no: "713", status: "ยืนยันแล้ว", paid: "800", pay_status: "มัดจำ" } });
  assert.equal(r.code, 200);
  const mDrop = r.body.id;
  // ยังไม่ได้ยกเลิกตัวซ้ำ → merge_from ต้องไม่ดึงยอดเงินจากรายการที่ยังใช้งานอยู่
  r = await call(update, { method: "POST", headers: staff, body: { action: "update", id: "BDC-8300000001", merge_from: mDrop, fields: { note: "ลองก่อนยกเลิก" } } });
  assert.equal(r.code, 200);
  r = await call(data, { headers: admin });
  assert.equal(r.body.bookings.find((x) => x.id === "BDC-8300000001").paid, "", "รายการที่ยังไม่ถูกยกเลิกเพราะซ้ำ ต้องไม่ถูกดึงยอดเงิน");
  r = await call(update, { method: "POST", headers: staff, body: { action: "update", id: mDrop, fields: { status: "ยกเลิก", note: "รายการซ้ำของ #BDC-8300000001 (รวมแล้ว)" } } });
  assert.equal(r.code, 200);
  r = await call(update, { method: "POST", headers: staff, body: { action: "update", id: "BDC-8300000001", merge_from: mDrop, fields: { room_no: "713", note: "รวมกับรายการซ้ำ #" + mDrop, paid: "99999" } } });
  assert.equal(r.code, 200); assert.equal(r.body.saved, true);
  r = await call(data, { headers: admin });
  const mKeep = r.body.bookings.find((x) => x.id === "BDC-8300000001");
  assert.equal(mKeep.room_no, "713", "พนักงานรวมแล้วรายการ Booking.com ต้องได้ห้อง");
  assert.equal(mKeep.paid, "800", "ยอดที่รับแล้วต้องตามมาจากรายการที่ยกเลิก ไม่ใช่ตัวเลขที่พนักงานส่งมา");
  assert.equal(mKeep.pay_status, "มัดจำ", "สถานะการชำระต้องตามมาด้วย");
  // รายการที่ไม่ได้ถูกยกเลิกเพราะซ้ำกับรายการนี้ → ดึงยอดเงินไม่ได้
  r = await call(update, { method: "POST", headers: admin, body: { action: "add", id: "BDC-8300000002", source: "Booking.com", name: "Other Guest", checkin: d(44), checkout: d(46), status: "ยืนยันแล้ว" } });
  r = await call(update, { method: "POST", headers: staff, body: { action: "update", id: "BDC-8300000002", merge_from: mDrop, fields: { note: "x" } } });
  assert.equal(r.code, 200);
  r = await call(data, { headers: admin });
  assert.equal(r.body.bookings.find((x) => x.id === "BDC-8300000002").paid, "", "ห้ามดึงยอดเงินจากรายการซ้ำของคนอื่น");

  // 11.7) บัญชีพนักงานรายคน: เข้าด้วยอีเมล + รหัสผ่าน · เจ้าของจัดการบัญชี · ประวัติบอกชื่อคนกด · แม่บ้านเห็นเท่าที่จำเป็น
  {
    const post = (headers, body) => call(authApi, { method: "POST", headers: { "user-agent": "t", ...headers }, body });
    // เจ้าของเท่านั้นที่จัดการบัญชีได้
    r = await post(staff, { action: "users" }); assert.equal(r.code, 403);
    r = await post({}, { action: "users" }); assert.equal(r.code, 401);
    r = await post(admin, { action: "users" });
    assert.equal(r.code, 200); assert.deepEqual(r.body.users, []); assert.deepEqual(r.body.sharedStaff, { configured: true, off: false });
    // ข้อมูลไม่ครบ/บทบาทแปลก → ปฏิเสธ
    r = await post(admin, { action: "useradd", name: "Mew", email: "not-an-email", role: "staff" }); assert.equal(r.code, 400);
    r = await post(admin, { action: "useradd", name: "Mew", email: "mew@example.com", role: "admin" }); assert.equal(r.code, 400, "สร้างบัญชีระดับเจ้าของผ่านหน้านี้ไม่ได้");
    // สร้างบัญชี → ได้รหัสชั่วคราวครั้งเดียว
    r = await post(admin, { action: "useradd", name: "Mew", email: "Mew@Example.com", role: "staff" });
    assert.equal(r.code, 200); assert.match(r.body.tempPassword, /^[a-z2-9]{4}-[a-z2-9]{4}$/); assert.equal(r.body.email, "mew@example.com");
    const mewId = r.body.id, mewTemp = r.body.tempPassword;
    r = await post(admin, { action: "useradd", name: "Mew 2", email: "mew@example.com", role: "staff" }); assert.equal(r.code, 409, "อีเมลซ้ำ");
    r = await post(admin, { action: "useradd", name: "Thunym", email: "thunym@example.com", role: "housekeeper" });
    const hkId = r.body.id, hkTemp = r.body.tempPassword;
    r = await post(admin, { action: "users" });
    assert.equal(r.body.users.length, 2);
    assert.ok(!JSON.stringify(r.body).includes("pass_hash") && !JSON.stringify(r.body).includes(mewTemp), "รายชื่อบัญชีต้องไม่มี hash หรือรหัสผ่าน");
    const stored = (await db.query("SELECT pass_hash, pass_salt FROM staff_users WHERE id = $1", [mewId])).rows[0];
    assert.ok(stored.pass_hash.length === 64 && stored.pass_hash !== mewTemp && stored.pass_salt.length === 32, "ฐานข้อมูลเก็บ hash + salt ไม่ใช่รหัสผ่าน");

    // เข้าสู่ระบบ: รหัสผิด / ไม่มีอีเมลนี้ ได้คำตอบเดียวกัน · รหัสถูกได้โทเค็น
    r = await post({}, { action: "login", email: "mew@example.com", password: "wrong-pass" }); assert.equal(r.code, 401); assert.equal(r.body.error, "bad-credentials");
    r = await post({}, { action: "login", email: "nobody@example.com", password: "wrong-pass" }); assert.equal(r.code, 401); assert.equal(r.body.error, "bad-credentials");
    r = await post({}, { action: "login", email: " MEW@example.com ", password: mewTemp });
    assert.equal(r.code, 200); assert.equal(r.body.role, "staff"); assert.equal(r.body.name, "Mew"); assert.equal(r.body.must_change, true); assert.match(r.body.token, /^s_/);
    const mew = { "x-admin-key": r.body.token };
    const sess = (await db.query("SELECT token_hash FROM staff_sessions")).rows;
    assert.ok(sess.length === 1 && sess[0].token_hash !== r.body.token && sess[0].token_hash.length === 64, "ฐานข้อมูลเก็บ sha256 ของโทเค็น ไม่ใช่โทเค็น");

    // โทเค็นใช้กับ /api/data และ /api/update ได้ในบทบาทพนักงาน · ไม่เห็นเงิน · รู้ชื่อตัวเอง
    r = await call(data, { headers: mew });
    assert.equal(r.code, 200); assert.equal(r.body.role, "staff"); assert.deepEqual(r.body.me, { name: "Mew", email: "mew@example.com", role: "staff", must_change: true });
    assert.equal(r.body.bookings.find((x) => x.id === webId).paid, "", "บัญชีพนักงานต้องไม่เห็นยอดเงิน");
    assert.equal(r.body.audit.length, 0);
    r = await call(update, { method: "POST", headers: mew, body: { action: "update", id: webId, fields: { note: "Mew แก้โน้ต", paid: "1" } } });
    assert.equal(r.code, 200);
    r = await call(update, { method: "POST", headers: mew, body: { action: "expadd", date: d(0), amount: "1" } }); assert.equal(r.code, 403);
    r = await post(mew, { action: "users" }); assert.equal(r.code, 403, "พนักงานดูรายชื่อบัญชีไม่ได้");
    // ประวัติและสรุปการใช้งานบอกชื่อคนกด
    r = await call(data, { headers: admin });
    const hit = r.body.audit.find((a) => a.target === webId && a.fields && a.fields.note === "Mew แก้โน้ต");
    assert.ok(hit && hit.actor === "staff" && hit.who === "Mew", "ประวัติการแก้ต้องบอกว่า Mew เป็นคนกด");
    assert.ok(!("paid" in hit.fields), "ช่องเงินที่พนักงานส่งมาต้องถูกตัดก่อนบันทึก");
    assert.ok(r.body.activity.rows.some((x) => x.who === "Mew" && x.actor === "staff"), "สรุปการใช้งานแยกรายคนได้");
    assert.ok(!r.body.activity.rows.some((x) => /^user/.test(x.kind)), "การจัดการบัญชีไม่นับเป็นงานหน้าร้าน");
    assert.equal(r.body.me, null, "เข้าด้วยรหัสเจ้าของไม่มีบัญชีรายคน");

    // เปลี่ยนรหัสผ่านของตัวเอง
    r = await post(mew, { action: "password", current: "nope", password: "new-pass-123" }); assert.equal(r.code, 401);
    r = await post(mew, { action: "password", current: mewTemp, password: "short" }); assert.equal(r.code, 400); assert.equal(r.body.error, "password-too-short");
    r = await post(mew, { action: "password", current: mewTemp, password: mewTemp }); assert.equal(r.code, 400); assert.equal(r.body.error, "password-same");
    r = await post(admin, { action: "password", current: "x", password: "new-pass-123" }); assert.equal(r.code, 400, "รหัสเจ้าของเปลี่ยนจากหน้านี้ไม่ได้");
    r = await post(mew, { action: "password", current: mewTemp, password: "new-pass-123" }); assert.equal(r.code, 200);
    r = await call(data, { headers: mew }); assert.equal(r.code, 200, "เครื่องที่เพิ่งเปลี่ยนรหัสยังอยู่ในระบบ"); assert.equal(r.body.me.must_change, false);
    r = await post({}, { action: "login", email: "mew@example.com", password: mewTemp }); assert.equal(r.code, 401, "รหัสชั่วคราวเดิมใช้ไม่ได้แล้ว");
    r = await post({}, { action: "login", email: "mew@example.com", password: "new-pass-123" }); assert.equal(r.code, 200);
    const mew2 = { "x-admin-key": r.body.token };

    // แม่บ้าน: เห็นวัน เลขห้อง จำนวนคน สถานะ และคำขอแขก — ไม่มีชื่อ เบอร์ ช่องทาง ยอดเงิน โน้ตอื่น ออเดอร์ รายจ่าย
    await call(update, { method: "POST", headers: admin, body: { action: "update", id: webId, fields: { note: "คำขอแขก: เตียงเสริม | โทรมาต่อราคา", phone: "0812345678" } } });
    r = await post({}, { action: "login", email: "thunym@example.com", password: hkTemp }); assert.equal(r.code, 200); assert.equal(r.body.role, "housekeeper");
    const hk = { "x-admin-key": r.body.token };
    r = await call(data, { headers: hk });
    assert.equal(r.code, 200); assert.equal(r.body.role, "housekeeper");
    const seen = r.body.bookings.find((x) => x.id === webId);
    assert.deepEqual([seen.name, seen.phone, seen.source, seen.amount, seen.paid, seen.created], ["", "", "", "", "", ""], "แม่บ้านต้องไม่ได้รับชื่อ เบอร์โทร ช่องทางจอง หรือยอดเงิน");
    assert.equal(seen.note, "คำขอแขก: เตียงเสริม", "โน้ตเหลือเฉพาะคำขอของแขก");
    // เวลาที่แขกจะมาถึงของการจองตรง ("มาถึง: …") ส่งให้แม่บ้านด้วย — ใช้เรียงว่าห้องไหนต้องเสร็จก่อน · ส่วนอื่นของโน้ตยังไม่ส่ง
    await call(update, { method: "POST", headers: admin, body: { action: "update", id: webId, fields: { note: "มาถึง: 14:00–16:00 | อีเมล: guest@example.com (ตอบทางอีเมล) | คำขอแขก: เตียงเสริม | โทรมาต่อราคา" } } });
    r = await call(data, { headers: hk });
    assert.equal(r.body.bookings.find((x) => x.id === webId).note, "คำขอแขก: เตียงเสริม | มาถึง: 14:00–16:00", "แม่บ้านได้คำขอแขกกับเวลามาถึง ไม่ได้อีเมลหรือโน้ตอื่น");
    await call(update, { method: "POST", headers: admin, body: { action: "update", id: webId, fields: { note: "คำขอแขก: เตียงเสริม | โทรมาต่อราคา" } } });
    assert.ok(seen.checkin && seen.room_no && seen.status, "แม่บ้านยังเห็นวันเข้า เลขห้อง และสถานะ");
    assert.ok(!JSON.stringify(r.body.bookings).includes("Somchai") && !JSON.stringify(r.body.bookings).includes("0812345678"));
    assert.deepEqual(r.body.orders, []); assert.deepEqual(r.body.expenses, []); assert.equal(r.body.audit.length, 0); assert.equal(r.body.activity, undefined);
    r = await call(update, { method: "POST", headers: hk, body: { action: "roomclean", room: "709", clean: "รอทำความสะอาด" } }); assert.equal(r.code, 200, "แม่บ้านเปลี่ยนสถานะห้องได้");
    for (const body of [{ action: "update", id: webId, fields: { status: "ยกเลิก" } }, { action: "add", name: "x", checkin: d(60), checkout: d(61) }, { action: "orderupdate", id: rsId, fields: { status: "ยกเลิก" } }]) {
      r = await call(update, { method: "POST", headers: hk, body }); assert.equal(r.code, 403, "แม่บ้านทำได้อย่างเดียวคือสถานะห้อง: " + body.action);
    }
    r = await call(data, { headers: admin });
    assert.ok(r.body.audit.some((a) => a.action === "roomclean" && a.target === "709" && a.actor === "housekeeper" && a.who === "Thunym"));
    await call(update, { method: "POST", headers: admin, body: { action: "roomclean", room: "709", clean: "สะอาด" } });

    // ผู้ช่วยเจ้าหน้าที่ (ธ.ค. 2569): เห็นเท่าเจ้าหน้าที่ (ไม่มียอดเงิน) แต่เซิร์ฟเวอร์ปฏิเสธทุกคำสั่งบันทึก
    r = await post(admin, { action: "useradd", name: "Aide", email: "aide@example.com", role: "assistant" }); assert.equal(r.code, 200, JSON.stringify(r.body));
    const aideTemp = r.body.tempPassword;
    r = await post({}, { action: "login", email: "aide@example.com", password: aideTemp }); assert.equal(r.code, 200); assert.equal(r.body.role, "assistant");
    const aide = { "x-admin-key": r.body.token };
    r = await call(data, { headers: aide });
    assert.equal(r.code, 200); assert.equal(r.body.role, "assistant");
    const aSeen = r.body.bookings.find((x) => x.id === webId);
    assert.ok(aSeen.name && aSeen.checkin, "ผู้ช่วยเห็นชื่อแขกและวันที่เท่าเจ้าหน้าที่");
    assert.deepEqual([aSeen.amount, aSeen.paid, aSeen.pay_status], ["", "", ""], "ผู้ช่วยต้องไม่ได้รับยอดเงิน");
    assert.deepEqual(r.body.expenses, []);
    for (const body of [{ action: "update", id: webId, fields: { status: "ยกเลิก" } }, { action: "add", name: "x", checkin: d(60), checkout: d(61) }, { action: "roomclean", room: "709", clean: "รอทำความสะอาด" }, { action: "orderupdate", id: rsId, fields: { status: "ยกเลิก" } }, { action: "expadd", amount: "10", date: d(0) }]) {
      r = await call(update, { method: "POST", headers: aide, body }); assert.equal(r.code, 403, "ผู้ช่วยแก้ไขไม่ได้: " + body.action); assert.equal(r.body.error, "read-only");
    }
    r = await call(data, { headers: admin });
    assert.notEqual(r.body.bookings.find((x) => x.id === webId).status, "ยกเลิก", "คำสั่งของผู้ช่วยต้องไม่มีผลกับข้อมูล");
    r = await post(aide, { action: "useradd", name: "x", email: "x@example.com", role: "staff" }); assert.equal(r.code, 403, "ผู้ช่วยจัดการบัญชีไม่ได้");
    r = await post(admin, { action: "users" }); const aideId = r.body.users.find((u) => u.email === "aide@example.com").id;
    await post(admin, { action: "userset", id: aideId, fields: { active: false } }); r = await post(admin, { action: "userdel", id: aideId }); assert.equal(r.code, 200, JSON.stringify(r.body));

    // รีเซ็ตรหัส → เซสชันเดิมหลุดทุกเครื่อง ต้องเข้าด้วยรหัสชั่วคราวใหม่
    r = await post(admin, { action: "userreset", id: mewId }); assert.equal(r.code, 200);
    const mewTemp2 = r.body.tempPassword; assert.notEqual(mewTemp2, mewTemp);
    r = await call(data, { headers: mew }); assert.equal(r.code, 401); r = await call(data, { headers: mew2 }); assert.equal(r.code, 401);
    r = await post({}, { action: "login", email: "mew@example.com", password: "new-pass-123" }); assert.equal(r.code, 401);
    r = await post({}, { action: "login", email: "mew@example.com", password: mewTemp2 }); assert.equal(r.code, 200); assert.equal(r.body.must_change, true);
    const mew3 = { "x-admin-key": r.body.token };

    // ปิดบัญชี → หลุดทันที เข้าใหม่ไม่ได้ · เปิดคืน → เข้าได้
    r = await post(admin, { action: "userset", id: mewId, fields: { active: false } }); assert.equal(r.code, 200);
    r = await call(data, { headers: mew3 }); assert.equal(r.code, 401, "ปิดบัญชีแล้วเซสชันเดิมต้องใช้ไม่ได้");
    r = await post({}, { action: "login", email: "mew@example.com", password: mewTemp2 }); assert.equal(r.code, 401, "บัญชีที่ถูกปิดเข้าไม่ได้");
    r = await post(admin, { action: "userset", id: mewId, fields: { active: true, name: "Mew M." } }); assert.equal(r.code, 200);
    r = await post({}, { action: "login", email: "mew@example.com", password: mewTemp2 }); assert.equal(r.code, 200); assert.equal(r.body.name, "Mew M.");
    const mew4 = { "x-admin-key": r.body.token };

    // ออกจากระบบ → โทเค็นนั้นใช้ไม่ได้อีก
    r = await post(mew4, { action: "logout" }); assert.equal(r.code, 200);
    r = await call(data, { headers: mew4 }); assert.equal(r.code, 401);

    // โทเค็นที่ใช้ไม่ได้ ไม่นับเป็นการเดารหัส (เครื่องที่เซสชันหมดอายุต้องล็อกอินใหม่ได้)
    for (let i = 0; i < authLib.MAX_FAILS + 3; i++) await call(data, { headers: { "x-admin-key": "s_expired-token", "user-agent": "phone-1" } });
    r = await post({ "user-agent": "phone-1" }, { action: "login", email: "thunym@example.com", password: hkTemp });
    assert.equal(r.code, 200, "เซสชันหมดอายุแล้วยังต้องล็อกอินใหม่ได้ ไม่ถูกบล็อก");
    // แต่การเดารหัสผ่านด้วยอีเมลถูกนับและบล็อก
    for (let i = 0; i < authLib.MAX_FAILS; i++) r = await post({ "user-agent": "guesser" }, { action: "login", email: "thunym@example.com", password: "guess-" + i });
    assert.equal(r.code, 429, "เดารหัสผิดซ้ำต้องถูกบล็อก");
    r = await post({ "user-agent": "guesser" }, { action: "login", email: "thunym@example.com", password: hkTemp }); assert.equal(r.code, 429);
    authLib.__reset();

    // ปิดรหัสรวมของพนักงาน → รหัสรวมเข้าไม่ได้ · บัญชีรายคนและเจ้าของยังเข้าได้ · เปิดคืนได้
    r = await call(data, { headers: staff }); assert.equal(r.code, 200);
    r = await post(admin, { action: "sharedstaff", off: true }); assert.equal(r.code, 200);
    r = await call(data, { headers: staff }); assert.equal(r.code, 401, "ปิดรหัสรวมแล้วต้องเข้าไม่ได้");
    r = await call(data, { headers: hk }); assert.equal(r.code, 200);
    r = await call(data, { headers: admin }); assert.equal(r.code, 200);
    r = await post(admin, { action: "users" }); assert.equal(r.body.sharedStaff.off, true);
    r = await call(site, {}); assert.ok(!JSON.stringify(r.body).includes("_shared_staff_off"), "ค่าตั้งค่าภายในต้องไม่หลุดไปที่ /api/site");
    r = await post(admin, { action: "sharedstaff", off: false }); assert.equal(r.code, 200);
    authLib.__reset();
    r = await call(data, { headers: staff }); assert.equal(r.code, 200, "เปิดรหัสรวมคืนแล้วเข้าได้");

    // ฐานข้อมูลสะดุด: โทเค็นตรวจไม่ได้ → 503 ไม่ใช่ 401 (หน้าเว็บจะไม่เตะพนักงานออก)
    authLib.__reset();
    const real = store.getStore();
    store.__setStore({ ...real, sessionUser: async () => { throw new Error("connection terminated"); } });
    r = await call(data, { headers: hk }); assert.equal(r.code, 503, "ตรวจเซสชันไม่ได้ต้องตอบ 503"); assert.equal(r.body.error, "db-unavailable");
    r = await call(update, { method: "POST", headers: hk, body: { action: "roomclean", room: "709", clean: "สะอาด" } }); assert.equal(r.code, 503);
    store.__setStore(real); authLib.__reset();
    r = await call(data, { headers: hk }); assert.equal(r.code, 200);

    // ลบบัญชี → เซสชันหายตาม
    r = await post(admin, { action: "userdel", id: hkId }); assert.equal(r.code, 200);
    authLib.__reset();
    r = await call(data, { headers: hk }); assert.equal(r.code, 401);
    r = await post(admin, { action: "users" }); assert.equal(r.body.users.length, 1);
    // ไม่มีรหัสผ่านหรือโทเค็นหลุดลงประวัติ
    const logs = JSON.stringify((await db.query("SELECT actor, who, action, target, fields FROM audit_log WHERE action LIKE 'user%'")).rows);
    assert.ok(logs.includes("useradd") && logs.includes("userreset") && logs.includes("userdel"));
    assert.ok(![mewTemp, mewTemp2, hkTemp, "new-pass-123"].some((p) => logs.includes(p)), "ประวัติต้องไม่มีรหัสผ่าน");

    // ── บัญชีเจ้าของ: เจ้าของตั้งอีเมลและรหัสของตัวเอง แล้วเข้าด้วยอีเมลได้ · รหัสหลักยังใช้กู้บัญชีได้ ──
    authLib.__reset();
    r = await post({}, { action: "ownerset", email: "owner@example.com", password: "owner-pass-1" }); assert.equal(r.code, 401);
    r = await post(staff, { action: "ownerset", email: "owner@example.com", password: "owner-pass-1" }); assert.equal(r.code, 403, "พนักงานตั้งบัญชีเจ้าของไม่ได้");
    r = await post(admin, { action: "ownerset", email: "not-an-email", password: "owner-pass-1" }); assert.equal(r.code, 400);
    r = await post(admin, { action: "ownerset", email: "owner@example.com" }); assert.equal(r.code, 400, "ครั้งแรกต้องตั้งรหัสด้วย");
    r = await post(admin, { action: "ownerset", email: "owner@example.com", password: "short" }); assert.equal(r.code, 400); assert.equal(r.body.error, "password-too-short");
    r = await post(admin, { action: "ownerset", email: "mew@example.com", password: "owner-pass-1" }); assert.equal(r.code, 409, "อีเมลชนกับบัญชีพนักงาน");
    r = await post(admin, { action: "users" }); assert.equal(r.body.owner, null);
    r = await post(admin, { action: "ownerset", email: "Owner@Example.com", password: "owner-pass-1" });
    assert.equal(r.code, 200); assert.equal(r.body.created, true); assert.equal(r.body.email, "owner@example.com");
    r = await post(admin, { action: "users" });
    assert.equal(r.body.owner.email, "owner@example.com"); assert.equal(r.body.viaEmail, false);
    assert.ok(r.body.users.every((u) => u.email !== "owner@example.com"), "บัญชีเจ้าของไม่อยู่ในรายชื่อพนักงาน");
    assert.ok(!JSON.stringify(r.body).includes("owner-pass-1") && !JSON.stringify(r.body).includes("pass_hash"));
    // เข้าด้วยอีเมล + รหัสของเจ้าของ → ได้สิทธิ์เจ้าของเต็ม
    r = await post({}, { action: "login", email: "owner@example.com", password: "wrong-one" }); assert.equal(r.code, 401);
    r = await post({}, { action: "login", email: "owner@example.com", password: "owner-pass-1" });
    assert.equal(r.code, 200); assert.equal(r.body.role, "admin"); assert.equal(r.body.must_change, false); assert.match(r.body.token, /^s_/);
    const own = { "x-admin-key": r.body.token };
    r = await call(data, { headers: own });
    assert.equal(r.code, 200); assert.equal(r.body.role, "admin"); assert.equal(r.body.me.email, "owner@example.com"); assert.equal(r.body.me.role, "admin");
    assert.ok(r.body.audit.length > 0 && r.body.activity, "เจ้าของที่เข้าด้วยอีเมลเห็นประวัติและสรุปทีม");
    assert.equal(r.body.bookings.find((x) => x.id === webId).paid, "1400", "เจ้าของที่เข้าด้วยอีเมลเห็นยอดเงิน");
    r = await call(update, { method: "POST", headers: own, body: { action: "expadd", date: d(0), amount: "10", category: "ทดสอบ" } }); assert.equal(r.code, 200, "เจ้าของที่เข้าด้วยอีเมลบันทึกรายจ่ายได้");
    r = await post(own, { action: "users" }); assert.equal(r.code, 200); assert.equal(r.body.viaEmail, true);
    r = await post(own, { action: "useradd", name: "Saint", email: "saint@example.com", role: "staff" }); assert.equal(r.code, 200, "เจ้าของที่เข้าด้วยอีเมลเพิ่มพนักงานได้");
    const saintTemp = r.body.tempPassword;
    r = await call(data, { headers: admin });
    assert.ok(r.body.audit.some((a) => a.action === "expadd" && a.actor === "admin" && a.who === "เจ้าของ"), "ประวัติบอกว่าเจ้าของเป็นคนกด");
    // ใส่อีเมลมาด้วยแต่ใช้รหัสหลัก/รหัสรวม → เข้าได้เหมือนเว้นช่องอีเมล (ไม่มีโทเค็น)
    r = await post({}, { action: "login", email: "owner@example.com", password: "test-admin" });
    assert.equal(r.code, 200); assert.deepEqual(r.body, { ok: true, legacy: true, role: "admin" });
    r = await post({}, { action: "login", email: "anyone@example.com", password: "test-staff" });
    assert.deepEqual(r.body, { ok: true, legacy: true, role: "staff" });
    await post(admin, { action: "sharedstaff", off: true }); authLib.__reset();
    r = await post({}, { action: "login", email: "anyone@example.com", password: "test-staff" }); assert.equal(r.code, 401, "ปิดรหัสรวมแล้ว ใส่อีเมลมาด้วยก็เข้าไม่ได้");
    await post(admin, { action: "sharedstaff", off: false }); authLib.__reset();
    // พนักงานที่มีบัญชีก็ตั้งบัญชีเจ้าของไม่ได้ และยกระดับตัวเองไม่ได้
    r = await post({}, { action: "login", email: "saint@example.com", password: saintTemp });
    const saint = { "x-admin-key": r.body.token };
    r = await post(saint, { action: "ownerset", email: "saint@example.com", password: "take-over-123" }); assert.equal(r.code, 403);
    r = await post(own, { action: "userset", id: (await post(own, { action: "users" })).body.users.find((u) => u.email === "saint@example.com").id, fields: { role: "admin" } }); assert.equal(r.code, 400, "เปลี่ยนพนักงานเป็นเจ้าของไม่ได้");
    // หน้าจัดการพนักงานแตะบัญชีเจ้าของไม่ได้
    const ownerId = (await db.query("SELECT id FROM staff_users WHERE role = 'admin'")).rows[0].id;
    for (const body of [{ action: "userset", id: ownerId, fields: { active: false } }, { action: "userreset", id: ownerId }, { action: "userdel", id: ownerId }]) {
      r = await post(own, body); assert.equal(r.code, 404, "บัญชีเจ้าของต้องไม่ถูก " + body.action);
    }
    r = await call(data, { headers: own }); assert.equal(r.code, 200, "บัญชีเจ้าของยังใช้ได้");
    // เจ้าของที่เข้าด้วยอีเมล: แก้อีเมลได้ · เปลี่ยนรหัสต้องผ่านหน้าเปลี่ยนรหัส (ถามรหัสปัจจุบัน)
    r = await post(own, { action: "ownerset", email: "owner2@example.com", password: "sneaky-pass-1" }); assert.equal(r.code, 400); assert.equal(r.body.error, "use-change-password");
    r = await post(own, { action: "ownerset", email: "owner2@example.com" }); assert.equal(r.code, 200); assert.equal(r.body.created, false);
    r = await call(data, { headers: own }); assert.equal(r.code, 200, "แก้อีเมลแล้วเครื่องนี้ยังอยู่ในระบบ");
    r = await post(own, { action: "password", current: "owner-pass-1", password: "owner-pass-2" }); assert.equal(r.code, 200);
    r = await post({}, { action: "login", email: "owner2@example.com", password: "owner-pass-1" }); assert.equal(r.code, 401);
    r = await post({}, { action: "login", email: "owner2@example.com", password: "owner-pass-2" }); assert.equal(r.code, 200);
    // ลืมรหัส: เข้าด้วยรหัสหลักแล้วตั้งรหัสใหม่ได้ · เครื่องที่ค้างด้วยรหัสเก่าหลุด
    r = await post(admin, { action: "ownerset", email: "owner2@example.com", password: "recovered-pass-3" }); assert.equal(r.code, 200);
    authLib.__reset();
    r = await call(data, { headers: own }); assert.equal(r.code, 401, "ตั้งรหัสใหม่ด้วยรหัสหลักแล้ว เซสชันเดิมต้องหลุด");
    r = await post({}, { action: "login", email: "owner2@example.com", password: "recovered-pass-3" }); assert.equal(r.code, 200); assert.equal(r.body.role, "admin");
    assert.equal((await db.query("SELECT count(*)::int AS n FROM staff_users WHERE role = 'admin'")).rows[0].n, 1, "บัญชีเจ้าของมีได้บัญชีเดียว");
    const ownLogs = JSON.stringify((await db.query("SELECT fields FROM audit_log WHERE action = 'ownerset'")).rows);
    assert.ok(!["owner-pass-1", "owner-pass-2", "recovered-pass-3", "sneaky-pass-1"].some((p) => ownLogs.includes(p)), "ประวัติต้องไม่มีรหัสผ่านของเจ้าของ");
    authLib.__reset();

    // ── เปลี่ยนรหัสเจ้าของ (รหัสหลัก) ในหลังบ้าน: ค่าเดิมใน Vercel ใช้ไม่ได้อีก · เปลี่ยนค่าใน Vercel = ทางกลับเมื่อลืม ──
    r = await post(admin, { action: "users" }); assert.equal(r.body.masterChanged, false);
    r = await post(staff, { action: "masterset", password: "new-master-1" }); assert.equal(r.code, 403, "พนักงานเปลี่ยนรหัสเจ้าของไม่ได้");
    r = await post({}, { action: "masterset", password: "new-master-1" }); assert.equal(r.code, 401);
    r = await post(admin, { action: "masterset", password: "short" }); assert.equal(r.code, 400); assert.equal(r.body.error, "password-too-short");
    r = await post(admin, { action: "masterset", password: "test-staff" }); assert.equal(r.code, 400, "รหัสพนักงานยาว 10 ตัวก็ต้องถูกปฏิเสธ"); assert.equal(r.body.error, "same-as-staff");
    r = await post(admin, { action: "masterset", password: "new-master-1" });
    assert.equal(r.code, 200); assert.equal(r.body.rekey, true, "เครื่องที่เข้าด้วยรหัสเดิมต้องเปลี่ยนกุญแจ");
    const admin2 = { "x-admin-key": "new-master-1" };
    r = await call(data, { headers: admin }); assert.equal(r.code, 401, "รหัสเจ้าของเดิม (ค่าใน Vercel) ต้องใช้ไม่ได้อีก");
    r = await call(data, { headers: admin2 }); assert.equal(r.code, 200); assert.equal(r.body.role, "admin");
    r = await call(update, { method: "POST", headers: admin2, body: { action: "expadd", date: d(0), amount: "5", category: "ทดสอบ" } }); assert.equal(r.code, 200);
    r = await call(migrate, { headers: admin }); assert.equal(r.code, 401, "เครื่องมือย้ายข้อมูลก็ต้องไม่รับรหัสเดิม");
    r = await call(data, { headers: staff }); assert.equal(r.code, 200, "รหัสพนักงานไม่กระทบ"); assert.equal(r.body.role, "staff");
    authLib.__reset();
    r = await post({}, { action: "login", email: "owner2@example.com", password: "test-admin" }); assert.equal(r.code, 401, "ใส่อีเมลพร้อมรหัสเจ้าของเดิมก็เข้าไม่ได้");
    authLib.__reset();
    r = await post({}, { action: "login", email: "owner2@example.com", password: "new-master-1" }); assert.deepEqual(r.body, { ok: true, legacy: true, role: "admin" });
    r = await post(admin2, { action: "users" }); assert.equal(r.body.masterChanged, true);
    // เจ้าของที่เข้าด้วยอีเมลเปลี่ยนรหัสเจ้าของได้โดยไม่ต้องรู้ตัวเดิม (กรณีลืม) และเครื่องตัวเองไม่ต้องเปลี่ยนกุญแจ
    r = await post({}, { action: "login", email: "owner2@example.com", password: "recovered-pass-3" });
    const own2 = { "x-admin-key": r.body.token };
    r = await post(own2, { action: "masterset", password: "new-master-2" }); assert.equal(r.code, 200); assert.equal(r.body.rekey, false);
    r = await call(data, { headers: admin2 }); assert.equal(r.code, 401, "รหัสเจ้าของตัวก่อนหน้าใช้ไม่ได้ทันที");
    r = await call(data, { headers: { "x-admin-key": "new-master-2" } }); assert.equal(r.code, 200);
    r = await call(data, { headers: own2 }); assert.equal(r.code, 200, "บัญชีอีเมลของเจ้าของไม่กระทบ");
    // ฐานข้อมูลเก็บ hash ไม่ใช่รหัส และประวัติไม่มีทั้งรหัสและ hash
    const rec = (await db.query("SELECT value FROM site_settings WHERE key = '_owner_master'")).rows[0].value;
    assert.ok(!rec.includes("new-master-2") && JSON.parse(rec).hash.length === 64, "เก็บเป็น scrypt ไม่ใช่รหัส");
    const mLogs = JSON.stringify((await db.query("SELECT fields FROM audit_log WHERE action = 'ownerpass'")).rows);
    assert.ok(mLogs.includes("changed") && !mLogs.includes("new-master") && !mLogs.includes(JSON.parse(rec).hash), "ประวัติต้องไม่มีรหัสหรือ hash");
    r = await call(site, {}); assert.ok(!JSON.stringify(r.body).includes("_owner_master"), "hash ของรหัสเจ้าของต้องไม่หลุดไปที่ /api/site");
    // ฐานข้อมูลสะดุดตอนอินสแตนซ์เพิ่งเริ่ม: ห้ามถอยไปรับรหัสเดิมใน Vercel · รหัสพนักงานยังเข้าได้
    authLib.__reset();
    const realS = store.getStore();
    store.__setStore({ ...realS, getSetting: async () => { throw new Error("connection terminated"); } });
    r = await call(data, { headers: admin }); assert.equal(r.code, 503, "ตรวจรหัสเจ้าของไม่ได้ ต้องไม่รับรหัสเดิม และไม่ตอบ 401");
    r = await call(data, { headers: { "x-admin-key": "new-master-2" } }); assert.equal(r.code, 503);
    r = await call(data, { headers: staff }); assert.equal(r.code, 200, "รหัสพนักงานยังใช้ได้ระหว่างฐานข้อมูลสะดุด");
    store.__setStore(realS); authLib.__reset();
    // ทางกลับเมื่อลืมทุกอย่าง: เปลี่ยน ADMIN_PASSWORD ใน Vercel → รหัสที่ตั้งในหลังบ้านถูกยกเลิกเอง
    process.env.ADMIN_PASSWORD = "vercel-reset-9";
    authLib.__reset();
    r = await call(data, { headers: { "x-admin-key": "vercel-reset-9" } }); assert.equal(r.code, 200, "ค่าใหม่ใน Vercel ต้องเข้าได้");
    r = await call(data, { headers: { "x-admin-key": "new-master-2" } }); assert.equal(r.code, 401, "รหัสที่ตั้งในหลังบ้านถูกยกเลิกเมื่อค่าใน Vercel เปลี่ยน");
    r = await post({ "x-admin-key": "vercel-reset-9" }, { action: "users" }); assert.equal(r.body.masterChanged, false);
    process.env.ADMIN_PASSWORD = "test-admin";
    await db.query("DELETE FROM site_settings WHERE key = '_owner_master'");
    authLib.__reset();
    r = await call(data, { headers: admin }); assert.equal(r.code, 200, "คืนค่าเดิมให้เทสต์ถัดไป");
  }

  // 12) ชีตช้า/ค้าง ต้องไม่หน่วง /api/data (ซิงก์ทำเบื้องหลัง)
  process.env.SHEET_WEBAPP_URL = "https://sheet.slow/exec";
  process.env.SHEET_TOKEN = "t";
  let hung = 0;
  global.fetch = () => { hung++; return new Promise(() => {}); }; // ไม่ตอบเลย
  const t0 = Date.now();
  r = await call(data, { headers: admin });
  const elapsed = Date.now() - t0;
  assert.equal(r.code, 200, "ชีตค้างแล้วหลังบ้านต้องยังใช้ได้");
  assert.ok(elapsed < 1000, `/api/data ต้องไม่รอชีต (ใช้เวลา ${elapsed}ms)`);
  assert.ok(r.body.bookings.length >= 2, "ยังตอบข้อมูลจากฐานข้อมูลครบ");
  process.env.SHEET_WEBAPP_URL = ""; process.env.SHEET_TOKEN = "";
  global.fetch = async () => { throw new Error("fetch must not be called in db mode"); };

  // 12.5) แขกแก้ฟอร์มแล้วส่งอีกครั้ง: คำขอฉบับก่อนต้องเลิกกันห้อง (ยกเลิกพร้อมหมายเหตุ) — ไม่งั้นแขกคนเดียวกันห้อง 2–3 เท่า
  const post = (body, ip) => call(book, { method: "POST", headers: { "x-forwarded-for": ip }, body: { guests: "2", rooms: "1", room: "Standard", ...body } });
  const statusOf = async (bid) => (await call(data, { headers: admin })).body.bookings.find((x) => x.id === bid);
  const a1 = (await post({ name: "Dup Guest", phone: "081-222-3333", checkin: d(20), checkout: d(22) }, "203.0.113.70")).body.id;
  const a2 = (await post({ name: "Dup Guest", phone: "0812223333", checkin: d(20), checkout: d(23), note: "เพิ่ม 1 คืน", replaces: a1 }, "203.0.113.70")).body.id;
  assert.notEqual(a1, a2);
  let oldReq = await statusOf(a1);
  assert.equal(oldReq.status, "ยกเลิก", "คำขอฉบับก่อนต้องถูกยกเลิกเมื่อแขกส่งฉบับแก้ไข");
  assert.ok(oldReq.note.includes(`แทนที่ด้วยคำขอ ${a2}`), "ต้องมีหมายเหตุบอกว่าถูกแทนที่ด้วยคำขอไหน");
  assert.equal((await statusOf(a2)).status, "รอยืนยัน");
  // คนอื่น (เบอร์และชื่อไม่ตรง) อ้างเลขคำขอของแขกคนนี้ → ต้องไม่ยกเลิกให้
  await post({ name: "Stranger", phone: "0899999999", checkin: d(30), checkout: d(32), replaces: a2 }, "203.0.113.71");
  assert.equal((await statusOf(a2)).status, "รอยืนยัน", "เลขคำขอที่เดาได้ต้องไม่ถูกคนอื่นยกเลิก");
  // คำขอที่ทีมงานยืนยันแล้ว แขกส่งซ้ำก็ต้องไม่ยกเลิกของเดิม
  await call(update, { method: "POST", headers: admin, body: { action: "update", id: a2, fields: { status: "ยืนยันแล้ว" } } });
  await post({ name: "Dup Guest", phone: "0812223333", checkin: d(20), checkout: d(23), note: "ถามอีกรอบ", replaces: a2 }, "203.0.113.70");
  assert.equal((await statusOf(a2)).status, "ยืนยันแล้ว", "คำขอที่ยืนยันแล้วต้องไม่ถูกแทนที่");

  // 13) ฐานข้อมูลเขียนไม่ได้: การแก้ไขต้องตอบ 503 และห้ามไปเขียนชีตแล้วบอกว่าสำเร็จ (ค่าที่แก้ในชีตไม่กลับเข้าฐานข้อมูล)
  process.env.SHEET_WEBAPP_URL = "https://sheet.fixture/exec"; process.env.SHEET_TOKEN = "t";
  let sheetWrites = 0;
  global.fetch = async () => { sheetWrites++; return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, id: "X" }) }; };
  const realStore = store.getStore();
  const broken = Object.create(realStore);
  for (const m of ["updateBooking", "setRoomClean", "deleteExpense", "updateOrder"]) broken[m] = async () => { throw new Error("connection terminated"); };
  store.__setStore(broken);
  for (const body of [
    { action: "update", id: webId, fields: { status: "เช็คเอาต์แล้ว" } },
    { action: "roomclean", room: "704", clean: "สะอาด" },
    { action: "expdel", id: "EXP-1" },
    { action: "orderupdate", id: "RS-1", fields: { status: "ส่งแล้ว" } },
  ]) {
    r = await call(update, { method: "POST", headers: admin, body });
    assert.equal(r.code, 503, `${body.action}: ฐานข้อมูลล้มต้องตอบ 503`);
    assert.equal(r.body.error, "db-unavailable"); assert.equal(r.body.saved, false);
  }
  assert.equal(sheetWrites, 0, "การแก้ไขต้องไม่ถูกเขียนลงชีตแทน");
  store.__setStore(realStore);
  process.env.SHEET_WEBAPP_URL = ""; process.env.SHEET_TOKEN = "";
  global.fetch = async () => { throw new Error("fetch must not be called in db mode"); };

  // 14) อีเมลยกเลิกจาก Booking.com ต้องถึงเว็บแขกโดยไม่ต้องมีใครเปิดหลังบ้าน:
  //     คำขอเช็คห้องว่างกระตุ้นการซิงก์ชีตเอง → รอบถัดไปห้องที่ถูกยกเลิกกลับมาว่าง
  const bdc = await realStore.addBooking({ id: "BDC-9100000001", source: "Booking.com", name: "Cancel By Mail", checkin: d(20), checkout: d(22), room_no: "709", status: "ยืนยันแล้ว" }, "script");
  r = await call(availability, { query: { checkin: d(20), checkout: d(22) } });
  const before = r.body.available;
  process.env.SHEET_WEBAPP_URL = "https://sheet.fixture/exec"; process.env.SHEET_TOKEN = "t";
  let sheetReads = 0;
  global.fetch = async (u) => { sheetReads++; return { ok: true, status: 200, json: async () => (String(u).includes("action=site") ? { site: {}, rates: [] } : { bookings: [{ id: bdc, status: "ยกเลิก", note: "ยกเลิกตามอีเมล 2026-12-06 09:10" }], rooms: [], expenses: [], orders: [] }) }; };
  await db.query("DELETE FROM site_settings WHERE key = '_sheet_sync_at'");
  // อินสแตนซ์ใหม่ (ยังไม่เคยซิงก์) — เหมือนฟังก์ชันที่เพิ่งตื่นตอนกลางคืน
  store.__setStore(store.createStore(async (sql, params) => { const q = await db.query(sql, params); return { rows: q.rows, rowCount: q.affectedRows != null ? q.affectedRows : q.rows.length }; }));
  r = await call(availability, { query: { checkin: d(20), checkout: d(22) } });
  for (let i = 0; i < 40 && (await realStore.listAll()).bookings.find((x) => x.id === bdc).status !== "ยกเลิก"; i++) await new Promise((ok) => setTimeout(ok, 25));
  assert.ok(sheetReads >= 1, "เช็คห้องว่างต้องกระตุ้นการซิงก์ชีต (ไม่ต้องรอคนเปิดหลังบ้าน)");
  assert.equal((await realStore.listAll()).bookings.find((x) => x.id === bdc).status, "ยกเลิก", "การยกเลิกจากอีเมลต้องเข้าฐานข้อมูล");
  r = await call(availability, { query: { checkin: d(20), checkout: d(22) } });
  assert.equal(r.body.available, before + 1, "ห้องที่ถูกยกเลิกต้องกลับมาว่างบนเว็บแขก");
  const readsAfter = sheetReads;
  await call(availability, { query: { checkin: d(20), checkout: d(22) } });
  await new Promise((ok) => setTimeout(ok, 50));
  assert.equal(sheetReads, readsAfter, "ภายใน 5 นาทีไม่ยิงชีตซ้ำ");
  store.__setStore(realStore);
  process.env.SHEET_WEBAPP_URL = ""; process.env.SHEET_TOKEN = "";
  global.fetch = async () => { throw new Error("fetch must not be called in db mode"); };

  console.log("API DB-MODE TESTS PASSED");
})().catch((e) => { console.error(e); process.exit(1); });
