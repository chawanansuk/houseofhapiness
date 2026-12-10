// เซิร์ฟเวอร์จำลองสำหรับถ่ายรูปคู่มือแม่บ้าน — ใช้รายชื่อห้องจริงของที่พัก (ตาม REAL_ROOMS ใน apps-script.gs)
// และสถานการณ์เดียวกับภาพหน้าจอมือถือจริงที่เจ้าของส่งมา (9 ธ.ค. 2569) เลื่อนวันให้ตรงกับวันที่ถ่าย
// ไม่มีชื่อแขก (บัญชีแม่บ้านไม่เห็นชื่ออยู่แล้ว) · ไม่มีจำนวนแขก (ข้อมูลจริงส่วนใหญ่ไม่มี)
const http = require("http"), fs = require("fs"), path = require("path");
let MUST = true;
const ROOT = path.resolve(__dirname, "../../..");
const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const d = (o) => new Date(Date.parse(today) + o * 86400000).toISOString().slice(0, 10);
const NOS = ["701", "702", "703", "704", "705", "706", "707twin", "708twin", "709", "710", "713", "714-จองตรง", "715twin", "716", "717", "718", "งิ้ว2", "งิ้ว3"];
// ห้องที่แขกออกแล้ว รอทำ: 716 717 มีแขกใหม่เข้าวันนี้ (ทำก่อน เรียงตามเวลาที่แขกมาถึง) · 701 แขกพัก 9 คืน (ตรวจละเอียด)
// 703 708 = ป้ายเขียว (แขกยังพักอยู่ ขอให้ทำ) → รวมกับ 715 ที่ยังไม่เช็คเอาต์ = 8 ห้อง เกินกำลัง 5-6 ห้อง
const DIRTY = { "701": 1, "705": 1, "709": 1, "716": 1, "717": 1, "703": 1, "708twin": 1 };
const rooms = NOS.map((r) => ({ room: r, clean: DIRTY[r] ? "รอทำความสะอาด" : "สะอาด", note: "" }));
let n = 0;
const B = (room, ci, co, st, extra) => Object.assign({ id: "B" + (++n), source: "", name: "", checkin: d(ci), checkout: d(co), nights: String(co - ci), guests: "", rooms: 1, phone: "", amount: "", status: st, note: "", created: "", room_no: room, paid: "", pay_status: "" }, extra || {});
const bk = [
  // วันนี้: ออก 701 705 709 715 716 717 · เข้า 710 716 717 (715 ยังไม่ได้เช็คเอาต์)
  B("701", -9, 0, "เช็คเอาต์แล้ว"), B("705", -2, 0, "เช็คเอาต์แล้ว"), B("709", -3, 0, "เช็คเอาต์แล้ว"), B("716", -2, 0, "เช็คเอาต์แล้ว"), B("717", -2, 0, "เช็คเอาต์แล้ว"), B("715twin", -3, 0, "เข้าพักอยู่"),
  B("710", 0, 3, "ยืนยันแล้ว"), B("716", 0, 2, "ยืนยันแล้ว", { note: "คำขอแขก: Late arrival 21:00" }), B("717", 0, 2, "ยืนยันแล้ว", { note: "คำขอแขก: Approximate time of arrival: 10:00" }),
  // พักต่อ
  B("702", -2, 3, "เข้าพักอยู่"), B("703", -6, 2, "เข้าพักอยู่"), B("704", -1, 2, "เข้าพักอยู่"), B("706", -3, 1, "เข้าพักอยู่"), B("708twin", -1, 4, "เข้าพักอยู่"),
  B("713", -2, 5, "เข้าพักอยู่"), B("714-จองตรง", -4, 2, "เข้าพักอยู่"), B("718", -1, 3, "เข้าพักอยู่"), B("งิ้ว2", -2, 1, "เข้าพักอยู่"), B("งิ้ว3", -3, 2, "เข้าพักอยู่"),
  // พรุ่งนี้: ออก 706 งิ้ว2 · เข้า 705 707 งิ้ว2 (งิ้ว2 ทำก่อน)
  B("705", 1, 4, "ยืนยันแล้ว"), B("707twin", 1, 3, "ยืนยันแล้ว"), B("งิ้ว2", 1, 3, "ยืนยันแล้ว"),
  // มะรืน: ออก 703 704 714 716 717 งิ้ว3 · เข้า 701 706 715 717
  B("701", 2, 5, "ยืนยันแล้ว"), B("706", 2, 4, "ยืนยันแล้ว"), B("715twin", 2, 6, "ยืนยันแล้ว"), B("717", 2, 4, "ยืนยันแล้ว"),
  B("709", 3, 5, "ยืนยันแล้ว"), B("704", 4, 6, "ยืนยันแล้ว"), B("713", 5, 7, "ยืนยันแล้ว"),
];
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webmanifest": "application/json", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  if (url === "/api/data") { res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ ok: true, demo: false, today, role: "housekeeper", me: { name: "Thunym", email: "t@example.com", role: "housekeeper", must_change: MUST }, bookings: bk, rooms, ical: [], expenses: [], orders: [], audit: [], sources: { db: true } })); }
  if (url === "/api/auth") { res.setHeader("Content-Type", "application/json"); let body = ""; req.on("data", (c) => (body += c));
    return req.on("end", () => { const b = JSON.parse(body || "{}"); if (b.action === "password") { MUST = false; return res.end(JSON.stringify({ ok: true })); } res.end(JSON.stringify({ ok: true, token: "s_hk", role: "housekeeper", name: "Thunym", must_change: MUST })); }); }
  if (url.startsWith("/api/")) { res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ ok: true, saved: true })); }
  const f = path.join(ROOT, url === "/admin/" ? "admin/index.html" : url);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end("nf"); }
  res.setHeader("Content-Type", MIME[path.extname(f)] || "application/octet-stream"); res.end(fs.readFileSync(f));
});
module.exports = { server, today };
