"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.join(__dirname, "..", "backoffice", "apps-script.gs"),
  "utf8"
);
const sandbox = { console, Date };
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: "apps-script.gs" });

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

{
  const parsed = plain(sandbox.parseBookingEmail_(
    "New booking - 1234567890",
    [
      "Reservation number: 1234567890",
      "Guest name: Jane Doe",
      "Check-in: Thursday, 13 August 2026",
      "Check-out: Saturday, 15 August 2026",
      "Guests: 2",
      "Rooms: 1",
      "Total price: THB 1,400.00",
    ].join("\n")
  ));
  assert.deepEqual(parsed, {
    type: "new",
    reservationNo: "1234567890",
    name: "Jane Doe",
    checkin: "2026-08-13",
    checkout: "2026-08-15",
    guests: "2",
    rooms: "1",
    amount: "1,400.00",
    checkinFromSubject: false,
  });
}

{
  const parsed = plain(sandbox.parseBookingEmail_(
    "คุณมีการจองใหม่ 9876543210",
    [
      "หมายเลขการจอง: 9876543210",
      "ชื่อผู้เข้าพัก: สมชาย ใจดี",
      "เช็กอิน: 10 สิงหาคม พ.ศ. 2569",
      "เช็กเอาต์: 12 สิงหาคม พ.ศ. 2569",
      "ผู้ใหญ่: 2",
      "จำนวนห้อง: 1",
      "ยอดรวม: ฿1,800",
    ].join("\n")
  ));
  assert.equal(parsed.type, "new");
  assert.equal(parsed.reservationNo, "9876543210");
  assert.equal(parsed.name, "สมชาย ใจดี");
  assert.equal(parsed.checkin, "2026-08-10");
  assert.equal(parsed.checkout, "2026-08-12");
  assert.equal(parsed.guests, "2");
  assert.equal(parsed.rooms, "1");
  assert.equal(parsed.amount, "1,800");
}

{
  const parsed = plain(sandbox.parseBookingEmail_(
    "Reservation modified: 1122334455",
    [
      "Confirmation no: 1122334455",
      "Guest name:\u00a0\u200B Alex Smith",
      "Stay: August 20, 2026 – August 22, 2026",
      "2 adults",
      "1 unit",
      "Booking total: 2,100 THB",
    ].join("\r\n")
  ));
  assert.equal(parsed.type, "modify");
  assert.equal(parsed.reservationNo, "1122334455");
  assert.equal(parsed.name, "Alex Smith");
  assert.equal(parsed.checkin, "2026-08-20");
  assert.equal(parsed.checkout, "2026-08-22");
  assert.equal(parsed.guests, "2");
  assert.equal(parsed.rooms, "1");
  assert.equal(parsed.amount, "2,100");
}

{
  const parsed = plain(sandbox.parseBookingEmail_(
    "Booking cancelled - 5566778899",
    "Reservation number: 5566778899\nGuest name: Cancelled Guest"
  ));
  assert.equal(parsed.type, "cancel");
  assert.equal(parsed.reservationNo, "5566778899");
}

{
  const parsed = plain(sandbox.parseBookingEmail_(
    "New booking received",
    "Phone: 0812345678\nGuest name: Phone Must Not Become Booking Id"
  ));
  assert.equal(parsed.reservationNo, "");
}

{
  const parsed = plain(sandbox.parseBookingEmail_(
    "คุณมีการจองใหม่! วันจันทร์ที่ 10 ส.ค. 2569",
    "หมายเลขการจอง: 1029384756"
  ));
  assert.equal(parsed.checkin, "2026-08-10");
  assert.equal(parsed.checkout, "");
  assert.equal(parsed.checkinFromSubject, true);
}

assert.equal(sandbox.parseDate_("31/02/2026"), "");
assert.equal(sandbox.parseDate_("2026-2-3"), "2026-02-03");
assert.equal(sandbox.parseDate_("September 5th, 2026"), "2026-09-05");

/* ── อีเมลสรุปรายวัน "เช็คอินวันนี้/พรุ่งนี้" (ตาราง: เลขจอง|ชื่อ|เช็คอิน|เช็คเอาท์) ── */

assert.equal(sandbox.isArrivalsDigest_("Reservations with today's or tomorrow's arrival date for House of Happiness"), true);
assert.equal(sandbox.isArrivalsDigest_("คุณมีการจองใหม่! วันจันทร์ที่ 10 สิงหาคม ค.ศ. 2026"), false);
assert.equal(sandbox.isArrivalsDigest_("Booking cancelled - 5566778899"), false);

{
  // stub ชีต: มีแถวเดิม 1 รายการที่ยังไม่รู้วันที่ (สภาพเดียวกับรายการจากอีเมลจองใหม่ยุคหลัง)
  const existing = [{
    id: "BDC-5923801224", source: "Booking.com", name: "", checkin: "", checkout: "",
    nights: "", guests: "", rooms: "", phone: "", amount: "",
    status: "รอเติมชื่อจาก Pulse", note: "อีเมลไม่ระบุรายละเอียดครบ", created: "", room_no: "", _rowIndex: 2,
  }];
  const appended = [];
  const cellWrites = {};
  sandbox.readAll_ = () => existing;
  sandbox.appendBooking_ = (b) => appended.push(b);
  sandbox.getSheet_ = () => ({
    getRange: (row, col) => ({
      setValue: (v) => { cellWrites[row + ":" + sandbox.HEADERS[col - 1]] = v; },
      getValue: () => (existing[row - 2] ? existing[row - 2].note : ""),
    }),
  });

  const html = [
    '<table><tr><th>การจอง</th><th>ชื่อผู้เข้าพัก</th><th>วันเช็คอิน</th><th>วันเช็คเอาท์</th></tr>',
    '<tr><td><a href="#">6003254919</a></td><td>Volker Goering</td><td>20 ส.ค. 2026</td><td>23 ส.ค. 2026</td></tr>',
    '<tr><td><a href="#">5461969032</a></td><td>Matthew Chopping<br/><span>Approximate time of arrival: 08:00</span></td><td>20 ส.ค. 2026</td><td>25 ส.ค. 2026</td></tr>',
    '<tr><td><a href="#">5923801224</a></td><td>George Glenn</td><td>21 ส.ค. 2026</td><td>28 ส.ค. 2026</td></tr>',
    '</table>',
  ].join("\n");

  assert.equal(sandbox.importArrivalRows_(html), 3);
  // แถวใหม่ 2 รายการถูกเพิ่ม พร้อมชื่อ/วัน/สถานะยืนยัน (ชื่อไม่ติดโน้ตเวลามาถึง)
  assert.equal(appended.length, 2);
  const volker = appended.find((b) => b.id === "BDC-6003254919");
  assert.deepEqual([volker.name, volker.checkin, volker.checkout, volker.status],
    ["Volker Goering", "2026-08-20", "2026-08-23", "ยืนยันแล้ว"]);
  const mat = appended.find((b) => b.id === "BDC-5461969032");
  assert.equal(mat.name, "Matthew Chopping");
  // คำขอพิเศษของแขก (บรรทัดถัดจากชื่อ) ต้องถูกเก็บลงโน้ต
  assert.ok(mat.note.includes("คำขอแขก: Approximate time of arrival: 08:00"));
  // แถวเดิมถูกเติมวันที่/ชื่อ/คืน และพ้นสถานะรอเติม
  assert.equal(cellWrites["2:checkin"], "2026-08-21");
  assert.equal(cellWrites["2:checkout"], "2026-08-28");
  assert.equal(cellWrites["2:name"], "George Glenn");
  assert.equal(cellWrites["2:nights"], 7);
  assert.equal(cellWrites["2:status"], "ยืนยันแล้ว");
  // รันซ้ำเมื่อข้อมูลครบแล้ว — ต้องไม่เพิ่ม/ไม่แก้อะไร
  existing.length = 0;
  existing.push(
    { id: "BDC-5923801224", name: "George Glenn", checkin: "2026-08-21", checkout: "2026-08-28", nights: "7", status: "ยืนยันแล้ว", note: "", _rowIndex: 2 },
    { id: "BDC-6003254919", name: "Volker Goering", checkin: "2026-08-20", checkout: "2026-08-23", nights: "3", status: "ยืนยันแล้ว", note: "", _rowIndex: 3 },
    { id: "BDC-5461969032", name: "Matthew Chopping", checkin: "2026-08-20", checkout: "2026-08-25", nights: "5", status: "ยืนยันแล้ว", note: "จากอีเมลสรุปเช็คอินวันนี้/พรุ่งนี้ | คำขอแขก: Approximate time of arrival: 08:00", _rowIndex: 4 }
  );
  appended.length = 0;
  assert.equal(sandbox.importArrivalRows_(html), 0);
  assert.equal(appended.length, 0);
}

