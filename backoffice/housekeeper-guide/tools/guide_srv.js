// ภาพหน้าจอหน้าแม่บ้าน (ข้อมูลจำลองใกล้เคียงภาพจริงของเจ้าของ): node hk_shot.js <outdir> <prefix> [locale]
const http = require("http"), fs = require("fs"), path = require("path");
let MUST = true;
const ROLE = process.env.ROLE || "housekeeper", W = Number(process.env.W || 390);
const ROOT = "/home/user/houseofhapiness";
const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const d = (o) => new Date(Date.parse(today) + o * 86400000).toISOString().slice(0, 10);
const NOS = ["701","702","703","704","705","706","707twin","708twin","709","710","711","712","713","714","715twin","716","717","718"];
const REAL = !!process.env.REAL;
const DIRTY = REAL ? {} : { "705": 1, "709": 1, "716": 1, "712": 1 };
const rooms = NOS.map((r) => ({ room: r, clean: DIRTY[r] ? "รอทำความสะอาด" : "สะอาด", note: "" }));
let n = 0;
const B = (room, ci, co, st, extra) => Object.assign({ id: "B" + (++n), source: "", name: "", checkin: d(ci), checkout: d(co), nights: String(co - ci), guests: "2", rooms: 1, phone: "", amount: "", status: st, note: "", created: "", room_no: room, paid: "", pay_status: "" }, extra || {});
const bk = [
  B("701", -9, 0, "เข้าพักอยู่"), B("705", -2, 0, "เช็คเอาต์แล้ว"), B("709", -3, 0, "เช็คเอาต์แล้ว"), B("715twin", -2, 0, "เข้าพักอยู่"), B("716", -1, 0, "เช็คเอาต์แล้ว"),
  B("710", 0, 3, "ยืนยันแล้ว"), B("716", 0, 2, "ยืนยันแล้ว", { note: "คำขอแขก: Late arrival 21:00" }), B("717", 0, 4, "ยืนยันแล้ว"), B("709", 0, 1, "ยืนยันแล้ว"),
  B("702", -1, 1, "เข้าพักอยู่"), B("703", -6, 1, "เข้าพักอยู่"), B("704", -2, 2, "เข้าพักอยู่"), B("706", -1, 2, "เข้าพักอยู่"), B("707twin", -3, 3, "เข้าพักอยู่"),
  B("708twin", -1, 4, "เข้าพักอยู่"), B("711", -2, 5, "เข้าพักอยู่"), B("713", -1, 1, "เข้าพักอยู่"), B("714", -4, 6, "เข้าพักอยู่"),
  B("702", 1, 3, "ยืนยันแล้ว"), B("713", 1, 4, "ยืนยันแล้ว"), B("705", 2, 5, "ยืนยันแล้ว"), B("712", 3, 6, "ยืนยันแล้ว"), B("712", -7, -1, "เช็คเอาต์แล้ว"), B("718", 4, 6, "ยืนยันแล้ว"),
];
if (REAL) bk.forEach((b) => { b.guests = ""; if (b.status === "เช็คเอาต์แล้ว" && b.checkout === d(0)) b.status = "เข้าพักอยู่"; });
if (REAL) { const i = bk.findIndex((b) => b.room_no === "709" && b.checkin === d(0)); if (i >= 0) bk.splice(i, 1); }
const MIME = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".webmanifest":"application/json", ".woff2":"font/woff2", ".png":"image/png", ".svg":"image/svg+xml" };
const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  if (url === "/api/data") { res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ ok: true, demo: false, today, role: ROLE, me: { name: "Thunym", email: "t@example.com", role: ROLE, must_change: MUST }, bookings: bk, rooms, ical: [], expenses: [], orders: [], audit: [], sources: { db: true } })); }
  if (url === "/api/auth") { res.setHeader("Content-Type", "application/json"); if (String(req.headers["x-admin-key"]||"")) {} let body=""; req.on("data",c=>body+=c); return req.on("end",()=>{ const b=JSON.parse(body||"{}"); if (b.action==="password") { MUST=false; return res.end(JSON.stringify({ok:true})); } res.end(JSON.stringify({ ok: true, token: "s_hk", role: ROLE, name: "Thunym", must_change: MUST })); }); }
  if (url.startsWith("/api/")) { res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ ok: true, saved: true })); }
  const f = path.join(ROOT, url === "/admin/" ? "admin/index.html" : url);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end("nf"); }
  res.setHeader("Content-Type", MIME[path.extname(f)] || "application/octet-stream"); res.end(fs.readFileSync(f));
});
module.exports = { server };
