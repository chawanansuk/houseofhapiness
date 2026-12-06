/**
 * ยืนยันตัวตนหลังบ้าน (header "x-admin-key") — ใช้ร่วมกันใน /api/data และ /api/update
 *
 * - เทียบรหัสแบบ timing-safe (crypto.timingSafeEqual) ไม่ใช่ === ที่เวลาตอบต่างกันตามจำนวนตัวอักษรที่ตรง
 * - นับการเดาผิดแยกตาม "เครื่อง" (IP + User-Agent) 8 ครั้ง และมีเพดานรวมต่อ IP 40 ครั้ง
 *   ที่พักใช้ Wi-Fi เดียวกันทั้งตึก: เดิมนับตาม IP อย่างเดียว แขกคนเดียวเดารหัส 8 ครั้งก็ล็อกเคาน์เตอร์ได้ 10 นาที
 *   และการล็อกอินสำเร็จของพนักงานเคยล้างตัวนับของทั้ง IP ทำให้คนเดารหัสบน Wi-Fi เดียวกันได้โควต้าใหม่เรื่อย ๆ
 * - หน่วงเมื่อใส่ผิด และบล็อกชั่วคราวเมื่อผิดซ้ำจาก IP เดียวกัน (ในหน่วยความจำของอินสแตนซ์นั้น —
 *   Vercel มีหลายอินสแตนซ์ จึงเป็นแค่กำแพงชั้นแรก ไม่ใช่ตัวจำกัดที่แน่นอน แต่ทำให้การเดารหัสช้าลงมาก)
 * - ยังไม่ตั้ง ADMIN_PASSWORD = โหมดตัวอย่าง (demo1234 / staff1234) เหมือนเดิม
 */
const crypto = require("crypto");

const DEMO_KEY = "demo1234";
const DEMO_STAFF_KEY = "staff1234";
const MAX_FAILS = 8;          // ผิดได้กี่ครั้งใน 10 นาที ต่อเครื่อง (IP + User-Agent)
const IP_MAX_FAILS = 40;      // เพดานรวมต่อ IP — กันคนสลับ User-Agent ไปเรื่อย ๆ
const WINDOW_MS = 10 * 60 * 1000;
const BLOCK_MS = 10 * 60 * 1000;
const FAIL_DELAY_MS = 350;    // หน่วงทุกครั้งที่ผิด

const fails = new Map(); // คีย์ (เครื่อง หรือ "ip:<ip>") → { n, first, until }

function safeEqual(a, b) {
  const A = Buffer.from(String(a || ""), "utf8"), B = Buffer.from(String(b || ""), "utf8");
  if (!A.length || !B.length) return false;
  // ความยาวต่าง → เทียบกับตัวเองเพื่อใช้เวลาเท่ากัน แล้วตอบเท็จ
  if (A.length !== B.length) { crypto.timingSafeEqual(A, A); return false; }
  return crypto.timingSafeEqual(A, B);
}

function clientIp(req) {
  const h = req.headers || {};
  const xf = String(h["x-forwarded-for"] || "").split(",")[0].trim();
  return xf || String(h["x-real-ip"] || "") || (req.socket && req.socket.remoteAddress) || "unknown";
}

// เครื่อง = IP + ลายนิ้วมือสั้น ๆ ของ User-Agent (แฮชไว้ ไม่เก็บข้อความ UA ยาว ๆ ในหน่วยความจำ)
function deviceKey(req, ip) {
  const ua = String((req.headers && req.headers["user-agent"]) || "");
  return ip + "|" + crypto.createHash("sha1").update(ua).digest("hex").slice(0, 10);
}

function blockedKey(key) {
  const f = fails.get(key);
  if (!f) return false;
  if (f.until && Date.now() < f.until) return true;
  if (Date.now() - f.first > WINDOW_MS) { fails.delete(key); return false; }
  return false;
}
const isBlocked = (ip, dev) => blockedKey(dev) || blockedKey("ip:" + ip);

function bump(key, max) {
  const now = Date.now();
  const f = fails.get(key);
  if (!f || now - f.first > WINDOW_MS) { fails.set(key, { n: 1, first: now, until: 0 }); return; }
  f.n += 1;
  if (f.n >= max) f.until = now + BLOCK_MS;
}
function noteFail(ip, dev) {
  bump(dev, MAX_FAILS);
  bump("ip:" + ip, IP_MAX_FAILS);
  // กันแมปโตไม่สิ้นสุด
  const now = Date.now();
  if (fails.size > 5000) for (const [k, v] of fails) if (now - v.first > WINDOW_MS && !(v.until > now)) fails.delete(k);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * คืน { role: "admin"|"staff"|null, demoMode, blocked }
 * ถ้า role เป็น null ผู้เรียกควรตอบ 401 (หรือ 429 เมื่อ blocked)
 */
async function resolveRole(req) {
  const adminPass = (process.env.ADMIN_PASSWORD || "").trim();
  const staffPass = (process.env.STAFF_PASSWORD || "").trim();
  const demoMode = !adminPass;
  const key = String((req.headers && req.headers["x-admin-key"]) || "");
  const ip = clientIp(req), dev = deviceKey(req, ip);
  if (isBlocked(ip, dev)) return { role: null, demoMode, blocked: true };

  let role = null;
  if (demoMode) role = safeEqual(key, DEMO_KEY) ? "admin" : safeEqual(key, DEMO_STAFF_KEY) ? "staff" : null;
  else role = safeEqual(key, adminPass) ? "admin" : (staffPass && safeEqual(key, staffPass)) ? "staff" : null;

  if (!role) {
    if (key) noteFail(ip, dev); // ไม่มี header เลย (หน้า login เพิ่งเปิด) ไม่นับเป็นการเดา
    await sleep(FAIL_DELAY_MS);
    return { role: null, demoMode, blocked: isBlocked(ip, dev) };
  }
  // สำเร็จแล้วไม่ล้างตัวนับ — ตัวนับหมดอายุเองใน 10 นาที (ล้างตอนสำเร็จ = เปิดช่องให้คนบน Wi-Fi เดียวกันเดาต่อได้ไม่จำกัด)
  return { role, demoMode, blocked: false };
}

function __reset() { fails.clear(); }

module.exports = { resolveRole, safeEqual, DEMO_KEY, DEMO_STAFF_KEY, MAX_FAILS, IP_MAX_FAILS, __reset };