/* ── เมลสรุปเช้า: หมวด "เช็คอินพรุ่งนี้" + คำขอแขก ── */
{
  const ymd = (d) => d.toISOString().slice(0, 10);
  const today = ymd(new Date());
  const tomorrow = ymd(new Date(Date.now() + 86400000));
  sandbox.Utilities = {
    formatDate: (d, tz, fmt) => (fmt === "yyyy-MM-dd" ? ymd(d) : d.toDateString()),
  };
  sandbox.Session = { getEffectiveUser: () => ({ getEmail: () => "owner@test" }) };
  let sent = null;
  sandbox.MailApp = { sendEmail: (to, subject, body) => { sent = { to, subject, body }; } };
  sandbox.readRooms_ = () => [];
  sandbox.readExpenses_ = () => [];
  sandbox.readAll_ = () => [
    { id: "A", name: "วันนี้ คนแรก", checkin: today, checkout: tomorrow, status: "ยืนยันแล้ว", room_no: "701", source: "Booking.com", note: "", amount: "" },
    { id: "B", name: "Matthew Chopping", checkin: tomorrow, checkout: "2099-01-05", status: "ยืนยันแล้ว", room_no: "", source: "Booking.com", amount: "",
      note: "จากอีเมลสรุปเช็คอินวันนี้/พรุ่งนี้ | คำขอแขก: Early check-in 08:00" },
  ];

  sandbox.dailyDigest();
  assert.ok(sent, "dailyDigest ต้องส่งอีเมล");
  assert.ok(sent.body.includes("== เตรียมพรุ่งนี้ =="));
  assert.ok(sent.body.includes("เช็คอินพรุ่งนี้: 1 รายการ"));
  assert.ok(sent.body.includes("Matthew Chopping | ยังไม่จัดห้อง | Booking.com | ⚠ คำขอแขก: Early check-in 08:00"));
  assert.ok(sent.subject.includes("พรุ่งนี้ 1"));
}

/* ── แจ้งเตือนจองใหม่: วันที่แบบไทย + จำนวนคืน ── */
{
  assert.equal(sandbox.fmtThaiYMD_("2026-11-14"), "ส. 14 พ.ย. 2569");
  assert.equal(sandbox.fmtThaiYMD_("2026-01-01"), "พฤ. 1 ม.ค. 2569");
  assert.equal(sandbox.fmtThaiYMD_(""), "", "วันที่ว่างต้องไม่พังและไม่เดาแทน");
  assert.equal(sandbox.fmtThaiYMD_("13 August 2026"), "", "รับเฉพาะรูปแบบ YYYY-MM-DD");
  assert.equal(sandbox.nightsBetween_("2026-11-14", "2026-11-16"), 2);
  assert.equal(sandbox.nightsBetween_("2026-11-14", ""), 0, "ขาดวันออก = ไม่เดาจำนวนคืน");
}

/* ── ไม่มีอะไรใหม่ = ไม่ส่งเมลเปล่า ── */
{
  assert.equal(sandbox.buildNewBookingNotice_([], []), null);
  assert.equal(sandbox.buildNewBookingNotice_(null, null), null);
}

/* ── จองใหม่ 1 รายการ ครบวัน ── */
{
  const n = sandbox.buildNewBookingNotice_(
    [{ id: "BDC-1234567890", name: "Jane Doe", checkin: "2026-11-14", checkout: "2026-11-16" }],
    []
  );
  assert.equal(n.subject, "[HOH] จองใหม่ — เข้า ส. 14 พ.ย. 2569");
  assert.ok(n.body.includes("เข้า ส. 14 พ.ย. 2569 → ออก จ. 16 พ.ย. 2569 (2 คืน)"));
  assert.ok(n.body.includes("Jane Doe · #BDC-1234567890"));
  assert.ok(n.body.includes("/admin/"), "ต้องมีลิงก์หลังบ้านให้กดต่อ");
}

/* ── อีเมลไม่บอกวัน/ชื่อ: ยังต้องแจ้ง และบอกตรง ๆ ว่าไม่ทราบ ห้ามเดา ── */
{
  const n = sandbox.buildNewBookingNotice_([{ id: "MAIL-abcd1234", name: "", checkin: "", checkout: "" }], []);
  assert.ok(n, "ข้อมูลไม่ครบก็ยังต้องแจ้ง");
  assert.equal(n.subject, "[HOH] จองใหม่ — อีเมลไม่ระบุวันเข้า");
  assert.ok(n.body.includes("อีเมลไม่ระบุวันเข้า"));
  assert.ok(n.body.includes("(ยังไม่ทราบชื่อ)"));
  assert.ok(!/2569/.test(n.body), "ไม่มีวันที่ = ห้ามมีวันที่โผล่ในข้อความ");
}

/* ── หลายรายการ: หัวข้อบอกจำนวน + วันเข้าที่เจอเป็นอันแรก ── */
{
  const n = sandbox.buildNewBookingNotice_(
    [
      { id: "MAIL-1", name: "", checkin: "", checkout: "" },
      { id: "BDC-2", name: "Somchai", checkin: "2026-12-31", checkout: "2027-01-02" },
    ],
    []
  );
  assert.equal(n.subject, "[HOH] จองใหม่ 2 รายการ — เข้าวันแรก พฤ. 31 ธ.ค. 2569");
  assert.ok(n.body.includes("→ ออก ส. 2 ม.ค. 2570 (2 คืน)"), "ข้ามปีต้องคิดคืนถูก");
}

