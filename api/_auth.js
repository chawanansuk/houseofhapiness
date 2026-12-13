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
 * - บัญชีพนักงานรายคน (ธ.ค. 2569): header เดียวกันรับ "โทเค็นเซสชัน" (ขึ้นต้น s_) ที่ได้จาก /api/auth ด้วย
 *   เจ้าของยังเข้าด้วย ADMIN_PASSWORD · รหัสรวมของพนักงาน (STAFF_PASSWORD) ยังใช้ได้จนกว่าเจ้าของจะปิดในเมนูทีมงาน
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

/* ───────── บัญชีรายคน: รหัสผ่าน + เซสชัน ───────── */
const SESSION_PREFIX = "s_";
const SESSION_CACHE_MS = 30 * 1000;   // จำผลตรวจเซสชันไว้ครู่หนึ่ง — ไม่ต้องถามฐานข้อมูลทุกคำขอ (ปิดบัญชีมีผลภายในครึ่งนาที)
const SHARED_OFF_KEY = "_shared_staff_off";
const ROLES = ["staff", "assistant", "housekeeper"]; // assistant = ผู้ช่วยเจ้าหน้าที่: เห็นเท่าเจ้าหน้าที่ แต่แก้ไขอะไรไม่ได้ (ธ.ค. 2569)
                // บทบาทที่เจ้าของสร้าง/แก้ให้พนักงานได้
// บัญชีเจ้าของ (role admin) มีได้บัญชีเดียว สร้างผ่าน action ownerset เท่านั้น — ไม่มีทางสร้างจากฟอร์มเพิ่มพนักงาน
const SESSION_ROLES = ["admin", "staff", "assistant", "housekeeper"];
const sessionCache = new Map();        // sha256(token) → { at, user }
let sharedOff = { at: 0, value: false };

const hashToken = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");
// scrypt + salt รายคน: ฐานข้อมูลหลุดก็ย้อนเป็นรหัสผ่านไม่ได้ และรหัสเดียวกันของสองคนได้ค่าไม่เหมือนกัน
const hashPassword = (pw, salt) => crypto.scryptSync(String(pw), String(salt), 32).toString("hex");
const newSalt = () => crypto.randomBytes(16).toString("hex");
const newToken = () => SESSION_PREFIX + crypto.randomBytes(24).toString("base64url");
// รหัสชั่วคราวที่เจ้าของส่งให้พนักงาน: ไม่มีตัวที่อ่านสับสน (0/o, 1/l/i) พิมพ์บนมือถือง่าย
function tempPassword() {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const pick = (n) => Array.from(crypto.randomBytes(n), (b) => abc[b % abc.length]).join("");
  return pick(4) + "-" + pick(4);
}
function verifyPassword(pw, user) {
  // ไม่มีผู้ใช้ก็ยังคำนวณ เพื่อให้เวลาตอบของ "ไม่มีอีเมลนี้" กับ "รหัสผิด" เท่ากัน
  const got = hashPassword(pw, (user && user.pass_salt) || "no-such-user");
  return Boolean(user && user.pass_hash) && safeEqual(got, user.pass_hash);
}
function forgetSessions() { sessionCache.clear(); sharedOff = { at: 0, value: false }; master = { at: 0, value: null, loaded: false }; keyCache.clear(); }

/* ───────── รหัสเจ้าของ (รหัสหลัก) ที่เจ้าของเปลี่ยนเองในหลังบ้าน ─────────
   ค่าเริ่มต้นคือ ADMIN_PASSWORD ใน Vercel · เมื่อเจ้าของตั้งรหัสใหม่ในหลังบ้าน ระบบเก็บ scrypt + salt ไว้ในฐานข้อมูล
   แล้วใช้ตัวนั้นแทน — ค่าใน Vercel ตัวเดิมใช้เข้าไม่ได้อีก (เช่น รหัสที่เคยถูกส่งต่อทางแชท)
   ทางกลับเมื่อลืมทุกอย่าง: เปลี่ยน ADMIN_PASSWORD ใน Vercel เป็นค่าใหม่ → รหัสที่ตั้งในหลังบ้านถูกยกเลิกเอง (ผูกกับค่าใน Vercel ตอนที่ตั้ง) */
