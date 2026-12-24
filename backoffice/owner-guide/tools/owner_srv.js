// เซิร์ฟเวอร์จำลองสำหรับถ่ายรูปคู่มือเจ้าของ — ดัดจาก staff-guide/tools/staff_srv.js: บทบาทเจ้าของ เห็นยอดเงิน รายจ่าย และบัญชีทีมงาน
// ชื่อแขก ชื่อพนักงาน อีเมล และยอดเงินเป็นข้อมูลสมมติทั้งหมด (ยอดเงินเป็นเลขตัวอย่าง ไม่ใช่ราคาห้องจริง) · การแก้ไขถูกนำไปใช้กับข้อมูลในหน่วยความจำ
// เพื่อให้ภาพหลังกดปุ่ม (เช็คอิน เช็คเอาต์ จัดห้อง) ตรงกับที่แอปจริงแสดง
// เลขจอง Booking.com ต้องยาวเท่าของจริง (BDC- ตามด้วยตัวเลข 10 หลัก) ไม่งั้นแอปจะไม่ถือว่าเป็นเลขจอง Booking.com (เครื่องมือรวมรายการซ้ำใช้ข้อนี้เลือกรายการที่เก็บ)
const http = require("http"), fs = require("fs"), path = require("path");
let MUST = false;
const ROOT = path.resolve(__dirname, "../../..");
const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const d = (o) => new Date(Date.parse(today) + o * 86400000).toISOString().slice(0, 10);
const NOS = ["701", "702", "703", "704", "705", "706", "707twin", "708twin", "709", "710", "713", "714-จองตรง", "715twin", "716", "717", "718", "งิ้ว2", "งิ้ว3"];
const DIRTY = { "705": 1, "716": 1 };
const rooms = NOS.map((r) => ({ room: r, clean: DIRTY[r] ? "รอทำความสะอาด" : "สะอาด", note: "" }));
const BDC = "Booking.com", WEB = "เว็บไซต์ (จองตรง)";
const B = (id, name, ci, co, source, st, room, extra) => Object.assign({ id, source, name, checkin: d(ci), checkout: co === null ? "" : d(co), nights: co === null ? "" : String(co - ci), guests: "2", rooms: 1, phone: "", amount: (co === null || st === "ยกเลิก") ? "" : String((co - ci) * 1000), status: st, note: "", created: "", room_no: room || "", paid: "", pay_status: "" }, extra || {});
const bookings = [
  // เข้าวันนี้: 710 พร้อมเช็คอิน · 716 ห้องยังไม่สะอาด · อีก 1 รายการยังไม่ได้จัดห้อง
  B("BDC-6000006101", "Anna Schmidt", 0, 3, BDC, "ยืนยันแล้ว", "710", { note: "คำขอแขก: Approximate time of arrival: 15:00" }),
  B("WEB-6103", "สมหญิง ตัวอย่าง", 0, 2, WEB, "ยืนยันแล้ว", "716", { phone: "081-000-0003", note: "มาถึง: 18:00–20:00" }),
  B("BDC-6000006102", "Lucas Martin", 0, 2, BDC, "ยืนยันแล้ว", ""),
  // ออกวันนี้: 703 709 ยังไม่ได้เช็คเอาต์ · 705 716 เช็คเอาต์แล้ว รอทำความสะอาด
  B("BDC-6000006090", "Mei Tanaka", -3, 0, BDC, "เข้าพักอยู่", "703"),
  B("BDC-6000006091", "Omar Haddad", -2, 0, BDC, "เข้าพักอยู่", "709"),
  B("BDC-6000006088", "Julia Novak", -2, 0, BDC, "เช็คเอาต์แล้ว", "705"),
  B("BDC-6000006089", "Tom Becker", -2, 0, BDC, "เช็คเอาต์แล้ว", "716"),
  // พักต่อ
  B("BDC-6000006070", "Ines Costa", -2, 3, BDC, "เข้าพักอยู่", "702"), B("BDC-6000006071", "Peter Olsen", -1, 2, BDC, "เข้าพักอยู่", "704"),
  B("WEB-6072", "วิชัย ตัวอย่าง", -3, 1, WEB, "เข้าพักอยู่", "706", { phone: "081-000-0006" }), B("BDC-6000006073", "Sara Lind", -1, 4, BDC, "เข้าพักอยู่", "708twin"),
  B("BDC-6000006074", "Hugo Bernard", -6, 2, BDC, "เข้าพักอยู่", "713"), B("BDC-6000006075", "Yuki Mori", -1, 3, BDC, "เข้าพักอยู่", "718"), B("BDC-6000006076", "Emma Rossi", -2, 1, BDC, "เข้าพักอยู่", "งิ้ว2"),
  // พรุ่งนี้และวันถัดไป
  B("BDC-6000006110", "Noah Fischer", 1, 4, BDC, "ยืนยันแล้ว", "705"), B("BDC-6000006111", "Lea Dubois", 1, 3, BDC, "ยืนยันแล้ว", ""),
  B("BDC-6000006112", "Nadia Rahman", 1, 3, BDC, "ยืนยันแล้ว", ""), B("M-6113", "Nadia", 1, 3, "", "ยืนยันแล้ว", "707twin"),
  B("BDC-6000006114", "Carl Jensen", 2, 5, BDC, "ยืนยันแล้ว", "701"), B("WEB-6115", "มาลี ตัวอย่าง", 3, 5, WEB, "รอยืนยัน", "", { phone: "081-000-0015" }),
  B("BDC-6000006116", "Aiko Sato", 4, 7, BDC, "ยืนยันแล้ว", "717"),
  B("BDC-6000006120", "", 5, null, BDC, "รอเติมชื่อจาก Pulse", "", { guests: "" }),
  B("BDC-6000005901", "Old Guest A", -20, -18, BDC, "ยืนยันแล้ว", ""), B("BDC-6000005902", "Old Guest B", -15, -13, BDC, "ยืนยันแล้ว", ""), B("BDC-6000005903", "Old Guest C", -12, -10, BDC, "ยืนยันแล้ว", ""),
];
const expenses = [
  { id: "EXP-1", date: d(-3), category: "ค่าน้ำค่าไฟ", note: "ค่าไฟเดือนนี้", amount: "4,200" },
  { id: "EXP-2", date: d(-2), category: "ของใช้ในห้อง", note: "สบู่ แชมพู กระดาษ", amount: "1,350" },
  { id: "EXP-3", date: d(-1), category: "ซ่อมบำรุง", note: "ล้างแอร์ 2 ห้อง", amount: "1,600" },
];
// บัญชีทีมงานตัวอย่าง (คำตอบของ /api/auth action users)
const users = [
  { id: 1, email: "mew@example.com", name: "Mew", role: "staff", active: true, must_change: false, created_at: d(-30) + "T02:00:00.000Z", last_login: today + "T01:10:00.000Z" },
  { id: 2, email: "ni@example.com", name: "Ni", role: "assistant", active: true, must_change: true, created_at: d(-2) + "T02:00:00.000Z", last_login: "" },
  { id: 3, email: "saint@example.com", name: "Saint", role: "housekeeper", active: true, must_change: false, created_at: d(-20) + "T02:00:00.000Z", last_login: d(-1) + "T23:40:00.000Z" },
];
const acct = () => ({ ok: true, users, sharedStaff: { configured: true, off: false }, owner: { email: "owner@example.com", last_login: today + "T00:30:00.000Z" }, viaEmail: true, masterChanged: true });
const orders = [
  { id: "RS-1", created: today + " 08:10", name: "Ines Costa", room: "702", date: today, time: "12:00", items: "ผัดไทย (กุ้ง) × 2 — ฿200; ชาไทย × 1 — ฿40", total: "240", note: "ไม่เผ็ด", status: "รอยืนยัน", paid: "", lang: "en", channel: "whatsapp" },
  { id: "RS-2", created: today + " 08:40", name: "Sara Lind", room: "708twin", date: today, time: "18:30", items: "ข้าวผัด (ไก่) × 1 — ฿80", total: "80", note: "", status: "ยืนยันแล้ว", paid: "", lang: "en", channel: "line" },
];
const posts = [];
function apply(j) {
  if (j.action === "update") { const b = bookings.find((x) => x.id === j.id); if (b && j.fields) Object.assign(b, j.fields); }
  if (j.action === "roomclean") { const r = rooms.find((x) => x.room === j.room); if (r) { r.clean = j.clean; if (j.note !== undefined) r.note = j.note; } }
  if (j.action === "add") bookings.push(Object.assign({ source: "", guests: "", rooms: 1, phone: "", amount: "", note: "", created: "", room_no: "", paid: "", pay_status: "" }, j, { id: j.id || "M-6200" }));
  if (j.action === "orderupdate") { const o = orders.find((x) => x.id === j.id); if (o && j.fields) Object.assign(o, j.fields); }
}
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webmanifest": "application/json", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0], json = (o) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); };
  const body = (cb) => { let s = ""; req.on("data", (c) => (s += c)); req.on("end", () => { let j = {}; try { j = JSON.parse(s || "{}"); } catch (_) {} cb(j); }); };
  if (url === "/api/data") return json({ ok: true, demo: false, today, role: "admin", me: { name: "เจ้าของ", email: "owner@example.com", role: "admin", must_change: MUST }, bookings, rooms, ical: [], expenses, orders, audit: [], activity: { days: 30, since: d(-30) + "T02:00:00.000Z", rows: [{ day: d(-1), actor: "staff", who: "Mew", kind: "checkin", n: 3, last: d(-1) + "T09:15:00.000Z" }, { day: d(-1), actor: "housekeeper", who: "Saint", kind: "clean", n: 5, last: d(-1) + "T08:00:00.000Z" }] }, sources: { db: true } });
  if (url === "/api/auth") return body((b) => { if (b.action === "users") return json(acct());
    if (b.action === "useradd") { const u = { id: users.length + 1, email: String(b.email || "").toLowerCase(), name: b.name, role: b.role || "staff", active: true, must_change: true, created_at: today + "T03:00:00.000Z", last_login: "" }; users.push(u); return json({ ok: true, id: u.id, tempPassword: "tmp-4f7k-2m9q" }); }
    if (b.action === "password") { MUST = false; return json({ ok: true }); } json({ ok: true, token: "s_owner", role: "admin", name: "เจ้าของ", must_change: MUST }); });
  if (url === "/api/update") return body((j) => { posts.push(j); apply(j); json({ ok: true, saved: true, id: j.id || "M-6200" }); });
  if (url.startsWith("/api/")) return json({ ok: true, saved: true });
  const f = path.join(ROOT, url === "/admin/" ? "admin/index.html" : url);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end("nf"); }
  res.setHeader("Content-Type", MIME[path.extname(f)] || "application/octet-stream"); res.end(fs.readFileSync(f));
});
module.exports = { server, today, posts, skipFirstLogin: () => { MUST = false; } };
