/**
 * บัญชีพนักงานรายคน — POST /api/auth  { action, ... }
 *
 * ไม่ต้องล็อกอินก่อน:
 *   login     { email, password }            → { ok, token, role, name, must_change }
 * ต้องล็อกอิน (header x-admin-key = โทเค็น หรือรหัสเจ้าของ):
 *   logout                                    → ลบเซสชันของเครื่องนี้
 *   password  { current, password }           → ตั้งรหัสใหม่ของตัวเอง (บัญชีรายคนเท่านั้น)
 * เจ้าของเท่านั้น:
 *   users                                     → รายชื่อบัญชี + สถานะรหัสรวม
 *   useradd   { name, email, role }           → สร้างบัญชี คืนรหัสชั่วคราว "ครั้งเดียว"
 *   userset   { id, fields:{name,role,active} }
 *   userreset { id }                          → ออกรหัสชั่วคราวใหม่ คืน "ครั้งเดียว"
 *   userdel   { id }
 *   sharedstaff { off: true|false }           → ปิด/เปิดรหัสรวมของพนักงาน (STAFF_PASSWORD)
 *   ownerset  { email, name?, password? }     → ตั้ง/แก้บัญชีเจ้าของ (อีเมล + รหัสของเจ้าของเอง) มีได้บัญชีเดียว
 *   masterset { password }                    → เปลี่ยนรหัสเจ้าของ (รหัสหลักที่ใช้เข้าโดยเว้นช่องอีเมล) — ค่าเดิมใช้ไม่ได้อีก
 *
 * เจ้าของเข้าได้ 2 ทาง: อีเมล + รหัสของบัญชีเจ้าของ (ตั้งเองในหน้าบัญชีทีมงาน) หรือรหัสหลัก ADMIN_PASSWORD (ใช้กู้บัญชีได้เสมอ)
 *
 * รหัสผ่านไม่ถูกเขียนลง log และไม่ถูกเก็บแบบอ่านกลับได้ · รหัสชั่วคราวส่งกลับให้เจ้าของครั้งเดียวตอนสร้าง/รีเซ็ต
 */
