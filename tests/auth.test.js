/** ทดสอบ api/_auth.js — เทียบรหัส timing-safe + หน่วง/บล็อกเมื่อผิดซ้ำ */
const assert = require("assert");
process.env.ADMIN_PASSWORD = "owner-secret";
process.env.STAFF_PASSWORD = "staff-secret";
const { resolveRole, safeEqual, MAX_FAILS, IP_MAX_FAILS, __reset } = require("../api/_auth.js");
const req = (key, ip = "1.2.3.4", ua) => ({ headers: Object.assign(key == null ? { "x-forwarded-for": ip } : { "x-admin-key": key, "x-forwarded-for": ip }, ua ? { "user-agent": ua } : {}) });

(async () => {
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abd"), false);
  assert.equal(safeEqual("abc", "abcd"), false, "ความยาวต่างต้องเป็นเท็จ ไม่โยน error");
  assert.equal(safeEqual("", ""), false, "ว่างทั้งคู่ต้องไม่ผ่าน");

  __reset();
  assert.equal((await resolveRole(req("owner-secret"))).role, "admin");
  assert.equal((await resolveRole(req("staff-secret"))).role, "staff");
  const t0 = Date.now();
  const bad = await resolveRole(req("wrong"));
  assert.equal(bad.role, null); assert.equal(bad.blocked, false);
  assert.ok(Date.now() - t0 >= 300, "ใส่ผิดต้องถูกหน่วงอย่างน้อย ~300ms");
  // ไม่มี header (หน้า login เพิ่งเปิด) ไม่นับเป็นการเดา
  for (let i = 0; i < MAX_FAILS + 2; i++) await resolveRole(req(null, "9.9.9.9"));
  assert.equal((await resolveRole(req("owner-secret", "9.9.9.9"))).role, "admin", "ไม่มี header ไม่ควรทำให้ IP ถูกบล็อก");
  // ผิดซ้ำจน MAX_FAILS → บล็อก แม้รหัสถูกก็ยังโดนบล็อกจาก IP นั้น; IP อื่นไม่กระทบ
  for (let i = 0; i < MAX_FAILS; i++) await resolveRole(req("guess" + i, "5.5.5.5"));
  const blocked = await resolveRole(req("owner-secret", "5.5.5.5"));
  assert.equal(blocked.role, null); assert.equal(blocked.blocked, true);
  assert.equal((await resolveRole(req("owner-secret", "6.6.6.6"))).role, "admin");
  // Wi-Fi เดียวกันทั้งตึก (IP เดียว): แขกเดารหัสจากมือถือ 8 ครั้ง → มือถือแขกถูกบล็อก แต่เครื่องเคาน์เตอร์ยังเข้าได้
  __reset();
  for (let i = 0; i < MAX_FAILS; i++) await resolveRole(req("guess" + i, "7.7.7.7", "GuestPhone/1.0"));
  assert.equal((await resolveRole(req("owner-secret", "7.7.7.7", "GuestPhone/1.0"))).blocked, true, "เครื่องที่เดาผิดครบต้องถูกบล็อก");
  assert.equal((await resolveRole(req("staff-secret", "7.7.7.7", "FrontDesk/Chrome"))).role, "staff", "เครื่องเคาน์เตอร์บน Wi-Fi เดียวกันต้องไม่ถูกล็อกตาม");
  // ล็อกอินสำเร็จไม่ล้างตัวนับ: เดาผิด 7 → สำเร็จ 1 → ผิดอีก 1 = ครบ 8 ต้องบล็อก
  __reset();
  for (let i = 0; i < MAX_FAILS - 1; i++) await resolveRole(req("guess" + i, "8.8.8.8", "Mixed/1.0"));
  assert.equal((await resolveRole(req("owner-secret", "8.8.8.8", "Mixed/1.0"))).role, "admin");
  await resolveRole(req("guess-last", "8.8.8.8", "Mixed/1.0"));
  assert.equal((await resolveRole(req("owner-secret", "8.8.8.8", "Mixed/1.0"))).blocked, true, "ล็อกอินสำเร็จต้องไม่ล้างตัวนับการเดาผิด");
  // สลับ User-Agent ทุกครั้งเพื่อหนีตัวนับต่อเครื่อง → ชนเพดานรวมต่อ IP
  __reset();
  await Promise.all(Array.from({ length: IP_MAX_FAILS }, (_, i) => resolveRole(req("guess" + i, "4.4.4.4", "Rotating/" + i))));
  assert.equal((await resolveRole(req("owner-secret", "4.4.4.4", "Fresh/UA"))).blocked, true, "เดาผิดรวม 40 ครั้งจาก IP เดียว ต้องบล็อกทั้ง IP");
  assert.equal((await resolveRole(req("owner-secret", "4.4.4.5", "Fresh/UA"))).role, "admin", "IP อื่นไม่กระทบ");
  // /api/migrate ใช้ตัวตรวจเดียวกัน: เจ้าของเท่านั้น
  delete process.env.DATABASE_URL;
  const migrate = require("../api/migrate.js");
  const mcall = (key) => new Promise((r) => { const res = { c: 200, setHeader() {}, status(c) { this.c = c; return this; }, json(b) { r({ c: this.c, b }); } }; migrate({ method: "GET", headers: key ? { "x-admin-key": key, "x-forwarded-for": "8.8.4.4" } : {} }, res); });
  assert.equal((await mcall("staff-secret")).c, 401, "พนักงานใช้ /api/migrate ไม่ได้");
  assert.equal((await mcall("owner-secret")).b.error, "database-not-configured", "เจ้าของผ่านการตรวจรหัส");
  console.log("AUTH TESTS PASSED");
})().catch((e) => { console.error(e); process.exit(1); });
