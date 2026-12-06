/**
 * ทดสอบ /api/availability + rate limit ของ /api/book ด้วย fixture (ไม่แตะของจริง)
 * รัน:  node tests/availability.test.js
 * ผ่านทุกข้อจะพิมพ์ "ALL TESTS PASSED"
 */
const assert = require("assert");

process.env.ADMIN_PASSWORD = "test-admin";
process.env.SHEET_WEBAPP_URL = "https://sheet.fixture/exec";
process.env.SHEET_TOKEN = "__TOKEN_SHOULD_NEVER_APPEAR__";
process.env.BOOKING_ICAL_URLS = "";
delete process.env.SAFETY_BUFFER;

// จำลองสถานการณ์จริงในชีต: การจอง Booking.com ที่อีเมลไม่บอกวันที่ (ว่าง)
// ปนกับรายการที่มีวันที่ และรายการยกเลิก
const FIXTURE = {
  bookings: [
    { id: "BDC-1", source: "Booking.com", status: "รอเติมชื่อจาก Pulse", checkin: "", checkout: "" },
    { id: "BDC-2", source: "Booking.com", status: "รอเติมชื่อจาก Pulse", checkin: "", checkout: "" },
    { id: "BDC-3", source: "Booking.com", status: "ยืนยันแล้ว", checkin: "", checkout: "" },
    { id: "BDC-6400663895", source: "Booking.com", status: "ยืนยันแล้ว", checkin: "2026-08-10", checkout: "2026-08-12", rooms: "3" },
    { id: "BDC-9", source: "Booking.com", status: "ยกเลิก", checkin: "2026-08-10", checkout: "2026-08-11", rooms: "4" },
  ],
  rooms: Array.from({ length: 15 }, (_, i) => ({ room: String(101 + i) })),
};

const fetchFixture = async () => ({ ok: true, status: 200, json: async () => FIXTURE, text: async () => "" });
global.fetch = fetchFixture;

const availability = require("../api/availability.js");
const book = require("../api/book.js");
const health = require("../api/health.js");

function call(handler, { method = "GET", query = {}, headers = {}, body = {} } = {}) {
  return new Promise((resolve, reject) => {
    const res = {
      code: 200,
      setHeader() {},
      status(c) { this.code = c; return this; },
      json(o) { resolve({ code: this.code, body: o }); },
      end() { resolve({ code: this.code, body: null }); },
    };
    Promise.resolve(handler({ method, query, headers, body }, res)).catch(reject);
  });
}