const { dbEnabled, getStore } = require("./_store.js");
const A = require("./_auth.js");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const str = (v) => String(v == null ? "" : v).trim();
const MIN_PASSWORD = 8;
// เจ้าของเคยตั้งรหัสเจ้าของในหลังบ้านไว้ และยังมีผลอยู่หรือไม่ (ผูกกับ ADMIN_PASSWORD ปัจจุบัน)
async function masterChanged(st) {
  try { const j = JSON.parse(await st.getSetting(A.MASTER_KEY)); return Boolean(j && j.hash && j.env === A.hashToken((process.env.ADMIN_PASSWORD || "").trim())); }
  catch (e) { return false; }
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method-not-allowed" });
  const b = (req.body && typeof req.body === "object") ? req.body : {};
  const action = str(b.action);
  const demoMode = !(process.env.ADMIN_PASSWORD || "").trim();
  if (demoMode || !dbEnabled()) return res.status(503).json({ ok: false, error: "accounts-need-database" });
  const st = getStore();
  const fail = (code, error) => res.status(code).json({ ok: false, error });

  try {
    if (action === "login") {
      const guard = A.loginGuard(req);
      if (guard.blocked) return fail(429, "too-many-attempts");
      const email = str(b.email).toLowerCase(), password = String(b.password == null ? "" : b.password);
      if (!email || !password) return fail(400, "missing-fields");
      const user = await st.userByEmail(email);
      // ไม่บอกว่าผิดที่อีเมลหรือรหัส และบัญชีที่ถูกปิดได้คำตอบเดียวกัน
      if (!A.verifyPassword(password, user) || !user.active || A.SESSION_ROLES.indexOf(user.role) < 0) {
        // คนที่ใส่อีเมลมาด้วยแต่ใช้รหัสหลักของเจ้าของ หรือรหัสรวมของพนักงาน: รหัสนั้นเข้าได้อยู่แล้วเมื่อเว้นช่องอีเมล
        // จึงรับเหมือนกัน (ความลับตัวเดิม ไม่ได้เปิดทางเพิ่ม) — หน้าเว็บใช้รหัสนั้นเป็นกุญแจแบบเดิม ไม่มีโทเค็น
        const adminPass = (process.env.ADMIN_PASSWORD || "").trim(), staffPass = (process.env.STAFF_PASSWORD || "").trim();
        if ((await A.isOwnerPassword(password.trim(), adminPass)) === true) return res.status(200).json({ ok: true, legacy: true, role: "admin" });
        if (staffPass && A.safeEqual(password.trim(), staffPass) && !(await A.sharedStaffOff())) return res.status(200).json({ ok: true, legacy: true, role: "staff" });
        const blocked = await guard.fail();
        return fail(blocked ? 429 : 401, blocked ? "too-many-attempts" : "bad-credentials");
      }
      const token = A.newToken();
      await st.createSession(user.id, A.hashToken(token));
      return res.status(200).json({ ok: true, token, role: user.role, name: user.name, must_change: !!user.must_change });
    }

    const auth = await A.resolveRole(req);
    if (!auth.role) {
      if (auth.blocked) return fail(429, "too-many-attempts");
      if (auth.unavailable) return fail(503, "db-unavailable");
      return fail(401, "unauthorized");
    }
    const key = String((req.headers && req.headers["x-admin-key"]) || "");
    const actor = { role: auth.role, who: auth.user ? (auth.user.name || auth.user.email) : "" };

    if (action === "logout") {
      if (auth.user) { await st.deleteSession(A.hashToken(key)); A.forgetSessions(); }
      return res.status(200).json({ ok: true });
    }

    if (action === "password") {
      if (!auth.user) return fail(400, "no-personal-account");
      const next = String(b.password == null ? "" : b.password);
      if (next.length < MIN_PASSWORD || next.length > 200) return fail(400, "password-too-short");
      const user = await st.userById(auth.user.id);
      if (!A.verifyPassword(String(b.current == null ? "" : b.current), user)) {
        const guard = A.loginGuard(req); const blocked = await guard.fail();
        return fail(blocked ? 429 : 401, blocked ? "too-many-attempts" : "bad-credentials");
      }
      if (A.verifyPassword(next, user)) return fail(400, "password-same");
      const salt = A.newSalt();
      await st.setUserPassword(user.id, A.hashPassword(next, salt), salt, false, A.hashToken(key), actor);
      A.forgetSessions();
      return res.status(200).json({ ok: true });
    }

    if (auth.role !== "admin") return fail(403, "owner-only");

    if (action === "masterset") {
      const next = String(b.password == null ? "" : b.password).trim();
      const adminPass = (process.env.ADMIN_PASSWORD || "").trim(), staffPass = (process.env.STAFF_PASSWORD || "").trim();
      if (next.length < MIN_PASSWORD || next.length > 200) return fail(400, "password-too-short");
      // เหมือนรหัสรวมของพนักงานไม่ได้: ระบบเช็ครหัสเจ้าของก่อน ทุกคนที่รู้รหัสพนักงานจะกลายเป็นเจ้าของ
      if (staffPass && A.safeEqual(next, staffPass)) return fail(400, "same-as-staff");
      await st.setSecretSetting(A.MASTER_KEY, A.masterRecord(next, adminPass), actor, "ownerpass");
      A.forgetSessions();
      // เครื่องที่เข้าด้วยรหัสเจ้าของตัวเดิม (ไม่ใช่บัญชีอีเมล) ต้องเปลี่ยนกุญแจเป็นรหัสใหม่ — หน้าเว็บทำให้เองจากค่าที่เพิ่งพิมพ์
      return res.status(200).json({ ok: true, rekey: !auth.user });
    }
    if (action === "ownerset") {
      const email = str(b.email).toLowerCase(), name = str(b.name).slice(0, 60), password = String(b.password == null ? "" : b.password);
      if (!EMAIL_RE.test(email) || email.length > 120) return fail(400, "bad-email-or-name");
      const cur = await st.ownerAccount();
      // เปลี่ยนรหัสของบัญชีที่มีอยู่แล้วจากเครื่องที่เข้าด้วยอีเมล ต้องไปทาง "เปลี่ยนรหัสผ่าน" (ถามรหัสปัจจุบัน)
      // ตั้งรหัสตรงนี้ได้เมื่อยังไม่มีบัญชี หรือเข้าด้วยรหัสหลัก (กู้บัญชีเมื่อลืมรหัส)
      if (password && cur && auth.user) return fail(400, "use-change-password");
      if (!cur && !password) return fail(400, "password-too-short");
      if (password && (password.length < MIN_PASSWORD || password.length > 200)) return fail(400, "password-too-short");
      const salt = password ? A.newSalt() : "";
      const out = await st.setOwnerAccount({ email, name, pass_hash: password ? A.hashPassword(password, salt) : "", pass_salt: salt }, actor);
      A.forgetSessions();
      return out.ok ? res.status(200).json({ ok: true, created: out.created, email }) : fail(out.error === "email-exists" ? 409 : 400, out.error);
    }
    if (action === "users") {
      const owner = await st.ownerAccount();
      return res.status(200).json({ ok: true, users: await st.listUsers(), owner: owner ? { email: owner.email, name: owner.name, last_login: owner.last_login instanceof Date ? owner.last_login.toISOString() : (owner.last_login ? String(owner.last_login) : "") } : null, viaEmail: Boolean(auth.user), masterChanged: await masterChanged(st), sharedStaff: { configured: Boolean((process.env.STAFF_PASSWORD || "").trim()), off: (await st.getSetting(A.SHARED_OFF_KEY)) === "1" } });
    }
    if (action === "useradd") {
      const email = str(b.email).toLowerCase(), name = str(b.name).slice(0, 60), role = str(b.role) || "staff";
      if (!name || !EMAIL_RE.test(email) || email.length > 120) return fail(400, "bad-email-or-name");
      if (A.ROLES.indexOf(role) < 0) return fail(400, "bad-role");
      const temp = A.tempPassword(), salt = A.newSalt();
      const out = await st.addUser({ email, name, role, pass_hash: A.hashPassword(temp, salt), pass_salt: salt }, actor);
      if (!out.ok) return fail(409, out.error);
      return res.status(200).json({ ok: true, id: out.id, email, tempPassword: temp });
    }
    if (action === "userset") {
      const f = (b.fields && typeof b.fields === "object") ? b.fields : {}, fields = {};
      if ("name" in f) { fields.name = str(f.name).slice(0, 60); if (!fields.name) return fail(400, "bad-email-or-name"); }
      if ("role" in f) { fields.role = str(f.role); if (A.ROLES.indexOf(fields.role) < 0) return fail(400, "bad-role"); }
      if ("active" in f) fields.active = !!f.active;
      const out = await st.updateUser(b.id, fields, actor);
      A.forgetSessions();
      return out.ok ? res.status(200).json({ ok: true }) : fail(404, out.error);
    }
    if (action === "userreset") {
      const target = await st.userById(b.id);
      if (!target || target.role === "admin") return fail(404, "not-found");
      const temp = A.tempPassword(), salt = A.newSalt();
      const out = await st.setUserPassword(b.id, A.hashPassword(temp, salt), salt, true, "", actor);
      A.forgetSessions();
      return out.ok ? res.status(200).json({ ok: true, tempPassword: temp }) : fail(404, out.error);
    }
    if (action === "userdel") {
      const out = await st.deleteUser(b.id, actor);
      A.forgetSessions();
      return out.ok ? res.status(200).json({ ok: true }) : fail(404, out.error);
    }
    if (action === "sharedstaff") {
      await st.setSetting(A.SHARED_OFF_KEY, b.off ? "1" : "", actor);
      A.forgetSessions();
      return res.status(200).json({ ok: true, off: !!b.off });
    }
    return fail(400, "unknown-action");
  } catch (e) {
    console.error(JSON.stringify({ event: "auth_failed", action, reason: String((e && e.message) || e).slice(0, 160) }));
    return fail(503, "db-unavailable");
  }
};
