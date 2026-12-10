/************************************************************************
 * House of Happiness — ระบบหลังบ้าน (Google Apps Script)
 * วางสคริปต์นี้ใน Google Sheets: Extensions → Apps Script
 *
 * หน้าที่:
 *  1) scanBookingEmails() — อ่านอีเมลยืนยันการจองจาก Booking.com ใน Gmail
 *     อัตโนมัติ แล้วบันทึกลงชีต "Bookings" (ตั้ง Trigger ทุก 30 นาที)
 *  2) doPost() — รับคำขอจองตรงจากเว็บไซต์ houseofhapiness (ผ่าน /api/book)
 *  3) doGet()  — ส่งรายการจองทั้งหมดเป็น JSON ให้หน้า /admin (ผ่าน /api/data)
 *
 * วิธีติดตั้งอยู่ใน backoffice/SETUP.md
 *
 * วางโค้ดชุดใหม่ทับของเดิม: จดค่า TOKEN บรรทัดถัดไปไว้ก่อน วางแล้วใส่กลับ กดบันทึก
 * จากนั้นเลือกฟังก์ชัน checkSetup แล้วกด Run เพื่อตรวจว่าทุกอย่างพร้อม (ไม่ต้อง Deploy ใหม่)
 ************************************************************************/

// ⚠️ ตั้งรหัสลับของคุณเอง (ยาว ๆ เดายาก) — ต้องตรงกับ SHEET_TOKEN บน Vercel
var TOKEN = "เปลี่ยนรหัสลับตรงนี้";

var SHEET_NAME = "Bookings";
var ROOMS_SHEET = "Rooms";
var EXPENSES_SHEET = "Expenses";
var ORDERS_SHEET = "Orders";
var LABEL_DONE = "HOH-บันทึกแล้ว";
var MAX_ROOMS_PER_BOOKING = 5;
var MAX_GUESTS_PER_BOOKING = 20;
// รุ่นของสคริปต์ — โผล่ในบันทึกทุกรอบสแกนและใน checkSetup() จะได้รู้ว่าโค้ดที่รันอยู่เป็นชุดไหน
var SCRIPT_VERSION = "v13 (2026-12-10)";
// เวลาส่งอีเมลสรุปเช้า (v13: เจ้าของขอ 7 โมง) — Google ส่งภายใน ±15 นาทีของเวลานี้ เปลี่ยนแล้วต้องรัน setupTriggers 1 ครั้ง
var DIGEST_HOUR = 7;
var TOKEN_PLACEHOLDER = "เปลี่ยนรหัสลับตรงนี้";
var SITE_URL = "https://houseofhappinessbangkok.com";
// Apps Script ตัดการทำงานที่ 6 นาที — หยุดอ่านอีเมลที่ 4.5 นาที ที่เหลือรอรอบถัดไป การแจ้งเตือนท้ายรอบจะได้ถูกส่งเสมอ
var SCAN_BUDGET_MS = 4.5 * 60 * 1000;
// สถานะที่ถือว่าไม่ใช้ห้องแล้ว (ตรงกับหลังบ้าน)
var INACTIVE_RE_ = /ยกเลิก|cancel|ไม่มา|no.?show|เก็บถาวร|archiv/i;
// paid = ยอดที่รับแล้ว (บาท) · pay_status = ค้างชำระ / มัดจำแล้ว / จ่ายครบ / จ่ายผ่าน Booking (v8 — ชีตเก่าจะเติมหัวคอลัมน์ให้เอง)
var HEADERS = ["id", "source", "name", "checkin", "checkout", "nights", "guests", "rooms", "phone", "amount", "status", "note", "created", "room_no", "paid", "pay_status"];
var ROOM_HEADERS = ["room", "clean", "note"];
// รายชื่อห้องจริง เรียงตามผังที่พนักงานคุ้นจาก AzHotel (แก้ชื่อ/ลำดับได้ในชีต Rooms)
var REAL_ROOMS = ["701", "702", "703", "704", "705", "706", "707twin", "708twin",
  "709", "710", "713", "714-จองตรง", "715twin", "716", "717", "718",
  "งิ้ว2", "งิ้ว3"];
// ชื่อห้องที่เปลี่ยน (เก่า → ใหม่) — applyRealRoomList จะย้ายสถานะห้อง
// และแก้ชื่อห้องในการจองเก่าให้อัตโนมัติ การจองจะได้ไม่หายจากตาราง
var ROOM_RENAMES = {
  "707-สองเตียง": "707twin",
  "708-สองเตียง": "708twin",
  "715-สองเตียง": "715twin",
};
var EXP_HEADERS = ["id", "date", "category", "amount", "vendor", "method", "note", "created"];
// ออเดอร์รูมเซอร์วิสจากหน้า services.html (ผ่าน /api/order) — สถานะ: รอยืนยัน → ยืนยันแล้ว → ส่งแล้ว / ยกเลิก
var ORDER_HEADERS = ["id", "created", "name", "room", "date", "time", "items", "total", "note", "status", "paid", "lang", "channel"];
var ORDER_EDITABLE = ["status", "paid", "note", "room", "date", "time", "name"];
var SITE_SHEET = "Site";
// แผงตั้งค่าเว็บ — แก้คอลัมน์ value ในแท็บ Site แล้วหน้าเว็บอัปเดตเองภายใน ~2 นาที
var SITE_DEFAULTS = [
  ["price_per_night", "700", "ราคาห้อง Standard (บาท/คืน) — หน้าเว็บใช้เป็นราคาเริ่มต้นที่โชว์"],
  ["price_studio", "800", "ราคาห้อง Studio 2 เตียง (บาท/คืน)"],
  ["price_deluxe", "850", "ราคาห้อง Deluxe (บาท/คืน)"],
  ["announcement_th", "", "ประกาศแถบบนหน้าแรก ภาษาไทย (เว้นว่าง = ไม่แสดง)"],
  ["announcement_en", "", "ประกาศหน้าแรก ภาษาอังกฤษ (เว้นว่าง = ไม่แสดง)"],
];
// เรทช่วงเทศกาล/วันหยุด — เพิ่มแถวในแท็บ Rates แล้วหน้าจองคิดราคาตามช่วงวันเอง
var RATES_SHEET = "Rates";
// คอลัมน์ที่หน้า /admin แก้ไขได้ผ่าน action=update
var EDITABLE = ["status", "room_no", "note", "checkin", "checkout", "amount", "name", "phone", "guests", "paid", "pay_status"];

/** รหัสลับที่เว็บใช้คุยกับสคริปต์: ใช้ค่าใน Script Properties ชื่อ SHEET_TOKEN ก่อน (ถ้าตั้งไว้) ไม่งั้นใช้ TOKEN ด้านบน
 *  ตั้งใน Script Properties แล้ว การวางโค้ดรุ่นใหม่ทับจะไม่ทำให้รหัสหาย */
function token_() {
  try {
    var p = PropertiesService.getScriptProperties().getProperty("SHEET_TOKEN");
    if (p) return String(p);
  } catch (err) { /* ไม่มีสิทธิ์/ไม่ได้รันใน Apps Script */ }
  return TOKEN;
}

/** เขตเวลาของไฟล์ชีต — เซลล์วันที่ที่อ่านขึ้นมาเป็นเที่ยงคืนของเขตเวลานี้ ต้องแปลงกลับด้วยเขตเดียวกัน
 *  (เดิมใช้ Asia/Bangkok ตายตัว ถ้าไฟล์ชีตตั้งเขตเวลาอื่นไว้ วันที่จะเลื่อนไป 1 วันได้) */
var SHEET_TZ_ = "";
function sheetTz_() {
  if (SHEET_TZ_) return SHEET_TZ_;
  try { SHEET_TZ_ = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || "Asia/Bangkok"; }
  catch (err) { SHEET_TZ_ = "Asia/Bangkok"; }
  return SHEET_TZ_;
}

/** ล็อกกันสคริปต์รอบสแกนสองรอบทำงานซ้อนกัน (กด Run เองตอนที่ตัวตั้งเวลากำลังทำงาน) */
function scriptLock_() {
  try { return typeof LockService !== "undefined" ? LockService.getScriptLock() : null; }
  catch (err) { return null; }
}

/* ═══════════════ ชีต ═══════════════ */

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  }
  ensureHeaders_(sh, HEADERS);
  return sh;
}

// ชีตที่สร้างก่อนมีคอลัมน์ใหม่ (paid / pay_status) — เติมหัวคอลัมน์ที่ขาดต่อท้ายให้เอง ข้อมูลเดิมไม่ขยับ
function ensureHeaders_(sh, headers) {
  var have = sh.getLastColumn();
  if (have >= headers.length) return;
  for (var c = have; c < headers.length; c++) sh.getRange(1, c + 1).setValue(headers[c]);
  sh.getRange(1, 1, 1, headers.length).setFontWeight("bold");
}

function readAll_() {
  var sh = getSheet_();
  var values = sh.getDataRange().getValues();
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var row = {};
    for (var c = 0; c < HEADERS.length; c++) row[HEADERS[c]] = asText_(values[i][c]);
    row._rowIndex = i + 1;
    rows.push(row);
  }
  return rows;
}

function asText_(v) {
  if (v instanceof Date) {
    var tz = sheetTz_();
    var hm = Utilities.formatDate(v, tz, "HH:mm");
    // เซลล์ที่มีแต่เวลา (เช่น 09:30 ของออเดอร์) ชีตเก็บเป็นวันที่ปี 1899 → คืนเฉพาะเวลา
    if (Number(Utilities.formatDate(v, tz, "yyyy")) < 1950) return hm;
    // เซลล์วันที่ล้วน = เที่ยงคืน → คืนเฉพาะวัน · มีเวลาด้วย (คอลัมน์ created) → เก็บเวลาไว้
    return Utilities.formatDate(v, tz, "yyyy-MM-dd") + (hm !== "00:00" ? " " + hm : "");
  }
  return String(v == null ? "" : v).trim();
}

function appendBooking_(b) {
  var sh = getSheet_();
  var nights = "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(b.checkin) && /^\d{4}-\d{2}-\d{2}$/.test(b.checkout)) {
    nights = Math.round((new Date(b.checkout) - new Date(b.checkin)) / 86400000);
  }
  sh.appendRow([
    b.id || "", b.source || "", b.name || "", b.checkin || "", b.checkout || "",
    nights, b.guests || "", b.rooms || "", b.phone || "", b.amount || "",
    b.status || "", b.note || "",
    Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy-MM-dd HH:mm"),
    b.room_no || "", b.paid || "", b.pay_status || "",
  ]);
}

/* ── ชีต Rooms: รายชื่อห้อง + สถานะความสะอาด (แก้ชื่อห้องในชีตได้เลย) ── */

function getRoomsSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ROOMS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(ROOMS_SHEET);
    sh.appendRow(ROOM_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, ROOM_HEADERS.length).setFontWeight("bold");
    // สร้างห้องตั้งต้นตามผังจริง (แก้ชื่อ/เพิ่ม/ลบ ได้เองในชีต)
    for (var i = 0; i < REAL_ROOMS.length; i++) sh.appendRow([REAL_ROOMS[i], "สะอาด", ""]);
  }
  return sh;
}

function readRooms_() {
  var sh = getRoomsSheet_();
  var values = sh.getDataRange().getValues();
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    if (!asText_(values[i][0])) continue;
    rows.push({ room: asText_(values[i][0]), clean: asText_(values[i][1]) || "สะอาด", note: asText_(values[i][2]), _rowIndex: i + 1 });
  }
  return rows;
}