module.exports = (async () => {
  // 1) การจอง 1 รายการที่จอง 3 ห้อง ต้องหัก 3 ห้อง ไม่ใช่ 1 ห้อง
  let r = await call(availability, { query: { checkin: "2026-08-10", checkout: "2026-08-11" } });
  assert.equal(r.code, 200);
  assert.equal(r.body.available, 11, "15 ห้อง - จอง 3 ห้อง - buffer 1 = 11");
  assert.equal(r.body.unknown, 3, "การจองไม่รู้วันที่ต้องนับได้ 3 (ไม่รวมยกเลิก)");
  assert.equal(r.body.warning, "uncertain", "มีการจองไม่รู้วันที่ → ต้องเตือน uncertain");
  assert.equal(r.body.full, false);

  // 2) วันว่างสนิท: หัก buffer แล้วเหลือ 14 และยังต้องเตือน uncertain อยู่
  r = await call(availability, { query: { checkin: "2026-09-01", checkout: "2026-09-02" } });
  assert.equal(r.body.available, 14);
  assert.equal(r.body.warning, "uncertain");

  // 3) ปิด buffer ด้วย env SAFETY_BUFFER=0
  process.env.SAFETY_BUFFER = "0";
  r = await call(availability, { query: { checkin: "2026-09-01", checkout: "2026-09-02" } });
  assert.equal(r.body.available, 15, "SAFETY_BUFFER=0 ต้องไม่หักห้อง");
  delete process.env.SAFETY_BUFFER;

  // 4) วันที่ผิดรูปแบบ, ลำดับผิด และวันที่ไม่มีจริง → 400 โดยไม่ throw/500
  const invalidRanges = [
    { checkin: "2026-09-05", checkout: "2026-09-01" },
    { checkin: "abc", checkout: "2026-09-01" },
    { checkin: "2026-13-01", checkout: "2026-13-02" },
    { checkin: "2026-02-30", checkout: "2026-03-02" },
    { checkin: "2025-02-29", checkout: "2025-03-01" },
  ];
  for (const query of invalidRanges) {
    r = await call(availability, { query });
    assert.equal(r.code, 400, JSON.stringify(query) + " ต้องตอบ 400");
    assert.equal(r.body.error, "invalid-dates");
  }

  // 5) วัน leap year ที่มีจริงต้องผ่าน
  r = await call(availability, { query: { checkin: "2028-02-29", checkout: "2028-03-01" } });
  assert.equal(r.code, 200);
  assert.equal(r.body.nights, 1);

  // 6) Sheet ล่มต้อง fail closed ห้ามแสดงตัวเลขห้องว่างที่มาจากข้อมูลว่าง
  global.fetch = async () => { throw new Error("sheet offline"); };
  r = await call(availability, { query: { checkin: "2026-09-01", checkout: "2026-09-02" } });
  assert.equal(r.code, 503);
  assert.equal(r.body.error, "availability-unavailable");
  assert.equal(r.body.retryable, true);
  global.fetch = fetchFixture;

  // 7) rate limit /api/book: เกินลิมิตต่อ IP ใน 1 ชม. ต้องโดน 429 (อ่านลิมิตจากซอร์สจริง)
  const BOOK_MAX = Number(require("fs").readFileSync(require("path").join(__dirname, "..", "api", "book.js"), "utf8").match(/const RATE_MAX = (\d+)/)[1]);
  process.env.SHEET_WEBAPP_URL = ""; // ให้ book ตอบ not-configured ไม่ยิงออกจริง
  const mkBook = () => call(book, {
    method: "POST",
    headers: { "x-forwarded-for": "203.0.113.9" },
    body: { name: "ทดสอบ", checkin: "2026-09-01", checkout: "2026-09-03" },
  });
  for (let i = 0; i < BOOK_MAX; i++) {
    const b = await mkBook();
    assert.equal(b.code, 503, "ทุกครั้งก่อนถึงลิมิตต้องผ่าน rate limit และแจ้งว่า service ยังไม่ได้ตั้งค่า (ไม่ยิงออกจริง)");
  }
  const blocked = await mkBook();
  assert.equal(blocked.code, 429, "เกินลิมิตต่อ IP แล้วต้องโดน 429");
  assert.ok(BOOK_MAX >= 10, "ลิมิตต้องรองรับหลายคนที่ใช้ไวไฟเดียวกัน");
  // IP อื่นต้องไม่โดนหางเลข
  const other = await call(book, {
    method: "POST",
    headers: { "x-forwarded-for": "198.51.100.7" },
    body: { name: "ทดสอบ2", checkin: "2026-09-01", checkout: "2026-09-03" },
  });
  assert.equal(other.code, 503);

  // 8) ต้องตอบสำเร็จเฉพาะเมื่อ Apps Script ยืนยัน ok และส่ง booking id กลับมา
  process.env.SHEET_WEBAPP_URL = "https://sheet.fixture/exec";
  const fut = (off) => new Date(Date.now() + 7 * 3600 * 1000 + off * 86400000).toISOString().slice(0, 10); // วันในอนาคตตามเวลาไทย
  const validBody = {
    name: "CODEX TEST", phone: "0000000000",
    checkin: fut(10), checkout: fut(12),
    guests: "2", rooms: "1", total: "700",
    room: "ห้อง Standard", note: "test only",
  };
  global.fetch = async (_url, options) => {
    const sent = JSON.parse(options.body);
    assert.equal(sent.note, "ประเภทห้อง: ห้อง Standard · test only");
    assert.equal(sent.amount, "", "ยอดเงินจากหน้าเว็บต้องไม่ถูกเก็บ (ราคาตกลงกันในแชท)");
    return { ok: true, text: async () => JSON.stringify({ ok: true, id: "WEB-TEST-1" }) };
  };
  const saved = await call(book, {
    method: "POST", headers: { "x-forwarded-for": "203.0.113.16" }, body: validBody,
  });
  assert.equal(saved.code, 201);
  assert.deepEqual(saved.body, { ok: true, saved: true, id: "WEB-TEST-1" });

  // 8.1) ที่พักรับจองขั้นต่ำ 2 คืน — คำขอ 1 คืนต้องโดนปฏิเสธ
  const oneNight = await call(book, {
    method: "POST", headers: { "x-forwarded-for": "203.0.113.30" },
    body: { ...validBody, checkin: fut(10), checkout: fut(11) },
  });
  assert.equal(oneNight.code, 400, "จอง 1 คืนต้องถูกปฏิเสธ (ขั้นต่ำ 2 คืน)");

  // 8.2) ค่าผิดปกติจากคนนอกต้องไม่ถูกบันทึก — ค่าพวกนี้เคยทำให้เว็บขึ้น "เต็ม" หรือ "ไม่แน่ใจ" ทุกวัน
  global.fetch = async () => { throw new Error("ค่าผิดปกติต้องไม่ถูกส่งไปที่เก็บข้อมูล"); };
  const bad = [
    [{ rooms: "99999" }, "จำนวนห้องเกิน 5"],
    [{ rooms: "0" }, "จำนวนห้อง 0"],
    [{ rooms: "2 ห้อง" }, "จำนวนห้องไม่ใช่ตัวเลข"],
    [{ guests: "500" }, "ผู้เข้าพักเกิน 10"],
    [{ checkin: "2026-99-99", checkout: "2026-99-99" }, "วันที่ไม่มีจริง"],
    [{ checkin: fut(10), checkout: fut(10).slice(0, 8) + "40" }, "วันออกไม่มีในปฏิทิน"],
    [{ checkin: fut(-5), checkout: fut(-2) }, "วันย้อนหลัง"],
    [{ checkin: fut(10), checkout: fut(60) }, "พักเกิน 30 คืน"],
    [{ checkin: fut(900), checkout: fut(903) }, "ล่วงหน้าเกิน 18 เดือน"],
  ];
  for (let i = 0; i < bad.length; i++) {
    const rb = await call(book, { method: "POST", headers: { "x-forwarded-for": "203.0.113." + (40 + i) }, body: { ...validBody, ...bad[i][0] } });
    assert.equal(rb.code, 400, bad[i][1] + " ต้องถูกปฏิเสธ");
  }
  // เมื่อวานตามเวลาไทยยังรับ (แขกฝั่งอเมริกา วันนี้ของเขา = เมื่อวานของไทย) · ไม่ส่งจำนวนผู้เข้าพักก็ได้
  global.fetch = async () => ({ ok: true, text: async () => JSON.stringify({ ok: true, id: "WEB-TEST-2" }) });
  const yest = await call(book, { method: "POST", headers: { "x-forwarded-for": "203.0.113.60" }, body: { ...validBody, checkin: fut(-1), checkout: fut(2), guests: "" } });
  assert.equal(yest.code, 201);

  // 9) HTTP 200 จาก Apps Script ไม่พอ — JSON ต้องยืนยันการบันทึกด้วย
  global.fetch = async () => ({ ok: true, text: async () => JSON.stringify({ error: "unauthorized" }) });
  const rejected = await call(book, {
    method: "POST", headers: { "x-forwarded-for": "203.0.113.17" }, body: validBody,
  });
  assert.equal(rejected.code, 502);
  assert.equal(rejected.body.saved, false);

  global.fetch = async () => ({ ok: true, text: async () => "not-json" });
  const invalidJson = await call(book, {
    method: "POST", headers: { "x-forwarded-for": "203.0.113.18" }, body: validBody,
  });
  assert.equal(invalidJson.code, 502);

  global.fetch = async () => { throw new Error("offline"); };
  const unavailable = await call(book, {
    method: "POST", headers: { "x-forwarded-for": "203.0.113.19" }, body: validBody,
  });
  assert.equal(unavailable.code, 502);
  assert.equal(unavailable.body.error, "booking-storage-unavailable");

  const missingPhone = await call(book, {
    method: "POST", headers: { "x-forwarded-for": "203.0.113.20" }, body: { ...validBody, phone: "" },
  });
  assert.equal(missingPhone.code, 400);

  // 9.5) ผังห้องใหม่: ชื่อเก่าถูกแปลง (707-สองเตียง→707twin) ชื่อซ้ำนับครั้งเดียว
  //      และห้องที่ถอดออก (งิ้ว1/งิ้ว4) ไม่ถูกนับ แม้ชีตยังไม่ได้ลบแถว
  global.fetch = async () => ({
    ok: true, status: 200, text: async () => "",
    json: async () => ({
      bookings: [],
      rooms: [{ room: "701" }, { room: "707-สองเตียง" }, { room: "707twin" },
        { room: "งิ้ว1" }, { room: "งิ้ว4" }, { room: "งิ้ว2" }],
    }),
  });
  r = await call(availability, { query: { checkin: "2026-09-01", checkout: "2026-09-02" } });
  assert.equal(r.body.total, 3, "701 + 707twin (ชื่อเก่า-ใหม่รวมเป็นห้องเดียว) + งิ้ว2 = 3 ห้อง");
  global.fetch = fetchFixture;

  // 10) health endpoint ต้องรายงาน dependency โดยไม่คืน URL/token/ข้อมูลลูกค้า
  global.fetch = fetchFixture;
  r = await call(health);
  assert.equal(r.code, 200);
  assert.equal(r.body.ok, true);
  assert.deepEqual(r.body.checks, { db: "not-configured", sheet: "ok", ical: "not-configured" });
  assert.equal(JSON.stringify(r.body).includes(process.env.SHEET_TOKEN), false);

  // รองรับ Apps Script deployment รุ่นเก่าที่ยังไม่ส่ง rooms
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ bookings: FIXTURE.bookings }),
    text: async () => "",
  });
  r = await call(health);
  assert.equal(r.code, 200);
  assert.equal(r.body.checks.sheet, "ok");
  r = await call(availability, {
    query: { checkin: "2026-08-10", checkout: "2026-08-11" },
  });
  assert.equal(r.code, 200);
  assert.equal(r.body.total, 15);

  global.fetch = async () => { throw new Error("sheet offline"); };
  r = await call(health);
  assert.equal(r.code, 503);
  assert.equal(r.body.ok, false);
  assert.equal(r.body.checks.sheet, "unavailable");

  // 11) ห้องเต็ม + suggest=1 → เสนอช่วงวันใกล้เคียงที่ว่าง (คืนเท่าเดิม ใกล้สุดก่อน สูงสุด 3) ไม่มีข้อมูลแขกหลุด
  process.env.SAFETY_BUFFER = "0";
  global.fetch = async () => ({
    ok: true, status: 200, text: async () => "",
    json: async () => ({
      bookings: [{ id: "WEB-F", name: "แขกลับ", phone: "0812345678", source: "เว็บไซต์", status: "ยืนยันแล้ว", checkin: "2027-03-10", checkout: "2027-03-14", rooms: "3" }],
      rooms: [{ room: "701" }, { room: "702" }, { room: "703" }],
    }),
  });
  r = await call(availability, { query: { checkin: "2027-03-11", checkout: "2027-03-13", suggest: "1" } });
  assert.equal(r.body.full, true);
  assert.deepEqual(r.body.alternatives, [
    { checkin: "2027-03-14", checkout: "2027-03-16" },
    { checkin: "2027-03-08", checkout: "2027-03-10" },
    { checkin: "2027-03-15", checkout: "2027-03-17" },
  ], "ต้องเรียงใกล้สุดก่อน และข้ามช่วงที่ทับคืนเต็ม");
  assert.ok(!/แขกลับ|0812345678|WEB-F/.test(JSON.stringify(r.body)), "ห้ามมีข้อมูลแขกในคำตอบ");
  r = await call(availability, { query: { checkin: "2027-03-11", checkout: "2027-03-13" } });
  assert.equal(r.body.alternatives, undefined, "ไม่ขอ suggest ต้องไม่คำนวณ");
  r = await call(availability, { query: { checkin: "2027-03-20", checkout: "2027-03-22", suggest: "1" } });
  assert.equal(r.body.full, false); assert.equal(r.body.alternatives, undefined, "ไม่เต็มไม่ต้องเสนอ");
  delete process.env.SAFETY_BUFFER;
  global.fetch = fetchFixture;

  // ไม่มา / เก็บถาวร ไม่กันห้อง · เช็คเอาต์ก่อนกำหนด คืนห้องตั้งแต่วันนี้ (ส่วนคืนที่ผ่านมาแล้วยังนับ)
  process.env.SAFETY_BUFFER = "0";
  const ymd = (off) => new Date(Date.now() + 7 * 3600 * 1000 + off * 86400000).toISOString().slice(0, 10);
  global.fetch = async () => ({
    ok: true, status: 200, text: async () => "",
    json: async () => ({
      bookings: [
        { id: "BDC-NS", source: "Booking.com", status: "ไม่มา", checkin: ymd(0), checkout: ymd(3), rooms: "1" },
        { id: "BDC-AR", source: "Booking.com", status: "เก็บถาวร", checkin: "", checkout: "", rooms: "1" },
        { id: "WEB-EO", source: "เว็บไซต์", status: "เช็คเอาต์แล้ว", checkin: ymd(-2), checkout: ymd(3), rooms: "1" },
        { id: "WEB-IN", source: "เว็บไซต์", status: "เข้าพักอยู่", checkin: ymd(-1), checkout: ymd(3), rooms: "1" },
      ],
      rooms: [{ room: "701" }, { room: "702" }, { room: "703" }],
    }),
  });
  r = await call(availability, { query: { checkin: ymd(0), checkout: ymd(2) } });
  assert.equal(r.body.available, 2, "ไม่มา + เช็คเอาต์ก่อนกำหนด ต้องไม่กันห้อง เหลือแค่แขกที่พักอยู่ 1 ห้อง");
  assert.equal(r.body.unknown, undefined, "รายการเก็บถาวรต้องไม่นับเป็นไม่มีวันที่");
  assert.equal(r.body.warning, undefined);
  delete process.env.SAFETY_BUFFER;
  global.fetch = fetchFixture;

  // ผังมี 18 ช่อง แต่ขายจริง 15 → ยอดรวมที่บอกแขกต้องไม่เกิน 15
  process.env.SAFETY_BUFFER = "0";
  global.fetch = async () => ({ ok: true, status: 200, text: async () => "", json: async () => ({
    bookings: [{ id: "WEB-S", source: "เว็บไซต์", status: "ยืนยันแล้ว", checkin: "2027-05-01", checkout: "2027-05-03", rooms: "2" }],
    rooms: Array.from({ length: 18 }, (_, i) => ({ room: String(701 + i) })),
  }) });
  r = await call(availability, { query: { checkin: "2027-05-01", checkout: "2027-05-03" } });
  assert.equal(r.body.total, 15, "ห้องขายจริง 15 แม้ผังมี 18 ช่อง");
  assert.equal(r.body.available, 13);
  delete process.env.SAFETY_BUFFER;
  global.fetch = fetchFixture;

  console.log("ALL TESTS PASSED");
  return "ALL TESTS PASSED";
})().catch((e) => {
  console.error("TEST FAILED:", e.message);
  process.exitCode = 1;
  throw e;
});