/* ── อ่านอีเมลไม่ออก: ต้องแจ้งด้วย ไม่ปล่อยเงียบ ── */
{
  const n = sandbox.buildNewBookingNotice_([], [{ subject: "Your invoice is ready" }]);
  assert.equal(n.subject, "[HOH] อ่านอีเมล Booking.com ไม่สำเร็จ 1 ฉบับ");
  assert.ok(n.body.includes("Your invoice is ready"));
}

/* ── processMessage_ ต้องรายงานว่าเป็นจองใหม่ ไม่งั้น scanBookingEmails ไม่มีอะไรจะแจ้ง ── */
{
  const appended = [];
  sandbox.appendBooking_ = (b) => { appended.push(b); };
  sandbox.findById_ = () => null;
  sandbox.findByResNo_ = () => null;
  const msg = {
    getSubject: () => "New booking - 1234567890",
    getPlainBody: () => [
      "Reservation number: 1234567890",
      "Guest name: Jane Doe",
      "Check-in: Thursday, 13 August 2026",
      "Check-out: Saturday, 15 August 2026",
    ].join("\n"),
    getBody: () => "",
    getDate: () => new Date("2026-08-01T00:00:00Z"),
    getId: () => "msg-abcdefgh",
  };
  const res = sandbox.processMessage_(msg);
  assert.equal(res.kind, "new");
  assert.equal(res.id, "BDC-1234567890");
  assert.equal(res.checkin, "2026-08-13");
  assert.equal(res.checkout, "2026-08-15");
  assert.equal(appended.length, 1, "ยังต้องบันทึกลงชีตเหมือนเดิม");

  // อีเมลที่ไม่เกี่ยวกับการจองต้องไม่ถูกนับเป็นจองใหม่
  const promo = sandbox.processMessage_({
    getSubject: () => "Rate your stay",
    getPlainBody: () => "How was it?",
    getBody: () => "",
    getDate: () => new Date(),
    getId: () => "msg-zzzzzzzz",
  });
  assert.equal(promo.kind, "skip");
  assert.equal(appended.length, 1, "อีเมลโปรโมชั่นต้องไม่สร้างแถวใหม่");
}

/* ── การจองที่ "อีเมลสรุปเช็คอิน" สร้างใหม่ ต้องถูกแจ้งเตือนด้วย ──
   เคสจริง 24 ก.ย. 2569: จอง 02:35 เข้าพักวันรุ่งขึ้น อีเมลสรุปถูกอ่านก่อน → อีเมลจองใหม่เจอแถวเดิม → เงียบ */
{
  const appended = [];
  sandbox.appendBooking_ = (b) => { appended.push(b); };
  sandbox.readAll_ = () => [{ id: "BDC-1111111111", name: "Old Guest", checkin: "2026-09-25", checkout: "2026-09-27", status: "ยืนยันแล้ว", note: "" }];
  sandbox.backfillBooking_ = () => [];
  const html = `<table>
    <tr><th>Reservation</th><th>Guest</th><th>Check-in</th><th>Check-out</th></tr>
    <tr><td>6403247167</td><td>Jane Doe</td><td>25 Sep 2026</td><td>27 Sep 2026</td></tr>
    <tr><td>1111111111</td><td>Old Guest</td><td>25 Sep 2026</td><td>27 Sep 2026</td></tr>
  </table>`;
  const created = [];
  const n = sandbox.importArrivalRows_(html, created);
  assert.equal(appended.length, 1, "สร้างเฉพาะรายการที่ยังไม่มี");
  assert.equal(created.length, 1, "รายการใหม่จากอีเมลสรุปต้องถูกส่งออกไปให้แจ้งเตือน");
  assert.equal(created[0].id, "BDC-6403247167");
  assert.equal(created[0].checkin, "2026-09-25");
  assert.equal(created[0].checkout, "2026-09-27");
  assert.ok(n >= 1);
  // ยังเรียกแบบเดิม (ไม่ส่ง created) ได้ — importArrivalDigests ใช้แบบนี้
  appended.length = 0;
  sandbox.importArrivalRows_(html);
  assert.equal(appended.length, 1);

  // processMessage_ ส่งรายการที่สร้างใหม่กลับไปให้ scanBookingEmails
  appended.length = 0;
  const res = sandbox.processMessage_({
    getSubject: () => "Reservations with today's or tomorrow's arrival date",
    getBody: () => html, getPlainBody: () => "", getDate: () => new Date(), getId: () => "msg-digest01",
  });
  assert.equal(res.kind, "digest");
  assert.equal(res.created.length, 1);
  assert.equal(res.created[0].id, "BDC-6403247167");
}

/* ── ทั้งรอบสแกน: อีเมลสรุปมาก่อน + อีเมลจองใหม่ตามมา → ต้องได้แจ้งเตือน 1 ฉบับ ไม่ซ้ำ ── */
{
  const rows = [];
  sandbox.appendBooking_ = (b) => { rows.push(Object.assign({ _rowIndex: rows.length + 2 }, b)); };
  sandbox.readAll_ = () => rows.slice();
  sandbox.findById_ = (id) => rows.find((r) => r.id === id) || null;
  sandbox.findByResNo_ = (no) => rows.find((r) => String(r.id).replace(/\D/g, "") === String(no)) || null;
  sandbox.backfillBooking_ = () => [];
  sandbox.isBookingComplete_ = () => true;
  sandbox.setStatus_ = () => {};
  sandbox.fmtDate_ = () => "2026-09-24 02:40";
  const mails = [];
  sandbox.MailApp = { sendEmail: (to, subject, body) => mails.push({ to, subject, body }) };
  sandbox.Session = { getEffectiveUser: () => ({ getEmail: () => "owner@test" }) };
  const msg = (subject, plain, html, id) => ({ getSubject: () => subject, getPlainBody: () => plain, getBody: () => html || "", getDate: () => new Date(), getId: () => id });
  const thread = (m) => ({ getMessages: () => [m], addLabel: () => {} });
  const digestHtml = `<table><tr><td>6403247167</td><td>Jane Doe</td><td>25 Sep 2026</td><td>27 Sep 2026</td></tr></table>`;
  // Gmail เรียงใหม่สุดก่อน: อีเมลสรุป (02:40) ถูกอ่านก่อนอีเมลจองใหม่ (02:35)
  sandbox.GmailApp = {
    getUserLabelByName: () => ({}), createLabel: () => ({}),
    search: () => [
      thread(msg("Reservations with today's or tomorrow's arrival date", "", digestHtml, "m-digest")),
      thread(msg("Booking.com - มีการจองใหม่ (6403247167, วันศุกร์ที่ 25 กันยายน ค.ศ. 2026)", "Booking confirmation — 6403247167", "", "m-new")),
    ],
  };
  const out = sandbox.scanBookingEmails();
  assert.equal(rows.length, 1, "บันทึกรายการเดียว");
  assert.equal(out.newBookings, 1, "นับเป็นจองใหม่ 1 รายการ");
  assert.equal(mails.length, 1, "ต้องส่งแจ้งเตือน 1 ฉบับ — ก่อนแก้ ส่ง 0 ฉบับ");
  assert.equal(mails[0].subject, "[HOH] จองใหม่ — เข้า ศ. 25 ก.ย. 2569");
  assert.ok(mails[0].body.includes("Jane Doe · #BDC-6403247167"));
}