function setRoomClean_(room, clean, note) {
  var sh = getRoomsSheet_();
  var rows = readRooms_();
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].room === String(room)) {
      sh.getRange(rows[i]._rowIndex, 2).setValue(clean);
      if (note !== undefined) sh.getRange(rows[i]._rowIndex, 3).setValue(note);
      return true;
    }
  }
  return false;
}

/* ── ชีต Expenses: บันทึกรายจ่าย (ค่าน้ำ ไฟ แม่บ้าน ซ่อม ฯลฯ) ── */

function getExpensesSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(EXPENSES_SHEET);
  if (!sh) {
    sh = ss.insertSheet(EXPENSES_SHEET);
    sh.appendRow(EXP_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, EXP_HEADERS.length).setFontWeight("bold");
  }
  return sh;
}

function readExpenses_() {
  var sh = getExpensesSheet_();
  var values = sh.getDataRange().getValues();
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    if (!asText_(values[i][0])) continue;
    var row = {};
    for (var c = 0; c < EXP_HEADERS.length; c++) row[EXP_HEADERS[c]] = asText_(values[i][c]);
    row._rowIndex = i + 1;
    rows.push(row);
  }
  return rows;
}

function appendExpense_(x) {
  var sh = getExpensesSheet_();
  var id = "EXP-" + Utilities.formatDate(new Date(), "Asia/Bangkok", "yyMMddHHmmss");
  sh.appendRow([
    id, x.date || Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy-MM-dd"),
    x.category || "อื่นๆ", x.amount || "", x.vendor || "", x.method || "",
    x.note || "", Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy-MM-dd HH:mm"),
  ]);
  return id;
}

function deleteExpense_(id) {
  var rows = readExpenses_();
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].id === String(id)) {
      getExpensesSheet_().deleteRow(rows[i]._rowIndex);
      return true;
    }
  }
  return false;
}

/* ── ชีต Orders: ออเดอร์รูมเซอร์วิสจากเว็บ (แขกสั่งล่วงหน้า 1 วัน จ่ายเงินสดตอนรับ) ── */

function getOrdersSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ORDERS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(ORDERS_SHEET);
    sh.appendRow(ORDER_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, ORDER_HEADERS.length).setFontWeight("bold");
  }
  return sh;
}

function readOrders_() {
  var sh = getOrdersSheet_();
  var values = sh.getDataRange().getValues();
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    if (!asText_(values[i][0])) continue;
    var row = {};
    for (var c = 0; c < ORDER_HEADERS.length; c++) row[ORDER_HEADERS[c]] = asText_(values[i][c]);
    row._rowIndex = i + 1;
    rows.push(row);
  }
  return rows;
}

function appendOrder_(o) {
  var sh = getOrdersSheet_();
  var id = "RS-" + Utilities.formatDate(new Date(), "Asia/Bangkok", "yyMMddHHmmss");
  sh.appendRow([
    id, Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy-MM-dd HH:mm"),
    o.name || "", o.room || "", o.date || "", o.time || "", o.items || "", o.total || "",
    o.note || "", o.status || "รอยืนยัน", "", o.lang || "th", o.channel || "",
  ]);
  return id;
}

function updateOrder_(id, fields) {
  var rows = readOrders_();
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].id !== String(id)) continue;
    var sh = getOrdersSheet_();
    for (var k in fields) {
      if (ORDER_EDITABLE.indexOf(k) < 0) continue;
      sh.getRange(rows[i]._rowIndex, ORDER_HEADERS.indexOf(k) + 1).setValue(String(fields[k]));
    }
    return true;
  }
  return false;
}

/* ── ชีต Site: แผงตั้งค่าเว็บ (ราคา/ประกาศ) แก้ได้เองไม่ต้องแตะโค้ด ── */

function getSiteSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SITE_SHEET);
  if (!sh) {
    sh = ss.insertSheet(SITE_SHEET);
    sh.appendRow(["key", "value", "คำอธิบาย (แก้เฉพาะช่อง value)"]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, 3).setFontWeight("bold");
    for (var i = 0; i < SITE_DEFAULTS.length; i++) sh.appendRow(SITE_DEFAULTS[i]);
    return sh;
  }
  // ชีตเก่าที่สร้างก่อนมี key ใหม่ (เช่น price_studio) — เติมแถวที่ขาดให้เอง
  var values = sh.getDataRange().getValues();
  var have = {};
  for (var r = 1; r < values.length; r++) have[asText_(values[r][0])] = true;
  for (var d = 0; d < SITE_DEFAULTS.length; d++) {
    if (!have[SITE_DEFAULTS[d][0]]) sh.appendRow(SITE_DEFAULTS[d]);
  }
  return sh;
}

/* ── ชีต Rates: เรทช่วงเทศกาล/วันหยุด — 1 แถว = 1 ช่วงวัน ── */
// from/to = คืนแรกถึงคืนสุดท้ายที่ใช้เรทนี้ (รวมทั้งสองวัน) · room = std/stu/dlx/all
// ถ้าช่วงวันซ้อนกัน: เรทที่ระบุห้องเจาะจงชนะเรท all

function getRatesSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(RATES_SHEET);
  if (!sh) {
    sh = ss.insertSheet(RATES_SHEET);
    sh.appendRow(["from (คืนแรก)", "to (คืนสุดท้าย)", "room (std/stu/dlx/all)", "price (บาท/คืน)", "note"]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, 5).setFontWeight("bold");
    sh.appendRow(["2025-12-30", "2026-01-01", "all", "1200", "ตัวอย่าง: ปีใหม่ — แก้/ลบแถวนี้ได้เลย"]);
  }
  return sh;
}

function readRates_() {
  var values = getRatesSheet_().getDataRange().getValues();
  var rates = [];
  for (var i = 1; i < values.length; i++) {
    var from = rateDate_(values[i][0]);
    var to = rateDate_(values[i][1]);
    var room = rateRoom_(values[i][2]);
    var price = Number(String(values[i][3]).replace(/[^\d.]/g, ""));
    if (!from || !to || !room || !(price > 0)) continue; // แถวไม่ครบ = ข้าม ไม่ทำเว็บพัง
    if (from > to) { var t = from; from = to; to = t; }
    rates.push({ from: from, to: to, room: room, price: price, note: asText_(values[i][4]) });
  }
  return rates;
}

function rateDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, sheetTz_(), "yyyy-MM-dd");
  return parseDate_(v);
}

// เจ้าของพิมพ์ชื่อห้องได้หลายแบบ (std / Standard / สแตนดาร์ด / ทุกห้อง) — แปลงเป็นรหัสเดียว
function rateRoom_(v) {
  var s = asText_(v).toLowerCase();
  if (!s || s === "all" || s === "*" || s.indexOf("ทุก") === 0) return "all";
  if (s.indexOf("std") === 0 || s.indexOf("standard") === 0 || s.indexOf("สแตน") >= 0) return "std";
  if (s.indexOf("stu") === 0 || s.indexOf("สตูดิโอ") >= 0 || s.indexOf("สตู") >= 0) return "stu";
  if (s.indexOf("dlx") === 0 || s.indexOf("deluxe") === 0 || s.indexOf("ดีลักซ") >= 0 || s.indexOf("เดอลุกซ์") >= 0) return "dlx";
  return "";
}

function readSite_() {
  var values = getSiteSheet_().getDataRange().getValues();
  var site = {};
  for (var i = 1; i < values.length; i++) {
    var k = asText_(values[i][0]);
    if (k) site[k] = asText_(values[i][1]);
  }
  return site;
}

function findById_(id) {
  if (!id) return null;
  var rows = readAll_();
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].id === String(id)) return rows[i];
  }
  return null;
}

function setStatus_(rowIndex, status, extraNote) {
  var sh = getSheet_();
  sh.getRange(rowIndex, HEADERS.indexOf("status") + 1).setValue(status);
  if (extraNote) {
    var cell = sh.getRange(rowIndex, HEADERS.indexOf("note") + 1);
    var old = asText_(cell.getValue());
    // เธรดเดิมถูกอ่านซ้ำได้ — ข้อความเดิมต้องไม่ถูกต่อท้ายซ้ำจนโน้ตยาวขึ้นเรื่อย ๆ
    if (old.indexOf(extraNote) >= 0) return;
    cell.setValue(old ? old + " | " + extraNote : extraNote);
  }
}

/* ═══════════════ Web App: GET = ส่งข้อมูล, POST = รับจองตรง ═══════════════ */

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.token !== token_()) return json_({ error: "unauthorized" });
  if (p.action === "list") {
    var rows = readAll_().map(function (r) { delete r._rowIndex; return r; });
    var rooms = readRooms_().map(function (r) { delete r._rowIndex; return r; });
    var exps = readExpenses_().map(function (r) { delete r._rowIndex; return r; });
    var orders = readOrders_().map(function (r) { delete r._rowIndex; return r; });
    return json_({ bookings: rows, rooms: rooms, expenses: exps, orders: orders });
  }
  // ค่าตั้งค่าเว็บ (ราคา/ประกาศ) + เรทช่วงเทศกาล — /api/site เรียกด้วย token ฝั่งเซิร์ฟเวอร์
  if (p.action === "site") {
    return json_({ site: readSite_(), rates: readRates_() });
  }
  return json_({ error: "unknown-action" });
}

function doPost(e) {
  var b;
  try {
    b = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ error: "bad-json" });
  }
  if (b.token !== token_()) return json_({ error: "unauthorized" });
  var out = handlePost_(b);
  // บังคับเขียนลงชีตให้เสร็จก่อนตอบกลับ — หน้า /admin อ่านข้อมูลใหม่ทันทีหลังบันทึก (กันอ่านเจอค่าเก่า)
  SpreadsheetApp.flush();
  return json_(out);
}

