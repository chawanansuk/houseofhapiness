/**
 * ทดสอบชั้นเก็บข้อมูล Postgres (api/_store.js) ด้วย PGlite — Postgres จริงในโปรเซส ไม่ต้องมีเซิร์ฟเวอร์
 * รัน: node tests/store.test.js
 */
const assert = require("assert");
const { PGlite } = require("@electric-sql/pglite");
const { createStore, parseDbUrl } = require("../api/_store.js");

(async () => {
  const db = new PGlite();
  const query = async (sql, params) => { const r = await db.query(sql, params); return { rows: r.rows, rowCount: r.affectedRows != null ? r.affectedRows : r.rows.length }; };
  const store = createStore(query, { today: () => "2026-09-30" }); // วันนี้คงที่ ก่อนวันที่ในเทสต์ทั้งหมด

  // 1) schema สร้างเอง + ห้องจริง 18 ช่อง + ค่าตั้งค่าเว็บเริ่มต้น
  await store.ensureSchema();
  let all = await store.listAll();
  assert.equal(all.rooms.length, 18, "ห้องเริ่มต้นตามผังจริง 18 ช่อง");
  assert.equal(all.rooms[0].room, "701");
  assert.deepEqual(Object.keys(all), ["bookings", "rooms", "expenses", "orders"], "รูปแบบตอบกลับตรงกับ Apps Script list");
  const site = await store.getSite();
  assert.equal(site.site.price_per_night, "700");

  // 2) จองตรงจากเว็บ → id WEB-… คืนคำนวณเอง สถานะรอยืนยัน
  const id = await store.addBooking({ source: "เว็บไซต์ (จองตรง)", name: "E2E ทดสอบ", checkin: "2026-10-01", checkout: "2026-10-03", guests: "2", phone: "0812345678", amount: "", note: "ประเภทห้อง: Standard" }, "web");
  assert.match(id, /^WEB-\d{12}$/);
  all = await store.listAll();
  const b = all.bookings.find((x) => x.id === id);
  assert.equal(b.nights, "2"); assert.equal(b.status, "รอยืนยัน"); assert.equal(b.rooms, "1"); assert.ok(b.created);
  assert.deepEqual(Object.keys(b), ["id", "source", "name", "checkin", "checkout", "nights", "guests", "rooms", "phone", "amount", "status", "note", "created", "room_no", "paid", "pay_status"], "ฟิลด์ booking ตรงกับชีตทุกตัว");

  // 3) id ซ้ำในวินาทีเดียวต้องไม่ชน
  const id2 = await store.addBooking({ source: "เว็บไซต์ (จองตรง)", name: "คนที่สอง", checkin: "2026-10-01", checkout: "2026-10-03" }, "web");
  assert.notEqual(id, id2);

  // 4) update: จัดห้อง / เช็คอิน / เปลี่ยนวันออก → nights ใหม่ / ช่องที่ไม่อนุญาตถูกเมิน
  let r = await store.updateBooking(id, { room_no: "704", status: "เข้าพักอยู่", id: "HACK", created: "x" }, "staff");
  assert.equal(r.ok, true);
  r = await store.updateBooking(id, { checkout: "2026-10-05" }, "admin");
  all = await store.listAll();
  const b2 = all.bookings.find((x) => x.id === id);
  assert.equal(b2.room_no, "704"); assert.equal(b2.status, "เข้าพักอยู่"); assert.equal(b2.nights, "4"); assert.equal(b2.id, id);
  r = await store.updateBooking("NOPE", { status: "x" });
  assert.equal(r.ok, false);

  // 4.5) กันห้องซ้อนฝั่งเซิร์ฟเวอร์: id อยู่ห้อง 704 คืน 1–5 ต.ค. → อีกรายการจะจัดห้อง 704 คืน 3–6 ต.ค. ต้องถูกปฏิเสธ
  const id3 = await store.addBooking({ name: "คนที่สาม", checkin: "2026-10-03", checkout: "2026-10-06" }, "web");
  r = await store.updateBooking(id3, { room_no: "704" }, "staff");
  assert.equal(r.ok, false); assert.equal(r.error, "room-taken"); assert.equal(r.conflict.id, id);
  // ติดกันพอดี (เข้า 5 ต.ค. วันที่อีกคนออก) → ได้
  r = await store.updateBooking(id3, { checkin: "2026-10-05", checkout: "2026-10-07", room_no: "704" }, "staff");
  assert.equal(r.ok, true, "เข้าวันเดียวกับที่คนก่อนเช็คเอาต์ต้องจัดได้");
  // เลื่อนวันเข้าให้ซ้อน → ปฏิเสธ · ย้ายห้องอื่น → ได้ · รายการที่ยกเลิก/เช็คเอาต์แล้วไม่บล็อก
  r = await store.updateBooking(id3, { checkin: "2026-10-04" }, "admin");
  assert.equal(r.error, "room-taken");
  r = await store.updateBooking(id3, { room_no: "705" }, "admin"); assert.equal(r.ok, true);
  await store.updateBooking(id, { status: "เช็คเอาต์แล้ว" }, "admin");
  r = await store.updateBooking(id3, { room_no: "704", checkin: "2026-10-03" }, "admin");
  assert.equal(r.ok, true, "รายการที่เช็คเอาต์แล้วต้องไม่บล็อกห้อง");
  // ย้อนเช็คเอาต์ทั้งที่ห้องมีคนใหม่แล้ว → ปฏิเสธ (ไม่งั้นห้องซ้อน) · ย้ายคนใหม่ออกก่อนจึงย้อนได้
  r = await store.updateBooking(id, { status: "เข้าพักอยู่" }, "admin");
  assert.equal(r.error, "room-taken", "ย้อนเช็คเอาต์เมื่อห้องถูกจัดให้คนอื่นแล้วต้องถูกปฏิเสธ");
  r = await store.updateBooking(id3, { room_no: "705" }, "admin"); assert.equal(r.ok, true);
  r = await store.updateBooking(id, { status: "เข้าพักอยู่" }, "admin"); assert.equal(r.ok, true);
  // เพิ่มรายการใหม่พร้อมห้องที่ชน → โยน error code room-taken
  await assert.rejects(store.addBooking({ name: "คนที่สี่", checkin: "2026-10-04", checkout: "2026-10-05", room_no: "704", status: "ยืนยันแล้ว" }, "admin"), (e) => e.code === "room-taken");
  // ไม่มา / เก็บถาวร ไม่บล็อกห้อง · นำเข้าจากไฟล์ด้วย id BDC-เลขจอง ซ้ำได้โดยไม่เกิดรายการใหม่
  const nsId = await store.addBooking({ id: "BDC-7000000001", source: "Booking.com", name: "No Show", checkin: "2026-10-20", checkout: "2026-10-22", room_no: "709", status: "ยืนยันแล้ว" }, "admin");
  assert.equal(nsId, "BDC-7000000001", "id ที่ระบุมาเองต้องใช้ตามนั้น");
  assert.equal(await store.addBooking({ id: "BDC-7000000001", name: "ซ้ำ", checkin: "2026-10-20", checkout: "2026-10-22" }, "admin"), "BDC-7000000001");
  assert.equal((await store.listAll()).bookings.filter((x) => x.id.startsWith("BDC-7000000001")).length, 1, "นำเข้าซ้ำต้องไม่เพิ่มแถว");
  await store.updateBooking(nsId, { status: "ไม่มา" }, "staff");
  const walkIn = await store.addBooking({ name: "Walk-in", checkin: "2026-10-20", checkout: "2026-10-21", room_no: "709", status: "เข้าพักอยู่" }, "staff");
  assert.ok(walkIn, "ห้องของแขกที่ไม่มาต้องขายต่อได้");
  await store.updateBooking(walkIn, { status: "เก็บถาวร" }, "admin");
  r = await store.updateBooking(nsId, { status: "ยืนยันแล้ว" }, "admin");
  assert.equal(r.ok, true);
  r = await store.updateBooking(nsId, { checkin: "2026-10-19" }, "admin");
  assert.equal(r.ok, true, "รายการที่เก็บถาวรต้องไม่บล็อกห้อง");
  // teamActivity: นับงานของพนักงาน/เจ้าของรายวัน แยกประเภท (เช็คอิน/จัดห้อง/ไม่มา) — ไม่นับแขกเว็บ/ระบบ
  const ta = await store.teamActivity(30);
  const tsum = (actor, kind) => ta.rows.filter((x) => x.actor === actor && x.kind === kind).reduce((n, x) => n + x.n, 0);
  assert.ok(tsum("staff", "checkin") >= 1, "พนักงานเช็คอินต้องนับเป็น checkin");
  assert.ok(tsum("staff", "assign") >= 1, "พนักงานจัดห้องต้องนับเป็น assign");
  assert.ok(tsum("staff", "noshow") >= 1, "พนักงานกดไม่มาต้องนับเป็น noshow");
  assert.ok(!ta.rows.some((x) => x.actor === "web" || x.actor === "script"), "ไม่รวมแขกเว็บ/ระบบ");
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(ta.rows[0].day) && ta.since, "มีวันที่ตามเวลาไทย และวันเริ่มเก็บประวัติ");
  // listAudit: มีประวัติของ id3 ครบและเรียงล่าสุดก่อน
  const au = await store.listAudit(50);
  assert.ok(au.length >= 5, "audit log ต้องมีรายการ");
  assert.ok(au[0].at && au[0].actor && au[0].action, "แต่ละแถวมี at/actor/action");
  assert.ok(au.some((a) => a.target === id3 && a.action === "update" && a.fields && a.fields.room_no === "705"), "ประวัติต้องบันทึกการย้ายห้อง 705 ของ id3");

  // 5) ชำระเงิน (paid / pay_status) บันทึกได้
  await store.updateBooking(id, { paid: "1400", pay_status: "จ่ายครบ" });
  assert.equal((await store.listAll()).bookings.find((x) => x.id === id).pay_status, "จ่ายครบ");

  // 6) ห้อง: แจ้งรอทำความสะอาด + โน้ต / ห้องไม่มี → error
  r = await store.setRoomClean("704", "รอทำความสะอาด", undefined, "staff");
  assert.equal(r.ok, true);
  r = await store.setRoomClean("704", "สะอาด", "แอร์เสียงดัง", "staff");
  const room = (await store.listAll()).rooms.find((x) => x.room === "704");
  assert.equal(room.clean, "สะอาด"); assert.equal(room.note, "แอร์เสียงดัง");
  r = await store.setRoomClean("999", "สะอาด");
  assert.equal(r.error, "room-not-found");

  // 7) รายจ่าย เพิ่ม/ลบ
  const eid = await store.addExpense({ date: "2026-10-02", category: "ค่าไฟ", amount: "4200", vendor: "MEA", method: "โอน", note: "" }, "admin");
  assert.match(eid, /^EXP-/);
  assert.equal((await store.listAll()).expenses.length, 1);
  assert.equal((await store.deleteExpense(eid)).ok, true);
  assert.equal((await store.deleteExpense(eid)).ok, false);

  // 8) รูมเซอร์วิส เพิ่ม/เปลี่ยนสถานะ
  const oid = await store.addOrder({ name: "Somchai", room: "704", date: "2026-10-02", time: "09:30", items: "มัสมั่น (ไก่) × 2 — ฿200", total: "200", note: "", lang: "th", channel: "line" });
  assert.match(oid, /^RS-/);
  r = await store.updateOrder(oid, { status: "ส่งแล้ว", paid: "200", hack: "x" });
  const o = (await store.listAll()).orders.find((x) => x.id === oid);
  assert.equal(o.status, "ส่งแล้ว"); assert.equal(o.paid, "200");

  // 9) ย้ายจากชีต: รันซ้ำไม่ซ้ำแถว และไม่ทับค่าที่แก้ในฐานข้อมูลแล้ว
  const sheetList = {
    bookings: [{ id: "BDC-1", source: "Booking.com", name: "Amara", checkin: "2026-10-10", checkout: "2026-10-12", nights: "2", guests: "2", rooms: "1", phone: "", amount: "2,400", status: "ยืนยันแล้ว", note: "", created: "2026-09-01 10:00", room_no: "716" },
               { id: id, name: "ค่าเก่าจากชีต", room_no: "" }],
    rooms: [{ room: "701", clean: "รอทำความสะอาด", note: "" }, { room: "งิ้ว9", clean: "สะอาด", note: "ห้องใหม่" }],
    expenses: [{ id: "EXP-1", date: "2026-09-02", category: "ค่าน้ำ", amount: "980", vendor: "MWA", method: "โอน", note: "", created: "" }],
    orders: [],
  };
  const sheetSite = { site: { price_per_night: "750", announcement_th: "ปิดปรับปรุง" }, rates: [{ from: "2026-12-30", to: "2027-01-01", room: "all", price: "1200", note: "ปีใหม่" }] };
  let c = await store.importFromSheet(sheetList, sheetSite);
  assert.equal(c.bookings, 1, "booking ที่มีอยู่แล้วต้องไม่ถูกทับ (นับเฉพาะแถวใหม่)");
  assert.equal(c.rates, 1);
  all = await store.listAll();
  assert.equal(all.bookings.find((x) => x.id === id).room_no, "704", "ค่าในฐานข้อมูลชนะค่าเก่าจากชีต");
  assert.equal(all.bookings.find((x) => x.id === "BDC-1").room_no, "716");
  assert.equal(all.rooms.find((x) => x.room === "701").clean, "สะอาด", "สถานะห้องเดิมไม่ถูกทับ (แก้ในหลังบ้านไปแล้ว)");
  assert.ok(all.rooms.find((x) => x.room === "งิ้ว9"), "ห้องใหม่จากชีตถูกเพิ่ม");
  assert.equal((await store.getSite()).site.price_per_night, "750");
  assert.equal((await store.getSite()).rates[0].price, "1200");
  c = await store.importFromSheet(sheetList, sheetSite);
  assert.equal(c.bookings, 0, "รันซ้ำไม่เพิ่มแถว");
  assert.equal((await store.listAll()).expenses.length, 1);

  // 10) audit log บันทึกทุกการแก้ไข
  const log = await query("SELECT actor, action, target FROM audit_log ORDER BY id");
  assert.ok(log.rows.length >= 10);
  assert.ok(log.rows.some((x) => x.action === "update" && x.actor === "staff" && x.target === id));

  // 11) bootstrap อัตโนมัติ: ฐานข้อมูลใหม่ที่ว่าง + มีชีต → ดึงมาให้เอง · ฐานข้อมูลที่มีข้อมูลแล้ว → ไม่ทำ
  const db2 = new PGlite();
  const store2 = createStore(async (sql, params) => { const r = await db2.query(sql, params); return { rows: r.rows, rowCount: r.affectedRows != null ? r.affectedRows : r.rows.length }; });
  let calls = 0;
  const fakeFetch = async (u) => { calls++; return { ok: true, json: async () => u.includes("action=site") ? sheetSite : sheetList }; };
  let bc = await store2.bootstrapFromSheet({ url: "https://sheet.fixture/exec", token: "t", fetchImpl: fakeFetch });
  assert.equal(bc.bookings, 2, "ฐานข้อมูลว่าง → ดึงจากชีต");
  assert.equal((await store2.listAll()).bookings.length, 2);
  bc = await store2.bootstrapFromSheet({ url: "https://sheet.fixture/exec", token: "t", fetchImpl: fakeFetch });
  assert.equal(bc, null, "ครั้งที่สองไม่ทำซ้ำ");
  assert.equal(calls, 2);
  assert.equal(await store.bootstrapFromSheet({ url: "https://sheet.fixture/exec", token: "t", fetchImpl: fakeFetch }), null, "ฐานข้อมูลที่มีข้อมูลแล้วไม่ดึงทับ");
  assert.equal(await store2.bootstrapFromSheet({ url: "", token: "", fetchImpl: fakeFetch }), null, "ไม่มีชีต → ข้าม");

  // 12) DATABASE_URL ที่คัดลอกมาผิดรูปต้องซ่อมได้/บอกสาเหตุได้ โดยไม่หลุดค่าจริง
  assert.equal(parseDbUrl("postgresql://postgres.abc:pass@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres").connectionString, "postgresql://postgres.abc:pass@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres");
  assert.equal(parseDbUrl("  \"postgresql://postgres.abc:pass@host:6543/postgres\" ").connectionString, "postgresql://postgres.abc:pass@host:6543/postgres", "ตัดช่องว่างและเครื่องหมายคำพูด");
  const fixed = parseDbUrl("postgresql://postgres.abc:P@ss#w/rd%1@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres");
  assert.equal(fixed.repaired, true); assert.equal(fixed.connectionString, "postgresql://postgres.abc:P%40ss%23w%2Frd%251@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres", "รหัสที่มี @ # / % ถูก encode ให้เอง");
  assert.equal(new URL(fixed.connectionString).password, "P%40ss%23w%2Frd%251");
  assert.equal(parseDbUrl("postgresql://postgres.abc:[YOUR-PASSWORD]@host:6543/postgres").error, "placeholder");
  assert.equal(parseDbUrl("not a url").error, "invalid-url");
  assert.equal(parseDbUrl("").error, "missing");

  // 13) ซิงก์จากชีตช่วงเปลี่ยนผ่าน: แถวใหม่เข้า · เติมช่องว่าง · รับยกเลิก · ไม่ทับค่าที่หลังบ้านแก้
  const syncList = {
    bookings: [
      { id: "BDC-NEW", source: "Booking.com", name: "", checkin: "", checkout: "", status: "รอเติมชื่อจาก Pulse", note: "", created: "2026-09-07 10:00", room_no: "" },
      { id: "BDC-1", source: "Booking.com", name: "Amara Okafor", checkin: "2026-10-10", checkout: "2026-10-13", nights: "3", guests: "2", rooms: "1", amount: "3,600", status: "ยืนยันแล้ว", note: "", created: "2026-09-01 10:00", room_no: "" },
      { id: id, name: "ชื่อจากชีต", status: "ยกเลิก", note: "ยกเลิกตามอีเมล 7 ก.ย.", room_no: "" },
    ],
    rooms: [{ room: "701", clean: "รอทำความสะอาด" }],
    expenses: [], orders: [{ id: "RS-SHEET", created: "", name: "X", room: "702", date: "2026-10-01", time: "09:00", items: "ชาไทย × 1 — ฿40", total: "40", note: "", status: "รอยืนยัน", paid: "", lang: "th", channel: "line" }],
  };
  await store.updateBooking("BDC-1", { room_no: "716", guests: "" }, "staff"); // หลังบ้านจัดห้องแล้ว และ guests ว่างรอเติม
  // แขกที่เช็คอินแล้ว: อีเมล "ยกเลิก" ต้องไม่ยกเลิก (อีเมลอ่านผิด) — ห้องต้องไม่หลุด
  const sy0 = await store.syncFromSheet({ bookings: [{ id: id, status: "ยกเลิก", note: "ยกเลิกตามอีเมล" }], rooms: [], expenses: [], orders: [] });
  assert.equal(sy0.cancelled, 0);
  assert.equal((await store.listAll()).bookings.find((x) => x.id === id).status, "เข้าพักอยู่", "แขกที่พักอยู่ต้องไม่ถูกยกเลิกจากชีต");
  await store.updateBooking(id, { status: "ยืนยันแล้ว" }, "admin"); // ยังไม่เช็คอิน → รับการยกเลิกจากอีเมลได้
  const sy = await store.syncFromSheet(syncList);
  assert.deepEqual([sy.added, sy.backfilled, sy.cancelled, sy.orders], [1, 1, 1, 1]);
  all = await store.listAll();
  assert.ok(all.bookings.find((x) => x.id === "BDC-NEW"), "แถวใหม่จากอีเมลเข้าฐานข้อมูล");
  const amara = all.bookings.find((x) => x.id === "BDC-1");
  assert.equal(amara.room_no, "716", "ห้องที่หลังบ้านจัดต้องไม่ถูกทับ");
  assert.equal(amara.guests, "2", "ช่องว่างถูกเติมจากชีต");
  assert.equal(amara.checkout, "2026-10-12", "วันที่ที่มีอยู่แล้วไม่ถูกทับด้วยค่าชีต");
  const cancelled = all.bookings.find((x) => x.id === id);
  assert.equal(cancelled.status, "ยกเลิก"); assert.equal(cancelled.room_no, "704"); assert.notEqual(cancelled.name, "ชื่อจากชีต", "ชื่อที่มีอยู่ไม่ถูกทับ");
  assert.equal(all.rooms.find((x) => x.room === "701").clean, "สะอาด", "สถานะห้องจากชีตไม่ทับ (หลังบ้านเป็นตัวจริง)");
  assert.ok(all.orders.find((x) => x.id === "RS-SHEET"));
  // เจ้าของกู้คืนรายการที่ถูกยกเลิก → ซิงก์รอบถัดไป (ชีตยังเป็น "ยกเลิก") ต้องไม่ยกเลิกซ้ำ
  assert.equal((await store.updateBooking(id, { status: "ยืนยันแล้ว" }, "admin")).ok, true);
  const syAgain = await store.syncFromSheet(syncList);
  assert.equal(syAgain.cancelled, 0, "การยกเลิกจากชีตรับเข้าครั้งเดียว");
  assert.equal((await store.listAll()).bookings.find((x) => x.id === id).status, "ยืนยันแล้ว", "รายการที่เจ้าของกู้คืนต้องไม่ถูกยกเลิกซ้ำ");
  // กู้คืนรายการที่ห้องถูกจัดให้คนอื่นไปแล้ว → ปฏิเสธ (ห้องซ้อน)
  const rA = await store.addBooking({ name: "กู้คืน A", checkin: "2026-11-10", checkout: "2026-11-12", room_no: "710", status: "ยืนยันแล้ว" }, "admin");
  await store.updateBooking(rA, { status: "ยกเลิก" }, "admin");
  const rB = await store.addBooking({ name: "กู้คืน B", checkin: "2026-11-11", checkout: "2026-11-13", room_no: "710", status: "ยืนยันแล้ว" }, "admin");
  r = await store.updateBooking(rA, { status: "ยืนยันแล้ว" }, "admin");
  assert.equal(r.error, "room-taken", "กู้คืนรายการที่ห้องมีคนอื่นแล้วต้องถูกปฏิเสธ"); assert.equal(r.conflict.id, rB);
  assert.equal((await store.listAll()).bookings.find((x) => x.id === rA).status, "ยกเลิก");
  r = await store.updateBooking(rA, { status: "ยืนยันแล้ว", room_no: "" }, "admin");
  assert.equal(r.ok, true, "กู้คืนพร้อมเอาห้องออกต้องทำได้");
  // สองคนจัดห้องเดียวกันช่วงวันซ้อนกันพร้อมกัน → ต้องไม่จบที่ทั้งคู่ได้ห้อง
  const cA = await store.addBooking({ name: "พร้อมกัน ห้อง A", checkin: "2026-11-20", checkout: "2026-11-22" }, "web");
  const cB = await store.addBooking({ name: "พร้อมกัน ห้อง B", checkin: "2026-11-21", checkout: "2026-11-23" }, "web");
  await Promise.all([store.updateBooking(cA, { room_no: "713" }, "staff"), store.updateBooking(cB, { room_no: "713" }, "staff")]);
  all = await store.listAll();
  assert.ok([cA, cB].filter((x) => all.bookings.find((y) => y.id === x).room_no === "713").length <= 1, "จัดห้องพร้อมกันต้องไม่ได้ห้องเดียวกันทั้งคู่");
  // แขกที่ "เข้าพักอยู่" แต่เลยวันออกแล้ว ยังถือห้องถึงคืนนี้ → จัดคนใหม่เข้าห้องนั้นคืนนี้ไม่ได้ จนกว่าจะเช็คเอาต์
  const lateStore = createStore(query, { today: () => "2026-12-10" });
  const od = await lateStore.addBooking({ name: "เลยวันออก", checkin: "2026-12-05", checkout: "2026-12-08", room_no: "717", status: "เข้าพักอยู่" }, "staff");
  await assert.rejects(lateStore.addBooking({ name: "คนใหม่", checkin: "2026-12-10", checkout: "2026-12-12", room_no: "717", status: "ยืนยันแล้ว" }, "staff"), (e) => e.code === "room-taken");
  await lateStore.updateBooking(od, { status: "เช็คเอาต์แล้ว" }, "staff");
  assert.ok(await lateStore.addBooking({ name: "คนใหม่", checkin: "2026-12-10", checkout: "2026-12-12", room_no: "717", status: "ยืนยันแล้ว" }, "staff"), "เช็คเอาต์แล้วห้องต้องจัดได้");
  // รายการที่เก็บถาวรเพราะไม่มีวันที่ → อีเมลสรุปรายวันเติมวันให้ทีหลัง = ฟื้นกลับเป็นยืนยันแล้ว
  await store.updateBooking("BDC-NEW", { status: "เก็บถาวร" }, "admin");
  const sy2 = await store.syncFromSheet({ bookings: [{ id: "BDC-NEW", source: "Booking.com", name: "Late Mail", checkin: "2026-12-01", checkout: "2026-12-03", status: "ยืนยันแล้ว" }], rooms: [], expenses: [], orders: [] });
  assert.equal(sy2.revived, 1);
  const revived = (await store.listAll()).bookings.find((x) => x.id === "BDC-NEW");
  assert.equal(revived.status, "ยืนยันแล้ว"); assert.equal(revived.checkin, "2026-12-01"); assert.equal(revived.name, "Late Mail");
  let syncCalls = 0;
  const syncFetch = async (u) => { syncCalls++; return { ok: true, json: async () => (String(u).includes("action=site") ? { site: { announcement_th: "" }, rates: [] } : syncList) }; };
  await store.syncFromSheetIfStale({ url: "https://sheet.fixture/exec", token: "t", fetchImpl: syncFetch, minIntervalMs: 0 });
  const afterFirst = syncCalls;
  assert.ok(afterFirst >= 1, "ซิงก์รอบแรกต้องยิงชีต");
  await store.syncFromSheetIfStale({ url: "https://sheet.fixture/exec", token: "t", fetchImpl: syncFetch });
  assert.equal(syncCalls, afterFirst, "ภายใน 2 นาทีไม่ซิงก์ซ้ำ");

  // 13.1) อีเมลยกเลิกจาก Booking.com → ยกเลิกรายการในฐานข้อมูล โดยไม่ทำโน้ตพนักงานหาย
  const one = (rows) => ({ bookings: rows, rooms: [], expenses: [], orders: [] });
  const find = async (bid) => (await store.listAll()).bookings.find((x) => x.id === bid);
  const cx = await store.addBooking({ id: "BDC-8100000001", source: "Booking.com", name: "Cancel Carl", checkin: "2027-01-10", checkout: "2027-01-12", room_no: "705", status: "ยืนยันแล้ว", note: "แพ้ถั่ว ขอชั้นล่าง" }, "script");
  let sc = await store.syncFromSheet(one([{ id: cx, status: "ยกเลิก", note: "ยกเลิกตามอีเมล 2027-01-05 09:10" }]));
  assert.equal(sc.cancelled, 1);
  let cb = await find(cx);
  assert.equal(cb.status, "ยกเลิก", "อีเมลยกเลิกต้องยกเลิกรายการในฐานข้อมูล");
  assert.equal(cb.note, "แพ้ถั่ว ขอชั้นล่าง | ยกเลิกตามอีเมล 2027-01-05 09:10", "โน้ตพนักงานต้องอยู่ครบ และมีท่อนบอกว่ายกเลิกตามอีเมล");
  // ห้อง 705 ช่วงเดียวกันต้องจัดให้คนใหม่ได้ทันที
  assert.ok(await store.addBooking({ name: "คนใหม่หลังยกเลิก", checkin: "2027-01-10", checkout: "2027-01-12", room_no: "705", status: "ยืนยันแล้ว" }, "staff"));
  // เจ้าของกู้คืน (เอาห้องออก) → อีเมลฉบับเดิมไม่ยกเลิกซ้ำ
  assert.equal((await store.updateBooking(cx, { status: "ยืนยันแล้ว", room_no: "" }, "admin")).ok, true);
  sc = await store.syncFromSheet(one([{ id: cx, status: "ยกเลิก", note: "ยกเลิกตามอีเมล 2027-01-05 09:10" }]));
  assert.equal(sc.cancelled, 0, "อีเมลยกเลิกฉบับเดิมไม่ยกเลิกรายการที่เจ้าของกู้คืนแล้ว");
  // แขกยกเลิกอีกรอบ = อีเมลฉบับใหม่ (เวลาใหม่) → ต้องรับ
  sc = await store.syncFromSheet(one([{ id: cx, status: "ยกเลิก", note: "ยกเลิกตามอีเมล 2027-01-05 09:10 | ยกเลิกตามอีเมล 2027-01-08 18:40" }]));
  assert.equal(sc.cancelled, 1, "อีเมลยกเลิกฉบับใหม่หลังกู้คืนต้องยกเลิกได้อีก");
  cb = await find(cx);
  assert.equal(cb.status, "ยกเลิก"); assert.ok(cb.note.includes("ยกเลิกตามอีเมล 2027-01-08 18:40") && cb.note.startsWith("แพ้ถั่ว ขอชั้นล่าง"));
  // แขกเข้าพักแล้ว แต่มีอีเมลยกเลิกมา → ไม่ยกเลิก แต่ต้องมีโน้ตเตือน (ครั้งเดียว)
  const ih = await store.addBooking({ id: "BDC-8100000002", source: "Booking.com", name: "In House", checkin: "2027-02-01", checkout: "2027-02-03", room_no: "706", status: "เข้าพักอยู่" }, "script");
  sc = await store.syncFromSheet(one([{ id: ih, status: "ยกเลิก", note: "ยกเลิกตามอีเมล 2027-02-01 20:00" }]));
  assert.equal(sc.cancelled, 0);
  cb = await find(ih);
  assert.equal(cb.status, "เข้าพักอยู่"); assert.ok(/อีเมลแจ้งยกเลิกมาหลังแขกเข้าพักแล้ว/.test(cb.note), "ต้องเตือนว่ามีอีเมลยกเลิกมาหลังเข้าพัก");
  const noteOnce = cb.note;
  await store.syncFromSheet(one([{ id: ih, status: "ยกเลิก", note: "ยกเลิกตามอีเมล 2027-02-01 20:00" }]));
  assert.equal((await find(ih)).note, noteOnce, "โน้ตเตือนไม่ถูกเติมซ้ำ");
  // 13.2) Booking.com แจ้งแก้ไขการจอง / คำขอแขกที่เพิ่มทีหลัง → ตามมาถึงหลังบ้าน เติมครั้งเดียว ลบแล้วไม่กลับมา
  const md = await store.addBooking({ id: "BDC-8100000003", source: "Booking.com", name: "Mod Mia", checkin: "2027-03-01", checkout: "2027-03-04", status: "ยืนยันแล้ว", note: "โน้ตเดิม" }, "script");
  const modNote = "โน้ตในชีต | มีการแก้ไขตามอีเมล 2027-02-20 11:00 | คำขอแขก: เตียงเสริม";
  sc = await store.syncFromSheet(one([{ id: md, status: "ยืนยันแล้ว", note: modNote }]));
  cb = await find(md);
  assert.equal(cb.note, "โน้ตเดิม | มีการแก้ไขตามอีเมล 2027-02-20 11:00 | คำขอแขก: เตียงเสริม", "โน้ตแก้ไข/คำขอแขกต่อท้ายโน้ตเดิม ไม่เอาโน้ตทั่วไปของชีตมาทับ");
  await store.updateBooking(md, { note: "ตรวจ Extranet แล้ว วันไม่เปลี่ยน" }, "staff");
  await store.syncFromSheet(one([{ id: md, status: "ยืนยันแล้ว", note: modNote }]));
  assert.equal((await find(md)).note, "ตรวจ Extranet แล้ว วันไม่เปลี่ยน", "พนักงานลบโน้ตที่ระบบเติมแล้ว ต้องไม่ถูกเติมกลับ");
  // 13.3) "รอเติมชื่อจาก Pulse" ที่สแกนเนอร์เติมชื่อและวันให้ครบ → ยืนยันแล้ว
  const pf = await store.addBooking({ id: "BDC-8100000004", source: "Booking.com", name: "", checkin: "2027-04-01", checkout: "", status: "รอเติมชื่อจาก Pulse" }, "script");
  sc = await store.syncFromSheet(one([{ id: pf, name: "Pulse Pat", checkin: "2027-04-01", checkout: "2027-04-03", status: "ยืนยันแล้ว" }]));
  cb = await find(pf);
  assert.equal(cb.status, "ยืนยันแล้ว", "ข้อมูลครบแล้วต้องออกจากคิวรอเติม"); assert.equal(cb.name, "Pulse Pat"); assert.equal(sc.promoted, 1);
  // 13.35) รวมรายการซ้ำ (เครื่องมือของเจ้าของ): รายการ Booking.com ยังไม่จัดห้อง + รายการที่พนักงานลงมือพร้อมห้อง
  //         ต้องยกเลิกตัวที่ลงมือก่อน แล้วรายการ Booking.com จึงรับห้อง/สถานะ/วันจริงได้ — ทำกลับลำดับต้องถูกปฏิเสธ (ห้องซ้อน)
  const dupU = await store.addBooking({ id: "BDC-8200000001", source: "Booking.com", name: "Dup Guest", checkin: "2027-05-01", checkout: "2027-05-04", status: "ยืนยันแล้ว" }, "script");
  const dupK = await store.addBooking({ source: "จองตรง", name: "dup guest", checkin: "2027-05-01", checkout: "2027-05-05", room_no: "714-จองตรง", status: "เข้าพักอยู่", paid: "800" }, "staff");
  r = await store.updateBooking(dupU, { room_no: "714-จองตรง", status: "เข้าพักอยู่" }, "admin");
  assert.equal(r.error, "room-taken", "ยังไม่ยกเลิกตัวซ้ำ → รายการเดิมรับห้องเดียวกันไม่ได้");
  assert.equal((await store.updateBooking(dupK, { status: "ยกเลิก", note: "รายการซ้ำของ #" + dupU + " (รวมแล้ว)" }, "admin")).ok, true);
  r = await store.updateBooking(dupU, { room_no: "714-จองตรง", status: "เข้าพักอยู่", checkout: "2027-05-05", paid: "800", note: "รวมกับรายการซ้ำ #" + dupK }, "admin");
  assert.equal(r.ok, true, "ยกเลิกตัวซ้ำแล้ว รายการ Booking.com ต้องรับห้องและสถานะได้");
  cb = await find(dupU);
  assert.equal(cb.room_no, "714-จองตรง"); assert.equal(cb.status, "เข้าพักอยู่"); assert.equal(cb.checkout, "2027-05-05"); assert.equal(cb.nights, "4"); assert.equal(cb.paid, "800");
  assert.equal((await find(dupK)).status, "ยกเลิก");
  // 13.4) สองอินสแตนซ์ใช้ฐานข้อมูลเดียวกัน: อินสแตนซ์ที่สองไม่ยิงชีตซ้ำภายในรอบเดียวกัน
  let callsA = 0, callsB = 0;
  const mk = (bump) => async (u) => { bump(); return { ok: true, json: async () => (String(u).includes("action=site") ? { site: {}, rates: [] } : one([])) }; };
  const instA = createStore(query), instB = createStore(query);
  await query("DELETE FROM site_settings WHERE key = '_sheet_sync_at'");
  await instA.syncFromSheetIfStale({ url: "https://sheet.fixture/exec", token: "t", fetchImpl: mk(() => callsA++), minIntervalMs: 60000 });
  await instB.syncFromSheetIfStale({ url: "https://sheet.fixture/exec", token: "t", fetchImpl: mk(() => callsB++), minIntervalMs: 60000 });
  assert.ok(callsA >= 1, "อินสแตนซ์แรกต้องซิงก์");
  assert.equal(callsB, 0, "อินสแตนซ์ที่สองต้องไม่ยิงชีตซ้ำ (จองเวลาผ่านฐานข้อมูล)");
  assert.equal(Object.keys((await store.getSite()).site).some((k) => k.startsWith("_")), false, "คีย์ภายในของระบบต้องไม่หลุดไปที่ /api/site");

  // 14) สองคนจอง/สั่งอาหารในวินาทีเดียวกัน — ห้ามมีรายการหาย และ id ต้องไม่ซ้ำ
  const before = (await store.listAll()).bookings.length;
  const twoIds = await Promise.all([
    store.addBooking({ name: "พร้อมกัน A", checkin: "2026-11-01", checkout: "2026-11-03" }, "web"),
    store.addBooking({ name: "พร้อมกัน B", checkin: "2026-11-05", checkout: "2026-11-07" }, "web"),
  ]);
  assert.notEqual(twoIds[0], twoIds[1], "id ต้องไม่ซ้ำแม้เกิดในวินาทีเดียวกัน");
  all = await store.listAll();
  assert.equal(all.bookings.length, before + 2, "การจองต้องไม่หายเมื่อ id ชนกัน");
  assert.ok(all.bookings.find((x) => x.name === "พร้อมกัน B"), "รายการที่สองต้องถูกบันทึกจริง");
  const twoOrders = await Promise.all([
    store.addOrder({ name: "A", room: "701", date: "2026-11-01", time: "09:00", items: "x", total: "40" }),
    store.addOrder({ name: "B", room: "702", date: "2026-11-01", time: "09:00", items: "y", total: "40" }),
  ]);
  assert.notEqual(twoOrders[0], twoOrders[1]);
  assert.equal((await store.listAll()).orders.filter((o) => ["A", "B"].includes(o.name)).length, 2, "ออเดอร์พร้อมกันต้องไม่หาย");

  // 15) ค่าตั้งค่าเว็บ/เรทเทศกาล: เจ้าของแก้ในชีตแล้วต้องอัปเดตตาม (ประกาศหน้าแรกยังใช้งานได้)
  await store.syncSiteFromSheet({ site: { announcement_th: "ปิดปรับปรุงลิฟต์ 10 ต.ค.", price_per_night: "800" }, rates: [{ from: "2026-12-31", to: "2027-01-01", room: "all", price: "1500", note: "ปีใหม่" }] });
  let sv = await store.getSite();
  assert.equal(sv.site.announcement_th, "ปิดปรับปรุงลิฟต์ 10 ต.ค.", "ประกาศจากชีตต้องเข้าฐานข้อมูล");
  assert.equal(sv.site.price_per_night, "800");
  assert.equal(sv.rates.length, 1); assert.equal(sv.rates[0].price, "1500");
  await store.syncSiteFromSheet({ site: { announcement_th: "" }, rates: [] });
  sv = await store.getSite();
  assert.equal(sv.site.announcement_th, "", "ลบประกาศในชีตแล้วต้องหายจากเว็บ");
  assert.equal(sv.rates.length, 0);

  // 15.5) Supabase แจ้ง rls_disabled_in_public: จำลอง role สาธารณะของ Supabase ที่ได้สิทธิ์เต็มและ RLS ปิด
  //       อินสแตนซ์ใหม่ต้องเปิด RLS ทุกตาราง ถอนสิทธิ์ anon/authenticated และแอป (เจ้าของตาราง) ยังอ่าน-เขียนได้ตามเดิม
  for (const role of ["anon", "authenticated"]) {
    await query(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN CREATE ROLE ${role} NOLOGIN; END IF; END $$`);
    await query(`GRANT ALL ON ALL TABLES IN SCHEMA public TO ${role}`);
    await query(`GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO ${role}`);
  }
  for (const t of ["bookings", "rooms", "expenses", "orders", "site_settings", "rates", "audit_log", "staff_users", "staff_sessions"]) await query(`ALTER TABLE public.${t} DISABLE ROW LEVEL SECURITY`);
  const { securityStatus } = require("../api/_store.js");
  let sec = await securityStatus(query);
  assert.equal(sec.rlsOff.length, 9, "ก่อนแก้: RLS ปิดทั้ง 9 ตาราง (สภาพเดียวกับที่ Supabase แจ้ง)");
  assert.ok(sec.exposed.includes("staff_users"), "ก่อนแก้: anon มีสิทธิ์อ่านตารางบัญชีพนักงาน (มี hash รหัสผ่าน)");
  assert.ok(sec.exposed.includes("bookings"), "ก่อนแก้: anon มีสิทธิ์อ่านตารางการจอง");
  const bookingsBefore = (await store.listAll()).bookings.length;
  const fresh = createStore(query);
  await fresh.ensureSchema();
  sec = await securityStatus(query);
  assert.deepEqual(sec.rlsOff, [], "หลังแก้: ทุกตารางใน public ต้องเปิด RLS");
  assert.deepEqual(sec.exposed, [], "หลังแก้: anon/authenticated ต้องไม่มีสิทธิ์อ่าน-เขียนตารางใดเลย");
  await query("SET ROLE anon");
  let denied = false;
  try { await query("SELECT id FROM bookings LIMIT 1"); } catch (e) { denied = /permission denied/i.test(String(e.message)); }
  await query("RESET ROLE");
  assert.ok(denied, "anon อ่านตารางการจองต้องโดนปฏิเสธ");
  // ตารางบัญชีพนักงานมี hash รหัสผ่าน และตารางเซสชัน — ต้องถูกปิดเหมือนตารางอื่น
  for (const t of ["staff_users", "staff_sessions"]) {
    await query("SET ROLE anon");
    let no = false;
    try { await query(`SELECT * FROM ${t} LIMIT 1`); } catch (e) { no = /permission denied/i.test(String(e.message)); }
    await query("RESET ROLE");
    assert.ok(no, "anon อ่านตาราง " + t + " ต้องโดนปฏิเสธ");
  }
  assert.equal((await fresh.listAll()).bookings.length, bookingsBefore, "แอปยังอ่านการจองได้ครบเท่าเดิม (เจ้าของตารางไม่โดน RLS)");
  const idSec = await fresh.addBooking({ name: "หลังเปิด RLS", checkin: "2026-11-01", checkout: "2026-11-02" }, "web");
  assert.equal((await fresh.updateBooking(idSec, { status: "ยืนยันแล้ว" }, "admin")).ok, true, "แอปยังเขียนได้หลังเปิด RLS");
  const st2 = await fresh.securityStatus();
  assert.equal(st2.tables, 9); assert.deepEqual(st2.rlsOff, []); assert.deepEqual(st2.exposed, []);

  // 16) cold start ต้องไม่ยิงคำสั่งสร้างตารางซ้ำ (ฐานข้อมูลอยู่คนละที่กับฟังก์ชัน ทุกคำสั่ง = 1 รอบวิ่ง)
  let counted = 0;
  const countingQuery = async (sql, params) => { counted++; return query(sql, params); };
  await createStore(countingQuery).ensureSchema();
  assert.ok(counted <= 2, `อินสแตนซ์ใหม่ที่ตารางครบและปิดประตูแล้วต้องเช็คไม่เกิน 2 คำสั่ง (ใช้ ${counted})`);

  // 17) ฐานข้อมูลจริงที่ใช้งานอยู่ (ยังไม่มีตารางบัญชีพนักงาน และ audit_log ยังไม่มีคอลัมน์ who) ต้องอัปเกรดเองโดยข้อมูลเดิมอยู่ครบ
  {
    const fsx = require("fs"), pathx = require("path");
    const old = new PGlite();
    const q2 = async (sql, params) => { const r = await old.query(sql, params); return { rows: r.rows, rowCount: r.affectedRows != null ? r.affectedRows : r.rows.length }; };
    const full = fsx.readFileSync(pathx.join(__dirname, "..", "db", "schema.sql"), "utf8").split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
    const cut = full.indexOf("ALTER TABLE audit_log ADD COLUMN");
    assert.ok(cut > 0, "schema.sql ต้องมีคำสั่งเพิ่มคอลัมน์ who");
    for (const stmt of full.slice(0, cut).split(/;\s*\n/).map((x) => x.trim()).filter(Boolean)) await q2(stmt);
    await q2("INSERT INTO bookings (id, name, checkin, checkout, status) VALUES ('BDC-OLD-1', 'Old Guest', '2027-01-01', '2027-01-03', 'ยืนยันแล้ว')");
    await q2("INSERT INTO rooms (room) VALUES ('701')");
    await q2("INSERT INTO audit_log (actor, action, target) VALUES ('staff', 'update', 'BDC-OLD-1')");
    assert.equal((await q2("SELECT to_regclass('public.staff_users') AS t")).rows[0].t, null, "จำลองฐานข้อมูลรุ่นก่อน: ยังไม่มีตารางบัญชี");
    const up = createStore(q2);
    await up.ensureSchema();
    assert.deepEqual(await up.listUsers(), [], "อัปเกรดแล้วมีตารางบัญชีพนักงาน");
    assert.equal((await up.listAll()).bookings.length, 1, "ข้อมูลการจองเดิมอยู่ครบ");
    assert.equal((await up.listAll()).rooms.length, 1, "ห้องเดิมไม่ถูกเติมซ้ำ");
    assert.equal((await up.updateBooking("BDC-OLD-1", { note: "หลังอัปเกรด" }, { role: "staff", who: "Mew" })).ok, true);
    const logs = await up.listAudit(10);
    assert.deepEqual(logs.map((a) => [a.actor, a.who]), [["staff", "Mew"], ["staff", ""]], "ประวัติใหม่มีชื่อคนกด · ประวัติเดิมยังอยู่และชื่อว่าง");
    const sec2 = await up.securityStatus();
    assert.deepEqual(sec2.rlsOff, [], "ตารางใหม่ต้องเปิด RLS ทันทีหลังอัปเกรด");
  }

  console.log("STORE TESTS PASSED");
})().catch((e) => { console.error(e); process.exit(1); });