/* ── อีเมลยกเลิก: ยกเลิกเฉพาะเมื่อเป็นการยกเลิกจริง จากผู้ส่งจริง และรู้ว่ารายการไหน ── */
{
  const T = (subj) => plain(sandbox.parseBookingEmail_(subj, "")).type;
  // ยกเลิกจริง (รูปแบบหัวข้อเดียวกับอีเมลจองใหม่ของ Booking.com: เลขจองอยู่ในวงเล็บ)
  assert.equal(T("Booking.com - Cancelled booking! (6403247167, Friday, 25 September 2026)"), "cancel");
  assert.equal(T("Booking.com - มีการยกเลิกการจอง (6403247167, วันศุกร์ที่ 25 กันยายน ค.ศ. 2026)"), "cancel");
  assert.equal(plain(sandbox.parseBookingEmail_("Booking.com - มีการยกเลิกการจอง (6403247167, วันศุกร์ที่ 25 กันยายน ค.ศ. 2026)", "")).reservationNo, "6403247167");
  // พูดถึงการยกเลิกแต่ยังไม่ได้ยกเลิก — ก่อนแก้ ทุกหัวข้อด้านล่างถูกอ่านเป็น "ยกเลิก" แล้วปล่อยห้อง
  for (const subj of [
    "Guest request: free cancellation for booking 6403247167",
    "Your guest wants to cancel booking 6403247167 free of charge",
    "คำขอยกเลิกการจองโดยไม่มีค่าธรรมเนียม (6403247167)",
    "แขกต้องการยกเลิกการจอง 6403247167",
    "Reduce cancellations with flexible policies",
    "Update to your cancellation policy",
    "5 วิธีลดการยกเลิกการจอง",
  ]) assert.equal(T(subj), "cancel-request", subj);

  // ผู้ส่ง: ต้องเป็นโดเมน booking.com จริง
  assert.equal(sandbox.isBookingSender_("Booking.com <noreply@booking.com>"), true);
  assert.equal(sandbox.isBookingSender_("customer.service@mailer.booking.com"), true);
  assert.equal(sandbox.isBookingSender_("Booking.com <someone@gmail.com>"), false, "ตั้งชื่อว่า Booking.com แต่ส่งจากที่อื่น");
  assert.equal(sandbox.isBookingSender_("x@fakebooking.com"), false);
  assert.equal(sandbox.isBookingSender_("Guest <abc.123@guest.booking.com>"), false, "ข้อความที่แขกพิมพ์เอง");

  // จำนวนห้อง: เลขเกิน 5 ถือว่าอ่านไม่ได้
  assert.equal(sandbox.extractRooms_("Rooms: 2"), "2");
  assert.equal(sandbox.extractRooms_("Room 701 has a balcony"), "", "เลขห้องต้องไม่กลายเป็นจำนวนห้อง");
  assert.equal(sandbox.extractRooms_("Rooms: 2026"), "");

  const rows = [
    { _rowIndex: 2, id: "BDC-6403247167", name: "Jane Doe", checkin: "2026-09-25", checkout: "2026-09-27", status: "ยืนยันแล้ว", note: "คำขอแขก: เตียงเสริม", room_no: "705" },
    { _rowIndex: 3, id: "BDC-5550001111", name: "Req Guest", checkin: "2026-10-01", checkout: "2026-10-03", status: "ยืนยันแล้ว", note: "" },
  ];
  const appended = [];
  sandbox.appendBooking_ = (b) => { appended.push(b); };
  sandbox.readAll_ = () => rows.slice();
  sandbox.findById_ = (id) => rows.find((r) => r.id === id) || null;
  sandbox.findByResNo_ = (no) => rows.find((r) => String(r.id).replace(/\D/g, "") === String(no)) || null;
  sandbox.setStatus_ = (rowIndex, status, extra) => { const r = rows.find((x) => x._rowIndex === rowIndex); r.status = status; if (extra) r.note = r.note ? r.note + " | " + extra : extra; };
  sandbox.fmtDate_ = () => "2026-09-20 08:15";
  const mk = (subject, from, id) => ({ getSubject: () => subject, getPlainBody: () => "", getBody: () => "", getDate: () => new Date(), getId: () => id || "msg-cancel01", getFrom: () => from });
  const BDC = "Booking.com <noreply@booking.com>";

  // ผู้ส่งปลอม → ไม่แตะอะไร
  let res = sandbox.processMessage_(mk("Booking cancelled - 6403247167", "Booking.com <attacker@example.com>"));
  assert.equal(res.kind, "skip"); assert.equal(rows[0].status, "ยืนยันแล้ว", "อีเมลจากผู้ส่งปลอมต้องไม่ยกเลิกการจอง");

  // คำขอยกเลิก → ไม่เปลี่ยนสถานะ จดโน้ตครั้งเดียว
  res = sandbox.processMessage_(mk("คำขอยกเลิกการจองโดยไม่มีค่าธรรมเนียม (5550001111)", BDC));
  assert.equal(res.kind, "cancel-request"); assert.equal(rows[1].status, "ยืนยันแล้ว", "คำขอยกเลิกต้องไม่ปล่อยห้อง");
  assert.ok(rows[1].note.includes("มีอีเมลเรื่องขอยกเลิก 2026-09-20 08:15"));
  res = sandbox.processMessage_(mk("คำขอยกเลิกการจองโดยไม่มีค่าธรรมเนียม (5550001111)", BDC));
  assert.equal(res.repeat, true); assert.equal(rows[1].note.split("มีอีเมลเรื่องขอยกเลิก").length, 2, "อ่านซ้ำไม่จดซ้ำ");

  // ยกเลิกจริง → สถานะยกเลิก + โน้ตเดิมอยู่ครบ + มีข้อมูลให้แจ้งเตือน
  res = sandbox.processMessage_(mk("Booking.com - มีการยกเลิกการจอง (6403247167, วันศุกร์ที่ 25 กันยายน ค.ศ. 2026)", BDC));
  assert.equal(res.kind, "cancel"); assert.equal(res.id, "BDC-6403247167"); assert.equal(res.room_no, "705"); assert.equal(res.checkin, "2026-09-25");
  assert.equal(rows[0].status, "ยกเลิก"); assert.equal(rows[0].note, "คำขอแขก: เตียงเสริม | ยกเลิกตามอีเมล 2026-09-20 08:15");
  // เธรดถูกอ่านซ้ำ → ไม่จดซ้ำ ไม่แจ้งซ้ำ
  res = sandbox.processMessage_(mk("Booking.com - มีการยกเลิกการจอง (6403247167, วันศุกร์ที่ 25 กันยายน ค.ศ. 2026)", BDC));
  assert.equal(res.repeat, true); assert.equal(rows[0].note, "คำขอแขก: เตียงเสริม | ยกเลิกตามอีเมล 2026-09-20 08:15");

  // ยกเลิกแต่ไม่มีแถวเดิม: มีเลขจอง → จดแถว "ยกเลิก" ให้ฐานข้อมูลจับคู่ตามเลขจอง · ไม่มีเลขจอง → ไม่สร้างแถวขยะ แต่ต้องแจ้ง
  res = sandbox.processMessage_(mk("Booking cancelled - 7778889990", BDC));
  assert.equal(res.kind, "cancel"); assert.equal(appended.length, 1); assert.equal(appended[0].id, "BDC-7778889990"); assert.equal(appended[0].status, "ยกเลิก");
  assert.ok(appended[0].note.startsWith("ยกเลิกตามอีเมล 2026-09-20 08:15"));
  res = sandbox.processMessage_(mk("Your booking was cancelled", BDC));
  assert.equal(res.kind, "cancel-unmatched"); assert.equal(appended.length, 1, "ไม่มีเลขจอง ต้องไม่สร้างแถว");

  // ข้อความแจ้งเตือนเจ้าของ
  const n = sandbox.buildNewBookingNotice_([], [], [{ kind: "cancel", id: "BDC-6403247167", name: "Jane Doe", checkin: "2026-09-25", checkout: "2026-09-27", room_no: "705" }]);
  assert.equal(n.subject, "[HOH] ยกเลิก 1 รายการจาก Booking.com");
  assert.ok(n.body.includes("Jane Doe · #BDC-6403247167") && n.body.includes("ห้อง 705") && n.body.includes("ห้องกลับมาขายได้"));
  const n2 = sandbox.buildNewBookingNotice_([], [], [{ kind: "cancel-request", id: "BDC-5550001111", name: "Req Guest" }]);
  assert.equal(n2.subject, "[HOH] แขกขอยกเลิก 1 รายการ — ตรวจ Extranet");
  assert.ok(n2.body.includes("ระบบยังไม่ได้ยกเลิกให้"));

  // ทั้งรอบสแกน: อีเมลยกเลิก 1 ฉบับ → แจ้งเตือน 1 ฉบับ
  rows[0].status = "ยืนยันแล้ว"; rows[0].note = "";
  const mails = [];
  sandbox.MailApp = { sendEmail: (to, subject, body) => mails.push({ to, subject, body }) };
  sandbox.Session = { getEffectiveUser: () => ({ getEmail: () => "owner@test" }) };
  sandbox.GmailApp = { getUserLabelByName: () => ({}), createLabel: () => ({}), search: () => [{ getMessages: () => [mk("Booking.com - Cancelled booking! (6403247167, Friday, 25 September 2026)", BDC)], addLabel: () => {} }] };
  const out = sandbox.scanBookingEmails();
  assert.equal(out.cancels, 1); assert.equal(rows[0].status, "ยกเลิก");
  assert.equal(mails.length, 1, "ยกเลิกต้องแจ้งเจ้าของ — ก่อนแก้ไม่มีการแจ้ง");
  assert.equal(mails[0].subject, "[HOH] ยกเลิก 1 รายการจาก Booking.com");
}