function handlePost_(b) {
  if (b.action === "add") {
    var id = "WEB-" + Utilities.formatDate(new Date(), "Asia/Bangkok", "yyMMddHHmmss");
    appendBooking_({
      id: id,
      source: b.source || "เว็บไซต์ (จองตรง)",
      name: b.name, checkin: b.checkin, checkout: b.checkout,
      guests: b.guests, rooms: b.rooms, phone: b.phone,
      amount: b.amount, status: b.status || "รอยืนยัน", note: b.note,
      room_no: b.room_no,
    });
    return { ok: true, id: id };
  }
  // แก้ไขการจองเดิมจากหน้า /admin เช่น เช็คอิน/เช็คเอาต์/ย้ายห้อง/เปลี่ยนสถานะ
  if (b.action === "update") {
    var row = findById_(b.id);
    if (!row) return { error: "not-found" };
    var sh = getSheet_();
    var fields = b.fields || {};
    for (var k in fields) {
      if (EDITABLE.indexOf(k) < 0) continue;
      sh.getRange(row._rowIndex, HEADERS.indexOf(k) + 1).setValue(String(fields[k]));
    }
    return { ok: true };
  }
  // อัปเดตสถานะความสะอาดของห้อง
  if (b.action === "roomclean") {
    var done = setRoomClean_(b.room, b.clean || "สะอาด", b.note);
    return done ? { ok: true } : { error: "room-not-found" };
  }
  // บันทึก/ลบรายจ่าย (จากหน้า /admin แท็บ "รายจ่าย")
  if (b.action === "expadd") {
    if (!b.amount || !b.date) return { error: "missing-fields" };
    var expId = appendExpense_(b);
    return { ok: true, id: expId };
  }
  if (b.action === "expdel") {
    return deleteExpense_(b.id) ? { ok: true } : { error: "not-found" };
  }
  // ออเดอร์รูมเซอร์วิส: เว็บส่งเข้ามา (orderadd) / หลังบ้านเปลี่ยนสถานะ-รับเงิน (orderupdate)
  if (b.action === "orderadd") {
    if (!b.name || !b.room || !b.date || !b.items) return { error: "missing-fields" };
    var orderId = appendOrder_(b);
    return { ok: true, id: orderId };
  }
  if (b.action === "orderupdate") {
    return updateOrder_(b.id, b.fields || {}) ? { ok: true } : { error: "not-found" };
  }
  return { error: "unknown-action" };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ═══════════════ อ่านอีเมล Booking.com อัตโนมัติ ═══════════════ */

/**
 * สแกนอีเมลจาก Booking.com ย้อนหลัง 7 วัน (เฉพาะที่ยังไม่เคยบันทึก)
 * - อีเมลจองใหม่  → เพิ่มแถวในชีต
 * - อีเมลยกเลิก   → เปลี่ยนสถานะแถวเดิมเป็น "ยกเลิก"
 * - อีเมลแก้ไข    → เพิ่มหมายเหตุให้แถวเดิม (กันข้อมูลเพี้ยน ไปแก้เองในชีต)
 * - อ่านไม่สำเร็จ → บันทึกแถวพร้อมหัวข้ออีเมลไว้ให้ตรวจเอง (ไม่มีอะไรหายเงียบ ๆ)
 */
function scanBookingEmails() {
  // กันสองรอบทำงานซ้อนกัน (ตัวตั้งเวลา + กด Run เอง) — รอบที่มาทีหลังข้ามไปเลย อีก 30 นาทีก็มีรอบใหม่
  var lock = scriptLock_();
  if (lock && !lock.tryLock(1000)) {
    console.log("มีรอบสแกนอื่นกำลังทำงานอยู่ — ข้ามรอบนี้");
    return { skipped: true, newBookings: 0, failures: 0, cancels: 0, mods: 0, leftForNextRun: 0 };
  }
  try { return scanBookingEmailsLocked_(); }
  finally { if (lock) lock.releaseLock(); }
}

function scanBookingEmailsLocked_() {
  var started = Date.now();
  var label = GmailApp.getUserLabelByName(LABEL_DONE) || GmailApp.createLabel(LABEL_DONE);
  var threads = GmailApp.search('from:(booking.com) newer_than:7d -label:"' + LABEL_DONE + '"', 0, 100);
  var news = [];      // การจองใหม่ที่เพิ่งบันทึกรอบนี้ — ใช้ส่งแจ้งเตือนท้ายรอบ
  var failures = [];  // อีเมลที่อ่านไม่ออก — ต้องแจ้งด้วย ไม่งั้นเงียบหาย
  var cancels = [];   // การยกเลิก / อีเมลเรื่องขอยกเลิก — เจ้าของต้องรู้ทันที (ห้องว่างกลับมาขายได้)
  var mods = [];      // Booking.com แจ้งแก้ไขการจอง — ระบบไม่เปลี่ยนวันให้เอง เจ้าของต้องเปิด Extranet ตรวจ
  var left = 0;       // เธรดที่ยังไม่ได้อ่านเพราะเวลาใกล้หมด — ยังไม่ติดป้าย รอบถัดไปอ่านต่อ

  for (var t = 0; t < threads.length; t++) {
    if (Date.now() - started > SCAN_BUDGET_MS) { left = threads.length - t; break; }
    var thread = threads[t];
    thread.getMessages().forEach(function (msg) {
      try {
        var res = processMessage_(msg);
        if (res && res.kind === "new") news.push(res);
        if (res && res.kind === "digest" && res.created) news = news.concat(res.created);
        if (res && (res.kind === "cancel" || res.kind === "cancel-request") && !res.repeat) cancels.push(res);
        if (res && res.kind === "modify") mods.push(res);
        if (res && res.kind === "cancel-unmatched") failures.push({ subject: "อีเมลยกเลิกที่หาเลขจองไม่เจอ: " + (msg.getSubject() || "") });
      }
      catch (err) {
        // เธรดเดิมถูกอ่านซ้ำได้ — อีเมลที่อ่านไม่ออกฉบับเดิมต้องไม่สร้างแถวซ้ำและไม่แจ้งซ้ำ
        var errId = "MAIL-" + msg.getId().slice(-8);
        if (findById_(errId)) return;
        appendBooking_({
          id: errId,
          source: "Booking.com (อ่านไม่สำเร็จ)",
          name: "", status: "ตรวจสอบเอง",
          note: "หัวข้อ: " + msg.getSubject() + " | error: " + err,
        });
        failures.push({ subject: msg.getSubject() || "" });
      }
    });
    thread.addLabel(label);
  }

  // แจ้งเตือนเจ้าของทันทีที่เจอจองใหม่ (ไม่ต้องรอสรุปเช้า)
  // ครอบ try ไว้เพราะการแจ้งเตือนพังต้องไม่ทำให้การบันทึกการจองพังตาม
  var sent = false;
  try { sent = notifyNewBookings_(news, failures, cancels, mods); }
  catch (err) { console.error("notifyNewBookings_ ล้มเหลว: " + err); }
  // บรรทัดนี้โผล่ในหน้า Executions ของ Apps Script — ไว้ดูย้อนหลังว่ารอบไหนเจออะไร ส่งแจ้งเตือนหรือไม่
  console.log(SCRIPT_VERSION + " · สแกน " + (threads.length - left) + " เธรด" + (left ? " (เหลือ " + left + " รอรอบถัดไป)" : "") + " · จองใหม่ " + news.length + " · ยกเลิก " + cancels.length + " · แก้ไข " + mods.length + " · อ่านไม่ออก " + failures.length + " · ส่งแจ้งเตือน: " + (sent ? "ส่งแล้ว" : "ไม่ได้ส่ง"));

  return { newBookings: news.length, failures: failures.length, cancels: cancels.length, mods: mods.length, leftForNextRun: left };
}

/** ผู้ส่งต้องเป็นโดเมน booking.com จริง — คำค้น Gmail `from:(booking.com)` จับ "ชื่อผู้ส่ง" ด้วย
 *  ใครก็ตั้งชื่อว่า Booking.com แล้วส่งอีเมลหัวข้อ "Booking cancelled - <เลขจอง>" มาได้
 *  ไม่รับที่อยู่ @guest.booking.com (ข้อความที่แขกพิมพ์เอง ส่งต่อผ่าน Booking.com) */
function isBookingSender_(from) {
  var s = String(from || "");
  var m = s.match(/<([^>]+)>/);
  var addr = (m ? m[1] : s).trim().toLowerCase();
  var at = addr.lastIndexOf("@");
  if (at < 0) return false;
  var domain = addr.slice(at + 1);
  if (domain === "guest.booking.com") return false;
  return domain === "booking.com" || /\.booking\.com$/.test(domain);
}

function processMessage_(msg) {
  var subject = msg.getSubject() || "";
  if (typeof msg.getFrom === "function" && !isBookingSender_(msg.getFrom())) return { kind: "skip", reason: "sender" };

  // อีเมลสรุปรายวัน "Reservations with today's or tomorrow's arrival date"
  // — มีเลขจอง + ชื่อแขก + วันเข้า-ออกครบเป็นตาราง แต่หัวข้อไม่เข้าเงื่อนไข
  // จองใหม่/ยกเลิก/แก้ไข ทำให้รุ่นก่อนข้ามไปเฉย ๆ ทั้งที่ข้อมูลดีที่สุด
  if (isArrivalsDigest_(subject)) {
    // รายการที่อีเมลนี้สร้างใหม่ต้องแจ้งเตือนด้วย — ถ้าอีเมลสรุปถูกอ่านก่อนอีเมล "มีการจองใหม่"
    // (เกิดได้ในรอบสแกนเดียวกัน เพราะ Gmail เรียงฉบับใหม่สุดก่อน) อีเมลจองใหม่จะเจอแถวเดิมแล้วเงียบไป
    var created = [];
    importArrivalRows_(msg.getBody() || msg.getPlainBody() || "", created);
    return { kind: "digest", created: created };
  }

  var parsed = parseBookingEmail_(subject, msg.getPlainBody() || "");
  if (!parsed.type) return { kind: "skip" }; // โปรโมชั่น, รีวิว, ใบแจ้งหนี้ ฯลฯ

  var resNo = parsed.reservationNo;
  var id = resNo ? "BDC-" + resNo : "MAIL-" + msg.getId().slice(-8);
  var existing = findById_(id) || (resNo ? findByResNo_(resNo) : null);

  // อีเมลที่ "พูดถึง" การยกเลิกแต่ยังไม่ได้ยกเลิกจริง (แขกขอยกเลิกฟรี · นโยบายยกเลิก · โปรโมชั่น)
  // ห้ามเปลี่ยนสถานะ — ปล่อยห้องผิด = ขายซ้อน แค่จดโน้ตให้เปิด Extranet ตรวจ
  if (parsed.type === "cancel-request") {
    if (!existing) return { kind: "skip", reason: "cancel-request-unmatched" };
    var reqNote = "มีอีเมลเรื่องขอยกเลิก " + fmtDate_(msg.getDate()) + " — ยังไม่ได้ยกเลิกให้ เปิด Extranet ตรวจ";
    if (String(existing.note || "").indexOf(reqNote) >= 0) return { kind: "cancel-request", id: existing.id, repeat: true };
    setStatus_(existing._rowIndex, existing.status || "ยืนยันแล้ว", reqNote);
    return { kind: "cancel-request", id: existing.id, name: existing.name || parsed.name, checkin: existing.checkin, checkout: existing.checkout, room_no: existing.room_no };
  }

  if (parsed.type === "cancel") {
    var cancelNote = "ยกเลิกตามอีเมล " + fmtDate_(msg.getDate());
    if (existing) {
      // เธรดเดิมถูกอ่านซ้ำได้ (มีฉบับใหม่เข้ามาในเธรด) — อีเมลยกเลิกฉบับเดียวกันต้องไม่ถูกจดซ้ำ
      if (/ยกเลิก/.test(String(existing.status || "")) && String(existing.note || "").indexOf(cancelNote) >= 0) {
        return { kind: "cancel", id: existing.id, repeat: true };
      }
      setStatus_(existing._rowIndex, "ยกเลิก", cancelNote);
      return { kind: "cancel", id: existing.id, name: existing.name || parsed.name, checkin: existing.checkin, checkout: existing.checkout, room_no: existing.room_no };
    }
    // ไม่มีเลขจอง = ไม่รู้ว่ายกเลิกรายการไหน — ไม่สร้างแถวขยะ แต่ต้องแจ้งเจ้าของให้เปิด Extranet
    if (!resNo) return { kind: "cancel-unmatched" };
    appendBooking_({
      id: id, source: "Booking.com", name: parsed.name, status: "ยกเลิก",
      note: cancelNote + " | ไม่พบการจองเดิมในชีต — ถ้ารายการนี้อยู่ในหลังบ้าน ระบบจะยกเลิกให้ตามเลขจอง",
    });
    return { kind: "cancel", id: id, name: parsed.name };
  }

  // อีเมลซ้ำและอีเมลแก้ไขช่วยเติมเฉพาะช่องที่ยังว่าง โดยไม่ทับค่าที่พนักงานแก้เอง
  if (existing) {
    var filled = backfillBooking_(existing, parsed);
    var resolved = isBookingComplete_(existing);
    var status = resolved && /รอเติม/.test(existing.status) ? "ยืนยันแล้ว" : (existing.status || "ยืนยันแล้ว");
    if (parsed.type === "modify") {
      var modStamp = "มีการแก้ไขตามอีเมล " + fmtDate_(msg.getDate());
      // เธรดถูกอ่านซ้ำ → อีเมลแก้ไขฉบับเดิมไม่จดซ้ำ ไม่แจ้งซ้ำ
      if (String(existing.note || "").indexOf(modStamp) >= 0) return { kind: "update", id: existing.id, repeat: true };
      // ระบบไม่เปลี่ยนวันให้เอง (กันทับค่าที่พนักงานแก้) แต่ถ้าอีเมลบอกวันที่ไม่ตรงกับที่บันทึกไว้ ให้เขียนวันจากอีเมลลงโน้ต
      // หัวข้ออีเมลของ Booking.com มีวันที่ในวงเล็บ — ใช้เมื่อเนื้ออีเมลไม่มีป้ายวันเข้า
      var mailCi = parsed.checkin || findAnyDate_(normalizeEmailText_(subject));
      var mailCo = parsed.checkout;
      var diffs = [];
      if (mailCi && isYMD_(existing.checkin) && mailCi !== existing.checkin) diffs.push("วันเข้า " + mailCi);
      if (mailCo && isYMD_(existing.checkout) && mailCo !== existing.checkout) diffs.push("วันออก " + mailCo);
      var mailDates = diffs.length ? "อีเมลระบุ" + diffs.join(" และ") : "";
      var modDetail = filled.length ? " (เติม: " + filled.join(", ") + ")" : "";
      // ห้ามมีเครื่องหมาย | ในข้อความนี้ — ฝั่งหลังบ้านแยกโน้ตเป็นท่อนด้วย | แล้วรับท่อนที่ขึ้นต้นว่า "มีการแก้ไขตามอีเมล"
      setStatus_(existing._rowIndex, status, modStamp + modDetail + (mailDates ? " — " + mailDates + " ตรวจ Extranet แล้วแก้วันในหลังบ้าน" : ""));
      return { kind: "modify", id: existing.id, name: existing.name || parsed.name, checkin: existing.checkin, checkout: existing.checkout, room_no: existing.room_no, mailDates: mailDates };
    }
    if (filled.length) {
      setStatus_(existing._rowIndex, status, "เติมข้อมูลจากอีเมลซ้ำ " + fmtDate_(msg.getDate()) + " (เติม: " + filled.join(", ") + ")");
    }
    return { kind: "update", id: existing.id };
  }

  // อีเมลแก้ไขแต่ยังไม่มีแถวเดิม: เก็บเป็นรายการใหม่เพื่อไม่ให้การจองหายเงียบ ๆ
  var incomplete = !parsed.name || !parsed.checkin || !parsed.checkout;
  var noteBits = [];
  if (parsed.checkinFromSubject) noteBits.push("วันเช็คอินคาดจากหัวข้ออีเมล — ยืนยันวันจริง/วันออกใน Pulse");
  if (incomplete) noteBits.push("อีเมลไม่ระบุรายละเอียดครบ — เปิดแอป Pulse แล้วเติมข้อมูล (" + subject + ")");
  if (parsed.type === "modify") noteBits.push("สร้างจากอีเมลแก้ไข เพราะไม่พบรายการเดิมในชีต");

  appendBooking_({
    id: id,
    source: "Booking.com",
    name: parsed.name,
    checkin: parsed.checkin,
    checkout: parsed.checkout,
    guests: parsed.guests,
    rooms: parsed.rooms,
    amount: parsed.amount,
    status: incomplete ? "รอเติมชื่อจาก Pulse" : "ยืนยันแล้ว",
    note: noteBits.join(" | "),
  });

  return {
    kind: "new",
    id: id,
    name: parsed.name,
    checkin: parsed.checkin,
    checkout: parsed.checkout,
    incomplete: incomplete,
  };
}

/* ═══════════════ แจ้งเตือนจองใหม่ ═══════════════ */

var TH_MON_AB_ = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
var TH_DOW_AB_ = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

function isYMD_(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v == null ? "" : v)); }