const MASTER_KEY = "_owner_master";
let master = { at: 0, value: null, loaded: false };
const keyCache = new Map();            // sha256(key) → { at, ok, salt } — ไม่ต้องคิด scrypt ทุกคำขอ

// คืน { salt, hash } เมื่อมีรหัสที่ตั้งในหลังบ้านและยังผูกกับ ADMIN_PASSWORD ปัจจุบัน · null = ไม่มี · undefined = อ่านไม่ได้และยังไม่เคยรู้ค่า
async function masterOverride(adminPass) {
  const { dbEnabled, getStore } = require("./_store.js");
  if (!dbEnabled()) return null;
  if (Date.now() - master.at < SESSION_CACHE_MS) return master.value;
  try {
    const raw = await getStore().getSetting(MASTER_KEY);
    let v = null;
    if (raw) { try { const j = JSON.parse(raw); if (j && j.salt && j.hash && j.env === hashToken(adminPass)) v = { salt: String(j.salt), hash: String(j.hash) }; } catch (e) { v = null; } }
    master = { at: Date.now(), value: v, loaded: true };
  } catch (e) {
    if (!master.loaded) return undefined;
  }
  return master.value;
}

// รหัสนี้คือรหัสเจ้าของหรือไม่ — true / false / undefined (ตรวจไม่ได้ชั่วคราว: ห้ามถือว่าใช่ และห้ามถอยไปใช้ค่าใน Vercel ที่อาจถูกยกเลิกแล้ว)
async function isOwnerPassword(key, adminPass) {
  if (!key || !adminPass) return false;
  const ov = await masterOverride(adminPass);
  if (ov === undefined) return undefined;
  if (!ov) return safeEqual(key, adminPass);
  const h = hashToken(key), c = keyCache.get(h);
  if (c && c.salt === ov.salt && Date.now() - c.at < SESSION_CACHE_MS) return c.ok;
  const ok = safeEqual(hashPassword(key, ov.salt), ov.hash);
  if (keyCache.size > 2000) keyCache.clear();
  keyCache.set(h, { at: Date.now(), ok, salt: ov.salt });
  return ok;
}
// ค่าที่จะเก็บลงฐานข้อมูลเมื่อเจ้าของตั้งรหัสใหม่
function masterRecord(password, adminPass) {
  const salt = newSalt();
  return JSON.stringify({ salt, hash: hashPassword(password, salt), env: hashToken(adminPass) });
}

// คืน ผู้ใช้ | null (โทเค็นใช้ไม่ได้) | undefined (ฐานข้อมูลตอบไม่ได้ — ห้ามถือว่าโทเค็นผิด ไม่งั้นพนักงานทั้งร้านหลุดออกเมื่อฐานข้อมูลสะดุด)
async function sessionUser(token) {
  const { dbEnabled, getStore } = require("./_store.js");
  if (!dbEnabled()) return null;
  const h = hashToken(token), c = sessionCache.get(h);
  if (c && Date.now() - c.at < SESSION_CACHE_MS) return c.user;
  let user;
  try { user = await getStore().sessionUser(h); }
  catch (e) { return undefined; }
  if (sessionCache.size > 2000) sessionCache.clear();
  sessionCache.set(h, { at: Date.now(), user });
  return user;
}

// เจ้าของปิดรหัสรวมของพนักงานแล้วหรือยัง (ค่าเริ่มต้น = ยังใช้ได้) · อ่านไม่ได้ให้ใช้ค่าที่รู้ล่าสุด
async function sharedStaffOff() {
  const { dbEnabled, getStore } = require("./_store.js");
  if (!dbEnabled()) return false;
  if (Date.now() - sharedOff.at < SESSION_CACHE_MS) return sharedOff.value;
  try { sharedOff = { at: Date.now(), value: (await getStore().getSetting(SHARED_OFF_KEY)) === "1" }; }
  catch (e) { /* ใช้ค่าล่าสุด */ }
  return sharedOff.value;
}