/* ═══════════ v11: บั๊กที่เจอตอนตรวจสคริปต์ทั้งไฟล์ (ธ.ค. 2569) ═══════════
   ใช้ sandbox ใหม่ทุกครั้ง + ชีตจำลอง เพื่อให้ฟังก์ชันจริงทำงานครบ (เทสต์ด้านบนแทนที่ฟังก์ชันหลายตัวไปแล้ว) */
function fresh(rowsInit) {
  const HEAD = ["id", "source", "name", "checkin", "checkout", "nights", "guests", "rooms", "phone", "amount", "status", "note", "created", "room_no", "paid", "pay_status"];
  const grid = [HEAD.slice()].concat((rowsInit || []).map((r) => HEAD.map((h) => (r[h] == null ? "" : r[h]))));
  const sheet = {
    getLastColumn: () => HEAD.length, getLastRow: () => grid.length, setFrozenRows() {},
    getDataRange: () => ({ getValues: () => grid.map((r) => r.slice()) }),
    getRange: (r, c) => ({ setValue: (v) => { while (grid.length < r) grid.push(HEAD.map(() => "")); grid[r - 1][c - 1] = v; }, getValue: () => grid[r - 1][c - 1], setFontWeight() {} }),
    appendRow: (row) => { grid.push(row.slice()); },
  };
  const bkk = (d) => new Date(d.getTime() + 7 * 3600e3).toISOString();
  const sb = {
    console: { log() {}, error() {} }, Date,
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet, insertSheet: () => sheet, getSpreadsheetTimeZone: () => "Asia/Bangkok" }), flush() {} },
    Utilities: { formatDate: (d, tz, fmt) => { const iso = bkk(d); return fmt === "yyyy-MM-dd" ? iso.slice(0, 10) : fmt === "HH:mm" ? iso.slice(11, 16) : fmt === "yyyy" ? iso.slice(0, 4) : fmt === "yyyy-MM-dd HH:mm" ? iso.slice(0, 10) + " " + iso.slice(11, 16) : iso.slice(0, 10); } },
    Session: { getEffectiveUser: () => ({ getEmail: () => "owner@test" }) },
    mails: [],
  };
  sb.MailApp = { sendEmail: (to, subject, body) => sb.mails.push(typeof to === "object" ? to : { to, subject, body }) };
  vm.createContext(sb);
  vm.runInContext(source, sb, { filename: "apps-script.gs" });
  sb.grid = grid;
  sb.col = (rowIdx, name) => grid[rowIdx][HEAD.indexOf(name)];
  return sb;
}
const BDC_FROM = "Booking.com <noreply@booking.com>";
const mail = (subject, body, id, opts) => Object.assign({ getSubject: () => subject, getPlainBody: () => body || "", getBody: () => "", getDate: () => new Date("2026-12-08T03:00:00Z"), getId: () => id || "msg-00000001", getFrom: () => BDC_FROM }, opts || {});