/** "2026-11-14" → "ส. 14 พ.ย. 2569" (พ.ศ. เหมือนที่หลังบ้านใช้) */
function fmtThaiYMD_(ymd) {
  if (!isYMD_(ymd)) return "";
  var y = Number(ymd.slice(0, 4)), m = Number(ymd.slice(5, 7)), d = Number(ymd.slice(8, 10));
  var dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return TH_DOW_AB_[dow] + " " + d + " " + TH_MON_AB_[m - 1] + " " + (y + 543);
}

/** จำนวนคืนระหว่างสองวัน (0 ถ้าวันใดวันหนึ่งไม่ครบ) */
function nightsBetween_(checkin, checkout) {
  if (!isYMD_(checkin) || !isYMD_(checkout)) return 0;
  var a = Date.UTC(+checkin.slice(0, 4), +checkin.slice(5, 7) - 1, +checkin.slice(8, 10));
  var b = Date.UTC(+checkout.slice(0, 4), +checkout.slice(5, 7) - 1, +checkout.slice(8, 10));
  var n = Math.round((b - a) / 86400000);
  return n > 0 ? n : 0;
}

/**
 * ประกอบข้อความแจ้งเตือน — แยกจากการส่งจริงเพื่อให้เทสต์เรียกได้โดยไม่ต้องมี Gmail
 * คืน null เมื่อไม่มีอะไรต้องแจ้ง (จะได้ไม่ส่งเมลเปล่า)
 * ข้อมูลที่อีเมลไม่ได้บอกจะเขียนว่าไม่ทราบ ไม่เดาแทน
 */
function buildNewBookingNotice_(news, failures, cancels, mods) {
  news = news || [];
  failures = failures || [];
  cancels = cancels || [];
  mods = mods || [];
  if (!news.length && !failures.length && !cancels.length && !mods.length) return null;
  var realCancels = cancels.filter(function (c) { return c.kind !== "cancel-request"; });
  var cancelReqs = cancels.filter(function (c) { return c.kind === "cancel-request"; });

  var firstDate = "";
  for (var i = 0; i < news.length; i++) {
    if (isYMD_(news[i].checkin)) { firstDate = news[i].checkin; break; }
  }

  var subject;
  if (!news.length && realCancels.length) {
    subject = "[HOH] ยกเลิก " + realCancels.length + " รายการจาก Booking.com";
  } else if (!news.length && cancelReqs.length) {
    subject = "[HOH] แขกขอยกเลิก " + cancelReqs.length + " รายการ — ตรวจ Extranet";
  } else if (!news.length && mods.length) {
    subject = "[HOH] Booking.com แจ้งแก้ไข " + mods.length + " รายการ — ตรวจ Extranet";
  } else if (!news.length) {
    subject = "[HOH] อ่านอีเมล Booking.com ไม่สำเร็จ " + failures.length + " ฉบับ";
  } else if (news.length === 1) {
    subject = "[HOH] จองใหม่ " + (firstDate ? "— เข้า " + fmtThaiYMD_(firstDate) : "— อีเมลไม่ระบุวันเข้า");
  } else {
    subject = "[HOH] จองใหม่ " + news.length + " รายการ" + (firstDate ? " — เข้าวันแรก " + fmtThaiYMD_(firstDate) : "");
  }

  var L = [];
  if (news.length) {
    L.push("มีการจองใหม่จาก Booking.com " + news.length + " รายการ — บันทึกลงชีตแล้ว");
    L.push("");
    news.forEach(function (b) {
      if (isYMD_(b.checkin)) {
        var line = "• เข้า " + fmtThaiYMD_(b.checkin);
        if (isYMD_(b.checkout)) line += " → ออก " + fmtThaiYMD_(b.checkout) + " (" + nightsBetween_(b.checkin, b.checkout) + " คืน)";
        else line += " → ออก (อีเมลไม่ระบุวันออก)";
        L.push(line);
      } else {
        L.push("• อีเมลไม่ระบุวันเข้า — เปิดหลังบ้านเติมให้ด้วย");
      }
      L.push("   " + (b.name ? b.name : "(ยังไม่ทราบชื่อ)") + " · #" + b.id);
    });
  }

  var stayLine = function (c) {
    var bits = [(c.name ? c.name : "(ยังไม่ทราบชื่อ)") + " · #" + c.id];
    if (isYMD_(c.checkin)) bits.push("เข้า " + fmtThaiYMD_(c.checkin) + (isYMD_(c.checkout) ? " → ออก " + fmtThaiYMD_(c.checkout) : ""));
    if (c.room_no) bits.push("ห้อง " + c.room_no);
    return "• " + bits.join(" · ");
  };
  if (realCancels.length) {
    if (L.length) L.push("");
    L.push("Booking.com แจ้งยกเลิก " + realCancels.length + " รายการ — เปลี่ยนสถานะเป็นยกเลิกแล้ว ห้องกลับมาขายได้:");
    realCancels.forEach(function (c) { L.push(stayLine(c)); });
  }
  if (cancelReqs.length) {
    if (L.length) L.push("");
    L.push("มีอีเมลเรื่องขอยกเลิก " + cancelReqs.length + " รายการ — ระบบยังไม่ได้ยกเลิกให้ เปิด Extranet ตรวจและตอบแขก:");
    cancelReqs.forEach(function (c) { L.push(stayLine(c)); });
  }
  if (mods.length) {
    if (L.length) L.push("");
    L.push("Booking.com แจ้งแก้ไขการจอง " + mods.length + " รายการ — ระบบไม่ได้เปลี่ยนวันหรือห้องให้ เปิด Extranet ตรวจแล้วแก้ในหลังบ้าน:");
    mods.forEach(function (c) { L.push(stayLine(c) + (c.mailDates ? " · " + c.mailDates : "")); });
  }

  if (failures.length) {
    if (L.length) L.push("");
    L.push("อ่านอีเมลไม่สำเร็จ " + failures.length + " ฉบับ — บันทึกไว้ในชีตให้ตรวจเอง:");
    failures.slice(0, 5).forEach(function (f) { L.push("• " + (f.subject || "(ไม่มีหัวข้อ)")); });
    if (failures.length > 5) L.push("...และอีก " + (failures.length - 5) + " ฉบับ");
  }

  L.push("");
  L.push("เปิดหลังบ้าน: https://houseofhappinessbangkok.com/admin/");

  return { subject: subject, body: L.join("\n") };
}

/** ส่งแจ้งเตือนเข้าอีเมลเจ้าของ (บัญชีเดียวกับที่ติดตั้งสคริปต์) */
function notifyNewBookings_(news, failures, cancels, mods) {
  var notice = buildNewBookingNotice_(news, failures, cancels, mods);
  if (!notice) return false;
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), notice.subject, notice.body);
  return true;
}

/**
 * สแกนอีเมลเก่าย้อนหลัง 365 วันเพื่อซ่อมรายการ Booking.com ที่ข้อมูลไม่ครบ
 * - ต้องกด Run เองเท่านั้น (ไม่มี Trigger)
 * - เติมเฉพาะช่องว่างและไม่สร้างแถวใหม่ ไม่ทับค่าที่พนักงานแก้ไว้
 * - ไม่ติด/ลบ label และไม่เปลี่ยนสถานะยกเลิก
 */