// ใช้กับ /api/auth ตอนล็อกอินด้วยอีเมล: ตัวนับการเดาผิดชุดเดียวกับรหัสรวม
function loginGuard(req) {
  const ip = clientIp(req), dev = deviceKey(req, ip);
  return { blocked: isBlocked(ip, dev), fail: async () => { noteFail(ip, dev); await sleep(FAIL_DELAY_MS); return isBlocked(ip, dev); } };
}

/**
 * คืน { role: "admin"|"staff"|"housekeeper"|null, demoMode, blocked, unavailable, user }
 * - user = { id, email, name, role, must_change } เมื่อเข้าด้วยบัญชีรายคน (ไม่มีเมื่อใช้รหัสเจ้าของ/รหัสรวม)
 * - role เป็น null: ตอบ 429 เมื่อ blocked · 503 เมื่อ unavailable (ตรวจเซสชันไม่ได้ชั่วคราว) · นอกนั้น 401
 */
async function resolveRole(req) {
  const adminPass = (process.env.ADMIN_PASSWORD || "").trim();
  const staffPass = (process.env.STAFF_PASSWORD || "").trim();
  const demoMode = !adminPass;
  const key = String((req.headers && req.headers["x-admin-key"]) || "");
  const ip = clientIp(req), dev = deviceKey(req, ip);
  if (isBlocked(ip, dev)) return { role: null, demoMode, blocked: true };

  // โทเค็นเซสชันของบัญชีรายคน — สุ่ม 192 บิต เดาไม่ได้ จึงไม่นับเป็นการเดารหัส
  // (ไม่งั้นเครื่องที่โทเค็นหมดอายุจะถูกบล็อกจนล็อกอินใหม่ไม่ได้)
  if (!demoMode && key.indexOf(SESSION_PREFIX) === 0) {
    const user = await sessionUser(key);
    if (user === undefined) return { role: null, demoMode, blocked: false, unavailable: true };
    if (!user || SESSION_ROLES.indexOf(user.role) < 0) return { role: null, demoMode, blocked: false };
    return { role: user.role, demoMode, blocked: false, user };
  }

  let role = null;
  if (demoMode) role = safeEqual(key, DEMO_KEY) ? "admin" : safeEqual(key, DEMO_STAFF_KEY) ? "staff" : null;
  else {
    const isStaffKey = Boolean(staffPass) && safeEqual(key, staffPass);
    const own = await isOwnerPassword(key, adminPass);
    // ตรวจรหัสเจ้าของไม่ได้ชั่วคราว (ฐานข้อมูลสะดุดตอนอินสแตนซ์เพิ่งเริ่ม): รหัสพนักงานยังเข้าได้ตามปกติ นอกนั้นตอบ 503 ไม่ใช่ 401
    if (own === undefined && !isStaffKey) return { role: null, demoMode, blocked: false, unavailable: true };
    role = own ? "admin" : isStaffKey ? "staff" : null;
  }
  // เจ้าของปิดรหัสรวมแล้ว (ทุกคนมีบัญชีของตัวเอง) → รหัสรวมใช้เข้าไม่ได้อีก
  if (role === "staff" && !demoMode && await sharedStaffOff()) role = null;

  if (!role) {
    if (key) noteFail(ip, dev); // ไม่มี header เลย (หน้า login เพิ่งเปิด) ไม่นับเป็นการเดา
    await sleep(FAIL_DELAY_MS);
    return { role: null, demoMode, blocked: isBlocked(ip, dev) };
  }
  // สำเร็จแล้วไม่ล้างตัวนับ — ตัวนับหมดอายุเองใน 10 นาที (ล้างตอนสำเร็จ = เปิดช่องให้คนบน Wi-Fi เดียวกันเดาต่อได้ไม่จำกัด)
  return { role, demoMode, blocked: false };
}

function __reset() { fails.clear(); forgetSessions(); }

module.exports = { resolveRole, safeEqual, DEMO_KEY, DEMO_STAFF_KEY, MAX_FAILS, IP_MAX_FAILS, __reset,
  ROLES, SESSION_ROLES, sharedStaffOff, SHARED_OFF_KEY, MASTER_KEY, isOwnerPassword, masterRecord, SESSION_PREFIX, hashToken, hashPassword, newSalt, newToken, tempPassword, verifyPassword, forgetSessions, loginGuard };