/* ── ตัวอ่านอีเมล: 5 จุดที่อ่านผิด ── */
{
  const sb = fresh();
  const P = (subj, body) => plain(sb.parseBookingEmail_(subj, body));
  // 1) เลขจองต้องไม่กินตัวเลขของบรรทัดถัดไป — ก่อนแก้ได้ 640324710114
  assert.equal(P("New booking", "Booking number: 6403247101\n14 August 2026").reservationNo, "6403247101");
  assert.equal(P("New booking", "Booking number: 6403247101 2 guests").reservationNo, "6403247101", "ก่อนแก้ได้ 64032471012");
  assert.equal(P("New booking", "Booking number:\n6403247101").reservationNo, "6403247101", "เลขอยู่บรรทัดถัดจากป้ายยังต้องอ่านได้");
  assert.equal(P("New booking", "Booking number: 6403 247 101").reservationNo, "6403247101", "เลขที่แบ่งกลุ่มด้วยช่องว่าง");
  assert.equal(P("New booking", "Booking 2026-08-10 confirmed\nReservation number: 6403247101").reservationNo, "6403247101", "ป้ายแรกไม่ใช่เลขจอง ต้องดูป้ายถัดไป");
  // 2) ช่องชื่อว่าง ต้องไม่หยิบบรรทัดถัดไปมาเป็นชื่อ — ก่อนแก้ได้ "Check-in: Friday, 14 August 2026"
  assert.equal(P("New booking - 6403247101", "Guest name:\nCheck-in: Friday, 14 August 2026").name, "");
  assert.equal(P("New booking - 6403247101", "Guest name\nCheck-in\n14 August 2026").name, "");
  assert.equal(P("New booking - 6403247101", "Guest name: Jane Doe (2 adults)").name, "Jane Doe (2 adults)", "ชื่อจริงต้องไม่ถูกตัดทิ้ง");
  // 3) ยอดเงินต้องเป็นตัวเลข — ก่อนแก้ได้ ","
  assert.equal(P("New booking - 6403247101", "Total, including taxes and fees\nTotal price: THB 1,400").amount, "1,400");
  assert.equal(P("New booking - 6403247101", "Total, including taxes and fees").amount, "");
  // 4) ป้าย Check-in ตัวแรกไม่ใช่วันที่ ต้องดูตัวถัดไป — ก่อนแก้อ่านวันไม่ได้ทั้งฉบับ
  const t4 = P("New booking - 6403247101", "Check-in time: from 14:00\nCheck-in: Friday, 14 August 2026\nCheck-out time: until 12:00\nCheck-out: 16 August 2026");
  assert.deepEqual([t4.checkin, t4.checkout], ["2026-08-14", "2026-08-16"]);
  // 5) เลขวันของเดือนต้องไม่กลายเป็นจำนวนคน · เลขเกิน 20 ถือว่าอ่านไม่ได้
  assert.equal(P("New booking - 6403247101", "ผู้เข้าพัก 10 สิงหาคม 2026").guests, "");
  assert.equal(P("New booking - 6403247101", "Guests: 2026").guests, "");
  assert.equal(P("New booking - 6403247101", "Guests: 2").guests, "2");
  assert.equal(P("New booking - 6403247101", "2 adults").guests, "2");
  // วันออกไม่อยู่หลังวันเข้า = อ่านผิดบรรทัด → ทิ้งวันออก ไม่บันทึกการจอง 0 คืน
  const t6 = P("New booking - 6403247101", "Check-in: 14 August 2026\nCheck-out: 14 August 2026");
  assert.deepEqual([t6.checkin, t6.checkout], ["2026-08-14", ""]);
}

/* ── เซลล์วันที่/เวลาในชีต ── */
{
  const sb = fresh();
  assert.equal(sb.asText_(new Date("2026-08-13T17:00:00Z")), "2026-08-14", "เซลล์วันที่ล้วน (เที่ยงคืนเวลาไทย) → วันเดียว");
  assert.equal(sb.asText_(new Date("2026-08-14T03:30:00Z")), "2026-08-14 10:30", "คอลัมน์ created ต้องไม่เสียเวลา");
  assert.equal(sb.asText_(new Date("1899-12-30T02:30:00Z")), "09:30", "เซลล์เวลาอย่างเดียว ต้องไม่กลายเป็น 1899-12-30");
  assert.equal(sb.asText_("  705 "), "705");
  // รหัสลับ: ค่าใน Script Properties ชนะค่าในโค้ด (วางโค้ดใหม่ทับแล้วรหัสไม่หาย)
  assert.equal(sb.token_(), sb.TOKEN_PLACEHOLDER);
  sb.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k === "SHEET_TOKEN" ? "real-secret" : null) }) };
  assert.equal(sb.token_(), "real-secret");
}

/* ── อีเมลแก้ไขการจอง: ไม่เปลี่ยนวันเอง แต่เขียนวันจากอีเมลลงโน้ต แจ้งเจ้าของ และไม่จดซ้ำ ── */
{
  const sb = fresh([{ id: "BDC-6403247101", source: "Booking.com", name: "Jane Doe", checkin: "2026-08-14", checkout: "2026-08-16", nights: 2, status: "ยืนยันแล้ว", note: "คำขอแขก: เตียงเสริม", room_no: "705" }]);
  const subj = "Booking.com - Modified booking! (6403247101, Sunday, 16 August 2026)";
  let res = sb.processMessage_(mail(subj, "Open the extranet to see details.", "msg-mod00001"));
  assert.equal(res.kind, "modify");
  assert.equal(res.mailDates, "อีเมลระบุวันเข้า 2026-08-16");
  assert.equal(sb.col(1, "checkin"), "2026-08-14", "ระบบต้องไม่เปลี่ยนวันเอง");
  assert.equal(sb.col(1, "status"), "ยืนยันแล้ว");
  const note1 = sb.col(1, "note");
  assert.ok(note1.startsWith("คำขอแขก: เตียงเสริม | มีการแก้ไขตามอีเมล 2026-12-08 10:00"), note1);
  assert.ok(note1.includes("อีเมลระบุวันเข้า 2026-08-16"));
  assert.equal(note1.split("|").length, 2, "ท่อนโน้ตใหม่ต้องไม่มี | ข้างใน (หลังบ้านแยกท่อนด้วย |)");
  // เธรดถูกอ่านซ้ำ → ไม่จดซ้ำ ไม่แจ้งซ้ำ
  res = sb.processMessage_(mail(subj, "Open the extranet to see details.", "msg-mod00001"));
  assert.equal(res.kind, "update"); assert.equal(res.repeat, true);
  assert.equal(sb.col(1, "note"), note1);
  // วันในอีเมลตรงกับที่บันทึกไว้ → แจ้งว่ามีการแก้ไข แต่ไม่อ้างวันที่
  const sb2 = fresh([{ id: "BDC-6403247101", name: "Jane Doe", checkin: "2026-08-16", checkout: "2026-08-18", nights: 2, status: "ยืนยันแล้ว", note: "" }]);
  res = sb2.processMessage_(mail(subj, "", "msg-mod00002"));
  assert.equal(res.kind, "modify"); assert.equal(res.mailDates, "");
  assert.equal(sb2.col(1, "note"), "มีการแก้ไขตามอีเมล 2026-12-08 10:00");

  // ทั้งรอบสแกน: อีเมลแก้ไข 1 ฉบับ → แจ้งเจ้าของ 1 ฉบับ (ก่อนแก้ไม่มีการแจ้ง)
  const sb3 = fresh([{ id: "BDC-6403247101", name: "Jane Doe", checkin: "2026-08-14", checkout: "2026-08-16", status: "ยืนยันแล้ว", note: "", room_no: "705" }]);
  let labelled = 0;
  sb3.GmailApp = { getUserLabelByName: () => ({}), createLabel: () => ({}), search: () => [{ getMessages: () => [mail(subj, "", "msg-mod00003")], addLabel: () => { labelled++; } }] };
  const out = sb3.scanBookingEmails();
  assert.equal(out.mods, 1); assert.equal(labelled, 1);
  assert.equal(sb3.mails.length, 1);
  assert.equal(sb3.mails[0].subject, "[HOH] Booking.com แจ้งแก้ไข 1 รายการ — ตรวจ Extranet");
  assert.ok(sb3.mails[0].body.includes("Jane Doe · #BDC-6403247101") && sb3.mails[0].body.includes("ห้อง 705") && sb3.mails[0].body.includes("อีเมลระบุวันเข้า 2026-08-16") && sb3.mails[0].body.includes("ระบบไม่ได้เปลี่ยนวัน"));
  // อ่านเธรดเดิมอีกรอบ → ไม่มีอีเมลเพิ่ม
  assert.equal(sb3.scanBookingEmails().mods, 0); assert.equal(sb3.mails.length, 1);
}