function repairIncompleteBookingsFromEmails() {
  var rows = readAll_();
  var pending = {};
  rows.forEach(function (row) {
    var resNo = String(row.id || "").replace(/\D/g, "");
    if (resNo && !/ยกเลิก/.test(row.status) && !isBookingComplete_(row)) pending[resNo] = row;
  });

  var summary = { messages: 0, matched: 0, updatedBookings: 0, filledFields: 0 };
  var threads = GmailApp.search('from:(booking.com) newer_than:365d', 0, 500);
  threads.forEach(function (thread) {
    thread.getMessages().forEach(function (msg) {
      summary.messages++;
      if (typeof msg.getFrom === "function" && !isBookingSender_(msg.getFrom())) return;
      var parsed = parseBookingEmail_(msg.getSubject() || "", msg.getPlainBody() || "");
      var row = parsed.reservationNo ? pending[parsed.reservationNo] : null;
      if (!row || parsed.type === "cancel") return;
      summary.matched++;
      var filled = backfillBooking_(row, parsed);
      if (!filled.length) return;
      summary.updatedBookings++;
      summary.filledFields += filled.length;
      var status = isBookingComplete_(row) && /รอเติม/.test(row.status) ? "ยืนยันแล้ว" : (row.status || "ยืนยันแล้ว");
      setStatus_(row._rowIndex, status, "ซ่อมข้อมูลจากอีเมลเก่า " + fmtDate_(msg.getDate()) + " (เติม: " + filled.join(", ") + ")");
      row.status = status;
    });
  });
  Logger.log(JSON.stringify(summary));
  return summary;
}

function backfillBooking_(row, parsed) {
  var sh = getSheet_();
  var filled = [];
  var fields = {
    name: parsed.name,
    checkin: parsed.checkin,
    checkout: parsed.checkout,
    guests: parsed.guests,
    rooms: parsed.rooms,
    amount: parsed.amount,
  };

  Object.keys(fields).forEach(function (key) {
    var value = fields[key];
    if (!value || asText_(row[key])) return;
    sh.getRange(row._rowIndex, HEADERS.indexOf(key) + 1).setValue(value);
    row[key] = String(value);
    filled.push(key);
  });

  if (!asText_(row.nights) && /^\d{4}-\d{2}-\d{2}$/.test(row.checkin) && /^\d{4}-\d{2}-\d{2}$/.test(row.checkout)) {
    var nights = Math.round((new Date(row.checkout) - new Date(row.checkin)) / 86400000);
    if (nights > 0) {
      sh.getRange(row._rowIndex, HEADERS.indexOf("nights") + 1).setValue(nights);
      row.nights = String(nights);
      filled.push("nights");
    }
  }
  return filled;
}

function isBookingComplete_(row) {
  return !!(asText_(row.name) && /^\d{4}-\d{2}-\d{2}$/.test(asText_(row.checkin)) && /^\d{4}-\d{2}-\d{2}$/.test(asText_(row.checkout)));
}

// หาแถวจากเลขที่จองแบบเทียบเฉพาะตัวเลข (id ในชีตอาจมี prefix BDC- หรือรูปแบบต่างกัน)
function findByResNo_(resNo) {
  var digits = String(resNo).replace(/\D/g, "");
  if (!digits) return null;
  var rows = readAll_();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id || "").replace(/\D/g, "") === digits) return rows[i];
  }
  return null;
}

/* ═══ อีเมลสรุปรายวัน "เช็คอินวันนี้/พรุ่งนี้" (Reservations with today's or tomorrow's arrival date) ═══ */

function isArrivalsDigest_(subject) {
  return /arrival date for|reservations? with today|เช็คอินในวันนี้และวันพรุ่งนี้|กำหนดเช็คอินใน/i.test(String(subject || ""));
}

/**
 * อ่านตาราง HTML ในอีเมลสรุปเช็คอิน: เลขจอง | ชื่อผู้เข้าพัก | วันเช็คอิน | วันเช็คเอาท์
 * - แถวที่มีในชีตแล้ว → เติมเฉพาะช่องที่ว่าง (backfillBooking_) ไม่ทับข้อมูลที่กรอกมือ
 * - แถวที่ไม่พบ → เพิ่มใหม่ กันการจองตกหล่น
 * อีเมลนี้มาทุกวัน — รันซ้ำได้ ไม่บันทึก/ไม่แก้ซ้ำ
 */
function importArrivalRows_(html, created) {
  var byDigits = {};
  readAll_().forEach(function (r) {
    var d = String(r.id || "").replace(/\D/g, "");
    if (d.length >= 6) byDigits[d] = r;
  });
  var strip = function (s) {
    return String(s || "")
      .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div)>/gi, "\n").replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"')
      .replace(/[ \t]+/g, " ").trim();
  };
  var count = 0;
  var addedNow = {};
  var rowRe = /<tr[\s>][\s\S]*?<\/tr>/gi, trm;
  while ((trm = rowRe.exec(html))) {
    var tds = [], tdRe = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi, m;
    while ((m = tdRe.exec(trm[0]))) tds.push(strip(m[1]));
    if (tds.length < 4) continue;
    var resNo = (tds[0].match(/\d{9,13}/) || [""])[0];
    if (!resNo) continue; // แถวหัวตาราง / แถว layout อื่น ๆ
    // เซลล์ชื่อ: บรรทัดแรก = ชื่อแขก บรรทัดถัดไป = คำขอพิเศษ (เช่น ขอเช็คอินเช้า)
    var cellLines = tds[1].split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
    var name = cellLines[0] || "";
    var guestNote = cellLines.slice(1).join(" ").replace(/\s+/g, " ").trim().slice(0, 300);
    var ci = parseDate_(tds[2]), co = parseDate_(tds[3]);
    if (!name && !ci && !co) continue;

    // การจองหลายห้องอาจถูกเขียนซ้ำหลายแถวในอีเมลฉบับเดียว — แถวที่เพิ่งเพิ่มไปแล้วต้องไม่ถูกเพิ่มซ้ำ
    if (addedNow[resNo]) continue;
    var row = byDigits[resNo];
    if (!row) {
      addedNow[resNo] = true;
      appendBooking_({
        id: "BDC-" + resNo, source: "Booking.com", name: name,
        checkin: ci, checkout: co, status: "ยืนยันแล้ว",
        note: "จากอีเมลสรุปเช็คอินวันนี้/พรุ่งนี้" + (guestNote ? " | คำขอแขก: " + guestNote : ""),
      });
      if (created) created.push({ kind: "new", id: "BDC-" + resNo, name: name, checkin: ci, checkout: co });
      count++;
      continue;
    }
    var filled = backfillBooking_(row, { name: name, checkin: ci, checkout: co });
    // คำขอแขกสำคัญกับการเตรียมห้อง — เพิ่มลงโน้ตแม้ช่องอื่นครบแล้ว (กันซ้ำด้วยข้อความช่วงแรก)
    var noteAdd = guestNote && String(row.note || "").indexOf(guestNote.slice(0, 40)) < 0
      ? "คำขอแขก: " + guestNote : "";
    if (!filled.length && !noteAdd) continue;
    var status = isBookingComplete_(row) && /รอเติม/.test(row.status) ? "ยืนยันแล้ว" : (row.status || "ยืนยันแล้ว");
    var extra = filled.length ? "เติมจากอีเมลสรุปเช็คอิน (เติม: " + filled.join(", ") + ")" : "";
    setStatus_(row._rowIndex, status, [extra, noteAdd].filter(Boolean).join(" | "));
    row.status = status;
    row.note = String(row.note || "") + (noteAdd ? " | " + noteAdd : "");
    count++;
  }
  return count;
}

/** รันมือ 1 ครั้งหลังอัปเดตสคริปต์: ไล่อีเมลสรุปเช็คอินย้อนหลัง 30 วันมาเติมข้อมูล
 *  (รวมอีเมลที่ติดป้าย HOH-บันทึกแล้ว ที่สคริปต์รุ่นก่อนข้ามไปโดยไม่ได้อ่าน) */
function importArrivalDigests() {
  var threads = GmailApp.search('from:booking.com subject:(arrival OR "เช็คอิน") newer_than:30d', 0, 60);
  var total = 0;
  threads.forEach(function (thread) {
    thread.getMessages().forEach(function (msg) {
      if (!isArrivalsDigest_(msg.getSubject() || "")) return;
      if (typeof msg.getFrom === "function" && !isBookingSender_(msg.getFrom())) return;
      total += importArrivalRows_(msg.getBody() || msg.getPlainBody() || "") || 0;
    });
  });
  Logger.log("เติม/เพิ่มข้อมูลจากอีเมลสรุปเช็คอิน " + total + " รายการ");
  return total;
}

/* ═══════════════ สรุปงานส่งอีเมลทุกเช้า ═══════════════ */

function bahtNum_(v) {
  var n = Number(String(v == null ? "" : v).replace(/[^\d.]/g, ""));
  return isNaN(n) ? 0 : n;
}

function fmtBaht_(n) {
  var neg = n < 0;
  var s = Math.abs(Math.round(n)).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-฿" : "฿") + s;
}

/** ดึงข้อมูลจริงจากหลังบ้าน (/api/data) ด้วยรหัสเจ้าของใน Script Properties ชื่อ ADMIN_KEY
 *  คืน null เมื่อยังไม่ได้ตั้งรหัส หรือดึงไม่สำเร็จ — ผู้เรียกต้องมีทางสำรอง */
