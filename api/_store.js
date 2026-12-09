/**
 * ชั้นเก็บข้อมูลของหลังบ้าน — Postgres (Supabase) เมื่อตั้ง DATABASE_URL แล้ว
 * (ไฟล์ขึ้นต้นด้วย _ = Vercel ไม่ทำเป็น endpoint)
 *
 * ออกแบบให้ทุก API เรียกผ่าน createStore(query) โดย query(sql, params) → { rows }
 * - บน Vercel: pg.Pool ต่อ Supabase transaction pooler
 * - ในเทส: PGlite (Postgres ในโปรเซส) ส่ง query แบบเดียวกันเข้ามา
 * รูปแบบข้อมูลที่ตอบกลับตรงกับ Apps Script `list` ทุกฟิลด์ หน้า /admin จึงใช้ต่อได้ทันที
 */
const fs = require("fs");
const path = require("path");

const BOOKING_COLS = ["id", "source", "name", "checkin", "checkout", "nights", "guests", "rooms", "phone", "amount", "status", "note", "created", "room_no", "paid", "pay_status"];
const BOOKING_EDITABLE = ["status", "room_no", "note", "checkin", "checkout", "amount", "name", "phone", "guests", "paid", "pay_status"];
const EXP_COLS = ["id", "date", "category", "amount", "vendor", "method", "note", "created"];
const ORDER_COLS = ["id", "created", "name", "room", "date", "time", "items", "total", "note", "status", "paid", "lang", "channel"];
const ORDER_EDITABLE = ["status", "paid", "note", "room", "date", "time", "name"];
const SITE_DEFAULTS = [
  ["price_per_night", "700", "ราคาห้อง Standard (บาท/คืน)"],
  ["price_studio", "800", "ราคาห้อง Studio 2 เตียง (บาท/คืน)"],
  ["price_deluxe", "850", "ราคาห้อง Deluxe (บาท/คืน)"],
  ["announcement_th", "", "ประกาศแถบบนหน้าแรก ภาษาไทย (เว้นว่าง = ไม่แสดง)"],
  ["announcement_en", "", "ประกาศหน้าแรก ภาษาอังกฤษ (เว้นว่าง = ไม่แสดง)"],
];
const REAL_ROOMS = ["701", "702", "703", "704", "705", "706", "707twin", "708twin", "709", "710", "713", "714-จองตรง", "715twin", "716", "717", "718", "งิ้ว2", "งิ้ว3"];