/* ── รอบสแกน: ไม่ทำงานซ้อนกัน · หยุดก่อนหมดเวลา · อีเมลที่อ่านไม่ออกไม่สร้างแถวซ้ำ ── */
{
  // มีรอบอื่นทำงานอยู่ → ข้าม ไม่แตะ Gmail
  const sb = fresh();
  let searched = 0;
  sb.GmailApp = { getUserLabelByName: () => ({}), createLabel: () => ({}), search: () => { searched++; return []; } };
  sb.LockService = { getScriptLock: () => ({ tryLock: () => false, releaseLock() {} }) };
  assert.equal(sb.scanBookingEmails().skipped, true); assert.equal(searched, 0);
  let released = 0;
  sb.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => { released++; } }) };
  assert.equal(sb.scanBookingEmails().newBookings, 0); assert.equal(searched, 1); assert.equal(released, 1, "ต้องปล่อยล็อกเมื่อจบ");

  // เวลาใกล้หมด → เธรดที่ยังไม่ได้อ่านไม่ถูกติดป้าย (รอบถัดไปอ่านต่อ) และรายงานจำนวนที่เหลือ
  const sbT = fresh();
  let lab = 0;
  const th = (id) => ({ getMessages: () => [mail("Booking.com - New booking! (640324710" + id + ", Friday, 14 August 2026)", "", "msg-t000000" + id)], addLabel: () => { lab++; } });
  sbT.GmailApp = { getUserLabelByName: () => ({}), createLabel: () => ({}), search: () => [th(1), th(2), th(3)] };
  sbT.SCAN_BUDGET_MS = -1;
  let o = sbT.scanBookingEmails();
  assert.equal(o.leftForNextRun, 3); assert.equal(lab, 0); assert.equal(o.newBookings, 0);
  sbT.SCAN_BUDGET_MS = 60000;
  o = sbT.scanBookingEmails();
  assert.equal(o.leftForNextRun, 0); assert.equal(lab, 3); assert.equal(o.newBookings, 3); assert.equal(sbT.mails.length, 1);

  // อีเมลที่อ่านแล้วพัง: จดแถวให้ตรวจเอง 1 แถว แจ้ง 1 ครั้ง · เธรดถูกอ่านซ้ำ ต้องไม่จดและไม่แจ้งซ้ำ
  const sbE = fresh();
  const bad = mail("Booking.com - New booking! (6403247199, Friday, 14 August 2026)", "", "msg-bad00001", { getPlainBody: () => { throw new Error("boom"); } });
  sbE.GmailApp = { getUserLabelByName: () => ({}), createLabel: () => ({}), search: () => [{ getMessages: () => [bad], addLabel() {} }] };
  assert.equal(sbE.scanBookingEmails().failures, 1);
  assert.equal(sbE.scanBookingEmails().failures, 0, "อ่านซ้ำต้องไม่นับเป็นความล้มเหลวใหม่");
  assert.equal(sbE.grid.length, 2, "ต้องมีแถว MAIL- แถวเดียว — ก่อนแก้เพิ่มทุกครั้งที่เธรดถูกอ่านซ้ำ");
  assert.equal(sbE.mails.length, 1);
}

/* ── โน้ตเดิมไม่ถูกต่อท้ายซ้ำ · อีเมลสรุปเช็คอินที่เขียนเลขจองเดียวกันสองแถว ── */
{
  const sb = fresh([{ id: "BDC-6403247101", name: "A", status: "ยืนยันแล้ว", note: "x" }]);
  sb.setStatus_(2, "ยืนยันแล้ว", "เติมจากอีเมล");
  sb.setStatus_(2, "ยืนยันแล้ว", "เติมจากอีเมล");
  assert.equal(sb.col(1, "note"), "x | เติมจากอีเมล");

  const sbD = fresh();
  const html = `<table><tr><td>6403247167</td><td>Jane Doe</td><td>25 Sep 2026</td><td>27 Sep 2026</td></tr>
    <tr><td>6403247167</td><td>Jane Doe</td><td>25 Sep 2026</td><td>27 Sep 2026</td></tr></table>`;
  const created = [];
  sbD.importArrivalRows_(html, created);
  assert.equal(sbD.grid.length, 2, "เลขจองเดียวกันสองแถวในอีเมลเดียว ต้องได้รายการเดียว — ก่อนแก้ได้สองรายการ id ซ้ำกัน");
  assert.equal(created.length, 1);
}