function loadLiveData_() {
  try {
    var key = PropertiesService.getScriptProperties().getProperty("ADMIN_KEY");
    if (!key) return null;
    var res = UrlFetchApp.fetch(SITE_URL + "/api/data", { headers: { "x-admin-key": key }, muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) { console.log("ดึงข้อมูลหลังบ้านไม่ได้ HTTP " + res.getResponseCode()); return null; }
    var d = JSON.parse(res.getContentText());
    return d && d.ok && Array.isArray(d.bookings) ? d : null;
  } catch (err) {
    console.log("ดึงข้อมูลหลังบ้านไม่ได้: " + err);
    return null;
  }
}

/**
 * ประกอบอีเมลสรุปเช้า — แยกจากการส่งจริงเพื่อให้เทสต์เรียกได้
 * fromSheet = true เมื่อใช้ข้อมูลจากชีต (ไม่มี ADMIN_KEY) → เขียนเตือนไว้บนสุดว่าตัวเลขอาจไม่ตรงกับหลังบ้าน
 */
function buildDailyDigest_(rows, rooms, expenses, today, tomorrow, title, fromSheet) {
  var isYMD = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s == null ? "" : s)); };
  var off = function (r) { return INACTIVE_RE_.test(String(r.status || "")); };
  var act = rows.filter(function (r) { return !off(r) && isYMD(r.checkin) && isYMD(r.checkout); });
  var notOut = function (r) { return !/เช็คเอาต์|checked.?out/i.test(String(r.status || "")); };
  var ci = act.filter(function (r) { return r.checkin === today && notOut(r); });
  var ciTmr = act.filter(function (r) { return r.checkin === tomorrow && notOut(r); });
  var co = act.filter(function (r) { return r.checkout === today && notOut(r); });
  var stay = act.filter(function (r) { return r.checkin <= today && today < r.checkout && notOut(r); });
  var dirty = rooms.filter(function (r) { return r.clean === "รอทำความสะอาด"; });

  // รายการข้อมูลไม่ครบ (ตรงกับแบนเนอร์เหลืองในหลังบ้าน): ขาดชื่อ หรือขาดวันเข้า/ออก
  var needFix = rows.filter(function (r) { return !off(r) && (!r.name || !isYMD(r.checkin) || !isYMD(r.checkout)); });

  // เงินเดือนนี้ — รายรับนับตามเดือนที่เช็คอิน (ตรงกับกราฟในหลังบ้าน) หักรายจ่าย
  var ym = today.slice(0, 7);
  var rev = 0, revCount = 0;
  rows.forEach(function (r) {
    if (off(r)) return;
    if (String(r.checkin).slice(0, 7) === ym && bahtNum_(r.amount) > 0) { rev += bahtNum_(r.amount); revCount++; }
  });
  var expTotal = 0, expCount = 0;
  expenses.forEach(function (x) {
    if (String(x.date).slice(0, 7) === ym) { expTotal += bahtNum_(x.amount); expCount++; }
  });
  var profit = rev - expTotal;

  var L = [];
  L.push("สรุปงาน House of Happiness — " + title);
  if (fromSheet) {
    L.push("หมายเหตุ: ตัวเลขนี้อ่านจากชีต ซึ่งไม่มีการแก้ไขที่ทำในหลังบ้าน (จัดห้อง เช็คอิน เช็คเอาต์ ยกเลิก รวมรายการซ้ำ)");
    L.push("ให้ตรงกับหลังบ้าน: Apps Script → Project Settings → Script Properties → เพิ่ม ADMIN_KEY = รหัสผ่านเจ้าของ");
  }
  L.push("");
  // คำขอพิเศษของแขก (จากอีเมลสรุปเช็คอิน) — โชว์ต่อท้ายชื่อให้เตรียมตัวถูก
  var guestReq = function (r) {
    var m = String(r.note || "").match(/คำขอแขก:[^|]*/);
    return m ? " | ⚠ " + m[0].trim() : "";
  };
  L.push("== งานวันนี้ ==");
  L.push("เช็คอินวันนี้: " + ci.length + " รายการ");
  ci.forEach(function (r) { L.push("  - " + (r.name || "(รอเติมชื่อ)") + (r.room_no ? " | ห้อง " + r.room_no : " | ยังไม่จัดห้อง") + " | " + r.source + guestReq(r)); });
  L.push("เช็คเอาต์วันนี้: " + co.length + " รายการ");
  co.forEach(function (r) { L.push("  - " + (r.name || "(รอเติมชื่อ)") + (r.room_no ? " | ห้อง " + r.room_no : "")); });
  L.push("กำลังเข้าพักคืนนี้: " + stay.length + " ห้อง");
  L.push("ห้องรอทำความสะอาด: " + (dirty.length ? dirty.map(function (r) { return r.room; }).join(", ") : "ไม่มี"));
  L.push("");
  L.push("== เตรียมพรุ่งนี้ ==");
  L.push("เช็คอินพรุ่งนี้: " + ciTmr.length + " รายการ" + (ciTmr.length ? " — จัดห้อง/สั่งแม่บ้านล่วงหน้าได้เลย" : ""));
  ciTmr.forEach(function (r) { L.push("  - " + (r.name || "(รอเติมชื่อ)") + (r.room_no ? " | ห้อง " + r.room_no : " | ยังไม่จัดห้อง") + " | " + r.source + guestReq(r)); });
  L.push("");
  L.push("== เงินเดือนนี้ (" + ym + ") ==");
  L.push("รายรับตามยอดจอง: " + fmtBaht_(rev) + (revCount ? " (" + revCount + " การจอง)" : " — ยังไม่มีการจองที่ใส่ยอดเงิน"));
  L.push("รายจ่าย: " + fmtBaht_(expTotal) + (expCount ? " (" + expCount + " รายการ)" : ""));
  L.push("กำไร: " + fmtBaht_(profit));
  if (needFix.length) {
    L.push("");
    L.push("== ข้อมูลค้าง ==");
    L.push("รายการรอเติมข้อมูล (ชื่อ/วันที่): " + needFix.length + " รายการ — เปิดหลังบ้านแตะแบนเนอร์เหลือง เทียบกับแอป Pulse");
    needFix.slice(0, 8).forEach(function (r) {
      L.push("  - #" + r.id + (isYMD(r.checkin) ? " เข้า " + r.checkin : " (ไม่ทราบวันเข้า)") + (isYMD(r.checkout) ? "" : " ขาดวันออก") + (r.name ? "" : " ขาดชื่อ"));
    });
    if (needFix.length > 8) L.push("  ...และอีก " + (needFix.length - 8) + " รายการ");
  }
  L.push("");
  L.push("เปิดหลังบ้าน: " + SITE_URL + "/admin/");

  return {
    subject: "[HOH] เช็คอิน " + ci.length + " · เช็คเอาต์ " + co.length + " · พัก " + stay.length + " ห้อง · พรุ่งนี้ " + ciTmr.length + (needFix.length ? " · ค้างเติม " + needFix.length : ""),
    body: L.join("\n"),
  };
}

/** ส่งสรุปงาน + เงินเดือนนี้ เข้าอีเมลเจ้าของ (Trigger เรียกทุกเช้า ~08:00)
 *  ใช้ข้อมูลจริงจากหลังบ้านเมื่อตั้ง ADMIN_KEY ไว้ — ตั้งแต่ย้ายไปฐานข้อมูล การจัดห้อง/เช็คอิน/ยกเลิกในหลังบ้านไม่ได้เขียนกลับมาที่ชีต
 *  ถ้าไม่ได้ตั้ง หรือดึงไม่สำเร็จ ใช้ชีตแทนและเขียนเตือนไว้ในอีเมล */
/** ปลายทางของอีเมลสรุปตอนเช้า (v12): ตั้งได้ที่ Script Properties ชื่อ DIGEST_TO
 *  ใส่ได้หลายอีเมล คั่นด้วยจุลภาค · ไม่ตั้ง หรือตั้งผิดรูปแบบทั้งหมด = ส่งเข้าบัญชีที่ติดตั้งสคริปต์ตามเดิม
 *  เก็บไว้ใน Script Properties ไม่ใส่ในโค้ด — วางโค้ดใหม่ทับแล้วค่าไม่หาย และอีเมลไม่ติดไปกับไฟล์โค้ด */
function digestTo_() {
  var raw = "";
  try { raw = String(PropertiesService.getScriptProperties().getProperty("DIGEST_TO") || ""); } catch (err) { /* ไม่มีสิทธิ์อ่าน → ใช้ค่าเดิม */ }
  var list = raw.split(/[,;\s]+/).map(function (s) { return s.trim(); }).filter(function (s) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s); });
  return { to: list.length ? list.join(",") : Session.getEffectiveUser().getEmail(), set: !!raw.trim(), valid: list.length > 0 };
}
function dailyDigest() {
  var tz = "Asia/Bangkok";
  var today = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  var tomorrow = Utilities.formatDate(new Date(Date.now() + 86400000), tz, "yyyy-MM-dd");
  var live = loadLiveData_();
  var notice = buildDailyDigest_(
    live ? live.bookings : readAll_(),
    live ? (live.rooms || []) : readRooms_(),
    live ? (live.expenses || []) : readExpenses_(),
    today, tomorrow,
    Utilities.formatDate(new Date(), tz, "d MMM yyyy"),
    !live
  );
  MailApp.sendEmail(digestTo_().to, notice.subject, notice.body);
}

/* ── ตัวช่วยสกัดข้อมูลจากเนื้ออีเมล (รองรับไทย/อังกฤษหลายรูปแบบ) ── */

function parseBookingEmail_(subject, body) {
  var cleanSubject = normalizeEmailText_(subject);
  var text = normalizeEmailText_(cleanSubject + "\n" + (body || ""));
  var type = "";

  // ให้ยกเลิกมีลำดับสูงสุด เพราะหัวข้อบางแบบมีทั้ง "booking" และ "cancelled"
  // แต่หัวข้อที่เป็น "คำขอ/นโยบาย/โปรโมชั่น" เรื่องการยกเลิก ไม่ใช่การยกเลิกจริง → cancel-request (ไม่เปลี่ยนสถานะ)
  if (/cancel(?:led|lation)?|ยกเลิก/i.test(cleanSubject)) type = isCancelRequestSubject_(cleanSubject) ? "cancel-request" : "cancel";
  else if (/modif(?:ied|ication)?|booking changed|reservation changed|change(?:d)?\s+(?:to\s+)?(?:booking|reservation)|เปลี่ยนแปลง|ปรับเปลี่ยน|แก้ไข/i.test(cleanSubject)) type = "modify";
  else if (/new booking|new reservation|reservation confirmed|booking confirmation|การจองใหม่|คุณมีการจองใหม่|ยืนยันการจอง/i.test(cleanSubject)) type = "new";

  var dates = extractDates_(text);
  // วันออกต้องอยู่หลังวันเข้า — ถ้าไม่ใช่ แปลว่าอ่านผิดบรรทัด ทิ้งวันออกให้คนเติมเอง ดีกว่าบันทึกการจอง 0 คืน
  if (dates.checkin && dates.checkout && dates.checkout <= dates.checkin) dates.checkout = "";
  var fromSubject = false;
  if (type === "new" && !dates.checkin) {
    var subjectDate = findAnyDate_(cleanSubject);
    if (subjectDate) {
      dates.checkin = subjectDate;
      fromSubject = true;
    }
  }

  return {
    type: type,
    reservationNo: extractReservationNo_(text),
    name: extractGuestName_(text),
    checkin: dates.checkin,
    checkout: dates.checkout,
    guests: extractGuests_(text),
    rooms: extractRooms_(text),
    amount: extractAmount_(text),
    checkinFromSubject: fromSubject,
  };
}

function isCancelRequestSubject_(subject) {
  return /request|wants? to|would like|asking|asks|free cancel|waive|polic(?:y|ies)|\bfees?\b|reminder|reduce|fewer|avoid|how to|tips|คำขอ|ขอยกเลิก|ต้องการยกเลิก|อยากยกเลิก|นโยบาย|ค่าธรรมเนียม|ยกเลิกฟรี|ลดการยกเลิก|ลดอัตรา|วิธี/i.test(String(subject || ""));
}