// สถานะที่ "ไม่กันห้อง" — ใช้ร่วมกันทุกที่ (กันห้องซ้อน · ห้องว่างบนเว็บ · หลังบ้าน)
//   ยกเลิก · ไม่มา (no-show) · เก็บถาวร (รายการเก่าที่ไม่มีวันที่ เจ้าของสั่งเก็บจากหลังบ้าน)
const INACTIVE_RE = /ยกเลิก|cancel|ไม่มา|no.?show|เก็บถาวร|archiv/i;
const INACTIVE_SQL = "ยกเลิก|cancel|ไม่มา|no.?show|เก็บถาวร|archiv";
const ARCHIVED_RE = /เก็บถาวร|archiv/i;
const str = (v) => String(v == null ? "" : v).trim();
const bkkNow = () => new Date(Date.now() + 7 * 3600 * 1000);
const pad = (n) => String(n).padStart(2, "0");
const stamp = () => { const d = bkkNow(); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const idStamp = () => { const d = bkkNow(); return `${String(d.getUTCFullYear()).slice(2)}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`; };
const nightsOf = (ci, co) => (/^\d{4}-\d{2}-\d{2}$/.test(ci) && /^\d{4}-\d{2}-\d{2}$/.test(co)) ? String(Math.round((Date.parse(co) - Date.parse(ci)) / 86400000)) : "";

function dbEnabled() { return Boolean((process.env.DATABASE_URL || "").trim()); }

// ทำความสะอาด DATABASE_URL ที่คัดลอกมาจาก Supabase: ตัดช่องว่าง/เครื่องหมายคำพูด และ encode รหัสผ่านที่มีอักขระพิเศษ (@ # / % ฯลฯ)
// คืน { connectionString } หรือ { error: "placeholder" | "invalid-url" } — ไม่เคยพิมพ์ค่าจริงลง log
function parseDbUrl(raw) {
  let s = String(raw == null ? "" : raw).trim().replace(/^["']|["']$/g, "").trim();
  if (!s) return { error: "missing" };
  if (/\[YOUR-PASSWORD\]|YOUR-PASSWORD|\[password\]/i.test(s)) return { error: "placeholder" };
  // แยกด้วย @ ตัวสุดท้าย (รหัสผ่านอาจมี @ เอง) แล้ว encode รหัสผ่านถ้ามีอักขระที่ URL ไม่รับ
  const m = s.match(/^(postgres(?:ql)?:\/\/)(.*)$/i);
  if (!m) return { error: "invalid-url" };
  const at = m[2].lastIndexOf("@");
  if (at < 0) { try { new URL(s); return { connectionString: s }; } catch (_) { return { error: "invalid-url" }; } }
  const cred = m[2].slice(0, at), host = m[2].slice(at + 1);
  const c = cred.indexOf(":");
  const user = c < 0 ? cred : cred.slice(0, c);
  let pass = c < 0 ? "" : cred.slice(c + 1);
  let repaired = false;
  const badEncoding = /%/.test(pass) && !/^(?:[^%]|%[0-9A-Fa-f]{2})*$/.test(pass);
  if (/[@#\/?\s\[\]]/.test(pass) || badEncoding) { pass = encodeURIComponent(pass); repaired = true; }
  const fixed = `${m[1]}${user}${c < 0 ? "" : ":" + pass}@${host}`;
  try { const u = new URL(fixed); if (!u.hostname) throw 0; return repaired ? { connectionString: fixed, repaired: true } : { connectionString: fixed }; }
  catch (_) { return { error: "invalid-url" }; }
}
function dbConfigError() { const p = parseDbUrl(process.env.DATABASE_URL); return p.error || null; }

function addDays(ymd, n) { const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

// ── ปิดทางเข้าจาก REST API ของ Supabase (PostgREST) ──
// Supabase เปิด schema public ให้ role anon/authenticated อ่าน-เขียนผ่าน URL โปรเจกต์ + anon key ที่ไม่ใช่ความลับ
// ถ้าตารางไม่เปิด Row-Level Security = ใครก็อ่าน/แก้/ลบข้อมูลแขกได้ (Supabase แจ้ง rls_disabled_in_public)
// แอปนี้ไม่ใช้ REST API เลย ต่อ Postgres ตรงด้วย role เจ้าของตาราง ซึ่ง Postgres ยกเว้น RLS ให้เจ้าของเสมอ
// (เราไม่ใช้ FORCE ROW LEVEL SECURITY) → เปิด RLS แบบไม่มี policy + ถอนสิทธิ์ anon/authenticated = ปิดประตูนอกโดยแอปยังทำงานปกติ
// เปิดเฉพาะตารางที่ role ปัจจุบันเป็นเจ้าของหรือมี BYPASSRLS เท่านั้น — กันพลาดเปิดแล้วล็อกตัวเองออกจากข้อมูล
const PUBLIC_ROLES = ["anon", "authenticated"];
const SECURITY_STATUS_SQL = `
  SELECT c.relname AS name, c.relrowsecurity AS rls,
         (pg_get_userbyid(c.relowner) = current_user OR (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user)) AS safe,
         EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname = ANY($1::text[])
                  AND (has_table_privilege(r.oid, c.oid, 'SELECT') OR has_table_privilege(r.oid, c.oid, 'INSERT')
                       OR has_table_privilege(r.oid, c.oid, 'UPDATE') OR has_table_privilege(r.oid, c.oid, 'DELETE'))) AS exposed
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
   ORDER BY c.relname`;
const qIdent = (s) => '"' + String(s).replace(/"/g, '""') + '"';

async function securityStatus(query) {
  const r = await query(SECURITY_STATUS_SQL, [PUBLIC_ROLES]);
  const tables = r.rows.map((x) => ({ name: x.name, rls: x.rls === true || x.rls === "t", safe: x.safe === true || x.safe === "t", exposed: x.exposed === true || x.exposed === "t" }));
  return { tables, rlsOff: tables.filter((t) => !t.rls).map((t) => t.name), exposed: tables.filter((t) => t.exposed).map((t) => t.name) };
}

async function hardenPublicSchema(query, status) {
  const st = status || await securityStatus(query);
  const out = { rlsEnabled: [], skipped: [], revoked: false };
  for (const t of st.tables) {
    if (t.rls) continue;
    if (!t.safe) { out.skipped.push(t.name); continue; }
    await query(`ALTER TABLE public.${qIdent(t.name)} ENABLE ROW LEVEL SECURITY`);
    out.rlsEnabled.push(t.name);
  }
  const roles = (await query("SELECT rolname FROM pg_roles WHERE rolname = ANY($1::text[])", [PUBLIC_ROLES])).rows.map((x) => x.rolname);
  if (roles.length && st.exposed.length) {
    const who = roles.map(qIdent).join(", ");
    await query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${who}`);
    await query(`REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ${who}`);
    // ตารางที่ role นี้สร้างในอนาคตจะไม่ได้สิทธิ์ให้ anon/authenticated อัตโนมัติ
    await query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM ${who}`).catch(() => {});
    await query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM ${who}`).catch(() => {});
    out.revoked = true;
  }
  if (out.rlsEnabled.length || out.revoked || out.skipped.length) console.info(JSON.stringify({ event: "db_public_schema_hardened", ...out }));
  return out;
}

function createStore(query, opts) {
  // วันนี้ตามเวลาไทย — เทสต์ส่ง opts.today มาเองเพื่อใช้วันที่คงที่
  const todayBkk = (opts && opts.today) || (() => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10));
  let schemaReady = null;
  // เช็คทุกครั้งที่อินสแตนซ์เริ่ม (1 คำสั่ง) — ตารางที่ใครเพิ่มเองใน Supabase ภายหลังก็ถูกปิดด้วย
  const ensureSecure = async () => {
    try {
      const st = await securityStatus(query);
      if (st.rlsOff.length || st.exposed.length) await hardenPublicSchema(query, st);
    } catch (e) {
      console.error(JSON.stringify({ event: "db_harden_failed", reason: String((e && e.message) || e).slice(0, 160) }));
    }
  };
  const ensureSchema = () => {
    if (!schemaReady) {
      schemaReady = (async () => {
        await createSchema();
        await ensureSecure();
      })().catch((e) => { schemaReady = null; throw e; });
    }
    return schemaReady;
  };
  const createSchema = async () => {
    // ทางลัด 1 คำสั่ง: ถ้าตารางสุดท้ายในไฟล์ (staff_sessions) มีแล้ว = สร้างครบแล้ว ข้ามทั้งชุด
    // (ไม่งั้นทุกอินสแตนซ์ใหม่ต้องยิง CREATE/seed ~16 ครั้ง ครั้งละหนึ่งรอบวิ่งไป-กลับฐานข้อมูล)
    // ⚠ เพิ่มตารางใหม่ใน schema.sql ต้องมาแก้ชื่อตารางที่เช็คตรงนี้ด้วย
    try {
      const have = await query("SELECT to_regclass('public.staff_sessions') AS t");
      if (have.rows[0] && have.rows[0].t) return;
    } catch (_) { /* เช็คไม่ได้ก็สร้างตามปกติ */ }
    // ตัดบรรทัดคอมเมนต์ก่อน แล้วแยกทีละคำสั่ง (ให้ error ชี้จุดได้)
    const sql = fs.readFileSync(path.join(__dirname, "..", "db", "schema.sql"), "utf8").split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
    for (const stmt of sql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) await query(stmt);
    const r = await query("SELECT count(*)::int AS n FROM rooms");
    if (r.rows[0].n === 0) for (let i = 0; i < REAL_ROOMS.length; i++) await query("INSERT INTO rooms (room, clean, note, sort) VALUES ($1, 'สะอาด', '', $2) ON CONFLICT (room) DO NOTHING", [REAL_ROOMS[i], i]);
    for (const [k, v, d] of SITE_DEFAULTS) await query("INSERT INTO site_settings (key, value, description) VALUES ($1, $2, $3) ON CONFLICT (key) DO NOTHING", [k, v, d]);
  };

  // actor = บทบาท ("admin" / "staff" / "housekeeper" / "web" / "script") หรือ { role, who } เมื่อรู้ว่าใครเป็นคนกด (บัญชีรายคน)
  const audit = (actor, action, target, fields) => {
    const obj = actor && typeof actor === "object";
    return query("INSERT INTO audit_log (actor, who, action, target, fields) VALUES ($1, $2, $3, $4, $5)", [str(obj ? actor.role : actor), str(obj ? actor.who : ""), str(action), str(target), fields ? JSON.stringify(fields) : null]).catch(() => {});
  };
  const isoAt = (v) => (v instanceof Date ? v.toISOString() : (v ? String(v) : ""));
  const userRow = (u) => u && ({ id: u.id, email: u.email, name: u.name, role: u.role, active: !!u.active, must_change: !!u.must_change, created_at: isoAt(u.created_at), last_login: isoAt(u.last_login) });
  const SESSION_DAYS = 30;

  const pick = (cols, row) => cols.map((c) => str(row[c]));

  // ห้องนี้มีการจองอื่นที่ยังไม่ยกเลิก/ยังไม่เช็คเอาต์ ทับช่วงคืน [ci, co) อยู่ไหม — กฎเดียวกับ roomFreeFor() ในหน้า /admin
  // ทำที่ฝั่งเซิร์ฟเวอร์เพราะพนักงานสองคนอาจจัดห้องเดียวกันพร้อมกันคนละเครื่อง
  async function roomConflict(room, ci, co, excludeId) {
    if (!str(room) || !/^\d{4}-\d{2}-\d{2}$/.test(str(ci))) return null;
    const end = /^\d{4}-\d{2}-\d{2}$/.test(str(co)) && str(co) > str(ci) ? str(co) : addDays(str(ci), 1);
    const r = await query(
      `SELECT id, name, checkin, checkout, status FROM bookings
        WHERE room_no = $1 AND id <> $2
          AND status !~* '(${INACTIVE_SQL}|เช็คเอาต์|checked.?out)'
          AND checkin ~ '^\\d{4}-\\d{2}-\\d{2}$' AND checkin < $4
          AND GREATEST(
                (CASE WHEN checkout ~ '^\\d{4}-\\d{2}-\\d{2}$' AND checkout > checkin THEN checkout ELSE to_char(to_date(checkin, 'YYYY-MM-DD') + 1, 'YYYY-MM-DD') END),
                (CASE WHEN status ~ 'เข้าพัก' THEN $5 ELSE '' END)
              ) > $3
        LIMIT 1`,
      // แขกที่ "เข้าพักอยู่" แต่เลยวันออก/ไม่ทราบวันออก ยังอยู่ในห้องจริง → ถือว่าใช้ห้องถึงคืนนี้เป็นอย่างน้อย ($5 = พรุ่งนี้ตามเวลาไทย)
      [str(room), str(excludeId), str(ci), end, addDays(todayBkk(), 1)],
    );
    return r.rows[0] || null;
  }


  // เพิ่มแถวใหม่แบบ atomic: id แบบเดิม (WEB-yyMMddHHmmss) แต่ถ้าชนกัน (สองคนจองวินาทีเดียวกัน)
  // จะลองต่อท้าย -2, -3, … จน INSERT สำเร็จจริง — ห้ามคืน id ที่ไม่ได้เขียน มิฉะนั้นการจองจะหายเงียบ ๆ
  async function insertWithFreshId(table, cols, rec, prefix) {
    const explicit = str(rec.id);
    const base = explicit || `${prefix}-${idStamp()}`;
    for (let i = 0; i < 25; i++) {
      const id = i === 0 ? base : (explicit ? `${base}-${i + 1}` : `${base}-${i + 1}`);
      const r = await query(
        `INSERT INTO ${table} (${cols.join(",")}) VALUES (${cols.map((_, j) => `$${j + 1}`).join(",")}) ON CONFLICT (id) DO NOTHING RETURNING id`,
        pick(cols, { ...rec, id }),
      );
      if (r.rows.length) return id;
      if (explicit) return id; // ระบุ id มาเองและมีอยู่แล้ว = ตั้งใจให้ idempotent (นำเข้าจากชีต)
    }
    throw new Error(`${table}: could not allocate id`);
  }

  let bootstrapTried = false;
  let lastSyncAt = 0;
  const SYNC_INTERVAL_MS = 120 * 1000;
  const SYNC_KEY = "_sheet_sync_at";
  return {
    ensureSchema,
    async ping() { await query("SELECT 1"); return true; },
    // สรุปความปลอดภัยของ schema public (ชื่อตารางเท่านั้น ไม่มีข้อมูลแขก) — /api/health ใช้รายงาน
    async securityStatus() { await ensureSchema(); const st = await securityStatus(query); return { tables: st.tables.length, rlsOff: st.rlsOff, exposed: st.exposed }; },

    // ครั้งแรกที่ฐานข้อมูลยังว่างและมีชีตตั้งค่าอยู่ → ดึงทุกแท็บจากชีตมาให้เองอัตโนมัติ (ไม่ต้องกด /api/migrate)
    // พยายามครั้งเดียวต่ออินสแตนซ์ ถ้าชีตล่มจะลองใหม่ในอินสแตนซ์ถัดไป
    async bootstrapFromSheet(opts = {}) {
      if (bootstrapTried) return null;
      const url = (opts.url != null ? opts.url : (process.env.SHEET_WEBAPP_URL || "")).trim();
      const token = (opts.token != null ? opts.token : (process.env.SHEET_TOKEN || "")).trim();
      if (!url || !token) return null;
      await ensureSchema();
      const n = await query("SELECT count(*)::int AS n FROM bookings");
      if (n.rows[0].n > 0) { bootstrapTried = true; return null; }
      bootstrapTried = true;
      const f = opts.fetchImpl || fetch;
      const sep = url.includes("?") ? "&" : "?";
      const get = async (action) => {
        const r = await f(`${url}${sep}action=${action}&token=${encodeURIComponent(token)}&_ts=${Date.now()}`, { redirect: "follow" });
        if (!r.ok) throw new Error(`sheet ${action} http-${r.status}`);
        const j = await r.json();
        if (j && j.error) throw new Error(`sheet ${action}: ${j.error}`);
        return j;
      };
      try {
        const [list, site] = await Promise.all([get("list"), get("site").catch(() => null)]);
        if (!Array.isArray(list && list.bookings)) throw new Error("sheet list invalid");
        const counts = await this.importFromSheet(list, site);
        console.info(JSON.stringify({ event: "db_bootstrap_from_sheet", counts }));
        return counts;
      } catch (e) {
        bootstrapTried = false; // ให้ลองใหม่รอบหน้า
        console.error(JSON.stringify({ event: "db_bootstrap_failed", reason: String((e && e.message) || e).slice(0, 160) }));
        return null;
      }
    },

    async listAll() {
      await ensureSchema();
      const [b, r, e, o] = await Promise.all([
        query(`SELECT ${BOOKING_COLS.join(",")} FROM bookings ORDER BY created DESC, id`),
        query("SELECT room, clean, note FROM rooms ORDER BY sort, room"),
        query(`SELECT ${EXP_COLS.join(",")} FROM expenses ORDER BY date DESC, id DESC`),
        query(`SELECT ${ORDER_COLS.join(",")} FROM orders ORDER BY date, time, id`),
      ]);
      return { bookings: b.rows, rooms: r.rows, expenses: e.rows, orders: o.rows };
    },

    // ประวัติการแก้ล่าสุด (ใครทำอะไรกับรายการไหน) — หน้า /admin ใช้แสดงในแผงการจอง
    async listAudit(limit = 400) {
      await ensureSchema();
      const r = await query("SELECT at, actor, who, action, target, fields FROM audit_log ORDER BY id DESC LIMIT $1", [Math.max(1, Math.min(2000, Number(limit) || 400))]);
      return r.rows.map((x) => ({ at: x.at instanceof Date ? x.at.toISOString() : String(x.at || ""), actor: x.actor, who: x.who || "", action: x.action, target: x.target, fields: typeof x.fields === "string" ? (() => { try { return JSON.parse(x.fields); } catch { return null; } })() : x.fields }));
    },

    // สรุปการใช้งานของทีม (เจ้าของ/พนักงาน) รายวัน แยกประเภทงาน — ไม่มีข้อมูลแขก มีแค่จำนวนครั้ง
    async teamActivity(days = 30) {
      await ensureSchema();
      const d = Math.max(1, Math.min(120, Number(days) || 30));
      const r = await query(`SELECT to_char(at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS day, actor, who,
          CASE
            WHEN action = 'roomclean' THEN 'clean'
            WHEN action = 'orderupdate' THEN 'order'
            WHEN action = 'add' THEN 'add'
            WHEN action IN ('expadd', 'expdel') THEN 'expense'
            WHEN action = 'update' AND fields->>'status' ~ 'เข้าพัก' THEN 'checkin'
            WHEN action = 'update' AND fields->>'status' ~ 'เช็คเอาต์' THEN 'checkout'
            WHEN action = 'update' AND fields->>'status' ~ 'ไม่มา' THEN 'noshow'
            WHEN action = 'update' AND fields ? 'room_no' THEN 'assign'
            WHEN action = 'update' AND (fields ? 'paid' OR fields ? 'pay_status') THEN 'pay'
            ELSE 'edit' END AS kind,
          count(*)::int AS n, max(at) AS last
        FROM audit_log WHERE actor IN ('staff', 'admin', 'housekeeper') AND action NOT LIKE 'user%' AND at > now() - make_interval(days => $1::int)
        GROUP BY 1, 2, 3, 4 ORDER BY 1`, [d]);
      const since = await query("SELECT min(at) AS first FROM audit_log");
      const iso = (v) => (v instanceof Date ? v.toISOString() : (v ? String(v) : ""));
      return { days: d, since: iso(since.rows[0] && since.rows[0].first), rows: r.rows.map((x) => ({ day: x.day, actor: x.actor, who: x.who || "", kind: x.kind, n: x.n, last: iso(x.last) })) };
    },

    /* ── บัญชีพนักงานรายคน ── */
    async listUsers() {
      await ensureSchema();
      const r = await query("SELECT id, email, name, role, active, must_change, created_at, last_login FROM staff_users WHERE role <> 'admin' ORDER BY active DESC, lower(name), id");
      return r.rows.map(userRow);
    },
    // บัญชีเจ้าของ (มีได้บัญชีเดียว) — แยกจากรายชื่อพนักงาน จะได้ไม่ถูกปิด/ลบ/เปลี่ยนบทบาทจากหน้าจัดการพนักงาน
    async ownerAccount() {
      await ensureSchema();
      const r = await query("SELECT * FROM staff_users WHERE role = 'admin' ORDER BY id LIMIT 1");
      return r.rows[0] || null;
    },
    // ตั้งหรือแก้บัญชีเจ้าของ: อีเมล (+ รหัสผ่านเมื่อส่งมา) · คืน email-exists ถ้าอีเมลชนกับบัญชีพนักงาน
    async setOwnerAccount(u, actor) {
      await ensureSchema();
      const email = str(u.email).toLowerCase(), name = str(u.name) || "เจ้าของ";
      const cur = await query("SELECT id FROM staff_users WHERE role = 'admin' ORDER BY id LIMIT 1");
      const id = cur.rows[0] ? cur.rows[0].id : 0;
      const dup = await query("SELECT 1 FROM staff_users WHERE email = $1 AND id <> $2", [email, id]);
      if (dup.rows.length) return { ok: false, error: "email-exists" };
      if (!id) {
        if (!str(u.pass_hash)) return { ok: false, error: "password-required" };
        await query("INSERT INTO staff_users (email, name, role, pass_hash, pass_salt, must_change, active) VALUES ($1, $2, 'admin', $3, $4, false, true)", [email, name, str(u.pass_hash), str(u.pass_salt)]);
        await audit(actor || "admin", "ownerset", email, { created: true });
        return { ok: true, created: true };
      }
      if (str(u.pass_hash)) {
        await query("UPDATE staff_users SET email = $2, name = $3, pass_hash = $4, pass_salt = $5, must_change = false, active = true WHERE id = $1", [id, email, name, str(u.pass_hash), str(u.pass_salt)]);
        // ตั้งรหัสใหม่ด้วยรหัสหลัก (กู้บัญชี) → เครื่องที่ค้างอยู่ด้วยรหัสเก่าหลุดทั้งหมด
        await query("DELETE FROM staff_sessions WHERE user_id = $1", [id]);
      } else {
        await query("UPDATE staff_users SET email = $2, name = $3 WHERE id = $1", [id, email, name]);
      }
      await audit(actor || "admin", "ownerset", email, { password: Boolean(str(u.pass_hash)) });
      return { ok: true, created: false };
    },
    // คืนแถวเต็มรวม hash/salt — ใช้ตรวจรหัสผ่านฝั่งเซิร์ฟเวอร์เท่านั้น ห้ามส่งออกไปที่หน้าเว็บ
    async userByEmail(email) {
      await ensureSchema();
      const r = await query("SELECT * FROM staff_users WHERE email = $1", [str(email).toLowerCase()]);
      return r.rows[0] || null;
    },
    async userById(id) {
      await ensureSchema();
      const r = await query("SELECT * FROM staff_users WHERE id = $1", [Number(id) || 0]);
      return r.rows[0] || null;
    },
    async addUser(u, actor) {
      await ensureSchema();
      const email = str(u.email).toLowerCase();
      const dup = await query("SELECT 1 FROM staff_users WHERE email = $1", [email]);
      if (dup.rows.length) return { ok: false, error: "email-exists" };
      const r = await query("INSERT INTO staff_users (email, name, role, pass_hash, pass_salt, must_change, active) VALUES ($1, $2, $3, $4, $5, true, true) RETURNING id",
        [email, str(u.name), str(u.role), str(u.pass_hash), str(u.pass_salt)]);
      await audit(actor || "admin", "useradd", email, { name: str(u.name), role: str(u.role) });
      return { ok: true, id: r.rows[0].id };
    },
    async updateUser(id, fields, actor) {
      await ensureSchema();
      const cur = await query("SELECT email FROM staff_users WHERE id = $1 AND role <> 'admin'", [Number(id) || 0]);
      if (!cur.rows.length) return { ok: false, error: "not-found" };
      const sets = [], vals = [Number(id)], done = {};
      for (const k of ["name", "role", "active"]) {
        if (!(k in (fields || {}))) continue;
        vals.push(k === "active" ? !!fields[k] : str(fields[k]));
        sets.push(`${k} = $${vals.length}`); done[k] = fields[k];
      }
      if (!sets.length) return { ok: true, changed: 0 };
      await query(`UPDATE staff_users SET ${sets.join(", ")} WHERE id = $1`, vals);
      // ปิดบัญชี หรือเปลี่ยนบทบาท → เซสชันเดิมใช้ต่อไม่ได้ ต้องเข้าใหม่
      if (done.active === false || "role" in done) await query("DELETE FROM staff_sessions WHERE user_id = $1", [Number(id)]);
      await audit(actor || "admin", "userset", cur.rows[0].email, done);
      return { ok: true, changed: 1 };
    },
    // keepTokenHash = เซสชันของเครื่องที่กำลังเปลี่ยนรหัสอยู่ (ไม่เตะตัวเองออก) · เครื่องอื่นของคนนี้หลุดทั้งหมด
    async setUserPassword(id, passHash, passSalt, mustChange, keepTokenHash, actor) {
      await ensureSchema();
      const r = await query("UPDATE staff_users SET pass_hash = $2, pass_salt = $3, must_change = $4 WHERE id = $1 RETURNING email", [Number(id) || 0, str(passHash), str(passSalt), !!mustChange]);
      if (!r.rows.length) return { ok: false, error: "not-found" };
      await query("DELETE FROM staff_sessions WHERE user_id = $1 AND token_hash <> $2", [Number(id), str(keepTokenHash)]);
      await audit(actor || "admin", mustChange ? "userreset" : "userpass", r.rows[0].email, null);
      return { ok: true };
    },
    async deleteUser(id, actor) {
      await ensureSchema();
      const r = await query("DELETE FROM staff_users WHERE id = $1 AND role <> 'admin' RETURNING email", [Number(id) || 0]);
      if (!r.rows.length) return { ok: false, error: "not-found" };
      await audit(actor || "admin", "userdel", r.rows[0].email, null);
      return { ok: true };
    },
    async createSession(userId, tokenHash) {
      await ensureSchema();
      await query("DELETE FROM staff_sessions WHERE expires_at < now()");
      await query(`INSERT INTO staff_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => ${SESSION_DAYS}))`, [str(tokenHash), Number(userId)]);
      await query("UPDATE staff_users SET last_login = now() WHERE id = $1", [Number(userId)]);
      return { ok: true };
    },
    // คืนผู้ใช้ของเซสชันที่ยังไม่หมดอายุและบัญชียังเปิดอยู่ · ใกล้หมดอายุ (เหลือไม่ถึงครึ่ง) → ต่ออายุให้ คนที่ใช้ทุกวันไม่ต้องเข้าใหม่
    async sessionUser(tokenHash) {
      await ensureSchema();
      const r = await query(`SELECT u.id, u.email, u.name, u.role, u.must_change, (s.expires_at < now() + make_interval(days => ${Math.floor(SESSION_DAYS / 2)})) AS renew
        FROM staff_sessions s JOIN staff_users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active`, [str(tokenHash)]);
      const u = r.rows[0];
      if (!u) return null;
      if (u.renew) await query(`UPDATE staff_sessions SET expires_at = now() + make_interval(days => ${SESSION_DAYS}) WHERE token_hash = $1`, [str(tokenHash)]).catch(() => {});
      return { id: u.id, email: u.email, name: u.name, role: u.role, must_change: !!u.must_change };
    },
    async deleteSession(tokenHash) {
      await ensureSchema();
      await query("DELETE FROM staff_sessions WHERE token_hash = $1", [str(tokenHash)]);
      return { ok: true };
    },
    // ค่าตั้งค่าภายในของระบบ (คีย์ขึ้นต้นด้วย _ ไม่ถูกส่งออกทาง /api/site)
    async getSetting(key) {
      await ensureSchema();
      const r = await query("SELECT value FROM site_settings WHERE key = $1", [str(key)]);
      return r.rows[0] ? str(r.rows[0].value) : "";
    },
    // ค่าลับ (เช่น hash ของรหัสเจ้าของ): บันทึกว่ามีการเปลี่ยน แต่ไม่เขียนค่าลงประวัติ
    async setSecretSetting(key, value, actor, action) {
      await ensureSchema();
      await query("INSERT INTO site_settings (key, value, description) VALUES ($1, $2, '') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [str(key), str(value)]);
      await audit(actor || "admin", str(action) || "userset", str(key), { changed: true });
      return { ok: true };
    },
    async setSetting(key, value, actor) {
      await ensureSchema();
      await query("INSERT INTO site_settings (key, value, description) VALUES ($1, $2, '') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [str(key), str(value)]);
      await audit(actor || "admin", "userset", str(key), { value: str(value) });
      return { ok: true };
    },

    async addBooking(row, actor) {
      await ensureSchema();
      const rec = { ...row, nights: nightsOf(str(row.checkin), str(row.checkout)) || str(row.nights), created: str(row.created) || stamp(), rooms: str(row.rooms) || "1", status: str(row.status) || "รอยืนยัน" };
      if (str(rec.room_no) && !INACTIVE_RE.test(rec.status)) {
        const c = await roomConflict(rec.room_no, rec.checkin, rec.checkout, "");
        if (c) { const e = new Error("room-taken"); e.code = "room-taken"; e.conflict = c; throw e; }
      }
      const id = await insertWithFreshId("bookings", BOOKING_COLS, rec, "WEB");
      await audit(actor || "web", "add", id, { source: rec.source, checkin: rec.checkin, checkout: rec.checkout });
      return id;
    },

    // แขกแก้ฟอร์มแล้วส่งคำขออีกครั้ง: คำขอฉบับก่อน (oldId) ต้องเลิกกันห้อง ไม่งั้นแขกคนเดียวกันห้อง 2–3 เท่า
    // ยกเลิกเฉพาะเมื่อ: เป็นคำขอจากเว็บ · ยังเป็น "รอยืนยัน" (ทีมงานยังไม่แตะ) · สร้างใน 2 ชม. ที่ผ่านมา
    // · และเบอร์โทร (9 หลักท้าย) หรือชื่อ ตรงกับคำขอใหม่ — กันคนนอกเดาเลขคำขอแล้วยกเลิกของคนอื่น
    async supersedeWebRequest(oldId, newId, who) {
      await ensureSchema();
      const old = str(oldId), neu = str(newId);
      if (!/^WEB-[\w-]{6,40}$/.test(old) || !neu || old === neu) return { ok: true, changed: 0 };
      const phone9 = str(who && who.phone).replace(/\D/g, "").slice(-9);
      const name = str(who && who.name).trim().toLowerCase();
      const r = await query(
        `UPDATE bookings SET status = 'ยกเลิก', updated_at = now(),
                note = CASE WHEN note = '' THEN $2 ELSE note || ' | ' || $2 END
          WHERE id = $1 AND status = 'รอยืนยัน' AND source ~ 'เว็บไซต์' AND updated_at > now() - interval '2 hours'
            AND (($3 <> '' AND right(regexp_replace(phone, '\\D', '', 'g'), 9) = $3) OR ($4 <> '' AND lower(btrim(name)) = $4))`,
        [old, `แทนที่ด้วยคำขอ ${neu} (แขกแก้ข้อมูลแล้วส่งอีกครั้ง)`, phone9.length >= 7 ? phone9 : "", name],
      );
      const changed = r.rowCount == null ? 0 : r.rowCount;
      if (changed) await audit("web", "update", old, { status: "ยกเลิก", replacedBy: neu });
      return { ok: true, changed };
    },

    async updateBooking(id, fields, actor) {
      await ensureSchema();
      const keys = Object.keys(fields || {}).filter((k) => BOOKING_EDITABLE.includes(k));
      if (!keys.length) return { ok: true, changed: 0 };
      const vals = keys.map((k) => str(fields[k]));
      // เปลี่ยนวันเข้า/ออก → คำนวณจำนวนคืนใหม่ให้เอง
      const cur = await query("SELECT checkin, checkout, room_no, status FROM bookings WHERE id = $1", [str(id)]);
      if (!cur.rows.length) return { ok: false, error: "not-found" };
      const ci = keys.includes("checkin") ? str(fields.checkin) : cur.rows[0].checkin;
      const co = keys.includes("checkout") ? str(fields.checkout) : cur.rows[0].checkout;
      // กันห้องซ้อน: เมื่อจัด/ย้ายห้อง หรือเลื่อนวันของรายการที่มีห้องแล้ว (ไม่เช็กตอนยกเลิก/เช็คเอาต์)
      const room = keys.includes("room_no") ? str(fields.room_no) : str(cur.rows[0].room_no);
      const nextStatus = keys.includes("status") ? str(fields.status) : str(cur.rows[0].status);
      // กู้คืนจากยกเลิก/ไม่มา/เก็บถาวร หรือย้อนเช็คเอาต์ ก็ต้องเช็กด้วย — ระหว่างนั้นห้องอาจถูกจัดให้คนอื่นไปแล้ว
      const holds = (st) => !INACTIVE_RE.test(st) && !/เช็คเอาต์|checked.?out/i.test(st);
      const mustCheck = !!room && holds(nextStatus) && (keys.includes("room_no") || keys.includes("checkin") || keys.includes("checkout") || !holds(str(cur.rows[0].status)));
      const taken = (c) => ({ ok: false, error: "room-taken", conflict: { id: c.id, name: c.name, checkin: c.checkin, checkout: c.checkout } });
      if (mustCheck) {
        const c = await roomConflict(room, ci, co, str(id));
        if (c) return taken(c);
      }
      const sets = keys.map((k, i) => `${k} = $${i + 2}`);
      if (keys.includes("checkin") || keys.includes("checkout")) { sets.push(`nights = $${keys.length + 2}`); vals.push(nightsOf(ci, co)); }
      sets.push("updated_at = now()");
      const r = await query(`UPDATE bookings SET ${sets.join(", ")} WHERE id = $1`, [str(id), ...vals]);
      // สองคนจัดห้องเดียวกันพร้อมกัน: ทั้งคู่ผ่านการเช็กก่อนเขียนได้ → เช็กซ้ำหลังเขียน ถ้าชนให้ถอยค่าที่เพิ่งเขียนกลับ
      // (อาจถอยทั้งสองฝั่ง ซึ่งปลอดภัยกว่าปล่อยห้องซ้อน — คนที่กดซ้ำก่อนจะได้ห้อง)
      if (mustCheck) {
        const c2 = await roomConflict(room, ci, co, str(id));
        if (c2) {
          const o = cur.rows[0];
          await query("UPDATE bookings SET room_no = $2, checkin = $3, checkout = $4, status = $5, nights = $6, updated_at = now() WHERE id = $1",
            [str(id), str(o.room_no), str(o.checkin), str(o.checkout), str(o.status), nightsOf(str(o.checkin), str(o.checkout))]);
          return taken(c2);
        }
      }
      await audit(actor || "admin", "update", str(id), fields);
      return { ok: true, changed: r.rowCount == null ? 1 : r.rowCount };
    },

    // รวมรายการซ้ำ: ช่องเงินของรายการที่เก็บไว้ที่ยังว่าง ให้รับค่าจากรายการซ้ำที่ถูกยกเลิกไปแล้ว
    // คิดฝั่งเซิร์ฟเวอร์เพราะพนักงานมองไม่เห็นและส่งยอดเงินเองไม่ได้ — ค่ามาจากรายการเดิมเท่านั้น ไม่รับตัวเลขจากผู้กด
    // คืนเฉพาะช่องที่ต้องเติม (ไม่เขียนเอง) ให้ผู้เรียกรวมเข้า updateBooking ครั้งเดียว จะได้สำเร็จหรือล้มพร้อมกับการย้ายห้อง
    async mergeMoney(keepId, dropId) {
      await ensureSchema();
      const get = async (id) => (await query("SELECT id, status, note, amount, paid, pay_status FROM bookings WHERE id = $1", [str(id)])).rows[0];
      const keep = await get(keepId), drop = await get(dropId);
      if (!keep || !drop || str(keep.id) === str(drop.id)) return {};
      // ต้องเป็นรายการที่ถูกยกเลิกเพราะซ้ำกับรายการนี้จริง — กันการดึงยอดเงินจากรายการอื่นที่ไม่เกี่ยว
      if (!INACTIVE_RE.test(str(drop.status)) || !str(drop.note).includes("รายการซ้ำของ #" + str(keep.id))) return {};
      const out = {};
      for (const k of ["amount", "paid", "pay_status"]) if (!str(keep[k]) && str(drop[k])) out[k] = str(drop[k]);
      return out;
    },

    async setRoomClean(room, clean, note, actor) {
      await ensureSchema();
      const r = note === undefined
        ? await query("UPDATE rooms SET clean = $2, updated_at = now() WHERE room = $1", [str(room), str(clean) || "สะอาด"])
        : await query("UPDATE rooms SET clean = $2, note = $3, updated_at = now() WHERE room = $1", [str(room), str(clean) || "สะอาด", str(note)]);
      const changed = r.rowCount == null ? 1 : r.rowCount;
      if (changed) await audit(actor || "admin", "roomclean", str(room), { clean: str(clean), ...(note === undefined ? {} : { note: str(note) }) });
      return changed ? { ok: true } : { ok: false, error: "room-not-found" };
    },

    async addExpense(x, actor) {
      await ensureSchema();
      const rec = { ...x, date: str(x.date) || stamp().slice(0, 10), category: str(x.category) || "อื่นๆ", created: str(x.created) || stamp() };
      const id = await insertWithFreshId("expenses", EXP_COLS, rec, "EXP");
      await audit(actor || "admin", "expadd", id, { amount: rec.amount, category: rec.category });
      return id;
    },

    async deleteExpense(id, actor) {
      await ensureSchema();
      const r = await query("DELETE FROM expenses WHERE id = $1", [str(id)]);
      const changed = r.rowCount == null ? 1 : r.rowCount;
      if (changed) await audit(actor || "admin", "expdel", str(id), null);
      return changed ? { ok: true } : { ok: false, error: "not-found" };
    },

    async addOrder(o) {
      await ensureSchema();
      const rec = { ...o, created: str(o.created) || stamp(), status: str(o.status) || "รอยืนยัน", lang: str(o.lang) || "th" };
      const id = await insertWithFreshId("orders", ORDER_COLS, rec, "RS");
      await audit("web", "orderadd", id, { room: rec.room, total: rec.total });
      return id;
    },

    async updateOrder(id, fields, actor) {
      await ensureSchema();
      const keys = Object.keys(fields || {}).filter((k) => ORDER_EDITABLE.includes(k));
      if (!keys.length) return { ok: true };
      const r = await query(`UPDATE orders SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(", ")}, updated_at = now() WHERE id = $1`, [str(id), ...keys.map((k) => str(fields[k]))]);
      const changed = r.rowCount == null ? 1 : r.rowCount;
      if (changed) await audit(actor || "admin", "orderupdate", str(id), fields);
      return changed ? { ok: true } : { ok: false, error: "not-found" };
    },

    async getSite() {
      await ensureSchema();
      const [s, r] = await Promise.all([query("SELECT key, value FROM site_settings WHERE left(key, 1) <> '_'"), query('SELECT "from", "to", room, price, note FROM rates ORDER BY "from"')]);
      const site = {};
      for (const row of s.rows) site[row.key] = row.value;
      return { site, rates: r.rows };
    },

    // ซิงก์จากชีตระหว่างช่วงเปลี่ยนผ่าน: Apps Script ยังเขียนอีเมลจอง Booking.com ลงชีตอยู่
    // - แถวใหม่ (id ยังไม่มีในฐานข้อมูล) → เพิ่ม
    // - แถวเดิม → เติมเฉพาะช่องที่ฐานข้อมูลยังว่างและชีตมีค่า (ชื่อ/วัน/ผู้พัก/ยอด ที่สแกนเนอร์เติมทีหลัง)
    //           และรับสถานะ "ยกเลิก" จากอีเมลยกเลิก (ฐานข้อมูลยังไม่ยกเลิก)
    // - ค่าที่แก้ในหลังบ้าน (ห้อง/สถานะเช็คอิน/ชำระ) ไม่ถูกทับ
    async syncFromSheet(list) {
      await ensureSchema();
      const out = { added: 0, backfilled: 0, cancelled: 0, rooms: 0, expenses: 0, orders: 0 };
      const existing = new Map((await query("SELECT id, name, checkin, checkout, guests, rooms, amount, status, note FROM bookings")).rows.map((r) => [r.id, r]));
      // ความจำของการซิงก์ (จาก audit_log): ฐานข้อมูลไม่เขียนกลับชีต ชีตจึงยังเป็น "ยกเลิก" และยังมีโน้ตเดิมตลอดไป
      // ถ้ารับซ้ำทุกรอบ เจ้าของจะกู้คืนรายการไม่ได้ และพนักงานจะลบโน้ตที่ระบบเติมไม่ได้เลย
      // - cancelSeen: รายการนี้เคยรับ "ยกเลิก" จากอีเมลฉบับไหนแล้ว (จำเป็นรายฉบับ ไม่ใช่รายรายการ
      //   แขกยกเลิก → เจ้าของกู้คืน → แขกยกเลิกอีกรอบด้วยอีเมลฉบับใหม่ ต้องรับได้)
      // - noteSeen: ท่อนโน้ตที่เคยเติมให้รายการนี้แล้ว
      const cancelSeen = new Map(), noteSeen = new Map();
      for (const r of (await query("SELECT target, fields->>'status' AS status, fields->>'note' AS note FROM audit_log WHERE actor = 'script' AND action = 'sync' AND (fields->>'status' = 'ยกเลิก' OR fields->>'note' IS NOT NULL)")).rows) {
        if (str(r.status) === "ยกเลิก") { if (!cancelSeen.has(r.target)) cancelSeen.set(r.target, []); cancelSeen.get(r.target).push(str(r.note)); }
        if (str(r.note)) noteSeen.set(r.target, (noteSeen.get(r.target) || "") + " | " + str(r.note));
      }
      const noteParts = (v) => str(v).split("|").map((x) => x.trim()).filter(Boolean);
      for (const b of (list && list.bookings) || []) {
        const id = str(b.id); if (!id) continue;
        const cur = existing.get(id);
        if (!cur) {
          await query(`INSERT INTO bookings (${BOOKING_COLS.join(",")}) VALUES (${BOOKING_COLS.map((_, i) => `$${i + 1}`).join(",")}) ON CONFLICT (id) DO NOTHING`, pick(BOOKING_COLS, b));
          out.added++; continue;
        }
        const fields = {};
        for (const k of ["name", "checkin", "checkout", "guests", "rooms", "amount"]) if (!str(cur[k]) && str(b[k])) fields[k] = str(b[k]);
        // โน้ตจากสแกนเนอร์ที่ต้องตามมาถึงหลังบ้าน: Booking.com แจ้งแก้ไขการจอง · คำขอแขก · อีเมลเรื่องขอยกเลิก
        // เติมต่อท้ายโน้ตเดิม (ไม่ทับสิ่งที่พนักงานพิมพ์) และเติมครั้งเดียว — พนักงานลบออกแล้วต้องไม่กลับมาอีก
        const curNote = str(cur.note), curSt = str(cur.status), sheetParts = noteParts(b.note), seenNotes = noteSeen.get(id) || "";
        const add = [];
        for (const p of sheetParts) if (/^(มีการแก้ไขตามอีเมล|คำขอแขก:|มีอีเมลเรื่องขอยกเลิก)/.test(p) && !curNote.includes(p) && !seenNotes.includes(p)) add.push(p);
        const stamps = sheetParts.filter((p) => /^ยกเลิกตามอีเมล/.test(p));
        const latest = stamps[stamps.length - 1] || "";
        const seenCancel = cancelSeen.get(id);
        // เคยรับอีเมลยกเลิกฉบับนี้แล้ว (หรือเป็นบันทึกรุ่นเก่าที่ไม่ได้เก็บว่าเป็นฉบับไหน) → ไม่รับซ้ำ
        const already = Boolean(seenCancel) && (!latest || seenCancel.some((n) => !n || n.includes(latest)));
        const arrived = /เข้าพัก|เช็คเอาต์|checked.?out/i.test(curSt);
        // ไม่ยกเลิกรายการที่ปล่อยห้องอยู่แล้ว (ไม่มา/เก็บถาวร) หรือแขกมาถึงแล้ว (เข้าพักอยู่/เช็คเอาต์แล้ว) — อีเมลยกเลิกหลังเช็คอินคืออีเมลที่อ่านผิด
        if (/ยกเลิก|cancel/i.test(str(b.status)) && !INACTIVE_RE.test(curSt) && !arrived && !already) {
          fields.status = "ยกเลิก"; out.cancelled++;
          // เดิมเอาโน้ตของชีตมาทับทั้งช่อง → โน้ตที่พนักงานพิมพ์ในหลังบ้านหาย ตอนนี้เติมเฉพาะท่อน "ยกเลิกตามอีเมล …"
          const mark = latest || "ยกเลิกตามอีเมล Booking.com";
          if (!curNote.includes(mark)) add.push(mark);
        } else if (/ยกเลิก|cancel/i.test(str(b.status)) && arrived && latest && !curNote.includes(latest) && !seenNotes.includes(latest)) {
          // ไม่ยกเลิกให้ แต่ต้องไม่เงียบ: พนักงานควรรู้ว่ามีอีเมลยกเลิกมาทั้งที่แขกเข้าพักแล้ว
          add.push(`อีเมลแจ้งยกเลิกมาหลังแขกเข้าพักแล้ว ระบบไม่ได้ยกเลิกให้ ตรวจใน Extranet (${latest})`);
        }
        if (add.length) fields.note = [curNote].concat(add).filter(Boolean).join(" | ");
        // "รอเติมชื่อจาก Pulse" ที่ข้อมูลครบแล้ว (สแกนเนอร์เติมชื่อและวันให้ทีหลัง) → ยืนยันแล้ว ไม่ค้างในคิวรอเติมข้อมูล
        if (!fields.status && /รอเติม/.test(curSt) && str(fields.name || cur.name)
          && /^\d{4}-\d{2}-\d{2}$/.test(str(fields.checkin || cur.checkin)) && /^\d{4}-\d{2}-\d{2}$/.test(str(fields.checkout || cur.checkout))
          && (fields.name || fields.checkin || fields.checkout)) {
          fields.status = "ยืนยันแล้ว"; out.promoted = (out.promoted || 0) + 1;
        }
        // รายการที่เจ้าของ "เก็บถาวร" เพราะไม่มีวันที่ แต่อีเมลสรุปเช็คอินเพิ่งเติมวันให้ = แขกมาจริง → ฟื้นกลับเป็นยืนยันแล้ว
        // (อีเมลสรุปมาก่อนวันเข้า 1 วัน ห้องจึงกลับมากันไว้ทันเวลา)
        if (!fields.status && ARCHIVED_RE.test(str(cur.status)) && (fields.checkin || fields.checkout)
          && /^\d{4}-\d{2}-\d{2}$/.test(fields.checkin || cur.checkin) && /^\d{4}-\d{2}-\d{2}$/.test(fields.checkout || cur.checkout)) {
          fields.status = "ยืนยันแล้ว"; out.revived = (out.revived || 0) + 1;
        }
        if (Object.keys(fields).length) {
          const keys = Object.keys(fields), vals = keys.map((k) => fields[k]);
          const ci = fields.checkin || cur.checkin, co = fields.checkout || cur.checkout;
          const sets = keys.map((k, i) => `${k} = $${i + 2}`);
          if (fields.checkin || fields.checkout) { sets.push(`nights = $${keys.length + 2}`); vals.push(nightsOf(ci, co)); }
          await query(`UPDATE bookings SET ${sets.join(", ")}, updated_at = now() WHERE id = $1`, [id, ...vals]);
          if ((!fields.status || fields.status === "ยืนยันแล้ว") && Object.keys(fields).some((k) => k !== "note" && k !== "status")) out.backfilled++;
          else if (!fields.status) out.notes = (out.notes || 0) + 1;
          await audit("script", "sync", id, fields);
        }
      }
      for (const rm of (list && list.rooms) || []) {
        if (!str(rm.room)) continue;
        const r = await query("INSERT INTO rooms (room, clean, note, sort) VALUES ($1, $2, $3, 99) ON CONFLICT (room) DO NOTHING", [str(rm.room), str(rm.clean) || "สะอาด", str(rm.note)]);
        out.rooms += r.rowCount == null ? 1 : r.rowCount;
      }
      for (const e of (list && list.expenses) || []) {
        if (!str(e.id)) continue;
        const r = await query(`INSERT INTO expenses (${EXP_COLS.join(",")}) VALUES (${EXP_COLS.map((_, j) => `$${j + 1}`).join(",")}) ON CONFLICT (id) DO NOTHING`, pick(EXP_COLS, e));
        out.expenses += r.rowCount == null ? 1 : r.rowCount;
      }
      for (const o of (list && list.orders) || []) {
        if (!str(o.id)) continue;
        const r = await query(`INSERT INTO orders (${ORDER_COLS.join(",")}) VALUES (${ORDER_COLS.map((_, j) => `$${j + 1}`).join(",")}) ON CONFLICT (id) DO NOTHING`, pick(ORDER_COLS, o));
        out.orders += r.rowCount == null ? 1 : r.rowCount;
      }
      return out;
    },

    // ค่าตั้งค่าเว็บ + เรทเทศกาล: เจ้าของยังแก้ในชีต (แท็บ Site/Rates) เป็นหลัก → ชีตเป็นตัวจริงของสองตารางนี้
    async syncSiteFromSheet(site) {
      if (!site) return { site: 0, rates: 0 };
      const out = { site: 0, rates: 0 };
      for (const [k, v] of Object.entries(site.site || {})) {
        await query("INSERT INTO site_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [str(k), str(v)]);
        out.site++;
      }
      if (Array.isArray(site.rates)) {
        await query("DELETE FROM rates");
        for (const rt of site.rates) {
          if (!str(rt.from) || !str(rt.to) || !str(rt.price)) continue;
          await query('INSERT INTO rates ("from", "to", room, price, note) VALUES ($1, $2, $3, $4, $5)', [str(rt.from), str(rt.to), str(rt.room) || "all", str(rt.price), str(rt.note)]);
          out.rates++;
        }
      }
      return out;
    },

    // เรียกจาก /api/data: ซิงก์จากชีตอย่างมากทุก 2 นาที (อีเมลจองใหม่จาก Apps Script ถึงฐานข้อมูลภายใน ~2 นาทีหลังสแกน)
    async syncFromSheetIfStale(opts = {}) {
      const url = (opts.url != null ? opts.url : (process.env.SHEET_WEBAPP_URL || "")).trim();
      const token = (opts.token != null ? opts.token : (process.env.SHEET_TOKEN || "")).trim();
      if (!url || !token) return null;
      const now = Date.now();
      const interval = opts.minIntervalMs != null ? opts.minIntervalMs : SYNC_INTERVAL_MS;
      if (now - lastSyncAt < interval) return null;
      lastSyncAt = now;
      // จองเวลาซิงก์ผ่านฐานข้อมูล: Vercel มีหลายอินสแตนซ์ และตอนนี้หน้าเว็บแขกก็กระตุ้นซิงก์ได้
      // ถ้าแต่ละอินสแตนซ์จำเวลาแยกกัน จะยิงชีตถี่เกินโควต้า Apps Script — ให้อินสแตนซ์เดียวต่อรอบเป็นคนซิงก์
      if (interval > 0) {
        try {
          await ensureSchema();
          const claim = await query(`INSERT INTO site_settings (key, value, description) VALUES ($1, $2, 'เวลาซิงก์ชีตล่าสุด (ระบบใช้เอง ห้ามแก้)')
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value WHERE site_settings.value::bigint <= $3 RETURNING value`, [SYNC_KEY, String(now), now - interval]);
          if (!claim.rows.length) return null; // อินสแตนซ์อื่นเพิ่งซิงก์ไป
        } catch (_) { /* จองไม่ได้ก็ซิงก์ตามปกติ ดีกว่าไม่ซิงก์เลย */ }
      }
      const f = opts.fetchImpl || fetch;
      try {
        const sep = url.includes("?") ? "&" : "?";
        const get = async (action) => {
          const r = await f(`${url}${sep}action=${action}&token=${encodeURIComponent(token)}&_ts=${now}`, { redirect: "follow" });
          if (!r.ok) throw new Error(`sheet ${action} http-${r.status}`);
          return r.json();
        };
        const [list, site] = await Promise.all([get("list"), get("site").catch(() => null)]);
        if (!Array.isArray(list && list.bookings)) throw new Error("sheet list invalid");
        const out = await this.syncFromSheet(list);
        // แท็บ Site/Rates: เจ้าของแก้ในชีตแล้วเว็บต้องอัปเดตตาม (ประกาศหน้าแรก/ราคา/เรทเทศกาล)
        if (site && !site.error) Object.assign(out, await this.syncSiteFromSheet(site));
        // จดทุกรอบที่ซิงก์สำเร็จ (อย่างมาก 1 บรรทัดต่อ 2 นาที) — ไว้ตรวจย้อนหลังว่าการซิงก์เบื้องหลังวิ่งจริง แม้รอบนั้นไม่มีอะไรเปลี่ยน
        console.info(JSON.stringify({ event: "db_sync_from_sheet", via: opts.via || "admin", ms: Date.now() - now, ...out }));
        return out;
      } catch (e) {
        lastSyncAt = now - interval + 30000; // ล้มเหลว → ลองใหม่ใน 30 วิ
        if (interval > 0) await query("UPDATE site_settings SET value = $2 WHERE key = $1", [SYNC_KEY, String(now - interval + 30000)]).catch(() => {});
        console.error(JSON.stringify({ event: "db_sync_failed", reason: String((e && e.message) || e).slice(0, 160) }));
        return null;
      }
    },
    // ย้ายข้อมูลจากชีต (payload ของ Apps Script action=list + action=site) — รันซ้ำได้ ไม่ทับค่าที่แก้ในฐานข้อมูลแล้ว
    async importFromSheet(list, site) {
      await ensureSchema();
      const counts = { bookings: 0, rooms: 0, expenses: 0, orders: 0, site: 0, rates: 0 };
      for (const b of (list && list.bookings) || []) {
        if (!str(b.id)) continue;
        const r = await query(`INSERT INTO bookings (${BOOKING_COLS.join(",")}) VALUES (${BOOKING_COLS.map((_, i) => `$${i + 1}`).join(",")}) ON CONFLICT (id) DO NOTHING`, pick(BOOKING_COLS, b));
        counts.bookings += r.rowCount == null ? 1 : r.rowCount;
      }
      let i = 0;
      for (const rm of (list && list.rooms) || []) {
        if (!str(rm.room)) continue;
        const r = await query("INSERT INTO rooms (room, clean, note, sort) VALUES ($1, $2, $3, $4) ON CONFLICT (room) DO UPDATE SET sort = EXCLUDED.sort", [str(rm.room), str(rm.clean) || "สะอาด", str(rm.note), i++]);
        counts.rooms += r.rowCount == null ? 1 : r.rowCount;
      }
      for (const e of (list && list.expenses) || []) {
        if (!str(e.id)) continue;
        const r = await query(`INSERT INTO expenses (${EXP_COLS.join(",")}) VALUES (${EXP_COLS.map((_, j) => `$${j + 1}`).join(",")}) ON CONFLICT (id) DO NOTHING`, pick(EXP_COLS, e));
        counts.expenses += r.rowCount == null ? 1 : r.rowCount;
      }
      for (const o of (list && list.orders) || []) {
        if (!str(o.id)) continue;
        const r = await query(`INSERT INTO orders (${ORDER_COLS.join(",")}) VALUES (${ORDER_COLS.map((_, j) => `$${j + 1}`).join(",")}) ON CONFLICT (id) DO NOTHING`, pick(ORDER_COLS, o));
        counts.orders += r.rowCount == null ? 1 : r.rowCount;
      }
      if (site && site.site) {
        for (const [k, v] of Object.entries(site.site)) {
          const r = await query("INSERT INTO site_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [str(k), str(v)]);
          counts.site += r.rowCount == null ? 1 : r.rowCount;
        }
      }
      if (site && Array.isArray(site.rates)) {
        await query("DELETE FROM rates");
        for (const rt of site.rates) {
          if (!str(rt.from) || !str(rt.to) || !str(rt.price)) continue;
          await query('INSERT INTO rates ("from", "to", room, price, note) VALUES ($1, $2, $3, $4, $5)', [str(rt.from), str(rt.to), str(rt.room) || "all", str(rt.price), str(rt.note)]);
          counts.rates++;
        }
      }
      await audit("script", "import", "sheet", counts);
      return counts;
    },
  };
}

// singleton pool สำหรับ Vercel (อินสแตนซ์อยู่ยาว ใช้ pool เดิม)
let pgStore = null;
function getStore() {
  if (!dbEnabled()) return null;
  if (!pgStore) {
    const { Pool } = require("pg");
    const parsed = parseDbUrl(process.env.DATABASE_URL);
    if (parsed.error) throw new Error(`database-url-${parsed.error}`);
    if (parsed.repaired) console.info(JSON.stringify({ event: "db_url_repaired", note: "password url-encoded automatically" }));
    const pool = new Pool({
      connectionString: parsed.connectionString,
      ssl: { rejectUnauthorized: false },
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 8000,
    });
    pool.on("error", (e) => console.error(JSON.stringify({ event: "db_pool_error", reason: String((e && e.message) || e).slice(0, 120) })));
    pgStore = createStore((sql, params) => pool.query(sql, params));
  }
  return pgStore;
}

// สำหรับเทส: ฉีด store ที่ต่อ PGlite แทน pool จริง (ต้องตั้ง DATABASE_URL เป็นค่าอะไรก็ได้ให้ dbEnabled() เป็นจริง)
function __setStore(s) { pgStore = s; }

// งานเบื้องหลังที่ต้องทำให้จบแม้ตอบผู้ใช้ไปแล้ว (เช่น ซิงก์ชีต 1-3 วิ)
// Vercel พักฟังก์ชันทันทีที่ตอบเสร็จ งานที่ไม่ได้ await อาจค้างครึ่งทางจนกว่าจะมีคำขอถัดไป
// ถ้าแพลตฟอร์มมี waitUntil ให้ฝากงานไว้กับมัน · ไม่มี (เทสต์/เครื่องตัวเอง) ก็ปล่อยวิ่งตามปกติ
function background(promise) {
  const p = Promise.resolve(promise).catch(() => {});
  try {
    const ctx = globalThis[Symbol.for("@vercel/request-context")];
    const cur = ctx && typeof ctx.get === "function" ? ctx.get() : null;
    if (cur && typeof cur.waitUntil === "function") cur.waitUntil(p);
  } catch (_) { /* ไม่มี context ก็ไม่เป็นไร */ }
  return p;
}

module.exports = { dbEnabled, dbConfigError, parseDbUrl, getStore, createStore, __setStore, hardenPublicSchema, securityStatus, background, BOOKING_EDITABLE, ORDER_EDITABLE, INACTIVE_RE };