/* ── อีเมลสรุปเช้า: ใช้ข้อมูลจริงจากหลังบ้านเมื่อมี ADMIN_KEY · ไม่มีก็ใช้ชีตและเขียนเตือน ── */
{
  // วันที่ในข้อมูลทดสอบต้องอิงจาก "วันนี้" เสมอ — เขียนวันที่ตายตัวแล้วเทสต์จะพังเองเมื่อข้ามวัน
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const plus = (n) => new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10);
  const sb = fresh([{ id: "BDC-1", source: "Booking.com", name: "Sheet Guest", checkin: today, checkout: plus(2), status: "ยืนยันแล้ว", note: "" }]);
  const live = { ok: true, bookings: [
    { id: "L1", source: "Booking.com", name: "In Today", checkin: today, checkout: plus(2), status: "ยืนยันแล้ว", room_no: "704", amount: "1,400", note: "" },
    { id: "L2", source: "จองตรง", name: "No Show", checkin: today, checkout: plus(1), status: "ไม่มา", amount: "900", note: "" },
    { id: "L3", source: "Booking.com", name: "Archived", checkin: today, checkout: plus(1), status: "เก็บถาวร", amount: "900", note: "" },
    { id: "L4", source: "Booking.com", name: "Staying", checkin: plus(-2), checkout: plus(1), status: "เข้าพักอยู่", room_no: "701", amount: "2,100", note: "" },
    { id: "L5", source: "Booking.com", name: "Left Early", checkin: plus(-2), checkout: plus(1), status: "เช็คเอาต์แล้ว", room_no: "702", amount: "", note: "" },
    { id: "L6", source: "Booking.com", name: "Dup Cancelled", checkin: today, checkout: plus(2), status: "ยกเลิก", amount: "1,400", note: "รายการซ้ำของ #L1 (รวมแล้ว)" },
  ], rooms: [{ room: "713", clean: "รอทำความสะอาด", note: "" }], expenses: [] };
  // ไม่มี ADMIN_KEY → ใช้ชีต และบอกในอีเมลว่าตัวเลขอาจไม่ตรง
  sb.dailyDigest();
  assert.equal(sb.mails.length, 1);
  assert.ok(sb.mails[0].body.includes("หมายเหตุ: ตัวเลขนี้อ่านจากชีต") && sb.mails[0].body.includes("ADMIN_KEY"));
  // มี ADMIN_KEY → ใช้ข้อมูลหลังบ้าน: ไม่มา / เก็บถาวร / ยกเลิก ไม่ถูกนับ · เช็คเอาต์แล้วไม่นับว่ายังพัก
  let asked = null;
  sb.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k === "ADMIN_KEY" ? "owner-pass" : null) }) };
  sb.UrlFetchApp = { fetch: (url, opt) => { asked = { url, key: opt.headers["x-admin-key"] }; return { getResponseCode: () => 200, getContentText: () => JSON.stringify(live) }; } };
  sb.dailyDigest();
  assert.deepEqual(asked, { url: "https://houseofhappinessbangkok.com/api/data", key: "owner-pass" });
  const m = sb.mails[1];
  assert.ok(!m.body.includes("อ่านจากชีต"), "ใช้ข้อมูลหลังบ้านแล้ว ต้องไม่มีคำเตือนเรื่องชีต");
  assert.ok(m.subject.startsWith("[HOH] เช็คอิน 1 · เช็คเอาต์ 0 · พัก 2 ห้อง"), m.subject);
  assert.ok(m.body.includes("In Today | ห้อง 704") && !m.body.includes("No Show") && !m.body.includes("Archived") && !m.body.includes("Dup Cancelled") && !m.body.includes("Sheet Guest"));
  assert.ok(m.body.includes("ห้องรอทำความสะอาด: 713"));
  // v14: เจ้าหน้าที่อ่านอีเมลนี้ด้วย → ไม่มียอดเงิน และไม่มีรายการ "ข้อมูลค้าง"
  assert.ok(!/เงินเดือนนี้|รายรับ|รายจ่าย|กำไร|฿/.test(m.body), "อีเมลสรุปเช้าต้องไม่มียอดเงิน");
  assert.ok(!/ข้อมูลค้าง|รอเติมข้อมูล/.test(m.body) && !/ค้าง/.test(m.subject), "อีเมลสรุปเช้าต้องไม่มีส่วนข้อมูลค้าง");
  assert.ok(m.body.includes("== งานวันนี้ ==") && m.body.includes("== เตรียมพรุ่งนี้ ==") && m.body.includes("/admin/"));;
  // หลังบ้านตอบผิดพลาด → กลับไปใช้ชีต ไม่ใช่ไม่ส่งอีเมล
  sb.UrlFetchApp = { fetch: () => ({ getResponseCode: () => 401, getContentText: () => "{}" }) };
  sb.dailyDigest();
  assert.ok(sb.mails[2].body.includes("อ่านจากชีต") && sb.mails[2].body.includes("Sheet Guest"));
}

/* ── v12: ปลายทางอีเมลสรุปเช้าตั้งได้จาก DIGEST_TO (ไม่ตั้ง / ผิดรูปแบบ = บัญชีที่ติดตั้งสคริปต์) ── */
{
  const sb = fresh();
  const props = {};
  sb.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null) }) };
  sb.dailyDigest();
  assert.equal(sb.mails[0].to, "owner@test", "ไม่ตั้ง DIGEST_TO → ส่งเข้าบัญชีที่ติดตั้งสคริปต์ตามเดิม");
  props.DIGEST_TO = "  front@example.com ";
  sb.dailyDigest();
  assert.equal(sb.mails[1].to, "front@example.com");
  props.DIGEST_TO = "front@example.com, manager@example.com";
  sb.dailyDigest();
  assert.equal(sb.mails[2].to, "front@example.com,manager@example.com", "หลายอีเมลคั่นด้วยจุลภาค");
  props.DIGEST_TO = "not-an-email";
  sb.dailyDigest();
  assert.equal(sb.mails[3].to, "owner@test", "ตั้งผิดรูปแบบ → ยังส่งได้ ไม่หายเงียบ");
  assert.deepEqual(JSON.parse(JSON.stringify(sb.digestTo_())), { to: "owner@test", set: true, valid: false });
  // แจ้งจองใหม่ยังเข้าบัญชีเจ้าของ (DIGEST_TO มีผลเฉพาะอีเมลสรุปเช้า)
  props.DIGEST_TO = "front@example.com";
  sb.notifyNewBookings_([{ id: "BDC-1", name: "A", checkin: "2026-12-10", checkout: "2026-12-12" }], []);
  assert.equal(sb.mails[sb.mails.length - 1].to, "owner@test");
}

/* ── v13: setupTriggers ตั้งอีเมลสรุปเช้าราว 7:00 (±15 นาที) · ไม่สร้างตัวซ้ำเมื่อรันซ้ำ ── */
{
  const sb = fresh();
  let triggers = [];
  const mk = (h) => { const t = { h, spec: [] , getHandlerFunction: () => h }; const b = { timeBased: () => b, everyMinutes: (n) => (t.spec.push("every" + n + "m"), b), everyDays: (n) => (t.spec.push("days" + n), b), atHour: (n) => (t.spec.push("h" + n), b), nearMinute: (n) => (t.spec.push("m" + n), b), onMonthDay: (n) => (t.spec.push("md" + n), b), create: () => (triggers.push(t), t) }; return b; };
  sb.ScriptApp = { getProjectTriggers: () => triggers.slice(), deleteTrigger: (t) => { triggers = triggers.filter((x) => x !== t); }, newTrigger: mk };
  sb.setupTriggers(); sb.setupTriggers();
  const dig = triggers.filter((t) => t.h === "dailyDigest");
  assert.equal(dig.length, 1, "รัน setupTriggers ซ้ำต้องไม่เกิดตัวตั้งเวลาซ้ำ");
  assert.deepEqual(dig[0].spec, ["days1", "h7", "m0"], "อีเมลสรุปเช้า: ทุกวัน 7 โมง ราวต้นชั่วโมง");
  assert.equal(triggers.length, 3);
}

/* ── ข้อความแจ้งเตือน: หัวข้อเดิมไม่เปลี่ยนเมื่อไม่มีรายการแก้ไข ── */
{
  const sb = fresh();
  assert.equal(sb.buildNewBookingNotice_([], [], [], []), null);
  const n = sb.buildNewBookingNotice_([{ id: "BDC-1234567890", name: "Jane Doe", checkin: "2026-11-14", checkout: "2026-11-16" }], [], [], [{ id: "BDC-2", name: "Mod Guest", checkin: "2026-11-20", checkout: "2026-11-22" }]);
  assert.equal(n.subject, "[HOH] จองใหม่ — เข้า ส. 14 พ.ย. 2569", "มีจองใหม่ด้วย หัวข้อยังนำด้วยจองใหม่");
  assert.ok(n.body.includes("Booking.com แจ้งแก้ไขการจอง 1 รายการ") && n.body.includes("Mod Guest · #BDC-2"));
}

console.log("Booking email parser tests passed");