function normalizeEmailText_(text) {
  return String(text == null ? "" : text)
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\u00A0/g, " ")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map(function (line) { return line.replace(/[ \t]+/g, " ").trim(); })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractReservationNo_(text) {
  var s = String(text || "");
  // เลขจองต้องเป็นเลขติดกัน 9-13 หลัก (หรือแบ่งกลุ่มด้วยช่องว่าง/จุด/ขีด) ในบรรทัดเดียวกับป้าย หรือบรรทัดถัดไปทันที
  // เดิมยอมให้กินข้ามบรรทัด → "Booking number: 6403247101" ตามด้วยบรรทัด "14 August" ถูกอ่านเป็น 640324710114
  // เลขจองผิด = อีเมลยกเลิกจับคู่ไม่ได้ และเกิดรายการซ้ำ
  var re = /(?:reservation(?:\s+(?:number|no\.?))?|booking(?:\s+(?:number|no\.?))?|confirmation(?:\s+(?:number|no\.?))?|หมายเลขการจอง|เลขที่การจอง|รหัสการจอง)[ \t]*[:#：-]?[ \t]*\n?[ \t]*(\d{9,13}(?!\d)|\d{3,4}(?:[ .-]\d{3,4}){2,3}(?!\d))/gi;
  var m;
  while ((m = re.exec(s)) !== null) {
    var labeled = m[1].replace(/\D/g, "");
    if (labeled.length >= 9 && labeled.length <= 13) return labeled;
  }

  // fallback เฉพาะหัวข้ออีเมล เพื่อลดการหยิบเบอร์โทร/ยอดเงิน 10 หลักจากเนื้อหา
  var subject = s.split("\n")[0];
  m = subject.match(/(?:^|\D)(\d{9,13})(?:\D|$)/);
  return m ? m[1] : "";
}

function extractGuestName_(text) {
  var m = String(text).match(/(?:guest name|booker|booked by|ชื่อผู้เข้าพัก|ชื่อผู้จอง|ชื่อลูกค้า)\s*[:：-]?\s*([^\n\r|]{2,100})/i);
  if (!m) return "";
  var name = m[1]
    .replace(/\s+(?:check[\s-]?(?:in|out)|arrival|departure|เช[็๊]กอิน|เช[็๊]กเอา(?:ต์|ท์)).*$/i, "")
    .trim();
  // ช่องชื่อว่าง แล้วบรรทัดถัดไปเป็นป้ายอื่น ("Check-in: Friday, 14 August") → นั่นไม่ใช่ชื่อแขก
  if (/[:：]/.test(name)) return "";
  if (/^(?:check[\s-]?(?:in|out)|arrival|departure)(?:\s|$)/i.test(name)) return "";
  if (/^(?:เช[็๊]ก(?:อิน|เอา)|วันที่|จำนวน|ราคา|หมายเลข)/.test(name)) return "";
  return name;
}

function extractGuests_(text) {
  var s = String(text);
  // เลขที่ตามด้วยชื่อเดือนและปี คือวันที่ ไม่ใช่จำนวนคน ("ผู้เข้าพัก 10 สิงหาคม 2026")
  var notDate = "(?!\\d)(?![ \\t]*[A-Za-zก-๙.]+[ \\t]+(?:(?:ค|พ)\\.?ศ\\.?[ \\t]*)?\\d{4})";
  var m = s.match(new RegExp("(?:number of guests|guests?|adults?|จำนวนผู้เข้าพัก|ผู้เข้าพัก|ผู้ใหญ่)[ \\t]*[:：-]?[ \\t]*(\\d+)" + notDate, "i"));
  if (!m) m = s.match(/(\d+)[ \t]*(?:adults?|guests?|ผู้ใหญ่|ผู้เข้าพัก|ท่าน)(?:\b|$)/i);
  if (!m) return "";
  // เลขเกิน 20 ไม่ใช่จำนวนคนของการจองเดียว (ปี / เลขห้อง) → ถือว่าอ่านไม่ได้
  var n = Number(m[1]);
  return n >= 1 && n <= MAX_GUESTS_PER_BOOKING ? String(n) : "";
}

function extractRooms_(text) {
  var s = String(text);
  var m = s.match(/(?:number of rooms|rooms?|units?|จำนวนห้อง|ห้องพัก)[ \t]*[:：-]?[ \t]*(\d+)/i);
  if (!m) m = s.match(/(\d+)[ \t]*(?:rooms?|units?|ห้อง)(?:\b|$)/i);
  // ที่พักมี 15 ห้อง — เลขเกิน 5 แทบแน่นอนว่าเป็นเลขห้อง ("Room 701") หรือปี ไม่ใช่จำนวนห้อง
  // ถ้าปล่อยผ่าน การจองเดียวจะกันห้องว่างบนเว็บทั้งตึก → ถือว่าอ่านไม่ได้ ให้คนเติมเอง
  if (!m) return "";
  var n = Number(m[1]);
  return n >= 1 && n <= MAX_ROOMS_PER_BOOKING ? String(n) : "";
}

function extractAmount_(text) {
  var m = String(text).match(/(?:total(?:\s+price)?|booking total|price|ราคารวม|ยอดรวม|ยอดชำระ)\s*[:：-]?\s*(?:THB|฿)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:THB|฿)?/i);
  // ต้องขึ้นต้นด้วยตัวเลข — เดิม "Total, including taxes" ถูกอ่านเป็นยอดเงิน "," แล้วกันไม่ให้ยอดจริงถูกเติมทีหลัง
  return m ? m[1] : "";
}

function extractDates_(text) {
  var s = String(text);
  var ci = matchDate_(s, /(?:check[\s-]?in|arrival(?:\s+date)?|เช็คอิน|เช็กอิน|วันที่เช็คอิน|วันที่เช็กอิน|วันเข้าพัก)\s*[:：-]?\s*([^\n\r]{4,100})/gi);
  var co = matchDate_(s, /(?:check[\s-]?out|departure(?:\s+date)?|เช็คเอาต์|เช็คเอาท์|เช็กเอาต์|เช็กเอาท์|วันที่ออก|วันออก)\s*[:：-]?\s*([^\n\r]{4,100})/gi);

  // รูปแบบบรรทัดเดียว เช่น "Stay: 15 August 2026 - 17 August 2026"
  if (!ci || !co) {
    var range = s.match(/(?:stay|booking dates?|reservation dates?|ระยะเวลาเข้าพัก|ช่วงเข้าพัก|วันที่เข้าพัก)\s*[:：-]?\s*([^\n\r]{8,180})/i);
    if (range) {
      var found = findDateTokens_(range[1]);
      if (!ci && found.length > 0) ci = found[0];
      if (!co && found.length > 1) co = found[1];
    }
  }
  return { checkin: ci, checkout: co };
}

// ไล่ทุกจุดที่เจอป้าย แล้วใช้จุดแรกที่ตามด้วยวันที่จริง
// เดิมดูแค่จุดแรก → "Check-in time: from 14:00" ที่อยู่ก่อนบรรทัดวันที่ ทำให้อ่านวันเข้าไม่ได้ทั้งฉบับ
function matchDate_(text, re) {
  var m;
  re.lastIndex = 0;
  while ((m = re.exec(text)) !== null) {
    var value = parseDate_(m[1]);
    if (value) return value;
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  return "";
}

function findDateTokens_(text) {
  var s = String(text || "");
  var patterns = [
    /\d{4}-\d{1,2}-\d{1,2}/g,
    /\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4}/g,
    /\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-zก-๙.]+\s+(?:(?:ค|พ)\.?ศ\.?\s*)?\d{4}/gi,
    /[A-Za-z]+\s+\d{1,2}(?:st|nd|rd|th)?[,]?\s+\d{4}/gi,
  ];
  var hits = [];
  patterns.forEach(function (re) {
    var m;
    while ((m = re.exec(s)) !== null) {
      var value = parseDate_(m[0]);
      if (value) hits.push({ index: m.index, value: value });
    }
  });
  hits.sort(function (a, b) { return a.index - b.index; });
  var result = [];
  hits.forEach(function (hit) {
    if (result.indexOf(hit.value) < 0) result.push(hit.value);
  });
  return result;
}

// แปลงวันที่หลายรูปแบบเป็น YYYY-MM-DD พร้อมตรวจว่าวันนั้นมีอยู่จริง
function parseDate_(value) {
  var s = normalizeEmailText_(value).replace(/,/g, " ");
  var m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return validYmd_(Number(m[1]), Number(m[2]), Number(m[3]));

  m = s.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
  if (m) return validYmd_(normalYear_(Number(m[3])), Number(m[2]), Number(m[1]));

  m = s.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-zก-๙.]+)\s+(?:(?:ค|พ)\.?ศ\.?\s*)?(\d{4})/i);
  if (m) {
    var month = monthNumber_(m[2]);
    return month ? validYmd_(normalYear_(Number(m[3])), month, Number(m[1])) : "";
  }

  m = s.match(/([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?\s+(\d{4})/i);
  if (m) {
    var monthFirst = monthNumber_(m[1]);
    return monthFirst ? validYmd_(normalYear_(Number(m[3])), monthFirst, Number(m[2])) : "";
  }
  return "";
}

function monthNumber_(name) {
  var months = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
    sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
    "มค": 1, "กพ": 2, "มีค": 3, "เมย": 4, "พค": 5, "มิย": 6,
    "กค": 7, "สค": 8, "กย": 9, "ตค": 10, "พย": 11, "ธค": 12,
    "มกราคม": 1, "กุมภาพันธ์": 2, "มีนาคม": 3, "เมษายน": 4, "พฤษภาคม": 5, "มิถุนายน": 6,
    "กรกฎาคม": 7, "สิงหาคม": 8, "กันยายน": 9, "ตุลาคม": 10, "พฤศจิกายน": 11, "ธันวาคม": 12,
  };
  var key = String(name || "").toLowerCase().replace(/\./g, "");
  return months[key] || months[key.slice(0, 3)] || 0;
}

function normalYear_(year) {
  return year > 2400 ? year - 543 : year;
}

function validYmd_(year, month, day) {
  if (year < 2000 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return "";
  var d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return "";
  return year + "-" + pad2_(month) + "-" + pad2_(day);
}

// หาเฉพาะวันที่ในหัวข้ออีเมล ใช้เป็น check-in แบบคาดการณ์เมื่อไม่มี label
function findAnyDate_(text) {
  var found = findDateTokens_(text);
  return found.length ? found[0] : "";
}

function pad2_(n) { return (n < 10 ? "0" : "") + n; }
function fmtDate_(d) { return Utilities.formatDate(d, "Asia/Bangkok", "yyyy-MM-dd HH:mm"); }

/* ═══════════════ ติดตั้ง Trigger (รันครั้งเดียว) ═══════════════ */

/** รันฟังก์ชันนี้ 1 ครั้งจากเมนู Run:
 *  - สแกนอีเมล Booking.com ทุก 30 นาที
 *  - ส่งสรุปงานเข้าอีเมลทุกเช้า ~07:00 ±15 นาที (DIGEST_HOUR · ตั้ง timezone โปรเจกต์เป็น Bangkok ก่อน)
 *    Project Settings ⚙️ → Time zone → (GMT+07:00) Bangkok)
 */
function setupTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var h = t.getHandlerFunction();
    if (h === "scanBookingEmails" || h === "dailyDigest" || h === "monthlyBackup") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("scanBookingEmails").timeBased().everyMinutes(30).create();
  // nearMinute(0) = ส่งราว ๆ ต้นชั่วโมง (±15 นาที) ไม่ใช่สุ่มทั้งชั่วโมงเหมือนเดิม
  ScriptApp.newTrigger("dailyDigest").timeBased().everyDays(1).atHour(DIGEST_HOUR).nearMinute(0).create();
  // สำรองข้อมูลทั้งระบบทุกวันที่ 1 เวลา ~9 โมง (ต้องตั้ง ADMIN_KEY ใน Script Properties ก่อน — ดู SETUP.md v10)
  ScriptApp.newTrigger("monthlyBackup").timeBased().onMonthDay(1).atHour(9).create();
}

/* ═══ v10: สำรองข้อมูลรายเดือนจากฐานข้อมูลจริง (/api/data) → Google Drive + อีเมล ═══
 * ทำไมไม่ใช้ชีต: ตั้งแต่ย้ายไป Postgres การแก้ในหลังบ้าน (จัดห้อง เช็คอิน ชำระ) เขียนลงฐานข้อมูลอย่างเดียว
 * ชีตจึงไม่ครบ — ตัวสำรองต้องดึงจาก /api/data ด้วยรหัสเจ้าของ
 * ตั้งค่า: Apps Script → ⚙️ Project Settings → Script Properties → เพิ่ม ADMIN_KEY = รหัสผ่านเจ้าของของหน้า /admin
 * ผลลัพธ์: โฟลเดอร์ "HOH Backups" ใน Drive มีไฟล์ CSV 3 ไฟล์ต่อเดือน (bookings / expenses / orders) + อีเมลแนบไฟล์หาเจ้าของ
 * ทดสอบ: เลือก monthlyBackup แล้วกด Run */
function monthlyBackup() {
  var key = PropertiesService.getScriptProperties().getProperty("ADMIN_KEY");
  if (!key) { console.log("ยังไม่ได้ตั้ง ADMIN_KEY ใน Script Properties — ข้ามการสำรอง"); return; }
  var res = UrlFetchApp.fetch(SITE_URL + "/api/data", { headers: { "x-admin-key": key }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) { console.log("ดึงข้อมูลไม่ได้ HTTP " + res.getResponseCode()); return; }
  var d = JSON.parse(res.getContentText());
  if (!d || !d.ok) { console.log("ข้อมูลตอบกลับไม่ถูกต้อง"); return; }
  var stamp = Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy-MM-dd");
  var csv = function (rows, cols) {
    var esc = function (v) { var s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return "\uFEFF" + [cols.join(",")].concat(rows.map(function (r) { return cols.map(function (c) { return esc(r[c]); }).join(","); })).join("\n");
  };
  var files = [
    ["hoh-bookings-" + stamp + ".csv", csv(d.bookings || [], ["id", "source", "name", "checkin", "checkout", "nights", "guests", "rooms", "phone", "amount", "status", "note", "created", "room_no", "paid", "pay_status"])],
    ["hoh-expenses-" + stamp + ".csv", csv(d.expenses || [], ["id", "date", "amount", "category", "method", "vendor", "note", "created"])],
    ["hoh-orders-" + stamp + ".csv", csv(d.orders || [], ["id", "created", "name", "room", "date", "time", "items", "total", "note", "status", "paid", "lang"])],
  ];
  var folders = DriveApp.getFoldersByName("HOH Backups");
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder("HOH Backups");
  var blobs = files.map(function (f) {
    var blob = Utilities.newBlob(f[1], "text/csv", f[0]);
    folder.createFile(blob);
    return blob;
  });
  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    subject: "[HOH] สำรองข้อมูลประจำเดือน " + stamp + " — จอง " + (d.bookings || []).length + " · รายจ่าย " + (d.expenses || []).length + " · ออเดอร์ " + (d.orders || []).length,
    body: "ไฟล์สำรองจากฐานข้อมูลหลังบ้าน (เฉพาะเจ้าของ) แนบมากับอีเมลนี้ และเก็บไว้ที่ Google Drive โฟลเดอร์ HOH Backups\nเปิดด้วย Excel/Google Sheets ได้เลย (UTF-8)\n\nหลังบ้าน: https://houseofhappinessbangkok.com/admin/",
    attachments: blobs,
  });
  console.log("สำรองแล้ว " + files.map(function (f) { return f[0]; }).join(", "));
}

/** ตรวจการติดตั้ง: เลือก checkSetup แล้วกด Run จากนั้นดูผลที่แถบ Execution log ด้านล่าง
 *  อ่านอย่างเดียว ไม่แก้ชีต ไม่ส่งอีเมล ไม่แตะอีเมลใน Gmail */
function checkSetup() {
  var out = ["สคริปต์ " + SCRIPT_VERSION];
  var line = function (good, text) { out.push((good ? "✓ " : "✗ ") + text); };
  var handlers = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  var has = function (h) { return handlers.indexOf(h) >= 0; };
  line(has("scanBookingEmails"), "ตัวตั้งเวลาสแกนอีเมล Booking.com ทุก 30 นาที" + (has("scanBookingEmails") ? "" : " — ยังไม่มี ให้รัน setupTriggers 1 ครั้ง"));
  line(has("dailyDigest"), "ตัวตั้งเวลาอีเมลสรุปตอนเช้า" + (has("dailyDigest") ? " (ถ้าเพิ่งอัปจากรุ่นก่อน v13 ให้รัน setupTriggers 1 ครั้ง เพื่อย้ายไปส่งราว " + DIGEST_HOUR + ":00 น.)" : " — ยังไม่มี ให้รัน setupTriggers 1 ครั้ง"));
  line(has("monthlyBackup"), "ตัวตั้งเวลาสำรองข้อมูลรายเดือน" + (has("monthlyBackup") ? "" : " — ยังไม่มี ให้รัน setupTriggers 1 ครั้ง"));
  var stz = Session.getScriptTimeZone();
  line(stz === "Asia/Bangkok", "เขตเวลาของโปรเจกต์: " + stz + (stz === "Asia/Bangkok" ? "" : " — อีเมลสรุปจะไม่ออกตอน 8 โมง ให้ตั้งเป็น (GMT+07:00) Bangkok ที่ Project Settings"));
  out.push("  เขตเวลาของไฟล์ชีต: " + sheetTz_());
  var tokenSet = token_() !== TOKEN_PLACEHOLDER;
  line(tokenSet, tokenSet ? "รหัสลับ (TOKEN) ถูกตั้งแล้ว" : "รหัสลับ (TOKEN) ในโค้ดชุดนี้ยังเป็นค่าเริ่มต้น — ยังไม่มีผลกับเว็บจนกว่าจะ Deploy ใหม่ ถ้าจะ Deploy ใหม่ต้องใส่รหัสเดิมที่บรรทัด 15 หรือใน Script Properties ชื่อ SHEET_TOKEN ก่อน");
  var key = PropertiesService.getScriptProperties().getProperty("ADMIN_KEY");
  if (!key) {
    line(false, "ยังไม่ได้ตั้ง ADMIN_KEY ใน Script Properties — อีเมลสรุปเช้าจะอ่านจากชีต (ไม่ตรงกับหลังบ้าน) และไม่มีการสำรองข้อมูลรายเดือน");
  } else {
    var live = loadLiveData_();
    line(!!live, live ? "ADMIN_KEY ใช้ได้ — ดึงข้อมูลหลังบ้านได้ " + live.bookings.length + " การจอง" : "ตั้ง ADMIN_KEY แล้ว แต่ดึงข้อมูลหลังบ้านไม่ได้ — ตรวจว่ารหัสตรงกับรหัสผ่านเจ้าของ");
  }
  var dt = digestTo_();
  if (dt.set && !dt.valid) line(false, "DIGEST_TO ใน Script Properties ไม่ใช่อีเมลที่ถูกต้อง — อีเมลสรุปเช้าจะส่งเข้าบัญชีนี้แทน");
  out.push("  อีเมลสรุปเช้าส่งไปที่: " + dt.to + (dt.set && dt.valid ? " (ตั้งจาก DIGEST_TO)" : " (บัญชีที่ติดตั้งสคริปต์)"));
  line(!!GmailApp.getUserLabelByName(LABEL_DONE), "ป้าย Gmail \"" + LABEL_DONE + "\"");
  var waiting = GmailApp.search('from:(booking.com) newer_than:7d -label:"' + LABEL_DONE + '"', 0, 100).length;
  out.push("  อีเมล Booking.com 7 วันล่าสุดที่ยังไม่ได้อ่าน: " + waiting + " เธรด" + (waiting >= 100 ? " (หรือมากกว่า)" : ""));
  out.push("  แถวในชีต Bookings: " + Math.max(0, getSheet_().getLastRow() - 1));
  console.log(out.join("\n"));
  return out;
}

/** ทดสอบการแจ้งเตือน: กด Run แล้วควรได้อีเมล "[HOH] จองใหม่ — ..." ภายในไม่กี่วินาที
 *  ข้อมูลในอีเมลเป็นตัวอย่าง ไม่ได้บันทึกอะไรลงชีต */
function testNotifyNow() {
  var tmr = Utilities.formatDate(new Date(Date.now() + 86400000), "Asia/Bangkok", "yyyy-MM-dd");
  var out = Utilities.formatDate(new Date(Date.now() + 3 * 86400000), "Asia/Bangkok", "yyyy-MM-dd");
  var ok = notifyNewBookings_([{ id: "BDC-TEST", name: "(ทดสอบระบบ — ไม่ใช่การจองจริง)", checkin: tmr, checkout: out }], []);
  console.log(ok ? "ส่งอีเมลทดสอบแล้ว ไปที่ " + Session.getEffectiveUser().getEmail() : "ไม่ได้ส่ง");
}

/** ทดสอบด้วยมือ: รัน scanBookingEmails ทันที แล้วเปิดชีตดูผล */
function testScanNow() {
  scanBookingEmails();
}

/** รันมือ 1 ครั้ง (ถ้าชีต Rooms เดิมยังเป็น 101-115):
 *  เขียนรายชื่อห้องใหม่ตามผังจริง (REAL_ROOMS ด้านบน) ทับของเดิมทั้งแท็บ
 *  สถานะความสะอาด/โน้ตของห้องที่ชื่อตรงกันจะถูกเก็บไว้ */
function applyRealRoomList() {
  var sh = getRoomsSheet_();
  var old = {};
  readRooms_().forEach(function (r) { old[r.room] = r; });
  // ห้องที่เพิ่งเปลี่ยนชื่อ: ยกสถานะความสะอาด/โน้ตจากชื่อเก่ามาชื่อใหม่
  var oldNameOf = {};
  for (var k in ROOM_RENAMES) oldNameOf[ROOM_RENAMES[k]] = k;
  sh.clearContents();
  sh.appendRow(ROOM_HEADERS);
  sh.getRange(1, 1, 1, ROOM_HEADERS.length).setFontWeight("bold");
  for (var i = 0; i < REAL_ROOMS.length; i++) {
    var name = REAL_ROOMS[i];
    var prev = old[name] || old[oldNameOf[name]] || {};
    sh.appendRow([name, prev.clean || "สะอาด", prev.note || ""]);
  }
  // แก้ชื่อห้องในการจองเก่า (คอลัมน์ room_no) ให้ตรงชื่อใหม่ การจองไม่หายจากตาราง
  var bsh = getSheet_();
  var col = HEADERS.indexOf("room_no") + 1;
  var vals = bsh.getDataRange().getValues();
  var moved = 0;
  for (var r = 1; r < vals.length; r++) {
    var cur = asText_(vals[r][col - 1]);
    if (ROOM_RENAMES[cur]) {
      bsh.getRange(r + 1, col).setValue(ROOM_RENAMES[cur]);
      moved++;
    }
  }
  Logger.log("อัปเดตรายชื่อห้องเป็นผังจริง " + REAL_ROOMS.length + " ห้อง · แก้ชื่อห้องในการจองเก่า " + moved + " รายการ");
}

/** ซ่อมข้อมูลย้อนหลัง — รันด้วยมือ 1 ครั้งหลังอัปเดตสคริปต์เป็น v4:
 *  ไล่อีเมลที่เคยสแกนไปแล้ว (label HOH-บันทึกแล้ว) มาเติม "วันเช็คอิน"
 *  ให้แถวที่วันที่ยังว่าง โดยอ่านจากหัวข้ออีเมล (เช่น "...วันจันทร์ที่ 10 สิงหาคม ค.ศ. 2026")
 *  เติมเฉพาะช่องที่ว่างเท่านั้น ไม่ทับข้อมูลที่กรอกมือไว้แล้ว */
function repairMissingDates() {
  var threads = GmailApp.search('label:"' + LABEL_DONE + '" from:booking.com', 0, 100);
  var sh = getSheet_();
  var fixed = 0;
  threads.forEach(function (thread) {
    thread.getMessages().forEach(function (msg) {
      if (typeof msg.getFrom === "function" && !isBookingSender_(msg.getFrom())) return;
      var subject = msg.getSubject() || "";
      var text = subject + "\n" + (msg.getPlainBody() || "");
      var resNo = extractReservationNo_(text);
      if (!resNo) return;
      var row = findByResNo_(resNo);
      if (!row || /^\d{4}-\d{2}-\d{2}$/.test(row.checkin)) return; // ไม่มีแถว หรือมีวันที่แล้ว → ข้าม
      var d = extractDates_(text);
      var ciDate = d.checkin || findAnyDate_(subject);
      if (!ciDate) return;
      sh.getRange(row._rowIndex, HEADERS.indexOf("checkin") + 1).setValue(ciDate);
      if (d.checkout && !/^\d{4}-\d{2}-\d{2}$/.test(row.checkout)) {
        sh.getRange(row._rowIndex, HEADERS.indexOf("checkout") + 1).setValue(d.checkout);
      }
      var cell = sh.getRange(row._rowIndex, HEADERS.indexOf("note") + 1);
      var old = asText_(cell.getValue());
      var tag = "เติมวันเช็คอินจากหัวข้ออีเมล — ยืนยันวันจริง/วันออกใน Pulse";
      if (old.indexOf(tag) < 0) cell.setValue(old ? old + " | " + tag : tag);
      fixed++;
    });
  });
  Logger.log("เติมวันที่ให้ " + fixed + " รายการ");
}
