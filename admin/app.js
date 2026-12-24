/* ======================================================================
   HOH หลังบ้าน 2.0 — House of Happiness back office
   หน้าตา/พฤติกรรมตามต้นแบบ design/hoh-admin-redesign.html
   ข้อมูล/การบันทึกใช้ API เดิมทุกประการ: GET /api/data · POST /api/update
   ====================================================================== */
'use strict';

/* ---------- ค่าคงที่ (ชื่อ storage คงจากเวอร์ชันเดิม — ล็อกอิน/ธีมเดิมใช้ต่อได้) ---------- */
const KEY_STORE = "hoh-admin-key";
// รหัสเก็บใน localStorage เมื่อติ๊ก "จำเครื่องนี้ไว้" (ค่าเริ่มต้น) — มือถือปิดแท็บแล้วเปิดใหม่ไม่ต้องล็อกอินซ้ำ
const getKey = () => { try { return localStorage.getItem(KEY_STORE) || sessionStorage.getItem(KEY_STORE) || ''; } catch(_) { return sessionStorage.getItem(KEY_STORE) || ''; } };
const saveKey = (k, remember) => { try { if (remember) { localStorage.setItem(KEY_STORE, k); sessionStorage.removeItem(KEY_STORE); } else { sessionStorage.setItem(KEY_STORE, k); localStorage.removeItem(KEY_STORE); } } catch(_) { sessionStorage.setItem(KEY_STORE, k); } };
const clearKey = () => { try { localStorage.removeItem(KEY_STORE); } catch(_){} sessionStorage.removeItem(KEY_STORE); };
const DATA_CACHE = "hoh-admin-data";   // ข้อมูลรอบล่าสุด — เปิดหน้าใหม่โชว์ทันทีไม่ต้องรอชีต
const LAST_IMPORT = "hoh-last-import"; // วันที่นำเข้าไฟล์ Booking ครั้งล่าสุด (เตือนให้ทำรายสัปดาห์)
const THEME_KEY = "hoh-admin-theme";
const EXP_CATS = ["ค่าน้ำ", "ค่าไฟ", "เน็ต/เคเบิล", "เงินเดือน", "แม่บ้าน/ของใช้", "ซ่อมบำรุง", "ค่าคอม OTA", "การตลาด", "อื่นๆ"];
const SITE_URL = "https://houseofhappinessbangkok.com";
const OTA_COMMISSION = 0.20; // ค่าคอมมิชชั่น Booking.com โดยประมาณ (ใช้คำนวณ "ไม่เสียค่าคอมฯ" ในหน้ารายรับ) — เจ้าของแก้ตัวเลขนี้ได้
const MAP_LINK = "https://maps.google.com/?q=House%20of%20Happiness%20558%2F1%20Tha%20Din%20Daeng%20Khlong%20San%20Bangkok";
const $ = (id) => document.getElementById(id);

/* ---------- icons (inline, Lucide-style) ---------- */
const ICONS = {
  bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18h18"/><path d="M5 18a7 7 0 0 1 14 0"/><path d="M12 8V6"/><path d="M10 6h4"/></svg>',
  sun:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  timeline:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h10M3 12h16M3 18h7"/><rect x="15" y="4" width="6" height="4" rx="1"/><rect x="12" y="16" width="9" height="4" rx="1"/></svg>',
  grid:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  sparkle:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/></svg>',
  calendar:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  list:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
  wallet:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M4 5v14a2 2 0 0 0 2 2h14V7"/><path d="M16 13h4v4h-4a2 2 0 0 1 0-4z"/></svg>',
  search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
  plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  refresh:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/></svg>',
  logout:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/></svg>',
  chevL:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6"/></svg>',
  chevR:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
  chevU:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 15 6-6 6 6"/></svg>',
  chevD:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  x:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>',
  checkCircle:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>',
  arrow:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  login:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5M15 12H3"/></svg>',
  lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  users:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M22 20a7 7 0 0 0-5-6.7"/></svg>',
  phone:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6.2 6.2l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
  moon2:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  alert:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
  note:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 13h6M9 17h4"/></svg>',
  globe:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>',
  clock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  download:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M6 11l6 6 6-6"/><path d="M4 21h16"/></svg>',
  upload:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17V5M6 9l6-6 6 6"/><path d="M4 21h16"/></svg>',
  message:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-8 8H8l-5 3 1.5-4.5A8 8 0 1 1 21 12z"/></svg>',
  move:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/></svg>',
  edit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  more:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/></svg>',
  mail:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  copy:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  broom:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m20 3-9 9"/><path d="M11 12 7.5 8.5a2 2 0 0 0-2.8 0L3 10.2a1 1 0 0 0 0 1.4L12.4 21a1 1 0 0 0 1.4 0l1.7-1.7a2 2 0 0 0 0-2.8z"/></svg>',
  file:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>',
};
Object.assign(ICONS, {
  printer:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7"/></svg>',
  eye:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 10.6a3 3 0 0 0 4.2 4.2"/><path d="M9.9 5.2A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2"/><path d="M6.6 6.6C3.8 8.6 2 12 2 12s3.5 7 10 7c1.6 0 3-.4 4.3-1"/></svg>',
  wifiOff:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.5a10 10 0 0 1 5.2-2.7"/><path d="M19 12.5a10 10 0 0 0-2.4-1.7"/><path d="M2 8.8a15 15 0 0 1 4.4-2.6"/><path d="M22 8.8a15 15 0 0 0-11.3-3.6"/><circle cx="12" cy="20" r="1" fill="currentColor"/></svg>',
  share:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>',
  keyboard:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M9 13h6"/></svg>',
  whatsapp:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21l1.6-4.7A9 9 0 1 1 8 19.6L3 21z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.4-1.9-1-1 .8a4 4 0 0 1-2.2-2.2l.8-1-1-1.9L9 9.5z"/></svg>',
});
const ic = n => `<span class="ic">${ICONS[n]||''}</span>`;
function paintIcons(root){ (root||document).querySelectorAll('[data-ic]').forEach(el => { el.innerHTML = ICONS[el.dataset.ic] || ''; el.removeAttribute('data-ic'); }); }

/* ---------- date helpers (ไทย) ---------- */
const TH_MON_AB = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const TH_MON = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
const TH_DOW_AB = ['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'];
const TH_DOW = ['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'];
const EN_MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const isYMD = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s||''));
const toD = ymd => { const [y,m,d] = ymd.split('-').map(Number); return new Date(y, m-1, d); };
const toYMD = dt => `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
const addDays = (ymd, n) => { const d = toD(ymd); d.setDate(d.getDate()+n); return toYMD(d); };
const diffDays = (a, b) => Math.round((toD(b) - toD(a)) / 86400000);
const dow = ymd => toD(ymd).getDay();
const beYear = ymd => Number(ymd.slice(0,4)) + 543;
const fmtD = ymd => { if(!isYMD(ymd)) return '—'; const d = toD(ymd); return `${d.getDate()} ${TH_MON_AB[d.getMonth()]}`; };
const fmtDY = ymd => { if(!isYMD(ymd)) return '—'; const d = toD(ymd); return `${d.getDate()} ${TH_MON_AB[d.getMonth()]} ${String(beYear(ymd)).slice(2)}`; };
const fmtLong = ymd => { if(!isYMD(ymd)) return '—'; const d = toD(ymd); return `${TH_DOW[d.getDay()]} ${d.getDate()} ${TH_MON[d.getMonth()]} ${beYear(ymd)}`; };
const fmtEN = ymd => isYMD(ymd) ? `${Number(ymd.slice(8,10))} ${EN_MONTHS[Number(ymd.slice(5,7))-1]} ${ymd.slice(0,4)}` : '—';
const fmtMonth = ym => { const [y,m] = ym.split('-').map(Number); return `${TH_MON[m-1]} ${y+543}`; };
const fmtMonthAb = ym => { const [y,m] = ym.split('-').map(Number); return `${TH_MON_AB[m-1]} ${String(y+543).slice(2)}`; };
const daysInMonth = ym => { const [y,m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const esc = s => String(s??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const bahtNum = v => Number(String(v == null ? '' : v).replace(/[^\d.]/g, '')) || 0;
const baht = n => (n === '' || n == null || isNaN(Number(n))) ? '—' : Number(n).toLocaleString('th-TH');
const hasAmt = b => bahtNum(b.amount) > 0;
const fmtRange = (ci, co) => { if(!isYMD(ci)) return '—'; if(!isYMD(co)) return `${fmtD(ci)} → ?`; const a = toD(ci), b2 = toD(co); return a.getMonth()===b2.getMonth() ? `${a.getDate()}–${b2.getDate()} ${TH_MON_AB[a.getMonth()]}` : `${fmtD(ci)}–${fmtD(co)}`; };

/* ---------- ข้อมูลจริงจาก /api/data ---------- */
let DATA = null;          // payload ดิบ
let TODAY = toYMD(new Date());
let BOOKINGS = [];        // อ้าง object เดียวกับ DATA.bookings (mutate ในโหมดตัวอย่างได้)
let ROOMS = [];           // [{no,label,type,twin,tag}]
let CLEAN = {};           // {no:'dirty'}
let ROOM_NOTES = {};      // {no: note}
let ORDERS = [];          // ออเดอร์รูมเซอร์วิสจากเว็บ (แท็บ Orders)
let AUDIT = [];           // ประวัติการแก้จาก audit_log (เจ้าของเท่านั้น)
let SYNC_AT = '';
let SYNC_TS = 0;          // เวลาซิงก์ล่าสุด (ms) — ใช้ตัดสินว่าข้อมูลเก่าพอจะดึงใหม่ไหม

function roomMeta(no){
  const twin = /twin$/i.test(no);
  const label = twin ? no.replace(/twin$/i, '') : (no === '714-จองตรง' ? '714' : no);
  const tag = no === '714-จองตรง' ? 'จองตรง' : (/^งิ้ว/.test(no) ? 'ตึกงิ้ว' : '');
  return { no, label, twin, tag, type: twin ? 'ทวิน' : 'ดับเบิล' };
}
function adopt(j){
  DATA = j;
  TODAY = j.today || toYMD(new Date());
  BOOKINGS = j.bookings || [];
  ORDERS = j.orders || [];
  AUDIT = Array.isArray(j.audit) ? j.audit : [];
  ROOMS = (j.rooms || []).map(r => roomMeta(String(r.room || '').trim())).filter(r => r.no);
  CLEAN = {}; ROOM_NOTES = {};
  (j.rooms || []).forEach(r => {
    const no = String(r.room || '').trim();
    if (String(r.clean || '') === 'รอทำความสะอาด') CLEAN[no] = 'dirty';
    if (String(r.note || '').trim()) ROOM_NOTES[no] = String(r.note).trim();
  });
  applyPending();
  SYNC_AT = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  SYNC_TS = Date.now();
}

const relDay = ymd => { if(!isYMD(ymd)) return ''; const n = diffDays(TODAY, ymd); if(n===0) return 'วันนี้'; if(n===1) return 'พรุ่งนี้'; if(n===-1) return 'เมื่อวาน'; if(n>1) return `อีก ${n} วัน`; return `${-n} วันก่อน`; };

/* ---------- ตัวจำแนกสถานะ (regex แบบเดิม — ทนสตริงที่พิมพ์เพี้ยนในชีต) ---------- */
// "ไม่กันห้อง": ยกเลิก · ไม่มา (no-show) · เก็บถาวร (รายการเก่าไม่มีวันที่) — กฎเดียวกับ api/_store.js INACTIVE_RE
const isCancelled = b => /ยกเลิก|cancel|ไม่มา|no.?show|เก็บถาวร|archiv/i.test(String(b.status||''));
// ผังห้องมี 18 ช่อง แต่ขายจริง 15 ยูนิต (เจ้าของยืนยัน พ.ย. 2569) — อัตราเข้าพักหารด้วยยูนิตที่ขายได้
const SELLABLE_ROOMS = 15;
const sellableRooms = () => Math.min(ROOMS.length || SELLABLE_ROOMS, SELLABLE_ROOMS) || 1;
const isArchived = b => /เก็บถาวร|archiv/i.test(String(b.status||''));
const isNoShow = b => /ไม่มา|no.?show/i.test(String(b.status||''));
const createdYMD = b => { const s = String(b.created||'').trim().slice(0,10); return isYMD(s) ? s : ''; };
const undated = b => !isCancelled(b) && (!isYMD(b.checkin) || !isYMD(b.checkout));
// เก็บถาวรได้เฉพาะรายการที่ "ไม่มีวันเข้า" จริง ๆ — รายการที่มีวันเข้า (ขาดแค่วันออก) คือแขกที่จะมา/กำลังพัก ห้ามปล่อยห้อง
const archivable = b => !isCancelled(b) && !isYMD(b.checkin) && !isInhouse(b) && !isCheckedOut(b);
const isCheckedOut = b => /เช็คเอาต์|checked.?out/i.test(String(b.status||''));
const isInhouse = b => /เข้าพัก/.test(String(b.status||''));
const needsFix = b => !isCancelled(b) && (!isYMD(b.checkin) || !isYMD(b.checkout) || !String(b.name||'').trim());
const isPending = b => !isCancelled(b) && !isInhouse(b) && !isCheckedOut(b) && !needsFix(b) && /รอ|pending/i.test(String(b.status||''));
const isConfirmedSt = b => !isCancelled(b) && !isInhouse(b) && !isCheckedOut(b) && !needsFix(b) && !isPending(b);
const active = b => !isCancelled(b);
// นับเป็นรายรับ/ค้างชำระ: ต้องยืนยันแล้ว — คำขอ "รอยืนยัน" ยังไม่ได้คุยกับแขก ไม่ใช่เงินจริง
const isRevenue = b => active(b) && !isPending(b);
const isDirect = b => !/booking\.com/i.test(String(b.source||''));
const guestReqOf = b => { const m = String(b.note||'').match(/คำขอแขก:\s*([^|]*)/); return m ? m[1].trim() : ''; };
const guestEmailOf = b => { const m = String(b.note||'').match(/อีเมล:\s*([^\s@|·]+@[^\s@|·]+\.[^\s@|·)]+)/); return m ? m[1] : ''; };
const arrivalOf = b => { const m = String(b.note||'').match(/มาถึง:\s*([^|·]+)/); return m ? m[1].trim() : ''; };
const mailtoOf = b => `mailto:${guestEmailOf(b)}?subject=${encodeURIComponent('House of Happiness — booking request #' + String(b.id||''))}`;
const noteWithoutReq = b => String(b.note||'').split('|').map(s=>s.trim()).filter(s=>s && s.indexOf('คำขอแขก:')!==0).join(' | ');

/* ---------- derived ---------- */
const roomOf = no => ROOMS.find(r => r.no===no);
const roomLabel = no => { const r = roomOf(no); return r ? r.label : (no || '—'); };
const effCheckout = b => isYMD(b.checkout) ? b.checkout : (isYMD(b.checkin) ? addDays(b.checkin, 1) : '');
const nightsOf = b => (isYMD(b.checkin) && effCheckout(b)) ? Math.max(1, diffDays(b.checkin, effCheckout(b))) : 1;
const bookingById = id => BOOKINGS.find(b => String(b.id)===String(id));
const displayName = b => String(b.name||'').trim() || `ไม่มีชื่อ · ${b.id}`;
const roomsCount = b => { const n = Number(b.rooms); return Number.isFinite(n) && n > 1 ? Math.floor(n) : 1; };
/* คืนที่มีแขกนอนจริง: รายการเช็คเอาต์แล้วยังนับคืนที่ผ่านมา (ประวัติ) แต่ไม่นับจากวันนี้ไป */
/* วันที่ห้องถูกใช้ถึง: แขกที่ "เข้าพักอยู่" แต่เลยวันออกหรือไม่ทราบวันออก ยังอยู่ในห้องจริง → ถือว่าใช้ห้องถึงคืนนี้
   จนกว่าจะกดเช็คเอาต์ (ไม่งั้นห้องขึ้น "ว่าง" และจัดแขกใหม่ทับได้) — กฎเดียวกับ roomConflict ใน api/_store.js */
const stayEnd = b => (isInhouse(b) && isYMD(b.checkin) && b.checkin <= TODAY && (!isYMD(b.checkout) || b.checkout < TODAY)) ? addDays(TODAY, 1) : effCheckout(b);
const isOverdue = b => isInhouse(b) && isYMD(b.checkout) && b.checkout < TODAY;
// เวลาเช็คเอาต์ของที่พัก: เลยเวลานี้ในวันออกแล้วยังไม่กดเช็คเอาต์ ไทม์ไลน์จะเตือน (แม่บ้านรอข้อมูลนี้อยู่)
const CHECKOUT_HM = '12:00';
// ไทม์ไลน์ทำป้ายให้ช่องว่างก่อนการจองถัดไปที่ยาวไม่เกินเท่านี้ (ช่องว่างยาวกว่านี้ไม่ใช่ช่องที่ต้องรีบขาย)
const GAP_MAX_NIGHTS = 3;
const coversNight = (b, ymd) => active(b) && isYMD(b.checkin) && b.checkin <= ymd && stayEnd(b) > ymd && !(isCheckedOut(b) && ymd >= TODAY);
const stayingOn = ymd => BOOKINGS.filter(b => coversNight(b, ymd));
const occupiedOn = ymd => stayingOn(ymd).reduce((s,b) => s + roomsCount(b), 0);
const overlaps = (b, ci, co) => isYMD(b.checkin) && b.checkin < co && stayEnd(b) > ci;
function roomBookings(no){ return BOOKINGS.filter(b => String(b.room_no||'')===no && active(b)); }
function roomFreeFor(no, ci, co, excludeId){
  return !roomBookings(no).some(b => String(b.id)!==String(excludeId) && !isCheckedOut(b) && overlaps(b, ci, co));
}
function roomState(no){
  const bs = roomBookings(no);
  const inHouse = bs.find(b => isInhouse(b) && isYMD(b.checkin) && b.checkin <= TODAY);
  const arriving = bs.find(b => !isInhouse(b) && !isCheckedOut(b) && b.checkin===TODAY);
  const next = bs.filter(b => !isInhouse(b) && !isCheckedOut(b) && isYMD(b.checkin) && b.checkin > TODAY).sort((a,b)=>a.checkin<b.checkin?-1:1)[0];
  const dirty = CLEAN[no]==='dirty';
  let st = 'free';
  if(inHouse && isYMD(inHouse.checkout) && inHouse.checkout <= TODAY) st = 'dep'; // ออกวันนี้ หรือเลยวันออกแล้วยังไม่กดเช็คเอาต์
  else if(inHouse) st = 'occ';
  else if(arriving) st = 'arr';
  else if(dirty) st = 'dirty';
  return { state: st, inHouse, arriving, next, dirty };
}
const ST_LABEL = { free:'ว่าง', occ:'เข้าพักอยู่', arr:'เช็คอินวันนี้', dep:'เช็คเอาต์วันนี้', dirty:'รอทำความสะอาด' };
function statusPill(st){
  const s = String(st||'').trim();
  let cls = 'done', lbl = s || '—';
  if (/ไม่มา|no.?show/i.test(s)) { cls='cancel'; lbl='ไม่มา'; }
  else if (/เก็บถาวร|archiv/i.test(s)) { cls='cancel'; lbl='เก็บถาวร'; }
  else if (/ยกเลิก|cancel/i.test(s)) { cls='cancel'; lbl='ยกเลิก'; }
  else if (/เข้าพัก/.test(s)) { cls='occ'; lbl='เข้าพักอยู่'; }
  else if (/เช็คเอาต์|checked.?out/i.test(s)) { cls='done'; lbl='เช็คเอาต์แล้ว'; }
  else if (/รอเติม/.test(s)) { cls='info'; lbl='รอเติมข้อมูล'; }
  else if (/รอ|pending/i.test(s)) { cls='pend'; lbl='รอยืนยัน'; }
  else if (/ยืนยัน/.test(s)) { cls='arr'; lbl='ยืนยันแล้ว'; }
  return `<span class="pill ${cls}">${esc(lbl)}</span>`;
}
function srcMark(b){ return isDirect(b) ? `<span class="src direct">${/เว็บไซต์/.test(String(b.source||''))?'เว็บไซต์':esc(b.source||'จองตรง')}</span>` : `<span class="src bdc">B.com</span>`; }
// ป้ายจากอีเมล Booking.com ที่ต้องมีคนเปิด Extranet ตรวจ (ระบบจดไว้ในโน้ต — ลบท่อนนั้นออกจากโน้ตเมื่อตรวจแล้ว ป้ายจะหายไป)
const otaFlag = b => {
  const n = String(b.note||'');
  if (/มีอีเมลเรื่องขอยกเลิก/.test(n)) return 'แขกขอยกเลิก · ตรวจ Extranet';
  if (/อีเมลแจ้งยกเลิกมาหลังแขกเข้าพัก/.test(n)) return 'มีอีเมลยกเลิกหลังเข้าพัก · ตรวจ Extranet';
  if (/มีการแก้ไขตามอีเมล/.test(n)) return 'Booking.com แจ้งแก้ไข · ตรวจ Extranet';
  return '';
};
// วันที่ระบบรับ "ยกเลิก" จากอีเมล Booking.com (ท่อน "ยกเลิกตามอีเมล 2026-12-06 09:10" ในโน้ต) — เอาฉบับล่าสุด
const mailCancelDay = b => { const m = String(b.note||'').match(/ยกเลิกตามอีเมล (\d{4}-\d{2}-\d{2})/g); return m ? m[m.length-1].slice(-10) : ''; };
const MAIL_CANCEL_WINDOW = 2;
const mailCancelled = () => BOOKINGS.filter(b => /ยกเลิก/.test(String(b.status||'')) && mailCancelDay(b) >= addDays(TODAY, -MAIL_CANCEL_WINDOW) && (!isYMD(b.checkout) || b.checkout >= TODAY))
  .sort((a,b) => String(a.checkin) < String(b.checkin) ? -1 : 1);
const reqBadge = b => { const r = guestReqOf(b); return r ? `<span class="req" title="${esc(r)}">⚠ ${esc(r.length>36?r.slice(0,36)+'…':r)}</span>` : ''; };
function todayQueue(){
  const arrivals = BOOKINGS.filter(b => active(b) && !isInhouse(b) && !isCheckedOut(b) && b.checkin===TODAY);
  const departures = BOOKINGS.filter(b => isInhouse(b) && effCheckout(b)===TODAY);
  const pending = BOOKINGS.filter(b => isPending(b));
  const needsInfo = BOOKINGS.filter(b => !isCancelled(b) && needsFix(b));
  const unassignedAll = BOOKINGS.filter(b => isConfirmedSt(b) && !String(b.room_no||'').trim() && effCheckout(b) > TODAY).sort((a,b)=>a.checkin<b.checkin?-1:1);
  const unassigned = unassignedAll.filter(b => b.checkin !== TODAY);
  const dirty = ROOMS.filter(r => CLEAN[r.no]==='dirty');
  const overdue = BOOKINGS.filter(b => isInhouse(b) && effCheckout(b) && effCheckout(b) < TODAY);
  // เลยวันเข้าแล้วแต่ยังไม่กดเช็คอิน (ย้อนหลัง 7 วัน) — ห้องยังถูกกันไว้ ต้องตัดสินว่าเช็คอิน / พักแล้ว / ไม่มา
  const lateFrom = addDays(TODAY, -LATE_WINDOW);
  const lateAll = BOOKINGS.filter(b => (isConfirmedSt(b) || isPending(b)) && isYMD(b.checkin) && b.checkin < TODAY);
  const late = lateAll.filter(b => b.checkin >= lateFrom).sort((a,b) => a.checkin < b.checkin ? -1 : 1);
  // รอเติมข้อมูล: ป้าย/ไทล์นับเฉพาะที่เพิ่งเข้ามา 7 วัน (รายการเก่าที่ค้างเป็นร้อยทำให้ป้ายแดงตลอดจนไม่มีความหมาย)
  const infoFrom = addDays(TODAY, -NEEDS_INFO_WINDOW);
  const needsInfoRecent = needsInfo.filter(b => createdYMD(b) >= infoFrom);
  return { arrivals, departures, pending, needsInfo, needsInfoRecent, unassigned, unassignedAll, dirty, overdue, late, lateOlder: lateAll.length - late.length };
}
const LATE_WINDOW = 7, NEEDS_INFO_WINDOW = 7;
// จำนวนแถวที่โชว์ก่อนกด "ดูอีก" ของแต่ละกลุ่มในคิวงาน (เช็คอิน/เช็คเอาต์วันนี้ไม่ย่อ — ต้องเห็นครบ)
const Q_LIMIT = { 'g-late': 3, 'g-un': 4, 'g-msg': 3, 'g-mailcancel': 3, 'g-info': 3 };
function monthStats(ym){
  const dim = daysInMonth(ym), y = ym.slice(0,4), m = ym.slice(5,7);
  let nights = 0; const perDay = [];
  for(let d=1; d<=dim; d++){ const ymd = `${y}-${m}-${String(d).padStart(2,'0')}`; const n = occupiedOn(ymd); perDay.push(n); nights += n; }
  const count = BOOKINGS.filter(b => active(b) && String(b.checkin||'').startsWith(ym)).length;
  const income = BOOKINGS.filter(b => isRevenue(b) && String(b.checkin||'').startsWith(ym)).reduce((s,b)=>s+bahtNum(b.amount),0);
  const totalRooms = sellableRooms();
  return { nights, occ: Math.min(100, Math.round(nights/(totalRooms*dim)*100)), count, perDay, income };
}

/* ---------- การชำระเงิน (paid = รับแล้ว · pay_status = ค้างชำระ/มัดจำแล้ว/จ่ายครบ/จ่ายผ่าน Booking) ---------- */
const PAY_LABEL = { unpaid:'ค้างชำระ', deposit:'มัดจำแล้ว', full:'จ่ายครบ', ota:'จ่ายผ่าน Booking', none:'ไม่ระบุยอด' };
const PAY_OPTIONS = ['', 'ค้างชำระ', 'มัดจำแล้ว', 'จ่ายครบ', 'จ่ายผ่าน Booking'];
function payState(b){
  const st = String(b.pay_status||'');
  if (/booking/i.test(st)) return 'ota';
  if (/ครบ/.test(st)) return 'full';
  if (/มัดจำ/.test(st)) return 'deposit';
  if (/ค้าง/.test(st)) return 'unpaid';
  if (!hasAmt(b)) return 'none';
  const paid = bahtNum(b.paid);
  if (paid >= bahtNum(b.amount)) return paid > 0 ? 'full' : 'unpaid';
  return paid > 0 ? 'deposit' : 'unpaid';
}
const payPill = b => { const k = payState(b); return k==='none' ? '' : `<span class="pill pay ${k}">${PAY_LABEL[k]}${k==='deposit'&&bahtNum(b.paid)?` ฿${baht(bahtNum(b.paid))}`:''}</span>`; };
// ค้างชำระที่ต้องตาม: ยังไม่เช็คเอาต์ มียอด และเข้าพักภายใน 7 วัน (รวมที่พักอยู่)
function unpaidList(){
  if (isStaff()) return [];
  return BOOKINGS.filter(b => active(b) && !isCheckedOut(b) && hasAmt(b) && ['unpaid','deposit'].includes(payState(b)) && isYMD(b.checkin) && b.checkin <= addDays(TODAY, 7))
    .sort((a,b) => String(a.checkin) < String(b.checkin) ? -1 : 1);
}

/* ---------- รูมเซอร์วิส (แท็บ Orders) ---------- */
const orderCancelled = o => /ยกเลิก|cancel/i.test(String(o.status||''));
const orderDone = o => /ส่งแล้ว|done|deliver/i.test(String(o.status||''));
const orderConfirmed = o => !orderCancelled(o) && !orderDone(o) && /ยืนยันแล้ว|confirm/i.test(String(o.status||''));
const orderPending = o => !orderCancelled(o) && !orderDone(o) && !orderConfirmed(o);
const orderKey = o => orderCancelled(o) ? 'cancel' : orderDone(o) ? 'done' : orderConfirmed(o) ? 'confirmed' : 'pending';
const ORDER_LABEL = { pending:'รอยืนยันในแชท', confirmed:'ยืนยันแล้ว · รอส่ง', done:'ส่งแล้ว · รับเงินสด', cancel:'ยกเลิก' };
const ORDER_PILL = { pending:'pend', confirmed:'arr', done:'free', cancel:'dirty' };
const orderById = id => ORDERS.find(o => String(o.id)===String(id));
const ordersOn = d => ORDERS.filter(o => !orderCancelled(o) && String(o.date||'')===d).sort((a,b) => String(a.time) < String(b.time) ? -1 : 1);
const ordersPending = () => ORDERS.filter(o => orderPending(o) && String(o.date||'') >= TODAY);
// เวลาตอนนี้ของกรุงเทพฯ แบบ HH:MM (เทียบกับเวลารับอาหารของออเดอร์)
const nowHM = () => { try { return new Intl.DateTimeFormat('en-GB', { timeZone:'Asia/Bangkok', hour:'2-digit', minute:'2-digit', hour12:false }).format(new Date()); } catch(e){ const d = new Date(); return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'); } };
// ออเดอร์ที่ยังต้องลงมือ: ยังไม่ยืนยัน (ทุกวันที่ ย้อนหลังไม่เกิน 3 วัน) + ยืนยันแล้วแต่ยังไม่ส่งของวันนี้/ที่เลยวันมาแล้ว
const orderLate = o => !orderCancelled(o) && !orderDone(o) && (String(o.date||'') < TODAY || (String(o.date||'') === TODAY && String(o.time||'') < nowHM()));
function ordersTodo(){
  const from = addDays(TODAY, -3);
  return ORDERS.filter(o => { const d = String(o.date||''); if (!isYMD(d) || d < from) return false; return orderPending(o) || (orderConfirmed(o) && d <= TODAY); })
    .sort((a,b) => (a.date+a.time) < (b.date+b.time) ? -1 : 1);
}
const orderSlot = o => String(o.time||'') < '12:30' ? 'รอบเช้า 9:00–11:30' : 'รอบบ่าย 13:30–15:30';
const orderItems = o => String(o.items||'').split(/;\s*/).filter(Boolean);
// เช็คว่าห้อง+ชื่อที่แขกกรอกตรงกับการจองที่พักอยู่คืนนั้นไหม (กันส่งผิดห้อง/คนนอกสั่ง)
const normName = n => String(n||'').toLowerCase().replace(/[^a-z0-9฀-๿]+/g,' ').trim();
function orderMatch(o){
  const no = ROOMS.find(r => r.label === String(o.room||'').trim() || r.no === String(o.room||'').trim());
  if (!no) return { ok:false, reason:'ไม่มีห้องนี้', b:null };
  const d = isYMD(o.date) ? o.date : TODAY;
  const b = roomBookings(no.no).find(x => !isCheckedOut(x) && isYMD(x.checkin) && x.checkin <= d && effCheckout(x) >= d) || null;
  if (!b) return { ok:false, reason:'ไม่มีแขกพักห้องนี้วันนั้น', b:null };
  const a = normName(o.name), g = normName(b.name);
  const tok = a.split(' ').filter(t => t.length >= 3);
  const ok = !!a && !!g && (g.includes(a) || a.includes(g) || tok.some(t => g.includes(t)));
  return { ok, reason: ok ? '' : `ชื่อไม่ตรงกับผู้จอง (${displayName(b)})`, b };
}
function orderRow(o, opts={}){
  const k = orderKey(o), m = orderMatch(o), items = orderItems(o);
  const acts = [];
  if (k==='pending') acts.push(`<button class="btn sm good" data-act="order-confirm" data-id="${esc(o.id)}">${ic('check')}ยืนยัน</button>`);
  if (k==='confirmed') acts.push(`<button class="btn sm primary" data-act="order-done" data-id="${esc(o.id)}">${ic('check')}ส่งแล้ว · รับ ฿${baht(bahtNum(o.total))}</button>`);
  return `<div class="od-row ${k}" data-act="open-order" data-id="${esc(o.id)}">
    <div class="od-time"><b>${esc(o.time||'—')}</b>${opts.date?`<small>${fmtD(o.date)}</small>`:''}</div>
    <div class="q-room ${m.b?'':'none'}" style="width:48px;height:40px;font-size:14px">${esc(o.room||'?')}</div>
    <div style="min-width:0">
      <div class="q-name"><span class="nm">${esc(o.name||'ไม่มีชื่อ')}</span><span class="src ${o.channel==='whatsapp'?'wa':'direct'}">${o.channel==='whatsapp'?'WhatsApp':'LINE'}</span>${m.ok?'':`<span class="pill dirty" title="${esc(m.reason)}">⚠ ${esc(m.reason)}</span>`}</div>
      <div class="od-items">${esc(items.join(' · ')) || '<span class="faint">—</span>'}</div>
      ${String(o.note||'').trim()?`<div class="q-meta"><span>${ic('note')}${esc(o.note)}</span></div>`:''}
    </div>
    <div class="od-right"><div class="num od-total">฿${baht(bahtNum(o.total))}</div><span class="pill ${ORDER_PILL[k]}">${ORDER_LABEL[k]}</span></div>
    <div class="q-acts">${acts.join('')}</div></div>`;
}
function renderOrders(){
  const el = $('ordersCard'); if(!el) return;
  const today = ordersOn(TODAY), tmr = ordersOn(addDays(TODAY,1));
  const future = ORDERS.filter(o => !orderCancelled(o) && String(o.date||'') > addDays(TODAY,1)).length;
  const sec = (title, list, empty) => `<div class="q-group"><div class="q-head">${title}<span class="n">${list.length}</span></div>${list.length ? list.map(o => orderRow(o)).join('') : `<div class="q-empty">${ic('checkCircle')}${empty}</div>`}</div>`;
  const slots = list => { const am = list.filter(o => String(o.time||'') < '12:30'), pm = list.filter(o => String(o.time||'') >= '12:30'); return (am.length&&pm.length) ? `${sec('วันนี้ · รอบเช้า 9:00–11:30', am, '')}${sec('วันนี้ · รอบบ่าย 13:30–15:30', pm, '')}` : sec('วันนี้', list, 'ไม่มีออเดอร์วันนี้'); };
  el.innerHTML = `<div class="card-h" style="padding-bottom:6px"><h2>รูมเซอร์วิส</h2><span class="sub">สั่งล่วงหน้าจากเว็บ · จ่ายเงินสดตอนส่ง</span><span class="grow"></span>${future?`<button class="btn ghost sm" data-act="orders-all">ถัดไปอีก ${future} ${ic('arrow')}</button>`:''}</div>
    ${slots(today)}${sec('พรุ่งนี้ · เตรียมของ', tmr, 'ยังไม่มีออเดอร์พรุ่งนี้')}`;
}
function openOrder(id){
  const o = orderById(id); if(!o) return;
  const k = orderKey(o), m = orderMatch(o);
  const acts = [];
  if (k==='pending') acts.push(`<button class="btn good" data-act="order-confirm" data-id="${esc(o.id)}">${ic('check')}ยืนยันออเดอร์</button>`);
  if (k==='confirmed') acts.push(`<button class="btn primary" data-act="order-done" data-id="${esc(o.id)}">${ic('check')}ส่งแล้ว · รับเงินสด ฿${baht(bahtNum(o.total))}</button>`);
  if (k!=='cancel' && k!=='done') acts.push(`<button class="btn danger" data-act="order-cancel" data-id="${esc(o.id)}">ยกเลิกออเดอร์</button>`);
  if (k==='cancel') acts.push(`<button class="btn soft" data-act="order-restore" data-id="${esc(o.id)}">กู้คืนเป็นยืนยันแล้ว</button>`);
  const kitchen = [`🍽 ห้อง ${o.room} · ${fmtDY(o.date)} ${o.time}`, `ชื่อ: ${o.name}`].concat(orderItems(o).map(x => '• ' + x)).concat([`รวม ฿${baht(bahtNum(o.total))} (เงินสดตอนส่ง)`, String(o.note||'').trim() ? `หมายเหตุ: ${o.note}` : '']).filter(Boolean).join('\n');
  openSheet({
    title: `ออเดอร์ห้อง ${esc(o.room||'?')}`,
    sub: `<span class="mono">#${esc(o.id)}</span> <span class="pill ${ORDER_PILL[k]}">${ORDER_LABEL[k]}</span> <span class="faint">สั่งเมื่อ ${esc(String(o.created||'').slice(0,16))} ทาง ${o.channel==='whatsapp'?'WhatsApp':'LINE'}</span>`,
    body: `<div class="stay"><div><div class="l">รับอาหาร</div><div class="v">${fmtDY(o.date)}</div><div class="faint" style="font-size:12px">${isYMD(o.date)?TH_DOW[dow(o.date)]+(relDay(o.date)?' · '+relDay(o.date):''):''}</div></div><div class="arrow"><b>${esc(o.time||'—')}</b>${esc(orderSlot(o))}</div><div style="text-align:right"><div class="l">ยอดรวม</div><div class="v num">฿${baht(bahtNum(o.total))}</div><div class="faint" style="font-size:12px">เงินสดตอนส่ง</div></div></div>
      <dl class="kv"><dt>ผู้สั่ง</dt><dd>${esc(o.name||'—')}</dd>
      <dt>ห้อง</dt><dd>${esc(o.room||'—')}${m.b?` <span class="faint" style="font-weight:400">· ผู้จอง ${esc(displayName(m.b))} ${statusPill(m.b.status)}</span>`:''}</dd>
      <dt>ตรวจสอบ</dt><dd>${m.ok?'<span class="pill free">✓ ชื่อ/ห้องตรงกับการจอง</span>':`<span class="pill dirty">⚠ ${esc(m.reason)}</span><div class="faint" style="font-size:12px;margin-top:4px">ทักถามในแชทก่อนยืนยัน</div>`}</dd>
      <dt>รายการ</dt><dd><ul class="od-list">${orderItems(o).map(x => `<li>${esc(x)}</li>`).join('') || '<li class="faint">—</li>'}</ul></dd>
      ${String(o.note||'').trim()?`<dt>หมายเหตุ</dt><dd>${esc(o.note)}</dd>`:''}
      ${k==='done'?`<dt>รับเงินแล้ว</dt><dd class="num">฿${baht(bahtNum(o.paid||o.total))}</dd>`:''}</dl>
      <div class="acts-grid">${acts.join('')}<button class="btn" data-act="copy-text" data-text="${esc(kitchen)}">${ic('copy')}คัดลอกส่งครัว</button></div>`,
  });
}
function openOrdersAll(){
  const list = ORDERS.filter(o => !orderCancelled(o) && String(o.date||'') >= TODAY).sort((a,b) => (a.date+a.time) < (b.date+b.time) ? -1 : 1);
  openSheet({ title:'ออเดอร์รูมเซอร์วิสทั้งหมด', sub:`<span class="faint">${list.length} รายการที่ยังไม่ส่ง · เรียงตามวันรับอาหาร</span>`,
    body: list.length ? list.map(o => orderRow(o, {date:true})).join('') : `<div class="q-empty">${ic('checkCircle')}ไม่มีออเดอร์ค้าง</div>`,
    foot: `<button class="btn" data-act="close-sheet">ปิด</button>` });
}
function renderOrdersPage(){
  const el = $('ordersPage'); if(!el) return;
  const todo = ordersTodo();
  const next = ORDERS.filter(o => orderConfirmed(o) && String(o.date||'') > TODAY).sort((a,b) => (a.date+a.time) < (b.date+b.time) ? -1 : 1);
  const done = ORDERS.filter(o => orderDone(o) && String(o.date||'') === TODAY).sort((a,b) => String(a.time) < String(b.time) ? -1 : 1);
  const cash = done.reduce((n, o) => n + bahtNum(o.paid || o.total), 0);
  const late = todo.filter(orderLate).length;
  const group = (title, list, empty, opts={}) => `<div class="q-group"><div class="q-head">${title}<span class="n">${list.length}</span></div>${list.length ? list.map(o => (orderLate(o) ? orderRow(o, opts).replace('class="od-row ', 'class="od-row late ') : orderRow(o, opts))).join('') : `<div class="q-empty">${ic('checkCircle')}${empty}</div>`}</div>`;
  el.innerHTML = `<div class="card-h" style="padding-bottom:6px"><h2>ออเดอร์</h2><span class="sub">${late ? `<span class="pill dirty">เลยเวลาแล้ว ${late}</span> ` : ''}เงินสดที่รับวันนี้ <b class="num">฿${baht(cash)}</b></span></div>
    ${group('ต้องทำ · ยืนยันในแชท / ส่งของ', todo, 'ไม่มีออเดอร์ค้าง', { date:true })}
    ${group('ถัดไป · ยืนยันแล้ว เตรียมของ', next, 'ยังไม่มีออเดอร์ล่วงหน้า', { date:true })}
    ${group(`ส่งแล้ววันนี้ · รวม ฿${baht(cash)}`, done, 'ยังไม่มีออเดอร์ที่ส่งวันนี้')}`;
}
async function setOrder(id, fields, msg){
  const o = orderById(id); if(!o) return;
  const r1 = await apiUpdate({ action:'orderupdate', id: o.id, fields });
  if(!r1) return;
  closeSheet();
  await afterAction(() => Object.assign(o, fields), msg);
}
function openUnpaid(){
  const list = unpaidList();
  const ota = list.filter(b => !isDirect(b));
  openSheet({ title:'ค้างชำระ', sub:`<span class="faint">การจองที่มียอดแต่ยังไม่ได้รับเงินครบ · เข้าพักภายใน 7 วัน${ota.length ? ' — แขก Booking.com ที่จ่ายออนไลน์แล้ว กด "ผ่าน Booking" รายการจะหายจากค้างชำระ' : ''}</span>`,
    body: list.length ? list.map(b => bookingRow(b, `${payPill(b)}${isDirect(b) ? '' : `<button class="btn sm" data-act="pay-ota" data-id="${esc(b.id)}">${ic('check')}ผ่าน Booking</button>`}<button class="btn sm good" data-act="pay-full" data-id="${esc(b.id)}">${ic('check')}รับครบ ฿${baht(bahtNum(b.amount))}</button>`, {amount:true})).join('') : `<div class="q-empty">${ic('checkCircle')}ไม่มีรายการค้างชำระ</div>`,
    foot: `${ota.length >= 2 ? `<button class="btn" data-act="pay-ota-all" data-n="${ota.length}">${ic('check')}Booking.com ทั้ง ${ota.length} รายการจ่ายผ่าน Booking</button>` : ''}<button class="btn" data-act="close-sheet">ปิด</button>` });
}
// แขก Booking.com จ่ายออนไลน์แล้ว (Payments by Booking) — ไม่ต้องตามเก็บที่โรงแรม
async function payOta(id){
  const b = bookingById(id); if(!b) return;
  const fields = { pay_status: 'จ่ายผ่าน Booking' };
  const r1 = await apiUpdate({ action:'update', id: b.id, fields });
  if(!r1) return;
  await afterAction(() => Object.assign(b, fields), `${displayName(b)} — จ่ายผ่าน Booking แล้ว`);
  if ($('sheet').classList.contains('on')) openUnpaid();
}
async function payOtaAll(){
  const list = unpaidList().filter(b => !isDirect(b));
  if (!list.length) return;
  let ok = 0;
  for (const b of list) { const r1 = await apiUpdate({ action:'update', id: b.id, fields: { pay_status: 'จ่ายผ่าน Booking' } }); if (r1) { ok++; b.pay_status = 'จ่ายผ่าน Booking'; } }
  closeSheet();
  await afterAction(() => {}, `ตั้ง "จ่ายผ่าน Booking" ให้ ${ok}/${list.length} รายการ`);
}
async function payFull(id){
  const b = bookingById(id); if(!b) return;
  const fields = { paid: String(bahtNum(b.amount)), pay_status: 'จ่ายครบ' };
  const r1 = await apiUpdate({ action:'update', id: b.id, fields });
  if(!r1) return;
  closeSheet();
  await afterAction(() => Object.assign(b, fields), `บันทึกรับเงิน ${displayName(b)} ครบแล้ว`);
}
/* ---------- แม่บ้าน (การ์ดข้างในหน้าวันนี้ — แทนหน้าแยกเดิม) ---------- */
// ห้องที่รอทำ: แขกคนล่าสุดที่เพิ่งออกพักกี่คืน (ดูย้อนไม่เกิน 7 วัน) — ใช้ติดป้าย "ตรวจละเอียด" ในรายการห้องที่ต้องทำ ตรงจุดที่แม่บ้านลงมือทำจริง
function lastStayNights(no){
  const b = roomBookings(no).filter(b => isCheckedOut(b) && isYMD(b.checkin) && isYMD(b.checkout) && b.checkout <= TODAY && diffDays(b.checkout, TODAY) <= 7).sort((a, b) => a.checkout < b.checkout ? 1 : -1)[0];
  return b ? Math.max(0, diffDays(b.checkin, b.checkout)) : 0;
}
// กำลังของแม่บ้านต่อวัน (เจ้าของกำหนด ธ.ค. 2569): ปกติ 5 ห้อง แน่นสุด 6 ห้อง — เกินนี้หน้าจอจะบอกว่าห้องไหนเลื่อนไปพรุ่งนี้ได้
const HK_CAP = 5, HK_CAP_MAX = 6;
// เวลาที่แขกจะมาถึง จากโน้ตของการจอง: Booking.com "Approximate time of arrival: 08:00" · "Late arrival 21:00" · จองตรง "มาถึง: 14:00–16:00" / "ก่อน 14:00" / "หลัง 22:00"
// คืน { min, label } หรือ null เมื่อแขกไม่ได้แจ้ง (ถือว่าเข้า 14:00 ตามเวลาเช็คอินปกติ)
const ARRIVE_DEFAULT_MIN = 14 * 60;
function arrivalEta(b){
  const note = String((b && b.note) || '');
  const direct = (note.match(/มาถึง:[^|]*/) || [''])[0], req = guestReqOf(b || {});
  const seg = direct || (/arriv|check.?-?in|เช็คอิน|มาถึง/i.test(req) ? req : '');
  const m = seg.match(/(\d{1,2})[:.](\d{2})/);
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  const t = `${String(+m[1]).padStart(2, '0')}:${m[2]}`, before = /ก่อน|before/i.test(seg), after = /หลัง|after/i.test(seg);
  return { min: +m[1] * 60 + +m[2] - (before ? 1 : 0) + (after ? 1 : 0), label: before ? hk('tBefore', t) : after ? hk('tAfter', t) : t };
}
function renderHK(){
  const list = $('hkList'); if(!list) return;
  paintHkLabels();
  const hkUi = isHK();
  const item = (r, pending) => { const rs = roomState(r.no); return { r, rs, pending: !!pending, eta: rs.arriving ? arrivalEta(rs.arriving) : null }; };
  const ready = ROOMS.filter(r => CLEAN[r.no]==='dirty').map(r => item(r, false));
  // ห้องออกวันนี้ที่ยังไม่ได้เช็คเอาต์ (ยังไม่ถูกแจ้งรอทำ) — เป็นงานของวันนี้เหมือนกัน จึงอยู่ในแผนและเรียงลำดับร่วมกับห้องที่รอทำ
  // (ธ.ค. 2569: เดิมเป็นปุ่มเล็กท้ายรายการ หน้าจอจริงจึงไม่มีกลุ่มให้เห็นเหมือนคู่มือเมื่อพนักงานยังไม่ได้กดเช็คเอาต์)
  const T = planDay(TODAY);
  const later = T.outs.filter(u => u.no && !u.done && CLEAN[u.no] !== 'dirty');
  const pend = later.map(u => roomOf(u.no)).filter(Boolean).map(r => item(r, true));
  const byLabel = (a, b) => String(roomLabel(a.r.no)).localeCompare(String(roomLabel(b.r.no)), 'th', { numeric:true });
  const nextOf = x => (x.rs.next && x.rs.next.checkin) || '9999-12-31';
  const isGreen = x => !x.pending && !x.rs.arriving && x.rs.state === 'occ';
  // ลำดับการทำ (เจ้าของเลือกแบบ A ธ.ค. 2569):
  // 1) ห้องที่มีแขกใหม่เข้าวันนี้ เรียงตามเวลาที่แขกจะมาถึง · 2) ป้ายเขียว = แขกยังพักอยู่และขอให้ทำ · 3) ที่เหลือ เรียงตามวันที่แขกถัดไปเข้า
  const split = rows => ({
    first: rows.filter(x => x.rs.arriving).sort((a, b) => (a.eta ? a.eta.min : ARRIVE_DEFAULT_MIN) - (b.eta ? b.eta.min : ARRIVE_DEFAULT_MIN) || byLabel(a, b)),
    green: rows.filter(isGreen).sort(byLabel),
    wait: rows.filter(x => !x.rs.arriving && !isGreen(x)).sort((a, b) => nextOf(a) < nextOf(b) ? -1 : nextOf(a) > nextOf(b) ? 1 : byLabel(a, b)),
  });
  const U = split(ready.concat(pend)), D = split(ready);
  const dirty = D.first.concat(D.green, D.wait);
  $('hkSub').textContent = dirty.length ? hk('dirtyN', dirty.length) : hk('allClean');
  const card = x => {
    const { r, rs, eta, pending } = x, green = isGreen(x);
    const reqRaw = guestReqOf(rs.arriving||{}), req = eta && /^(approximate time of arrival|late arrival|early check-?in)[:\s]*\d{1,2}[:.]\d{2}$/i.test(reqRaw) ? '' : reqRaw;
    // ตรวจละเอียด: ห้องที่แขกออกแล้ว = จำนวนคืนของแขกคนล่าสุด · ห้องที่ยังไม่เช็คเอาต์ = จำนวนคืนที่แขกคนนี้พักมา
    const nights = pending ? (rs.inHouse && isYMD(rs.inHouse.checkin) ? diffDays(rs.inHouse.checkin, TODAY) : 0) : rs.inHouse ? 0 : lastStayNights(r.no), deep = nights >= DEEP_NIGHTS;
    const title = rs.arriving ? esc(hkUi ? (eta ? hk('arrivesAt', eta.label) : hk('urgentAnon')) : hk('urgent', displayName(rs.arriving)) + (eta ? ` · ${eta.label}` : ''))
      : green ? hk('greenTitle') : (rs.next ? hk('nextGuest', hkRel(rs.next.checkin).toLowerCase()) : hk('noNext'));
    const bed = hkUi ? hk(r.twin ? 'twin' : 'dbl') : hk(r.twin ? 'tTwin' : 'tDouble');
    const btn = pending ? `<button class="btn sm hk-done hk-left" data-act="clean-flag" data-no="${esc(r.no)}">${hk('guestLeft')}</button>`
      : `<button class="btn good sm hk-done" data-act="clean-done" data-no="${esc(r.no)}">${ic('check')}${hk('cleanDone')}</button>`;
    return `<div class="hk-card ${rs.arriving?'urgent':''} ${green?'green':''} ${pending?'pending':''}" data-act="open-room" data-no="${esc(r.no)}"><div class="hk-no">${esc(hkRoom(roomLabel(r.no)))}</div><div class="hk-main"><div class="hk-title">${title}</div><div class="hk-sub">${bed}${green && !hkUi ? ` <span class="tg green">${hk('greenBadge')}</span>` : ''}${deep ? ` <span class="tg deep">${hk('deepBadge')}</span> ${esc(hk('nightsN', nights))}` : ''}</div>${pending ? `<div class="hk-wait">${hk('notOut')}</div>` : ''}${req ? `<div class="hk-req">⚠ ${esc(req)}</div>` : ''}</div>${btn}</div>`;
  };
  const empty = `<div class="q-empty">${ic('checkCircle')}${hk('noDirty')}</div>`;
  // งานเกินกำลัง: บอกจำนวน และห้องที่เลื่อนไปพรุ่งนี้ได้ (ห้องออกที่แขกถัดไปเข้าช้าสุดก่อน) · ห้องที่แขกเข้าวันนี้/พรุ่งนี้กับป้ายเขียวไม่อยู่ในรายชื่อเลื่อน
  const total = ready.length + pend.length, must = U.first.length, over = total - HK_CAP_MAX;
  let cap = '';
  if (total > HK_CAP_MAX) {
    const cands = U.wait.filter(x => nextOf(x) > addDays(TODAY, 1)).sort((a, b) => nextOf(a) < nextOf(b) ? 1 : nextOf(a) > nextOf(b) ? -1 : 0).slice(0, over).map(x => hkRoom(roomLabel(x.r.no)));
    const left = over - cands.length;
    cap = `<div class="hk-cap over">${ic('alert')}<div><b>${esc(hk('capOver', total))}</b> ${must > HK_CAP_MAX ? esc(hk('capMust', must)) : `${cands.length ? esc(hk('capWait', cands.join(', '))) : ''}${left > 0 ? ' ' + esc(hk('capTell', left)) : ''}`}</div></div>`;
  } else if (total > HK_CAP) {
    cap = `<div class="hk-cap">${ic('clock')}<div>${esc(hk('capFull', total))}</div></div>`;
  }
  if (hkUi) {
    // แม่บ้าน: ตัวเลขของวันนี้ → เตือนถ้างานเกิน → ทำก่อน → ป้ายเขียว → ทำทีหลังได้ → ปุ่มแจ้งห้องเพิ่ม
    const sec = (cls, key, rows) => rows.length ? `<div class="hk-sec ${cls}">${hk(key)}<i>${rows.length}</i></div>${rows.map(card).join('')}` : '';
    const plain = !U.first.length && !U.green.length; // มีแต่ห้องธรรมดา: ไม่ต้องมีหัวกลุ่ม
    list.innerHTML = `<div class="hk-sum"><div class="${dirty.length ? 'todo' : 'ok'}"><b>${dirty.length}</b><span>${hk('sumClean')}</span></div><div><b>${T.outs.length}</b><span>${hk('sumOut')}</span></div><div><b>${T.ins.length}</b><span>${hk('sumIn')}</span></div></div>`
      + cap
      + (total ? sec('first', 'secFirst', U.first) + sec('green', 'secGreen', U.green) + (plain ? U.wait.map(card).join('') : sec('', 'secWait', U.wait)) : empty)
      + `<button class="hk-add" data-act="hk-toggle" aria-expanded="${!!state.hkFlag}">${ic('broom')}${hk('flagMore')}</button>`;
  } else {
    list.innerHTML = cap + (dirty.length ? dirty.map(card).join('') : empty);
  }
  $('hkFlag').innerHTML = `<div class="faint" style="font-size:12px;margin-bottom:8px">${hk('flagHint')}</div><div class="hk-clean">${ROOMS.filter(r => CLEAN[r.no]!=='dirty').map(r => { const rs = roomState(r.no); return `<button class="${rs.inHouse?'occ-now':''}" data-act="clean-flag" data-no="${esc(r.no)}">${esc(hkRoom(roomLabel(r.no)))}<small>${rs.inHouse ? hk('occupied') : (rs.arriving ? hk('arrToday') : hk('vacant'))}</small></button>`; }).join('')}</div>`;
  $('hkFlag').classList.toggle('hide', !state.hkFlag);
}

/* ---------- state ---------- */
const state = {
  view:'today', q:'',
  tlStart: null, tlDays:14, tlCompact:false, trayOpen: (typeof innerWidth==='number' ? innerWidth >= 900 : true),
  assign:null, roomFilter:'all',
  calMonth: null, calDay: null,
  bkStatus:'all', bkSource:'', bkRange:'upcoming', bkCancel:false,
  expMonth: null, hkFlag: false, archiveDays: 30, planDays: 7,
};
const role = () => (DATA && DATA.role) || 'admin';
// "ไม่ใช่เจ้าของ" — พนักงานและแม่บ้านไม่เห็นเรื่องเงินและเครื่องมือของเจ้าของเหมือนกัน
const isStaff = () => role() !== 'admin';
// แม่บ้าน: เห็นเฉพาะห้องที่ต้องทำกับแผนแม่บ้าน — เซิร์ฟเวอร์ไม่ส่งชื่อแขก เบอร์โทร หรือยอดเงินมาให้บทบาทนี้อยู่แล้ว
const isHK = () => role() === 'housekeeper';
const HK_VIEWS = ['today', 'plan'];
// ข้อความทั่วไปของระบบ (กำลังบันทึก / ออฟไลน์ / รีเฟรช): บทบาทแม่บ้านที่ใช้ภาษาอังกฤษได้ข้อความอังกฤษ บทบาทอื่นคงภาษาไทย
const L = (th, en) => (isHK() && hkLang === 'en') ? en : th;
// บัญชีรายคนที่ล็อกอินอยู่ (null เมื่อเข้าด้วยรหัสเจ้าของหรือรหัสรวม)
const me = () => (DATA && DATA.me) || null;
const ROLE_LABEL = { admin:'เจ้าของ', staff:'เจ้าหน้าที่', assistant:'ผู้ช่วยเจ้าหน้าที่', housekeeper:'แม่บ้าน' };
/* ผู้ช่วยเจ้าหน้าที่ (ธ.ค. 2569): เห็นทุกหน้าเท่าเจ้าหน้าที่ แต่แก้ไขไม่ได้ — เซิร์ฟเวอร์ปฏิเสธทุกคำสั่งบันทึกอยู่แล้ว (api/update.js)
   ฝั่งหน้าจอซ่อนปุ่มที่บันทึกข้อมูล และกันไว้อีกชั้นที่ตัวรับคลิกกับ apiUpdate จะได้ไม่มีปุ่มที่กดแล้วไม่เกิดอะไร */
const isRO = () => role() === 'assistant';
const RO_ACTS = ['archive-open','archive-run','assign','assign-to','cancel','checkin','checkout','clean-checkin','clean-done','clean-flag','closeold-open','closeold-run','confirm-open','confirm-save','dup-merge','dup-merge-all','dup-skip','edit','exp-del','extend','hk-toggle','new-at','noshow','open-import','order-cancel','order-confirm','order-done','order-restore','pay-full','pay-ota','pay-ota-all','pick-file','restore','run-import','save-edit','save-expense','save-new','save-room-note','note-clear','stayed','toggle-tray','unconfirm','unpaid'];
const RO_MSG = 'บัญชีผู้ช่วยเจ้าหน้าที่ดูได้อย่างเดียว แก้ไขไม่ได้';
(function(){ const st = document.createElement('style'); st.textContent = RO_ACTS.map(a => `body.ro-mode [data-act="${a}"]`).concat(['body.ro-mode #newBtn', 'body.ro-mode #importBtn', 'body.ro-mode #tlTray', 'body.ro-mode #roomNote', 'body.ro-mode label[for="roomNote"]']).join(',') + '{display:none!important}'; document.head.appendChild(st); })();

/* ---------- toast & sheet ---------- */
let toastT;
function toast(msg, err){ const t = $('toast'); t.className = 'toast on' + (err?' err':''); t.innerHTML = ic(err?'alert':'checkCircle') + esc(msg); clearTimeout(toastT); toastT = setTimeout(()=> t.classList.remove('on'), 2800); }
function openSheet({title, sub, body, foot}){
  $('sheetTitle').innerHTML = title; $('sheetSub').innerHTML = sub||'';
  $('sheetBody').innerHTML = body; $('sheetFoot').innerHTML = foot || `<button class="btn" data-act="close-sheet">ปิด</button>`;
  const sh = $('sheet');
  // จำว่าเปิดมาจากปุ่มไหน แล้วย้ายโฟกัสเข้ามาในแผ่น (โฟกัสที่ตัวแผ่น ไม่ใช่ช่องกรอก มือถือจะได้ไม่เด้งคีย์บอร์ด)
  if (!sh.classList.contains('on')) sheetReturn = document.activeElement;
  sh.inert = false;
  sh.classList.add('on'); $('backdrop').classList.add('on');
  $('sheetBody').scrollTop = 0;
  paintIcons(sh);
  try { sh.focus({ preventScroll: true }); } catch(_){}
}
// ปิดแผ่นแล้วต้องกดปุ่มในแผ่นไม่ได้อีก: เดิมแผ่นแค่เลื่อนออกนอกจอ โฟกัสยังค้างที่ปุ่ม "เช็คเอาต์"
// กด Enter หรือ Space ต่อ = เช็คเอาต์แขกทั้งที่มองไม่เห็นปุ่ม
let sheetReturn = null;
function closeSheet(){
  const sh = $('sheet'), wasOn = sh.classList.contains('on');
  sh.classList.remove('on'); $('backdrop').classList.remove('on');
  sh.inert = true;
  if (!wasOn) return;
  const back = sheetReturn; sheetReturn = null;
  if (sh.contains(document.activeElement)) { try { document.activeElement.blur(); } catch(_){} }
  if (back && back.isConnected && back !== document.body && !sh.contains(back)) { try { back.focus({ preventScroll: true }); } catch(_){} }
}

/* ---------- api ---------- */
/* ---------- ความเสถียรของการบันทึก ----------
   ปัญหาที่ทีมเจอ: กดจัดห้องแล้วหน้าจอไม่เปลี่ยนทันที (รอชีต 1-3 วิ) เลยกดซ้ำ และบางครั้งชีตส่งค่าเก่ากลับมา
   ในรอบอ่านถัดจากเขียน ทำให้ห้องที่จัดแล้ว "เด้ง" กลับ — แก้ 3 ชั้น:
   1) INFLIGHT: คำสั่งเดิมที่ยังบันทึกไม่เสร็จ กดซ้ำจะถูกเมิน (ไม่ยิงซ้ำ)
   2) PENDING: จำสิ่งที่เพิ่งบันทึกสำเร็จไว้ 2 นาที ถ้าชีตยังส่งค่าเก่ามา ให้ยึดค่าที่บันทึกแล้วก่อน
   3) หน้าจอเปลี่ยนทันทีหลังบันทึกสำเร็จ แล้วค่อยดึงชีตตามหลัง (ไม่รอ) */
const INFLIGHT = new Set();
// คำสั่ง "สร้างของใหม่" ไม่มีเลขรายการให้ INFLIGHT จับ — กดปุ่มสร้างซ้ำระหว่างรอ = ได้ 2 รายการ
// once() กันทั้งฟังก์ชัน: รอบแรกยังไม่จบ รอบสองถูกเมิน
const BUSY = new Set();
async function once(key, fn){
  if (BUSY.has(key)) { toast('กำลังบันทึกอยู่ รอสักครู่…'); return; }
  BUSY.add(key);
  try { return await fn(); } finally { BUSY.delete(key); }
}
const PENDING = [];
const PENDING_TTL = 120 * 1000;
let LAST_ACTION = 0;
function notePending(body){
  const ts = Date.now();
  // รายการเดียวกันถูกแก้ซ้ำ (เช่น ย้ายห้อง 701 → 702) ต้องรวมเป็นก้อนเดียวโดยค่าใหม่ชนะ
  // ไม่งั้นค่าเก่าที่ค้างในคิวจะเขียนทับค่าใหม่บนหน้าจอได้นานถึง 2 นาที ทั้งที่เซิร์ฟเวอร์บันทึกค่าใหม่แล้ว
  const put = (kind, id, fields) => {
    const prev = PENDING.find(p => p.kind === kind && p.id === id);
    if (prev) { Object.assign(prev.fields, fields); prev.ts = ts; }
    else PENDING.push({ kind, id, fields: { ...fields }, ts });
  };
  if (body.action === 'update' && body.fields) put('booking', String(body.id), body.fields);
  else if (body.action === 'roomclean') put('room', String(body.room), Object.assign({ clean: body.clean }, body.note !== undefined ? { note: body.note } : {}));
  else if (body.action === 'orderupdate' && body.fields) put('order', String(body.id), body.fields);
}
function applyPending(){
  const now = Date.now();
  for (let i = PENDING.length - 1; i >= 0; i--) {
    const p = PENDING[i];
    if (now - p.ts > PENDING_TTL) { PENDING.splice(i, 1); continue; }
    let target = null;
    if (p.kind === 'booking') target = BOOKINGS.find(b => String(b.id) === p.id);
    else if (p.kind === 'order') target = ORDERS.find(o => String(o.id) === p.id);
    else if (p.kind === 'room') target = (DATA.rooms || []).find(r => String(r.room || '').trim() === p.id);
    if (!target) continue;
    const same = Object.keys(p.fields).every(k => String(target[k] == null ? '' : target[k]) === String(p.fields[k]));
    if (same) { PENDING.splice(i, 1); continue; } // ชีตตามทันแล้ว
    Object.assign(target, p.fields); // ชีตยังส่งค่าเก่า — คงค่าที่บันทึกแล้วไว้ก่อน
    if (p.kind === 'room') {
      if (String(target.clean || '') === 'รอทำความสะอาด') CLEAN[p.id] = 'dirty'; else delete CLEAN[p.id];
      if (target.note !== undefined) { if (String(target.note).trim()) ROOM_NOTES[p.id] = String(target.note).trim(); else delete ROOM_NOTES[p.id]; }
    }
  }
}
// รหัสข้อผิดพลาดจากเซิร์ฟเวอร์ → ข้อความไทยที่บอกว่าต้องทำอะไรต่อ (ไม่โชว์รหัสอังกฤษดิบให้พนักงาน)
const ERR_TH = {
  'unauthorized': 'รหัสผ่านถูกเปลี่ยนหรือหมดอายุ — เข้าสู่ระบบใหม่',
  'too-many-attempts': 'ใส่รหัสผิดหลายครั้ง — รอ 10 นาทีแล้วลองใหม่',
  'update-storage-failed': 'ระบบเก็บข้อมูลไม่รับการบันทึก — ลองใหม่อีกครั้ง',
  'update-storage-timeout': 'ระบบเก็บข้อมูลตอบช้าเกินไป — ลองใหม่อีกครั้ง',
  'update-storage-unavailable': 'เชื่อมต่อระบบเก็บข้อมูลไม่ได้ — ลองใหม่อีกครั้ง',
  'update-service-not-configured': 'ระบบยังไม่ได้ตั้งค่าที่เก็บข้อมูล — แจ้งผู้ดูแล',
  'staff-not-allowed': 'บัญชีพนักงานทำรายการนี้ไม่ได้',
  'not-found': 'ไม่พบรายการนี้แล้ว — กดรีเฟรชแล้วลองใหม่',
  'room-not-found': 'ไม่พบห้องนี้ในระบบ — กดรีเฟรชแล้วลองใหม่',
  'unknown-action': 'คำสั่งไม่ถูกต้อง — รีเฟรชหน้าแล้วลองใหม่',
  'missing-fields': 'ข้อมูลไม่ครบ — ตรวจช่องที่ต้องกรอก',
  'room-required': 'สถานะ "เข้าพักอยู่" ต้องเลือกห้องก่อน',
  'db-unavailable': 'ฐานข้อมูลไม่ตอบ ยังไม่ได้บันทึก — รอสักครู่แล้วกดใหม่',
};
const errTh = code => ERR_TH[code] || 'บันทึกไม่สำเร็จ — ลองใหม่อีกครั้ง';
async function apiUpdate(body){
  if (isRO()) { toast(RO_MSG); return null; }
  const key = getKey();
  if (navigator.onLine === false) { toast(L('ออฟไลน์อยู่ — บันทึกไม่ได้ รอเน็ตกลับมาแล้วลองใหม่', 'You are offline. Nothing was saved. Try again when the internet is back'), true); return null; }
  // กันกดซ้ำเฉพาะคำสั่งที่ชี้รายการเดิม — คำสั่งสร้างของใหม่ (add/expadd) ต้องทำติดกันได้
  const fkey = (body.id || body.room) ? `${body.action}:${body.id || body.room}` : '';
  if (fkey && INFLIGHT.has(fkey)) { toast(L('กำลังบันทึกอยู่ รอสักครู่…', 'Still saving. Please wait…')); return null; }
  if (fkey) INFLIGHT.add(fkey);
  LAST_ACTION = Date.now();
  toast(L('กำลังบันทึก…', 'Saving…'));
  try {
    const r = await fetch('/api/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': key },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 409 && j.error === 'room-taken') {
      const c = j.conflict || {};
      toast(`ห้องนี้มี ${c.name ? c.name : 'การจองอื่น'} อยู่แล้ว${c.checkin ? ` (${fmtD(c.checkin)} – ${fmtD(c.checkout || '')})` : ''} — เลือกห้องอื่น`, true);
      reload();
      return null;
    }
    if (r.status === 429) { toast(L(errTh('too-many-attempts'), 'Too many tries. Wait 10 minutes and try again'), true); return null; }
    // รหัสถูกเปลี่ยน/หมดอายุระหว่างใช้งาน → อย่าปล่อยให้กดต่อแล้วบันทึกไม่ได้เงียบ ๆ
    if (r.status === 401) { toast(L(errTh('unauthorized'), 'You have been signed out. Please sign in again'), true); setTimeout(logout, 1800); return null; }
    if (!r.ok || !j.ok) { toast(L(errTh(j.error), 'Could not save. Please try again'), true); return null; }
    notePending(body);
    return j;
  } catch {
    toast(L('เชื่อมต่อไม่ได้', 'Cannot connect. Check the internet'), true); return null;
  } finally {
    if (fkey) INFLIGHT.delete(fkey);
    LAST_ACTION = Date.now();
  }
}
// โหมดตัวอย่าง: แก้ในเครื่องให้เห็นผลทันที / โหมดจริง: ดึงข้อมูลใหม่จากชีต
async function afterAction(localMutate, msg, warn){
  if (DATA.demo) {
    localMutate();
    render();
    toast(msg ? msg + ' (โหมดตัวอย่าง — ไม่ได้บันทึกจริง)' : 'โหมดตัวอย่าง — เห็นผลชั่วคราว ไม่ได้บันทึกจริง');
  } else {
    // เปลี่ยนหน้าจอทันทีจากค่าที่บันทึกสำเร็จ แล้วดึงชีตตามหลังโดยไม่รอ (PENDING กันค่าเก่าทับ)
    try { localMutate(); } catch(_){}
    render();
    toast(msg || L('บันทึกแล้ว', 'Saved'), warn);
    reload();
  }
}

/* ---------- navigation ---------- */
const VIEWS = { today:['วันนี้',''], orders:['รูมเซอร์วิส','ออเดอร์จากเว็บ · จ่ายเงินสดตอนส่ง'], timeline:['ไทม์ไลน์','ผังการเข้าพักรายห้อง'], rooms:['ผังห้อง','สถานะห้องตอนนี้ · แตะห้องเพื่อจัดการ'], calendar:['ปฏิทิน','ความหนาแน่นผู้เข้าพักรายเดือน'], bookings:['รายการจอง',''], money:['รายรับ-รายจ่าย','เฉพาะเจ้าของ'], plan:['แผนแม่บ้าน','ห้องเข้า-ออกล่วงหน้า · ใช้เตรียมผ้าปู ผ้าห่ม ผ้าขนหนู'] };
function go(v){ if(v==='money' && isStaff()) v='today'; if(isHK() && HK_VIEWS.indexOf(v) < 0) v='today'; if(v==='clean') v='today'; /* หน้าแม่บ้านยุบเข้าหน้าวันนี้แล้ว */ state.view = v; try { if(location.hash !== '#'+v) history.replaceState(null,'','#'+v); } catch(e){} render(); window.scrollTo({top:0}); }
function renderNav(){
  const q = todayQueue();
  document.querySelectorAll('.nav a, .tabbar button').forEach(a => a.classList.toggle('on', a.dataset.view===state.view));
  // หน้าที่ไม่มีปุ่มของตัวเองบนแถบล่าง (รูมเซอร์วิส ผังห้อง ปฏิทิน รายรับ) → ไฮไลต์ "เพิ่มเติม" ให้รู้ว่าอยู่ตรงไหน
  const moreTab = document.querySelector('.tabbar button[data-view="more"]');
  if (moreTab) moreTab.classList.toggle('on', !document.querySelector(`.tabbar button[data-view="${state.view}"]`));
  paintHkLabels();
  document.body.classList.toggle('staff-mode', isStaff());
  document.body.classList.toggle('hk-mode', isHK());
  document.body.classList.toggle('ro-mode', isRO());
  document.querySelectorAll('.admin-only').forEach(el => el.classList.toggle('hide', isStaff()));
  document.querySelectorAll('.me-only').forEach(el => el.classList.toggle('hide', !me()));
  // ป้ายแดงของ "วันนี้" = งานที่ทำจบได้วันนี้ ไม่รวม "รอเติมข้อมูล" (มีป้ายของตัวเองที่แท็บรายการจอง)
  // เดิมรวมกัน ป้ายเลยค้างที่ 30 กว่าทุกวันจนไม่มีใครมอง
  // แม่บ้าน: ป้ายแดงนับเฉพาะห้องที่รอทำความสะอาด (งานอื่นไม่ใช่ของบทบาทนี้)
  const tasks = isHK() ? q.dirty.length : q.arrivals.length + q.departures.length + q.pending.length + q.dirty.length + q.overdue.length + q.late.length;
  const set = (id, n, hot) => { const el = $(id); if(!el) return; el.textContent = n||''; el.classList.toggle('hot', !!hot && !!n); };
  set('navTodayCnt', tasks, true);
  set('navBookCnt', q.pending.length + q.needsInfoRecent.length, false);
  const freeN = sellableRooms() - Math.min(sellableRooms(), occupiedOn(TODAY));
  set('navRoomsCnt', `${freeN} ว่าง`, false);
  const tb = $('tabTodayB'); tb.textContent = tasks; tb.classList.toggle('hide', !tasks);
  const todo = ordersTodo(), late = todo.some(orderLate);
  set('navOrdCnt', todo.length, true);
  const nav = $('navOrdCnt'); if(nav) nav.classList.toggle('late', late && !!todo.length);
  const ob = $('tabOrdB'); if(ob){ ob.textContent = todo.length; ob.classList.toggle('hide', !todo.length); ob.classList.toggle('warn', !late); }
  const cb = $('tabBookB'); if(cb){ const n = q.pending.length + q.needsInfoRecent.length; cb.textContent = n; cb.classList.toggle('hide', !n); }
  // บัญชีรายคน: แสดงชื่อคนที่เข้าอยู่ จะได้รู้ว่าเครื่องนี้เป็นของใคร
  $('userRole').textContent = me() ? `${role() === 'admin' ? me().email : (me().name || me().email)} · ${isHK() ? L('แม่บ้าน', 'Housekeeper') : (ROLE_LABEL[role()] || 'เจ้าหน้าที่')}` : isStaff() ? 'เจ้าหน้าที่' : 'เจ้าของ · เห็นทุกเมนู';
  $('userAvatar').textContent = me() ? String(me().name || me().email || 'S').trim().charAt(0).toUpperCase() : isStaff() ? 'S' : 'H';
  const dark = document.documentElement.dataset.theme==='dark';
  $('themeLbl').textContent = dark ? L('สว่าง', 'Light') : L('มืด', 'Dark');
  $('themeBtn').querySelector('.ic').innerHTML = ICONS[dark?'sun':'moon'];
}
function lastImportLabel(){
  const d = localStorage.getItem(LAST_IMPORT);
  if (!isYMD(d)) return 'ยังไม่เคยนำเข้า';
  const n = diffDays(d, TODAY);
  return n <= 0 ? 'นำเข้า Booking วันนี้' : `นำเข้า Booking ${n} วันก่อน`;
}
function renderHead(){
  const [t, c] = VIEWS[state.view];
  $('vTitle').textContent = isHK() && state.view==='today' ? hk('hkHome') : t;
  let ctx = c;
  if(state.view==='today' && isHK()) ctx = esc(hkDate(TODAY));
  else if(state.view==='today') ctx = `${fmtLong(TODAY)}<span class="sync"> · <i></i>ซิงก์ล่าสุด ${esc(SYNC_AT)} · ${esc(lastImportLabel())}</span>`;
  if(state.view==='plan'){ $('vTitle').textContent = hk('plan'); ctx = hk(isHK() ? 'planSubHk' : 'planSub'); }
  if(state.view==='bookings') ctx = `${BOOKINGS.filter(active).length} รายการที่ไม่ยกเลิก · ${BOOKINGS.filter(b=>!active(b)).length} ยกเลิก · ไม่มา · เก็บถาวร`;
  $('vCtx').innerHTML = ctx;
  const chip = $('syncChip'); if(chip){ chip.innerHTML = `<i></i>${esc(SYNC_AT||'—')}`; chip.title = `ซิงก์ล่าสุด ${SYNC_AT} · แตะเพื่อรีเฟรช`; }
}
function render(){
  if (!DATA) return;
  renderNav(); renderHead();
  document.body.dataset.view = state.view; // ให้ CSS ปรับหัวหน้าจอตามหน้า (เช่น ไทม์ไลน์บนมือถือซ่อนแถบบน เหลือตาราง)
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id==='view-'+state.view));
  ({ today:renderToday, orders:renderOrdersPage, timeline:renderTimeline, rooms:renderRooms, calendar:renderCalendar, bookings:renderBookings, money:renderMoney, plan:renderPlan })[state.view]();
  paintIcons($('appView'));
}

/* ---------- TODAY ---------- */
function bookingRow(b, acts, opts={}){
  const r = String(b.room_no||'').trim() ? roomOf(b.room_no) : null;
  const roomCell = String(b.room_no||'').trim() ? `<div class="q-room ${r&&r.twin?'twin':''}">${esc(roomLabel(b.room_no))}</div>` : `<div class="q-room none">${opts.chip || 'ยังไม่<br>จัดห้อง'}</div>`;
  const meta = [];
  // ช่วงพัก: ในกลุ่ม "เช็คอินวันนี้/เช็คเอาต์วันนี้" วันของวันนี้รู้อยู่แล้ว บอกแค่ส่วนที่ต้องใช้ (กี่คืน ออกวันไหน) ให้อ่านจบในบรรทัดเดียว
  // ไม่มีวันออก: ไม่แต่งวันออกเป็น "วันถัดไป" ให้ดูเหมือนรู้ · ไม่มีทั้งสองวัน: บอกตรง ๆ
  const hasIn = isYMD(b.checkin), hasOut = isYMD(b.checkout), nTxt = hasOut ? nightsOf(b) + ' คืน' : 'ไม่ทราบวันออก';
  const stay = !hasIn ? 'ยังไม่มีวันเข้า-ออก'
    : !hasOut ? `เข้า ${fmtD(b.checkin)} · ไม่ทราบวันออก`
    : opts.short === 'arr' ? `${nTxt} · ออก ${fmtD(b.checkout)}`
    : opts.short === 'dep' ? `เข้า ${fmtD(b.checkin)} · ${nTxt}`
    : `${fmtD(b.checkin)} – ${fmtD(b.checkout)} · ${nTxt}`;
  // รายการที่ยังไม่มีชื่อ (กลุ่มรอเติมข้อมูล): เลขจองคือสิ่งที่ต้องเอาไปค้นใน Pulse — แยกเป็นบรรทัดของตัวเอง ตัวเลขอ่านง่าย ไม่ปนกับคำว่า "ไม่มีชื่อ"
  const noName = !!opts.chip && !String(b.name||'').trim();
  if(noName) meta.push(`<span class="mono q-id">#${esc(String(b.id).replace(/^BDC-/, ''))}</span>`);
  if(opts.when) meta.push(`<span class="q-when">${esc(opts.when)}</span>`);
  meta.push(`<span>${ic('calendar')}${stay}</span>`);
  if(String(b.guests||'').trim()) meta.push(`<span>${ic('users')}${esc(b.guests)} คน</span>`);
  if(roomsCount(b) > 1) meta.push(`<span>× ${roomsCount(b)} ห้อง</span>`);
  if(String(b.phone||'').trim()) meta.push(`<span>${ic('phone')}${esc(b.phone)}</span>`);
  if(arrivalOf(b)) meta.push(`<span>${ic('clock')}มาถึง ${esc(arrivalOf(b))}</span>`);
  if(opts.amount && hasAmt(b) && !isStaff()) meta.push(`<span class="num">฿${baht(bahtNum(b.amount))}</span>`);
  const req = guestReqOf(b);
  if(req) meta.push(reqBadge(b));
  const flag = active(b) && !isCheckedOut(b) ? otaFlag(b) : '';
  if(flag) meta.push(`<span class="req ota-flag">⚠ ${flag}</span>`);
  // โน้ตในแถว: ตัดคำเตือนของตัวแกะอีเมลออก (หัวกลุ่ม "รอเติมข้อมูล" บอกอยู่แล้ว ซ้ำทุกแถวมีแต่ทำให้อ่านยาก)
  const nt = stripWarn(noteWithoutReq(b));
  if(nt && opts.note) meta.push(`<span title="${esc(nt)}">${ic('note')}${esc(nt.length>44?nt.slice(0,44)+'…':nt)}</span>`);
  // แถวที่มีปุ่มเดียว: บนมือถือวางปุ่มไว้ขวาของชื่อ ไม่ต้องขึ้นบรรทัดใหม่ (แถวเตี้ยลงเกือบครึ่ง)
  const one = (String(acts).match(/<button/g) || []).length === 1 && !/class="pill|class="faint/.test(String(acts));
  return `<div class="q-row${one ? ' q-one' : ''}" data-act="open-booking" data-id="${esc(b.id)}">
    ${roomCell}
    <div style="min-width:0"><div class="q-name"><span class="nm">${noName ? 'ยังไม่มีชื่อ' : esc(displayName(b))}</span>${srcMark(b)}${opts.pill?statusPill(b.status):''}</div><div class="q-meta">${meta.join('')}</div></div>
    <div class="q-acts">${acts}</div></div>`;
}
function renderToday(){
  const q = todayQueue();
  const tonight = Math.min(sellableRooms(), occupiedOn(TODAY)), free = sellableRooms() - tonight;
  const tiles = [
    ['arr','เช็คอินวันนี้', q.arrivals.length, q.arrivals.filter(b=>!String(b.room_no||'').trim()).length ? `${q.arrivals.filter(b=>!String(b.room_no||'').trim()).length} ยังไม่จัดห้อง` : (q.arrivals.length?'จัดห้องครบแล้ว':'ไม่มีแขกเข้า'), '#g-arr'],
    ['dep','เช็คเอาต์วันนี้', q.departures.length, q.departures.length ? 'ห้องจะเข้าคิวทำความสะอาด' : 'ไม่มีแขกออก', '#g-dep'],
    ['pend','รอยืนยัน', q.pending.length, q.pending.length ? `ใกล้สุด ${relDay(q.pending.map(b=>b.checkin).filter(isYMD).sort()[0]) || '—'}` : 'ไม่มีค้าง', '#g-pend'],
    ['info','รอเติมข้อมูล / <span class="nw">รอจัดห้อง</span>', q.needsInfoRecent.length + q.unassigned.length, q.needsInfoRecent.length ? `${q.needsInfoRecent.length} ใหม่ใน ${NEEDS_INFO_WINDOW} วัน · ค้างทั้งหมด ${q.needsInfo.length}` : (q.unassigned.length?`ใกล้สุด ${relDay(q.unassigned[0].checkin)}`:(q.needsInfo.length?`ค้างเก่า ${q.needsInfo.length} รายการ`:'ครบแล้ว')), q.needsInfoRecent.length || !q.unassigned.length ? '#g-info' : '#g-un'],
    ['dirty','รอทำความสะอาด', q.dirty.length, q.dirty.some(r=>roomState(r.no).arriving) ? 'มีห้องที่แขกจะเข้าวันนี้' : (q.dirty.length?'ยังไม่ด่วน':'สะอาดหมด'), '#g-dirty'],
    ...(isStaff() ? [] : [['pay','ค้างชำระ', unpaidList().length, unpaidList().length ? `รวม ฿${baht(unpaidList().reduce((s,b)=>s+Math.max(0,bahtNum(b.amount)-bahtNum(b.paid)),0))}` : 'รับครบทุกราย', 'unpaid']]),
  ];
  $('tiles').innerHTML = tiles.map(([cls,lbl,n,hint,anchor]) => `<button class="tile ${n?'hot':'zero'}" data-k="${cls}" ${anchor==='unpaid' ? 'data-act="unpaid"' : `data-act="scroll" data-to="${anchor}"`}><span class="lbl"><i class="dot ${cls}"></i><span>${lbl}</span></span><span class="val">${n}</span><span class="hint">${hint}</span><span class="go">${ic('arrow')}</span></button>`).join('');

  // แบนเนอร์สั้น ๆ: โหมดตัวอย่าง / เตือนนำเข้าไฟล์ Booking รายสัปดาห์
  const notes = [];
  if (DATA.demo) notes.push(`<div class="notebox2">โหมดตัวอย่าง — ข้อมูลจำลอง แก้อะไรจะเห็นผลชั่วคราวแต่ไม่บันทึกจริง</div>`);
  // ฐานข้อมูลต่อไม่ได้: ที่เห็นคือข้อมูลสำรองจากชีต (ไม่มีห้องที่จัด/สถานะเช็คอิน) และการแก้ไขจะบันทึกไม่ได้
  if (DATA.sources && DATA.sources.dbDown) notes.push(`<div class="notebox2 alert" role="alert"><b>ฐานข้อมูลต่อไม่ได้ชั่วคราว</b> ข้อมูลที่เห็นเป็นชุดสำรอง อาจไม่มีห้องที่จัดไว้หรือสถานะเช็คอิน และการแก้ไขจะยังไม่ถูกบันทึก รอสักครู่แล้วกดรีเฟรช <button data-act="refresh">รีเฟรช</button></div>`);
  // คำแนะนำที่ไม่ด่วน (นำเข้าไฟล์รายสัปดาห์ · สรุปการใช้งานของทีม) ไปอยู่ใต้คิวงาน — จอแรกของมือถือเก็บไว้ให้งานของวันนี้
  const hints = [];
  const li = localStorage.getItem(LAST_IMPORT);
  if (!DATA.demo && (!isYMD(li) || diffDays(li, TODAY) >= 7)) hints.push(`<div class="notebox2 plain">📄 ${esc(lastImportLabel())} — แนะนำนำเข้าไฟล์จาก Booking.com Extranet สัปดาห์ละครั้ง เพื่อเติมชื่อ/วันที่/ยอดที่อีเมลไม่บอก <button data-act="open-import">นำเข้าเลย</button></div>`);
  if (DATA.sources && DATA.sources.sheet === false && !DATA.sources.db) notes.push(`<div class="notebox2">เชื่อมต่อชีตไม่ได้ (${esc(DATA.sources.sheetError||'')}) — ข้อมูลที่เห็นอาจไม่ใช่ล่าสุด</div>`);
  const rnN = roomNoteList().length;
  if (rnN && !isHK()) hints.push(`<div class="notebox2 plain">มีบันทึกของห้อง <b>${rnN}</b> ห้อง (ของเสีย ของขาด หรือเรื่องที่ต้องตามแก้) <button data-act="room-notes">ดูรายการ</button></div>`);
  const tn = teamNote(); if (tn) hints.push(tn);
  // เจ้าของ: มีแขกที่น่าจะถูกลงสองรายการ → แจ้งไว้ด้านบนของหน้า (ไม่ใช่คำแนะนำทั่วไป: กระทบห้องว่างบนเว็บจองตรงและรายรับจนกว่าจะเคลียร์)
  if (!DATA.demo) { const dn = dupPairs().length; if (dn) notes.push(`<div class="notebox2"><b>พบรายการที่น่าจะซ้ำ ${dn} คู่</b> แขกคนเดียวกันถูกลงสองรายการ ทำให้ห้องว่างบนเว็บน้อยกว่าจริง${isStaff() ? '' : 'และรายรับนับซ้ำ'} <button data-act="dups">ตรวจรายการซ้ำ</button></div>`); }
  $('todayNotes').innerHTML = notes.join('');
  $('todayHints').innerHTML = hints.join('');

  const groups = [];
  // กลุ่มที่ไม่ใช่งานของวันนี้โดยตรงโชว์แค่ไม่กี่แถวแรก ที่เหลือกด "ดูอีก N รายการ" — เดิมกลุ่มรอเติมข้อมูล 27 แถว
  // ยาว 5 หน้าจอมือถือ ดันการ์ดแม่บ้านกับรูมเซอร์วิสลงไปจนไม่มีใครเลื่อนถึง
  state.qOpen = state.qOpen || {};
  const g = (id, title, items, empty, n, sub, tail) => {
    const lim = Q_LIMIT[id], long = lim && items.length > lim + 1, open = !!state.qOpen[id];
    const shown = long && !open ? items.slice(0, lim) : items;
    const more = long ? `<button class="q-more" data-act="q-more" data-g="${id}" aria-expanded="${open}">${open ? 'ย่อรายการ' : `ดูอีก ${items.length - lim} รายการ`}${ic(open ? 'chevU' : 'chevD')}</button>` : '';
    groups.push(`<div class="q-group" id="${id}"><div class="q-head"><span class="q-title">${title}</span><span class="n">${n == null ? items.length : n}</span>${sub || ''}</div>${items.length ? shown.join('') + more : (tail ? '' : `<div class="q-empty">${ic('checkCircle')}${empty}</div>`)}${tail || ''}</div>`);
  };
  if(q.overdue.length) g('g-over','เลยวันเช็คเอาต์ — ยังไม่ได้กดเช็คเอาต์', q.overdue.map(b => bookingRow(b, `<button class="btn sm primary" data-act="checkout" data-id="${esc(b.id)}">เช็คเอาต์</button>`)), '');
  g('g-arr','เช็คอินวันนี้', q.arrivals.map(b => bookingRow(b, String(b.room_no||'').trim()
      ? (CLEAN[b.room_no]==='dirty' ? `<span class="pill dirty">ห้องยังไม่สะอาด</span><button class="btn sm" data-act="clean-checkin" data-id="${esc(b.id)}" title="ยืนยันว่าห้องทำความสะอาดเสร็จแล้ว แล้วเช็คอินแขกในครั้งเดียว">${ic('check')}สะอาดแล้ว + เช็คอิน</button>` :`<button class="btn sm primary" data-act="checkin" data-id="${esc(b.id)}">${ic('login')}เช็คอิน</button>`)
      : `<button class="btn sm warn" data-act="assign" data-id="${esc(b.id)}">${ic('move')}จัดห้อง</button>`, {note:true, short:'arr'})), 'ไม่มีแขกเข้าวันนี้');
  g('g-dep','เช็คเอาต์วันนี้', q.departures.map(b => bookingRow(b, `<button class="btn sm primary" data-act="checkout" data-id="${esc(b.id)}">เช็คเอาต์</button>`, {note:true, short:'dep'})), 'ไม่มีแขกออกวันนี้');
  // เลยวันเข้าแล้ว ยังไม่เช็คอิน: ยังอยู่ในช่วงพัก → เช็คอิน/ไม่มา · พ้นวันออกแล้ว → พักแล้ว/ไม่มา
  const oldLate = q.lateOlder ? (isStaff()
    ? `<span class="q-sub">เก่ากว่า ${LATE_WINDOW} วันอีก ${q.lateOlder} รายการ · ดูในรายการจอง</span>`
    : `<span class="q-sub">เก่ากว่า ${LATE_WINDOW} วันอีก ${q.lateOlder} รายการ <button class="btn sm soft" data-act="closeold-open">${ic('check')}ปิดรายการเก่า</button></span>`) : '';
  if(q.late.length || (q.lateOlder && !isStaff())) g('g-late','เลยวันเข้า — ยังไม่กดเช็คอิน', q.late.map(b => {
    const still = effCheckout(b) > TODAY, hasRoom = String(b.room_no||'').trim();
    const main = still
      ? (hasRoom ? `<button class="btn sm primary" data-act="checkin" data-id="${esc(b.id)}">${ic('login')}เช็คอิน</button>` : `<button class="btn sm warn" data-act="assign" data-id="${esc(b.id)}">${ic('move')}จัดห้อง</button>`)
      : `<button class="btn sm" data-act="stayed" data-id="${esc(b.id)}" title="แขกมาพักจริงแต่ลืมกดเช็คอิน/เช็คเอาต์">${ic('check')}พักแล้ว</button>`;
    return bookingRow(b, `<span class="pill pend plain">เข้า ${esc(relDay(b.checkin))}</span>${main}<button class="btn sm ghost" data-act="noshow" data-id="${esc(b.id)}" data-label="ไม่มา">ไม่มา</button>`, {note:true, pill:true});
  }), `ไม่มีรายการใน ${LATE_WINDOW} วันล่าสุด`, q.late.length, oldLate);
  if(q.pending.length) g('g-pend','รอยืนยัน', q.pending.slice().sort((a,b)=>String(a.checkin)<String(b.checkin)?-1:1).map(b => bookingRow(b, `<button class="btn sm ghost" data-act="msg" data-id="${esc(b.id)}" aria-label="ข้อความยืนยัน">${ic('message')}</button><button class="btn sm good" data-act="confirm-open" data-id="${esc(b.id)}">${ic('check')}ยืนยัน</button>`, {amount:true, note:true})), 'ไม่มีรายการรอยืนยัน');
  if(q.unassigned.length) g('g-un','รอจัดห้อง (ยืนยันแล้ว · วันถัดไป)', q.unassigned.map(b => bookingRow(b, `<button class="btn sm" data-act="assign" data-id="${esc(b.id)}">${ic('move')}จัดห้อง</button>`, {when: relDay(b.checkin)})), 'จัดห้องครบทุกรายการ');
  const gm = guestMsgQueue();
  if(gm.length) g('g-msg','ข้อความถึงแขก (ก่อนวันเข้าพัก · ขอบคุณหลังเช็คเอาต์)', gm.map(({b, kind}) => { const sent = isMsgSent(b, kind); return bookingRow(b, `<span class="pill ${kind==='pre'?'arr':'done'} plain">${GUEST_MSG[kind].tag}</span><button class="btn sm ${sent?'ghost':'primary'}" data-act="guest-msg" data-kind="${kind}" data-id="${esc(b.id)}">${sent ? `${ic('check')}ส่งแล้ว` : `${ic('message')}เขียนข้อความ`}</button>`); }), 'ไม่มีข้อความที่ต้องส่งวันนี้');
  // ยกเลิกจากอีเมล Booking.com ใน 2 วันล่าสุด: ทีมต้องรู้ว่าห้องไหนว่างกลับมา และเลิกเตรียมห้องให้แขกคนนั้น
  const mc = mailCancelled();
  if(mc.length) g('g-mailcancel', `Booking.com แจ้งยกเลิก <span class="faint" style="font-weight:400">· ${MAIL_CANCEL_WINDOW} วันล่าสุด · ห้องว่างกลับมาแล้ว</span>`, mc.map(b => bookingRow(b, `<span class="pill cancel">ยกเลิกแล้ว</span>`, {note:true})), '');
  // รอเติมข้อมูล: แสดงเฉพาะที่เข้ามาใน 7 วัน + แถวสรุปรายการเก่า (นำเข้าไฟล์ Extranet / เก็บถาวร)
  const infoOld = q.needsInfo.length - q.needsInfoRecent.length;
  const infoRows = q.needsInfoRecent.map(b => bookingRow(b, `<button class="btn sm soft" data-act="edit" data-id="${esc(b.id)}">${ic('edit')}เติมข้อมูล</button>`, {note:true, chip:'รอ<br>ข้อมูล'}));
  let infoTail = '';
  if (infoOld) infoTail = (`<div class="q-row info-old"><div class="q-room none">${infoOld}</div><div style="min-width:0"><div class="q-name"><span class="nm">รายการเก่าที่ยังไม่มีข้อมูลครบ ${infoOld} รายการ</span></div><div class="q-meta"><span>เว็บจะบอกแขกว่า "ขอเช็คห้องว่างก่อน" ทุกช่วงวันจนกว่าจะเคลียร์รายการไม่มีวันที่</span></div></div><div class="q-acts"><button class="btn sm" data-act="open-import">${ic('upload')}นำเข้าไฟล์ Booking</button>${isStaff() ? '' : `<button class="btn sm ghost" data-act="archive-open">เก็บรายการเก่า…</button>`}</div></div>`);
  if(infoRows.length || infoTail) g('g-info',`รอเติมข้อมูลจาก Pulse${infoOld ? ` <span class="faint" style="font-weight:400">· ใหม่ใน ${NEEDS_INFO_WINDOW} วัน</span>` : ''}`, infoRows, 'ข้อมูลครบทุกรายการ', q.needsInfoRecent.length, '', infoTail);
  $('queue').innerHTML = `<div class="card-h" style="padding-bottom:6px"><h2>คิวงานวันนี้</h2><span class="sub">งานของวันนี้ก่อน แล้วตามด้วยงานค้าง</span><span class="grow"></span><button class="btn ghost sm" data-act="summary" title="สรุปงานวันนี้เป็นข้อความ — คัดลอกไปวางในกลุ่ม LINE ทีมงาน">${ic('copy')}สรุปส่ง LINE</button></div>` + groups.join('');

  renderOrders();
  renderHK();

  // สถานะบ้าน
  const counts = { free:0, occ:0, arr:0, dep:0, dirty:0 }; ROOMS.forEach(r => counts[roomState(r.no).state]++);
  $('houseSub').textContent = `พักคืนนี้ ${tonight} · ว่างคืนนี้ ${free} จาก ${sellableRooms()} ห้อง`;
  const order = ['occ','dep','arr','dirty','free'];
  $('house').innerHTML = `<div class="house-bar">${order.filter(k=>counts[k]).map(k => `<i style="flex:${counts[k]};background:var(--${k})" title="${ST_LABEL[k]} ${counts[k]}"></i>`).join('')}</div>
    <div class="house-legend">${order.map(k => `<span><i class="dot ${k}"></i>${ST_LABEL[k]}<b>${counts[k]}</b></span>`).join('')}</div>
    <div class="mini-grid">${ROOMS.map(r => `<button class="${roomState(r.no).state}" data-act="open-room" data-no="${esc(r.no)}" title="${esc(roomLabel(r.no))} · ${ST_LABEL[roomState(r.no).state]}">${esc(roomLabel(r.no))}</button>`).join('')}</div>`;

  // 7 วันข้างหน้า
  const days = Array.from({length:7}, (_,i) => addDays(TODAY, i));
  $('week').innerHTML = `<div class="week">${days.map(d => { const ins = BOOKINGS.filter(b => active(b) && !isCheckedOut(b) && b.checkin===d).length; const outs = BOOKINGS.filter(b => active(b) && !isCheckedOut(b) && effCheckout(b)===d).length; const oc = occupiedOn(d); return `<button data-act="cal-day" data-d="${d}" class="${d===TODAY?'today':''}"><div class="d">${TH_DOW_AB[dow(d)]}</div><div class="dd">${toD(d).getDate()}</div><div class="oc">${Math.min(oc, sellableRooms())}/${sellableRooms()}</div><div class="io"><span class="in">↓${ins}</span><span class="out">↑${outs}</span></div></button>`; }).join('')}</div>`;

  // เดือนนี้ + sparkline
  const ms = monthStats(TODAY.slice(0,7));
  $('mstatTitle').textContent = fmtMonth(TODAY.slice(0,7));
  $('mstatSub').textContent = 'ทั้งเดือน (รวมที่จองล่วงหน้า)';
  const dim = ms.perDay.length, todayIdx = Number(TODAY.slice(8,10))-1, max = Math.max(ROOMS.length, ...ms.perDay, 1);
  $('mstat').innerHTML = `<div class="mstat"><div><div class="v">${ms.nights}</div><div class="l">คืนที่ขายได้</div></div><div><div class="v">${ms.occ}%</div><div class="l">อัตราเข้าพัก</div></div><div><div class="v">${ms.count}</div><div class="l">การจอง (เข้าพักเดือนนี้)</div></div></div>
    <div class="spark">${ms.perDay.map((n,i) => `<i style="height:${Math.max(3, n/max*100)}%" class="${i===todayIdx?'today':(i>todayIdx?'future':'')}" data-t="${i+1} ${TH_MON_AB[Number(TODAY.slice(5,7))-1]} · ${n} ห้อง"></i>`).join('')}</div>
    <div class="spark-axis"><span>1 ${TH_MON_AB[Number(TODAY.slice(5,7))-1]}</span><span>ห้องที่มีแขกพัก / คืน</span><span>${dim}</span></div>`;
}

/* ---------- TIMELINE ---------- */
function renderTimeline(){
  if (!state.tlStart) state.tlStart = addDays(TODAY, -1);
  const days = Array.from({length: state.tlDays}, (_,i) => addDays(state.tlStart, i));
  const end = addDays(state.tlStart, state.tlDays);
  // จอแคบ: ช่วงวันแบบสั้น ("6–19 ธ.ค.") ปุ่มเลื่อนวันกับปุ่มวันนี้จะได้อยู่บรรทัดเดียวกัน
  const phone = innerWidth < 600;
  $('tlRange').textContent = phone ? fmtRange(days[0], days[days.length-1]) : `${fmtDY(days[0])} – ${fmtDY(days[days.length-1])}`;
  document.querySelectorAll('.seg [data-days]').forEach(b => b.classList.toggle('on', Number(b.dataset.days)===state.tlDays));
  // ถาดรอจัดห้อง
  const q = todayQueue();
  const tray = $('tlTray');
  tray.classList.toggle('open', state.trayOpen);
  const un = q.unassignedAll;
  tray.innerHTML = `<div class="tray-h" data-act="toggle-tray"><h3>${ic('move')}รอจัดห้อง <span class="n">${un.length}</span></h3><span class="hint">เลือกชื่อ แล้วแตะช่วงเส้นประในห้องที่ว่าง</span><span class="caret">${ic('chevD')}</span></div>
    <div class="tray-b">${un.length ? un.map(b => `<button class="ub ${state.assign===b.id?'on':''}" data-act="assign" data-id="${esc(b.id)}"><span class="dt">${fmtRange(b.checkin, effCheckout(b))}</span><span class="nm">${esc(displayName(b))}</span>${srcMark(b)}</button>`).join('') : `<span class="faint">ทุกการจองมีห้องแล้ว</span>`}</div>`;
  // ตาราง
  // ช่องวันบนมือถือ 60px: เห็นราว 5 วันต่อจอ (เดิม 72px เห็นไม่ถึง 4 วัน)
  const cell = state.tlCompact ? 56 : (phone ? 56 : innerWidth < 900 ? 72 : 96);
  // ปุ่ม "รอจัดห้อง" ในแถวเครื่องมือ (มือถือ): ถาดซ่อนไว้จนกว่าจะกดปุ่มนี้
  const tb = $('tlTrayBtn');
  if (tb) { tb.querySelector('.n').textContent = un.length; tb.classList.toggle('on', !!state.trayOpen); tb.classList.toggle('zero', !un.length); tb.setAttribute('aria-expanded', String(!!state.trayOpen)); }
  const wrap = $('tl');
  wrap.classList.toggle('compact', state.tlCompact);
  wrap.style.setProperty('--cell', cell+'px');
  const assignB = state.assign && bookingById(state.assign);
  // เลขใต้วันที่ = ห้องที่ยังขายได้คืนนั้น (นิยามเดียวกับ "ว่างคืนนี้ N จาก 15 ห้อง" ในหน้าวันนี้) — เดิมเป็นเลขจำนวนห้องที่มีแขก ไม่มีคำกำกับบนมือถือ
  const ocCell = d => { const occ = occupiedOn(d), free = Math.max(0, sellableRooms() - occ); return `<div class="oc ${free ? '' : 'full'} ${d < TODAY ? 'past' : ''}" title="มีแขกพัก ${occ} ห้อง · ว่าง ${free} จาก ${sellableRooms()} ห้องที่ขาย">${free ? `<span class="oc-w">ว่าง </span>${free}` : 'เต็ม'}</div>`; };
  const hm = nowHM().replace(/^24/, '00'), ti = days.indexOf(TODAY); // บางเบราว์เซอร์คืน "24:xx" ตอนเที่ยงคืน
  const head = `<div class="tl-head"><div class="tl-corner">ห้อง</div><div class="tl-days">${days.map(d => `<div class="tl-day ${d===TODAY?'today':''} ${dow(d)===0||dow(d)===6?'we':''}"><div class="dn">${toD(d).getDate()} ${TH_MON_AB[toD(d).getMonth()]}</div><div class="dw">${TH_DOW_AB[dow(d)]}</div>${ocCell(d)}</div>`).join('')}</div></div>`;
  const rows = ROOMS.map(r => {
    const rs = roomState(r.no);
    const bars = roomBookings(r.no).filter(b => overlaps(b, state.tlStart, end)).map(b => {
      const s = Math.max(0, diffDays(state.tlStart, b.checkin)), e = Math.min(state.tlDays, diffDays(state.tlStart, effCheckout(b)));
      const contL = b.checkin < state.tlStart, contR = effCheckout(b) > end;
      // แขกเข้าช่วงบ่ายและออกช่วงสาย แถบจึงเริ่มกลางช่องวันเข้า และต้องจบ "กลางช่องวันเช็คเอาต์"
      // ไม่ใช่จบกลางช่องคืนสุดท้าย จอง 17-21 ต้องลากถึงวันที่ 21 ไม่ใช่หยุดที่ 20
      // ถ้าการจองยาวเลยขอบจอ ให้ชนขอบพอดี และห้ามล้นความกว้างของราง
      const x1 = contL ? 0 : (s + 0.5) * cell;
      const x2 = Math.min(contR ? e*cell : (e + 0.5) * cell, state.tlDays * cell);
      const left = x1, width = x2 - x1 - 2;
      // แขกที่ต้องออกวันนี้ (หรือเลยวันออกแล้ว) = สีม่วง ตรงกับจุดหน้าเลขห้อง · ที่เหลือเหมือนเดิม
      const out = effCheckout(b), leaving = isInhouse(b) && out <= TODAY;
      const cls = isInhouse(b) ? (leaving ? 'dep' : 'occ') : isCheckedOut(b) ? 'done' : isPending(b) ? 'pend' : 'arr';
      // เตือน: เลยเวลาเช็คเอาต์แล้วยังไม่กดเช็คเอาต์ · เลยวันเข้าแล้วยังไม่กดเช็คอิน (กฎเดียวกับกลุ่ม "เลยวันเข้า" ในหน้าวันนี้)
      // วันเข้าเองไม่เตือน: แขกที่มาหลัง 18:00 เช็คอินเอง เจ้าหน้าที่กดให้เช้าวันถัดไป
      const lateOut = leaving && (out < TODAY || hm >= CHECKOUT_HM);
      const lateIn = (isConfirmedSt(b) || isPending(b)) && b.checkin < TODAY;
      const lateTxt = lateOut ? `เลยเวลาเช็คเอาต์ ${CHECKOUT_HM} น. ยังไม่ได้กดเช็คเอาต์` : lateIn ? 'เลยวันเข้าแล้ว ยังไม่ได้กดเช็คอิน' : '';
      const w = Math.max(width, 28);
      const req = guestReqOf(b);
      const label = w < (lateTxt ? 60 : 40) ? '' : (w < 120 ? esc(displayName(b).split(' ')[0]) : (req?'⚠ ':'')+esc(displayName(b)));
      return `<button class="bar ${cls} ${lateTxt?'late':''} ${contL?'cont-l':''} ${contR?'cont-r':''}" style="left:${left}px;width:${w}px" data-act="open-booking" data-id="${esc(b.id)}" title="${esc(displayName(b))} · ${fmtD(b.checkin)}–${fmtD(out)} · ${esc(b.status||'')}${lateTxt?' · '+lateTxt:''}${req?' · ⚠ '+esc(req):''}" aria-label="${esc(displayName(b))}${lateTxt?' · '+lateTxt:''}"><span class="nm">${label}</span>${w >= 150 ? `<span class="nt">${nightsOf(b)} คืน</span>` : ''}${lateTxt ? '<i class="lt" aria-hidden="true">!</i>' : ''}</button>`;
    }).join('');
    // ออกและเข้าวันเดียวกัน (วันนี้เป็นต้นไป): จุดที่รอยต่อของสองแถบ = ห้องที่ต้องทำให้ทันในวันนั้น กฎเดียวกับ "ทำก่อน" ของแม่บ้าน
    // วันนี้: หายไปเมื่อห้องพร้อมแล้ว (แขกเก่าเช็คเอาต์และห้องสะอาด) หรือแขกใหม่เช็คอินแล้ว
    const dirty = CLEAN[r.no] === 'dirty', rb = roomBookings(r.no).filter(b => isYMD(b.checkin));
    const turns = rb.map(nx => {
      const d = nx.checkin, i = diffDays(state.tlStart, d);
      if (d < TODAY || i < 0 || i >= state.tlDays || isInhouse(nx) || isCheckedOut(nx)) return '';
      const prev = rb.find(p => p !== nx && effCheckout(p) === d && p.checkin < d);
      if (!prev || (d === TODAY && isCheckedOut(prev) && !dirty)) return '';
      return `<span class="tl-turn ${d === TODAY ? 'now' : ''}" style="left:${(i + 0.5) * cell - 1}px" title="ออกและเข้าวันเดียวกัน ${fmtD(d)}: ทำห้องนี้ก่อน"></span>`;
    }).join('');
    // ช่องว่างสั้น (1-3 คืน) ก่อนการจองถัดไป นับจากคืนนี้: บอกจำนวนคืนที่ยังขายได้ · คืนเดี่ยวติดสีเตือน เพราะเว็บจองตรงรับขั้นต่ำ 2 คืน (api/book.js)
    // ไม่แสดงตอนกำลังจัดห้อง (ช่องเส้นประของการจัดห้องใช้ที่เดียวกัน) · แขกที่เช็คเอาต์แล้วไม่นับว่ายังใช้ห้อง
    const gaps = assignB ? '' : (() => {
      const stays = rb.filter(b => !isCheckedOut(b) && (effCheckout(b) > TODAY || isInhouse(b))).sort((a, b2) => a.checkin < b2.checkin ? -1 : 1);
      let cur = TODAY, out = '';
      for (const b of stays) {
        if (b.checkin > cur) {
          const n = diffDays(cur, b.checkin), i1 = diffDays(state.tlStart, cur), i2 = diffDays(state.tlStart, b.checkin);
          if (n >= 1 && n <= GAP_MAX_NIGHTS && i1 >= 0 && i2 < state.tlDays) {
            const one = n === 1;
            out += `<span class="tl-gap ${one ? 'one' : ''}" style="left:${(i1 + 0.5) * cell + 2}px;width:${(i2 - i1) * cell - 6}px" title="${one ? `ว่างคืนเดียว (คืนวันที่ ${fmtD(cur)}): เว็บจองตรงรับขั้นต่ำ 2 คืน ขายได้ทาง Booking.com หรือแขกหน้าเคาน์เตอร์` : `ว่าง ${n} คืน ${fmtRange(cur, b.checkin)} ก่อนแขกคนถัดไป`}">${one ? '1 คืน' : `ว่าง ${n} คืน`}</span>`;
          }
        }
        const end = effCheckout(b) > cur ? effCheckout(b) : cur;
        cur = isInhouse(b) && end < TODAY ? TODAY : end;
      }
      return out;
    })();
    // ห้องรอทำความสะอาด: ช่องของวันนี้มีพื้นแดงอ่อน + ขีดแดงที่ช่องเลขห้อง (จุดสีหน้าเลขห้องบอกแค่สถานะหลัก ห้องที่มีแขกเข้าวันนี้จึงไม่เคยขึ้นแดง)
    const dirtyCell = dirty && ti >= 0 ? `<div class="tl-dirty" style="left:${ti*cell}px;width:${cell}px" title="รอทำความสะอาด"></div>` : '';
    let ghost = '';
    if(assignB && isYMD(assignB.checkin) && roomFreeFor(r.no, assignB.checkin, effCheckout(assignB), assignB.id) && overlaps(assignB, state.tlStart, end)){
      const s = Math.max(0, diffDays(state.tlStart, assignB.checkin)), e = Math.min(state.tlDays, diffDays(state.tlStart, effCheckout(assignB)));
      ghost = `<button class="tl-ghost" style="left:${s*cell+cell*0.5}px;width:${Math.max((e-s)*cell-2, 60)}px" data-act="assign-to" data-no="${esc(r.no)}">${ic('plus')}จัดเข้าห้องนี้</button>`;
    }
    const cells = assignB ? '' : days.map((d,i) => `<button class="tl-cellbtn" style="left:${i*cell}px" data-act="new-at" data-no="${esc(r.no)}" data-d="${d}" aria-label="จองห้อง ${esc(roomLabel(r.no))} วันที่ ${fmtD(d)}"></button>`).join('');
    const we = days.map((d,i) => (dow(d)===0||dow(d)===6) ? `<div class="we" style="left:${i*cell}px;width:${cell}px"></div>` : '').join('');
    const todayline = ti>=0 ? `<div class="todayline" style="left:${ti*cell+cell*0.5}px"></div>` : '';
    // ป้ายใต้เลขห้อง: ช่องบนมือถือกว้าง 62px "จองตรง" จึงถูกตัดเป็น "จองต…" → ใช้คำสั้น "ตรง" · "ตึกงิ้ว" ซ้ำกับชื่อห้อง (งิ้ว2) จึงไม่แสดง
    const tags = [r.twin ? 'TWIN' : '', phone ? (r.tag === 'จองตรง' ? 'ตรง' : '') : (r.tag || '')].filter(Boolean);
    return `<div class="tl-row ${dirty?'is-dirty':''}" data-rowno="${esc(r.no)}"><div class="tl-roomcell" data-act="open-room" data-no="${esc(r.no)}" style="cursor:pointer"><i class="dot ${rs.state}" title="${ST_LABEL[rs.state]}${dirty && rs.state !== 'dirty' ? ' · รอทำความสะอาด' : ''}"></i><span class="rn"><span class="rl">${esc(roomLabel(r.no))}</span>${tags.length ? `<span class="tag">${esc(tags.join(' · '))}</span>` : ''}</span></div><div class="tl-track" style="width:${state.tlDays*cell}px">${we}${dirtyCell}${todayline}${cells}${gaps}${bars}${turns}${ghost}</div></div>`;
  }).join('');
  // ท้ายตาราง (มือถือ): คำอธิบายสีและวิธีใช้ ย้ายมาอยู่ใต้ห้องสุดท้าย — ด้านบนเหลือแต่ปุ่มเลื่อนวัน ตารางจึงได้ที่เกือบเต็มจอ
  const foot = `<div class="tl-foot"><div class="legend"><span><i class="dot occ"></i>เข้าพักอยู่</span><span><i class="dot dep"></i>ออกวันนี้</span><span><i class="dot arr"></i>ยืนยันแล้ว</span><span><i class="dot pend"></i>รอยืนยัน</span><span><i class="lt">!</i>เลยเวลา ยังไม่ได้กด</span><span><i class="tl-turn lg"></i>ออกและเข้าวันเดียวกัน</span><span><i class="dot dirty"></i>รอทำความสะอาด</span><span><i class="tl-gap lg"></i>ช่องว่างก่อนแขกคนถัดไป</span></div><p>ป้าย "ว่าง 2 คืน" ในแถวห้อง = ช่องที่ยังขายได้ก่อนแขกคนถัดไป · "1 คืน" สีเหลือง = คืนเดี่ยว เว็บจองตรงรับขั้นต่ำ 2 คืน · ว่าง N ใต้วันที่ = ห้องที่ยังขายได้คืนนั้น (จาก ${sellableRooms()} ห้อง) · แตะช่องว่าง = สร้างการจอง · แตะแถบ = ดูรายละเอียด · ◆ สีแดง = ต้องทำห้องให้ทันวันนี้ · จัดห้อง: กดปุ่มรอจัดห้องด้านบน เลือกชื่อ แล้วแตะช่วงเส้นประ</p></div>`;
  wrap.innerHTML = head + rows + foot;
  wrap.dataset.cell = cell;
  fitTimeline();
  requestAnimationFrame(fitTimeline);
}
/* ตารางไทม์ไลน์สูงพอดีที่เหลือของจอ — เลื่อนขึ้นลงเฉพาะในตาราง หัววันที่จึงติดอยู่ด้านบนเสมอ
   เดิมตารางสูงตายตัว (100vh − 300px) หน้าเลยมีแถบเลื่อนซ้อนสองชั้น: เลื่อนหน้าแล้วหัววันที่หลุดไปอยู่ใต้แถบค้นหา */
function fitTimeline(){
  const wrap = $('tl');
  if (!wrap || state.view !== 'timeline' || !wrap.offsetParent) return;
  const tab = $('tabbar'), tabH = tab && getComputedStyle(tab).display !== 'none' ? tab.getBoundingClientRect().height : 0;
  const hint = wrap.nextElementSibling, hintH = hint && hint.offsetParent ? hint.getBoundingClientRect().height + 12 : 0;
  const top = wrap.getBoundingClientRect().top + (window.scrollY || 0);
  // ที่ว่างใต้ตารางคิดจากระยะขอบจริงของหน้า (padding ล่างของเนื้อหา + margin ของหน้านี้) ไม่ใช่จาก "หน้าเลื่อนได้อีกเท่าไร"
  // เดิมหักตามที่หน้าเลื่อนได้: บนมือถือ body สูงอย่างน้อย 100vh ซึ่งสูงกว่าจอจริงตอนแถบที่อยู่ของเบราว์เซอร์โชว์อยู่
  // หน้าจึง "เลื่อนได้" เสมอ ~56-72px แล้วตารางถูกหักออกเท่านั้นทั้งที่ไม่เกี่ยวกัน → เหลือที่ว่างใต้ตาราง
  const body = wrap.closest('.vbody'), view = $('view-timeline');
  const padB = body ? parseFloat(getComputedStyle(body).paddingBottom) || 0 : 0;
  const marB = view ? parseFloat(getComputedStyle(view).marginBottom) || 0 : 0;
  const below = Math.max(padB + marB, tabH + 12);
  const vh = Math.round((window.visualViewport && window.visualViewport.height) || innerHeight);
  wrap.style.minHeight = '0';
  wrap.style.maxHeight = Math.max(240, Math.floor(vh - top - hintH - below)) + 'px';
}

/* ---------- ROOMS ---------- */
function renderRooms(){
  const states = ROOMS.map(r => ({r, rs: roomState(r.no)}));
  const counts = { all: ROOMS.length }; states.forEach(({rs}) => counts[rs.state] = (counts[rs.state]||0)+1);
  const filters = [['all','ทั้งหมด'],['free','ว่าง'],['occ','เข้าพักอยู่'],['arr','เช็คอินวันนี้'],['dep','เช็คเอาต์วันนี้'],['dirty','รอทำความสะอาด']];
  $('roomFilters').innerHTML = filters.map(([k,l]) => `<button class="chip ${state.roomFilter===k?'on':''}" data-act="room-filter" data-k="${k}">${k!=='all'?`<i class="dot ${k}"></i>`:''}${l}<span class="n">${counts[k]||0}</span></button>`).join('');
  const assignB = state.assign && bookingById(state.assign);
  $('roomGrid').innerHTML = states.filter(({rs}) => state.roomFilter==='all' || rs.state===state.roomFilter).map(({r, rs}) => {
    const assignable = assignB && isYMD(assignB.checkin) && roomFreeFor(r.no, assignB.checkin, effCheckout(assignB), assignB.id);
    const cls = assignB ? (assignable ? 'assignable' : 'dim') : rs.state;
    let body = '';
    if(rs.inHouse){ const b = rs.inHouse; const night = diffDays(b.checkin, TODAY)+1; body = `<div class="room-guest">${esc(displayName(b))}</div><div class="room-sub">${ic('moon2')}<span>คืนที่ ${Math.min(night, nightsOf(b))}/${nightsOf(b)} · ออก ${fmtD(effCheckout(b))}${effCheckout(b)===TODAY?' (วันนี้)':''}</span></div>${String(b.guests||'').trim()?`<div class="room-sub">${ic('users')}<span>${esc(b.guests)} คน ${srcMark(b)}</span></div>`:''}`; }
    else if(rs.arriving){ const b = rs.arriving; const nt = noteWithoutReq(b) || guestReqOf(b); body = `<div class="room-guest">${esc(displayName(b))}</div><div class="room-sub">${ic('login')}<span>เข้าวันนี้ · ${nightsOf(b)} คืน ${srcMark(b)}</span></div>${nt?`<div class="room-sub" title="${esc(nt)}">${ic('note')}<span>${esc(nt.slice(0,28))}${nt.length>28?'…':''}</span></div>`:''}`; }
    else { body = `<div class="room-guest faint" style="font-weight:500">ว่าง${rs.next?` ถึง ${fmtD(rs.next.checkin)}`:''}</div>${rs.next?`<div class="room-sub">${ic('clock')}<span>ถัดไป ${esc(displayName(rs.next))} · ${relDay(rs.next.checkin)}</span></div>`:`<div class="room-sub">${ic('clock')}<span>ยังไม่มีการจองถัดไป</span></div>`}`; }
    const flag = rs.dirty && rs.state!=='dirty' ? `<div class="room-flag">${ic('broom')}รอทำความสะอาด${rs.arriving?' — ด่วน':''}</div>` : (rs.state==='dep' && rs.next && rs.next.checkin===TODAY ? `<div class="room-flag">${ic('alert')}แขกใหม่เข้าวันนี้ต่อ</div>` : (ROOM_NOTES[r.no] ? `<div class="room-flag next">${ic('note')}${esc(ROOM_NOTES[r.no])}</div>` : ''));
    return `<button class="room ${cls}" data-act="${assignB?'assign-to':'open-room'}" data-no="${esc(r.no)}"><div class="room-top"><span class="st">${assignB ? (assignable?'ว่างช่วงนี้ — แตะเพื่อจัด':'ไม่ว่าง') : ST_LABEL[rs.state]}</span>${r.twin?'<span>TWIN</span>':(r.tag?`<span>${esc(r.tag)}</span>`:'')}</div><div class="room-body"><div class="room-no">${esc(roomLabel(r.no))}<small>${esc(r.type)}</small></div>${body}${flag}</div></button>`;
  }).join('') || `<div class="empty">${ic('checkCircle')}<b>ไม่มีห้องในสถานะนี้</b></div>`;
  const un = todayQueue().unassignedAll;
  $('unassignedSub').textContent = un.length ? `${un.length} รายการ · เลือกชื่อแล้วแตะห้อง` : 'ครบทุกรายการ';
  $('unassignedList').innerHTML = un.length ? `<div class="ub-list">${un.map(b => `<button class="ub ${state.assign===b.id?'on':''}" data-act="assign" data-id="${esc(b.id)}"><span class="dt">${fmtRange(b.checkin, effCheckout(b))}</span><span class="nm">${esc(displayName(b))}${b.checkin===TODAY?' <span class="pill arr plain" style="height:18px">วันนี้</span>':''}</span>${srcMark(b)}</button>`).join('')}</div>` : `<div class="empty" style="padding:12px">${ic('checkCircle')}<b>ทุกการจองมีห้องแล้ว</b></div>`;
  $('roomLegend').innerHTML = ['free','occ','arr','dep','dirty'].map(k => `<span><i class="dot ${k}"></i>${ST_LABEL[k]}<b>${counts[k]||0}</b></span>`).join('');
}

/* ---------- CALENDAR ---------- */
function renderCalendar(){
  if (!state.calMonth) { state.calMonth = TODAY.slice(0,7); state.calDay = TODAY; }
  const ym = state.calMonth, dim = daysInMonth(ym), first = dow(ym+'-01');
  $('calTitle').textContent = fmtMonth(ym);
  const cells = ['อา','จ','อ','พ','พฤ','ศ','ส'].map(d => `<div class="dow">${d}</div>`);
  for(let i=0;i<first;i++) cells.push('<div class="day pad"></div>');
  const totalRooms = sellableRooms();
  for(let d=1; d<=dim; d++){
    const ymd = `${ym}-${String(d).padStart(2,'0')}`; const oc = occupiedOn(ymd);
    const ins = BOOKINGS.filter(b => active(b) && b.checkin===ymd).length, outs = BOOKINGS.filter(b => active(b) && effCheckout(b)===ymd).length;
    const pct = Math.min(100, oc/totalRooms*100);
    cells.push(`<button class="day ${ymd===TODAY?'today':''} ${ymd===state.calDay?'on':''} ${dow(ymd)===0||dow(ymd)===6?'we':''}" data-act="cal-day" data-d="${ymd}"><span class="dn">${d}</span><span class="oc"><b>${oc}</b>/${totalRooms}</span><span class="io">${ins?`<span class="in">↓${ins}</span>`:''}${outs?`<span class="out">↑${outs}</span>`:''}</span><span class="meter"><i class="${pct>=75?'hi':''}" style="width:${pct}%"></i></span></button>`);
  }
  $('cal').innerHTML = cells.join('');
  const d = state.calDay;
  $('dayTitle').textContent = `${fmtLong(d)}${relDay(d)?' · '+relDay(d):''}`;
  const ins = BOOKINGS.filter(b => active(b) && b.checkin===d), outs = BOOKINGS.filter(b => active(b) && effCheckout(b)===d), stay = stayingOn(d).filter(b => b.checkin!==d);
  const row = b => `<div class="row" data-act="open-booking" data-id="${esc(b.id)}" style="cursor:pointer"><span class="rm ${String(b.room_no||'').trim()?'':'none'}">${String(b.room_no||'').trim()?esc(roomLabel(b.room_no)):'ไม่มีห้อง'}</span><span><b style="font-weight:600">${esc(displayName(b))}</b> <span class="faint">· ${nightsOf(b)} คืน</span> ${statusPill(b.status)}</span></div>`;
  $('dayDetail').innerHTML = `<h4>เข้า (${ins.length})</h4>${ins.map(row).join('')||'<div class="faint" style="font-size:13px">—</div>'}<h4>ออก (${outs.length})</h4>${outs.map(row).join('')||'<div class="faint" style="font-size:13px">—</div>'}<h4>พักต่อเนื่อง (${stay.length})</h4>${stay.map(row).join('')||'<div class="faint" style="font-size:13px">—</div>'}`;
}

/* ---------- BOOKINGS ---------- */
function stKey(b){
  if (isCancelled(b)) return 'cancel';
  if (isInhouse(b)) return 'inhouse';
  if (isCheckedOut(b)) return 'out';
  if (needsFix(b)) return 'needsinfo';
  if (isPending(b)) return 'pending';
  return 'confirmed';
}
function bkFiltered(){
  const q = state.q.trim().toLowerCase();
  return BOOKINGS.filter(b => {
    if(!state.bkCancel && !active(b) && !q) return false;
    if(state.bkSource==='Booking.com' && isDirect(b)) return false;
    if(state.bkSource==='direct' && !isDirect(b)) return false;
    if(!q){
      if(state.bkRange==='upcoming' && !(needsFix(b) || effCheckout(b) >= TODAY || isInhouse(b))) return false;
      if(state.bkRange==='past' && !(effCheckout(b) && effCheckout(b) < TODAY)) return false;
    }
    if(q && ![b.name, b.phone, b.id, b.room_no, roomLabel(b.room_no), b.note, b.source].some(v => String(v||'').toLowerCase().includes(q))) return false;
    return true;
  });
}
function renderBookings(){
  const base = bkFiltered();
  const stats = [['all','ทั้งหมด',''],['pending','รอยืนยัน','pend'],['needsinfo','รอเติมข้อมูล','pend'],['confirmed','ยืนยันแล้ว','arr'],['inhouse','เข้าพักอยู่','occ'],['out','เช็คเอาต์แล้ว','']];
  $('bkStatusChips').innerHTML = stats.map(([k,l,dot]) => { const n = k==='all' ? base.length : base.filter(b=>stKey(b)===k).length; return `<button class="chip ${state.bkStatus===k?'on':''}" data-act="bk-status" data-s="${k}">${dot?`<i class="dot ${dot}"></i>`:''}${l}<span class="n">${n}</span></button>`; }).join('');
  let rows = state.bkStatus==='all' ? base : base.filter(b => stKey(b)===state.bkStatus);
  const GROUPS = ['รอเติมข้อมูล','กำลังพักอยู่','วันนี้','7 วันข้างหน้า','ถัดไป','ที่ผ่านมา'];
  const groupOf = b => needsFix(b) ? 'รอเติมข้อมูล' : isInhouse(b) ? 'กำลังพักอยู่' : b.checkin===TODAY ? 'วันนี้' : b.checkin > TODAY ? (b.checkin <= addDays(TODAY,7) ? '7 วันข้างหน้า' : 'ถัดไป') : 'ที่ผ่านมา';
  rows = rows.slice().sort((a,b) => { const ga = GROUPS.indexOf(groupOf(a)), gb = GROUPS.indexOf(groupOf(b)); if(ga!==gb) return ga-gb; if(ga===5) return String(a.checkin)<String(b.checkin)?1:-1; return String(a.checkin)<String(b.checkin)?-1:String(a.checkin)>String(b.checkin)?1:0; });
  $('bkCount').textContent = `${rows.length} รายการ`;
  $('bkSource').value = state.bkSource; $('bkRange').value = state.bkRange; $('bkCancel').checked = state.bkCancel;
  let lastSep = null; const out = [];
  rows.forEach(b => {
    const sep = groupOf(b);
    if(sep!==lastSep){ out.push(`<div class="bk-daysep">${sep}</div>`); lastSep = sep; }
    const nt = noteWithoutReq(b);
    const nameCell = `<div class="bk-namewrap" style="min-width:0"><div class="bk-name"><span class="nm">${esc(displayName(b))}</span>${srcMark(b)}</div><div class="bk-sub"><span class="ref">#${esc(b.id)}</span>${String(b.phone||'').trim()?`<span>${esc(b.phone)}</span>`:''}${String(b.guests||'').trim()?`<span>${esc(b.guests)} คน</span>`:''}${roomsCount(b)>1?`<span>× ${roomsCount(b)} ห้อง</span>`:''}${reqBadge(b)}${nt?`<span class="note" title="${esc(nt)}">${ic('note')}${esc(nt)}</span>`:''}</div></div>`;
    out.push(`<button class="bk-row ${active(b)?'':'cancel'}" data-act="open-booking" data-id="${esc(b.id)}">
      <div class="bk-date"><span class="d">${fmtD(b.checkin)} → ${isYMD(b.checkout)?fmtD(b.checkout):'?'}</span><br><span class="n">${isYMD(b.checkout)?nightsOf(b)+' คืน':'ไม่ทราบวันออก'}${relDay(b.checkin)?' · '+relDay(b.checkin):''}</span></div>
      ${nameCell}
      <div class="bk-room ${String(b.room_no||'').trim()?'':'none'}">${String(b.room_no||'').trim()?esc(roomLabel(b.room_no)):(active(b)&&!isCheckedOut(b)?'ยังไม่จัดห้อง':'—')}</div>
      <div class="bk-amt ${hasAmt(b)?'':'none'}">${hasAmt(b)?baht(bahtNum(b.amount)):'—'}${!isStaff()&&hasAmt(b)&&payState(b)!=='none'?`<small class="pay ${payState(b)}">${PAY_LABEL[payState(b)]}</small>`:''}</div>
      <div class="bk-status">${statusPill(b.status)}</div>
      <div class="bk-more">${ic('chevR')}</div></button>`);
  });
  $('bkList').innerHTML = out.join('') || `<div class="empty">${ic('search')}<b>ไม่พบรายการ</b><span>ลองเปลี่ยนตัวกรองหรือคำค้น</span></div>`;
  // ปฏิทิน iCal จาก Booking.com (ถ้าตั้งค่าไว้)
  const ical = DATA.ical || [];
  $('icalCard').innerHTML = ical.length ? `<div class="card" style="margin-top:16px"><div class="card-h"><h2>ปฏิทิน iCal (Booking.com)</h2><span class="sub">${ical.length} ช่วงวันที่ถูกกันไว้</span></div><div class="card-b">${ical.slice(0,30).map(e => `<div class="ical-row"><span class="mono">${fmtD(e.start)} – ${fmtD(e.end)}</span><span class="muted">${esc(e.summary || e.room || '')}</span></div>`).join('')}</div></div>` : '';
}

/* ---------- MONEY ---------- */
function monthlySeries(){
  // 6 เดือนล่าสุดจากข้อมูลจริง: รายรับ = ยอดจองตามเดือนเช็คอิน · รายจ่าย = ตามวันที่จ่าย
  const months = [];
  const [y0, m0] = TODAY.slice(0,7).split('-').map(Number);
  for(let i=5;i>=0;i--){ const d = new Date(y0, m0-1-i, 1); months.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`); }
  return months.map(m => ({
    m,
    income: BOOKINGS.filter(b => isRevenue(b) && String(b.checkin||'').startsWith(m)).reduce((s,b)=>s+bahtNum(b.amount),0) + rsIncome(m),
    expense: (DATA.expenses||[]).filter(e => String(e.date||'').startsWith(m)).reduce((s,e)=>s+bahtNum(e.amount),0),
  }));
}
const rsIncome = ym => ORDERS.filter(o => orderDone(o) && String(o.date||'').startsWith(ym)).reduce((s,o)=>s+(bahtNum(o.paid)||bahtNum(o.total)),0);
function renderMoney(){
  if (isStaff()) { go('today'); return; }
  if (!state.expMonth) state.expMonth = TODAY.slice(0,7);
  const ym = state.expMonth;
  $('expMonthLbl').textContent = fmtMonth(ym);
  const exp = (DATA.expenses||[]).filter(e => String(e.date||'').startsWith(ym));
  const expSum = exp.reduce((s,e)=>s+bahtNum(e.amount),0);
  const roomInc = BOOKINGS.filter(b => isRevenue(b) && String(b.checkin||'').startsWith(ym)).reduce((s,b)=>s+bahtNum(b.amount),0);
  const rsInc = rsIncome(ym), income = roomInc + rsInc;
  // เป้าหมายหลักของเจ้าของ: เพิ่มสัดส่วนจองตรง — นับจากรายการเดือนนี้ (ตามเดือนเช็คอิน) และคิดค่าคอมฯ ที่ไม่ต้องจ่าย
  const monthBk = BOOKINGS.filter(b => isRevenue(b) && String(b.checkin||'').startsWith(ym));
  const direct = monthBk.filter(isDirect), directInc = direct.reduce((s,b)=>s+bahtNum(b.amount),0);
  const share = monthBk.length ? Math.round(direct.length / monthBk.length * 100) : 0;
  $('moneyTiles').innerHTML = [
    ['รายรับ', `฿${baht(income)}`, `ห้องพัก ฿${baht(roomInc)} (ตามเดือนเช็คอิน) · รูมเซอร์วิส ฿${baht(rsInc)}`],
    ['รายจ่าย', `฿${baht(expSum)}`, `${exp.length} รายการ`],
    ['คงเหลือ', `฿${baht(income-expSum)}`, `กำไรขั้นต้น ${income?Math.round((income-expSum)/income*100):0}%`],
    ['จองตรง', monthBk.length ? `${share}%` : '—', monthBk.length ? `${direct.length} จาก ${monthBk.length} รายการ · ฿${baht(directInc)}${directInc ? ` · ไม่เสียค่าคอมฯ ≈ ฿${baht(Math.round(directInc*OTA_COMMISSION))} (คิด ${Math.round(OTA_COMMISSION*100)}%)` : ''}` : 'ยังไม่มีการจองเดือนนี้'],
  ].map(([l,v,h]) => `<div class="tile"><span class="lbl">${l}</span><span class="val num">${v}</span><span class="hint">${h}</span></div>`).join('');
  // กราฟแท่งคู่ 6 เดือน (SVG ล้วน ไม่ใช้ไลบรารี)
  const MONTHLY = monthlySeries();
  const W = 560, H = 220, padL = 44, padB = 28, padT = 14;
  const maxRaw = Math.max(...MONTHLY.flatMap(m=>[m.income,m.expense]), 1);
  const max = Math.max(20000, Math.ceil(maxRaw/20000)*20000);
  const gw = (W-padL-8)/MONTHLY.length, bw = Math.min(22, gw*0.28);
  const y = v => padT + (H-padT-padB) * (1 - v/max);
  let svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="รายรับและรายจ่ายรายเดือน 6 เดือนล่าสุด">`;
  [0, max/2, max].forEach(t => { svg += `<line x1="${padL}" x2="${W-8}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line-soft)" stroke-width="1"/><text x="${padL-6}" y="${y(t)+4}" text-anchor="end" font-size="10.5" fill="var(--ink-3)">${t>=1000?Math.round(t/1000)+'k':t}</text>`; });
  MONTHLY.forEach((m,i) => {
    const x0 = padL + i*gw + gw/2;
    [[m.income,'var(--s-income)',x0-bw-1,'รายรับ'],[m.expense,'var(--s-expense)',x0+1,'รายจ่าย']].forEach(([v,c,x,l]) => { const top = y(v), h = Math.max(0, y(0)-top); svg += `<g><title>${fmtMonthAb(m.m)} · ${l} ฿${baht(v)}</title><rect x="${x}" y="${top}" width="${bw}" height="${h}" fill="${c}" rx="4" ry="4"/><rect x="${x}" y="${y(0)-4}" width="${bw}" height="4" fill="${c}"/></g>`; });
    svg += `<text x="${x0}" y="${H-8}" text-anchor="middle" font-size="11" fill="${m.m===ym?'var(--ink)':'var(--ink-3)'}" font-weight="${m.m===ym?'600':'400'}">${fmtMonthAb(m.m)}</text>`;
    if(i===MONTHLY.length-1 && m.income) svg += `<text x="${x0-bw-1+bw/2}" y="${y(m.income)-5}" text-anchor="middle" font-size="10.5" fill="var(--ink-2)">${baht(m.income)}</text>`;
  });
  svg += `<line x1="${padL}" x2="${W-8}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line-2)" stroke-width="1"/></svg>`;
  $('moneyChart').innerHTML = svg + `<div class="chart-legend"><span><i style="background:var(--s-income)"></i>รายรับ</span><span><i style="background:var(--s-expense)"></i>รายจ่าย</span><span class="faint" style="margin-left:auto">ชี้ที่แท่งเพื่อดูตัวเลข</span></div>`;
  $('expTitle').textContent = `รายจ่าย ${fmtMonth(ym)}`;
  $('expList').innerHTML = exp.length ? exp.slice().sort((a,b)=>String(a.date)<String(b.date)?1:-1).map(e => `<div class="exp-row"><span class="d">${fmtD(e.date)}</span><span class="c">${esc(e.category||'อื่นๆ')}<small>${esc(e.vendor||'—')}${e.note?' · '+esc(e.note):''} · ${esc(e.method||'')}</small></span><span class="a">${baht(bahtNum(e.amount))} <button class="btn ghost icon sm" data-act="exp-del" data-id="${esc(e.id||'')}" data-label="ลบ" aria-label="ลบรายจ่าย">${ic('x')}</button></span></div>`).join('') + `<div class="exp-row" style="border-top:1px solid var(--line);margin-top:4px"><span></span><span class="c">รวม</span><span class="a" style="font-weight:600">${baht(expSum)}</span></div>` : `<div class="empty">${ic('wallet')}<b>ยังไม่มีรายจ่ายเดือนนี้</b></div>`;
}

/* ---------- actions (ยิง /api/update ด้วย payload เดิมทุกประการ) ---------- */
async function doCheckIn(id){
  const b = bookingById(id); if(!b) return;
  if(!String(b.room_no||'').trim()){ startAssign(id); toast('จัดห้องก่อน แล้วค่อยเช็คอิน', true); return; }
  if(CLEAN[b.room_no]==='dirty'){ toast(`ห้อง ${roomLabel(b.room_no)} ยังรอทำความสะอาด — กด "สะอาดแล้ว" ก่อนเช็คอิน`, true); return; }
  const r1 = await apiUpdate({ action: 'update', id: b.id, fields: { status: 'เข้าพักอยู่' } });
  if(!r1) return;
  closeSheet();
  await afterAction(() => { b.status = 'เข้าพักอยู่'; }, `เช็คอิน ${displayName(b)} เข้าห้อง ${roomLabel(b.room_no)} แล้ว`);
}
// แขกมาถึงแต่ห้องยังขึ้น "รอทำความสะอาด": ปุ่มเดียวยืนยันว่าห้องสะอาดแล้ว + เช็คอิน
// (เดิมมีปุ่ม "เช็คอิน" ที่กดได้แต่ขึ้นแค่ข้อความเตือน พนักงานต้องไปหาปุ่มสะอาดแล้วที่การ์ดแม่บ้านเอง)
async function doCleanCheckIn(id){
  const b = bookingById(id); if(!b) return;
  const no = String(b.room_no||'').trim();
  if(no && CLEAN[no]==='dirty'){
    const r0 = await apiUpdate({ action: 'roomclean', room: no, clean: 'สะอาด' });
    if(!r0) return;
    delete CLEAN[no];
    const rr = (DATA.rooms||[]).find(x => String(x.room||'').trim()===no); if(rr) rr.clean = 'สะอาด';
  }
  await doCheckIn(id);
}
const cleanQueueFail = no => ` · แต่แจ้งคิวทำความสะอาดห้อง ${roomLabel(no)} ไม่สำเร็จ — กด "แจ้งห้องต้องทำความสะอาด" อีกครั้ง`;
async function doCheckOut(id){
  const b = bookingById(id); if(!b) return;
  const room = String(b.room_no||'').trim();
  const r1 = await apiUpdate({ action: 'update', id: b.id, fields: { status: 'เช็คเอาต์แล้ว' } });
  if(!r1) return;
  // แจ้งคิวแม่บ้านเป็นคำสั่งที่สอง — ถ้าพลาดต้องบอกตรง ๆ ไม่ใช่ขึ้นว่าเข้าคิวแล้ว (แม่บ้านจะไม่เห็นห้องนี้)
  const q = room ? await apiUpdate({ action: 'roomclean', room: b.room_no, clean: 'รอทำความสะอาด' }) : null;
  closeSheet();
  await afterAction(() => { b.status = 'เช็คเอาต์แล้ว'; if(room && q) CLEAN[b.room_no] = 'dirty'; },
    `เช็คเอาต์ ${displayName(b)} แล้ว${room ? (q ? ` · ห้อง ${roomLabel(b.room_no)} เข้าคิวทำความสะอาด` : cleanQueueFail(b.room_no)) : ''}`, !!room && !q);
}
async function doCancel(id){
  const b = bookingById(id); if(!b) return;
  const wasIn = isInhouse(b), room = String(b.room_no||'').trim();
  const r1 = await apiUpdate({ action: 'update', id: b.id, fields: { status: 'ยกเลิก' } });
  if(!r1) return;
  const q = (wasIn && room) ? await apiUpdate({ action: 'roomclean', room: b.room_no, clean: 'รอทำความสะอาด' }) : null;
  closeSheet();
  await afterAction(() => { b.status = 'ยกเลิก'; if(wasIn && room && q) CLEAN[room] = 'dirty'; }, `ยกเลิกการจอง ${b.id} แล้ว${wasIn && room && !q ? cleanQueueFail(room) : ''}`, wasIn && !!room && !q);
}
// กดยืนยันไปก่อนคุยกับแขก → ย้อนกลับเป็นรอยืนยัน (ห้องที่จัดไว้ยังกันไว้ให้ เผื่อแขกตกลง)
async function doUnconfirm(id){
  const b = bookingById(id); if(!b) return;
  const r1 = await apiUpdate({ action: 'update', id: b.id, fields: { status: 'รอยืนยัน' } });
  if(!r1) return;
  closeSheet();
  await afterAction(() => { b.status = 'รอยืนยัน'; }, `${displayName(b)} กลับเป็นรอยืนยันแล้ว${String(b.room_no||'').trim() ? ` (ห้อง ${roomLabel(b.room_no)} ยังกันไว้)` : ''}`);
}
async function doRestore(id){
  const b = bookingById(id); if(!b) return;
  const r1 = await apiUpdate({ action: 'update', id: b.id, fields: { status: 'ยืนยันแล้ว' } });
  if(!r1) return;
  closeSheet();
  await afterAction(() => { b.status = 'ยืนยันแล้ว'; }, 'กู้คืนการจองแล้ว');
}
// แขกไม่มา (no-show): ห้องกลับมาว่างให้จองบนเว็บทันที · กู้คืนได้จากแผงการจอง
async function doNoShow(id){
  const b = bookingById(id); if(!b) return;
  const r1 = await apiUpdate({ action: 'update', id: b.id, fields: { status: 'ไม่มา' } });
  if(!r1) return;
  closeSheet();
  await afterAction(() => { b.status = 'ไม่มา'; }, `${displayName(b)} — บันทึกว่าไม่มาแล้ว ห้องว่างให้จองได้`);
}
// เลยวันออกไปแล้วแต่ไม่เคยกดเช็คอิน: แขกมาพักจริง → ปิดเป็นเช็คเอาต์แล้ว (นับเป็นประวัติการเข้าพัก)
async function doStayed(id){
  const b = bookingById(id); if(!b) return;
  const r1 = await apiUpdate({ action: 'update', id: b.id, fields: { status: 'เช็คเอาต์แล้ว' } });
  if(!r1) return;
  closeSheet();
  await afterAction(() => { b.status = 'เช็คเอาต์แล้ว'; }, `${displayName(b)} — บันทึกว่าพักแล้วและเช็คเอาต์แล้ว`);
}

/* ---------- เก็บถาวรรายการเก่าที่ไม่มีวันที่ ----------
   อีเมล Booking.com บางฉบับไม่บอกวันเข้าพัก รายการพวกนี้ทำให้เว็บตอบแขกว่า "ขอเช็คห้องว่างก่อน" ทุกช่วงวัน
   เก็บถาวร = ไม่ลบ · ไม่กันห้อง · กู้คืนได้ · ถ้าอีเมลสรุปเช็คอินเติมวันให้ทีหลัง เซิร์ฟเวอร์ฟื้นเป็นยืนยันแล้วเอง */
const ARCHIVE_DAYS = [14, 30, 60, 90];
const archiveCandidates = days => { const cut = addDays(TODAY, -days); return BOOKINGS.filter(b => archivable(b) && createdYMD(b) && createdYMD(b) < cut); };
function paintArchive(){
  const days = state.archiveDays, list = archiveCandidates(days), all = BOOKINGS.filter(archivable), kept = BOOKINGS.filter(undated).length - all.length;
  document.querySelectorAll('[data-act="archive-days"]').forEach(x => x.classList.toggle('on', Number(x.dataset.d) === days));
  const s = $('archiveSummary'); if (s) s.innerHTML = `จะเก็บ <b>${list.length}</b> จาก ${all.length} รายการที่ไม่มีวันเข้า (สร้างก่อน ${fmtDY(addDays(TODAY, -days))})${kept ? `<div style="font-size:12px;margin-top:6px">ไม่เก็บ ${kept} รายการที่มีวันเข้าแล้ว (ขาดแค่วันออก) เพราะแขกจะมาหรือกำลังพัก ให้เติมวันออกแทน</div>` : ''}${list.length ? `<div class="faint" style="font-size:12px;margin-top:6px">${list.slice(0, 6).map(b => esc(`#${b.id} ${String(b.name||'').trim() || 'ไม่มีชื่อ'} · สร้าง ${fmtD(createdYMD(b))}`)).join('<br>')}${list.length > 6 ? `<br>และอีก ${list.length - 6} รายการ` : ''}</div>` : ''}`;
  const btn = $('archiveRun'); if (btn) { btn.disabled = !list.length; delete btn.dataset.armed; btn.textContent = list.length ? `เก็บ ${list.length} รายการ` : 'ไม่มีรายการให้เก็บ'; }
}
function openArchive(){
  if (isStaff()) return;
  state.archiveDays = state.archiveDays || 30;
  const all = BOOKINGS.filter(archivable), li = localStorage.getItem(LAST_IMPORT);
  openSheet({ title: 'เก็บรายการเก่าที่ไม่มีวันที่', sub: `<span class="faint">${all.length} รายการยังไม่มีวันเข้า</span>`,
    body: `<div class="timeline-log" style="margin-top:0"><div><b>ทำไมต้องเก็บ</b> เว็บไม่รู้ว่ารายการพวกนี้กันห้องวันไหน จึงตอบแขกที่จองตรงว่า "ขอเช็คห้องว่างก่อน" ทุกช่วงวัน</div><div><b>เก็บเฉพาะที่ไม่มีวันเข้า</b> รายการที่มีวันเข้าแล้วหรือแขกกำลังพักจะไม่ถูกเก็บ</div><div><b>ไม่ได้ลบ</b> รายการยังอยู่ กู้คืนได้จากรายการจอง (เลือก "ทุกช่วงเวลา" แล้วเปิด "แสดงที่ยกเลิก")</div><div><b>ฟื้นเอง</b> ถ้าอีเมลสรุปเช็คอินของ Booking.com เติมวันให้ภายหลัง ระบบดึงกลับเป็นยืนยันแล้วอัตโนมัติ</div></div>
      ${isYMD(li) && diffDays(li, TODAY) <= 7 ? '' : `<div class="notebox2 plain" style="margin-top:12px">แนะนำนำเข้าไฟล์จาก Extranet ก่อน รายการที่ยังจะมาพักจะได้วันที่ครบและไม่ถูกเก็บ <button data-act="open-import">นำเข้าไฟล์</button></div>`}
      <h4 style="font-size:12px;letter-spacing:.06em;color:var(--ink-3);margin:16px 0 6px">เก็บรายการที่สร้างนานกว่า</h4>
      <div class="seg" role="group" aria-label="อายุรายการ">${ARCHIVE_DAYS.map(d => `<button data-act="archive-days" data-d="${d}">${d} วัน</button>`).join('')}</div>
      <div class="notebox" id="archiveSummary" style="margin-top:12px"></div>
      <div class="import-progress" id="archiveProgress"></div>`,
    foot: `<button class="btn primary" data-act="archive-run" id="archiveRun">เก็บ</button><button class="btn" data-act="close-sheet">ปิด</button>` });
  paintArchive();
}
async function runArchive(){
  const list = archiveCandidates(state.archiveDays);
  if (!list.length) return;
  const p = $('archiveProgress'), btn = $('archiveRun');
  if (btn) btn.disabled = true;
  let done = 0, fail = 0;
  for (const b of list) {
    const r1 = await apiUpdate({ action: 'update', id: b.id, fields: { status: 'เก็บถาวร' } });
    if (r1) { done++; b.status = 'เก็บถาวร'; } else fail++;
    if (p) p.innerHTML = `<div class="notebox2 plain">กำลังเก็บ… ${done + fail}/${list.length}</div>`;
  }
  closeSheet();
  await afterAction(() => {}, `เก็บถาวรแล้ว ${done} รายการ` + (fail ? ` · ไม่สำเร็จ ${fail}` : ''));
}
/* ---------- ปิดรายการเก่าที่เลยวันเข้าไปนานแล้ว (เจ้าของ) ----------
   รายการ "ยืนยันแล้ว" ที่ไม่มีใครกดเช็คอิน/เช็คเอาต์ในระบบ ค้างสะสมเป็นร้อย ทำให้ตัวเลขคิวงานไม่มีความหมาย
   - ยืนยันแล้ว + พ้นวันออกแล้ว → "เช็คเอาต์แล้ว" (ถือว่าแขกมาพักจริง · รายรับนับอยู่แล้ว ตัวเลขเงินไม่เปลี่ยน)
   - รอยืนยัน + เลยวันเข้าไปแล้ว → "ยกเลิก" (คำขอที่ไม่เคยถูกยืนยัน)
   ไม่แตะรายการใน 7 วันล่าสุด (ยังต้องตัดสินทีละราย) และรายการที่ยังอยู่ในช่วงพัก */
function closeOldList(){
  const cut = addDays(TODAY, -LATE_WINDOW);
  const old = BOOKINGS.filter(b => (isConfirmedSt(b) || isPending(b)) && isYMD(b.checkin) && b.checkin < cut);
  return { stayed: old.filter(b => isConfirmedSt(b) && effCheckout(b) <= TODAY), dropped: old.filter(isPending), ongoing: old.filter(b => isConfirmedSt(b) && effCheckout(b) > TODAY) };
}
function openCloseOld(){
  if (isStaff()) return;
  const L = closeOldList(), n = L.stayed.length + L.dropped.length;
  const sample = list => list.slice().sort((a,b) => String(a.checkin) < String(b.checkin) ? 1 : -1).slice(0, 5).map(b => esc(`${fmtD(b.checkin)}–${fmtD(effCheckout(b))} · ${displayName(b)}${String(b.room_no||'').trim() ? ' · ห้อง ' + roomLabel(b.room_no) : ''}`)).join('<br>') + (list.length > 5 ? `<br>และอีก ${list.length - 5} รายการ` : '');
  openSheet({ title: 'ปิดรายการเก่าที่เลยวันเข้า', sub: `<span class="faint">เข้าพักก่อน ${fmtDY(addDays(TODAY, -LATE_WINDOW))} และไม่มีใครกดเช็คอินในระบบ</span>`,
    body: `<div class="timeline-log" style="margin-top:0">
        <div><b>ยืนยันแล้ว และพ้นวันออกแล้ว ${L.stayed.length} รายการ</b> จะเปลี่ยนเป็น "เช็คเอาต์แล้ว" ถือว่าแขกมาพักตามจอง${L.stayed.length ? `<div class="faint" style="font-size:12px;margin-top:4px">${sample(L.stayed)}</div>` : ''}</div>
        <div><b>รอยืนยัน และเลยวันเข้าแล้ว ${L.dropped.length} รายการ</b> จะเปลี่ยนเป็น "ยกเลิก" เพราะไม่เคยถูกยืนยัน${L.dropped.length ? `<div class="faint" style="font-size:12px;margin-top:4px">${sample(L.dropped)}</div>` : ''}</div>
        <div><b>ตัวเลขเงินไม่เปลี่ยน</b> รายรับนับรายการที่ยืนยันแล้วอยู่แล้ว ถ้ารู้ว่ารายการไหนแขกไม่มา ให้เปิดรายการนั้นแล้วกด "ไม่มา" ก่อนกดปิด</div>
        <div><b>ไม่แตะ</b> รายการใน ${LATE_WINDOW} วันล่าสุด${L.ongoing.length ? ` และ ${L.ongoing.length} รายการที่ยังอยู่ในช่วงพัก` : ''} ต้องตัดสินทีละรายในคิวงาน</div>
        <div><b>ย้อนกลับได้</b> เปิดรายการจากหน้า "รายการจอง" แล้วเปลี่ยนสถานะกลับได้ทุกรายการ</div>
      </div><div class="import-progress" id="closeOldProgress"></div>`,
    foot: `<button class="btn primary" data-act="closeold-run" id="closeOldRun" data-label="ปิด ${n} รายการ" ${n ? '' : 'disabled'}>${n ? `ปิด ${n} รายการ` : 'ไม่มีรายการให้ปิด'}</button><button class="btn" data-act="close-sheet">ปิดหน้านี้</button>` });
}
async function runCloseOld(){
  const L = closeOldList(), jobs = L.stayed.map(b => [b, 'เช็คเอาต์แล้ว']).concat(L.dropped.map(b => [b, 'ยกเลิก']));
  if (!jobs.length) return;
  const p = $('closeOldProgress'), btn = $('closeOldRun');
  if (btn) btn.disabled = true;
  let done = 0, fail = 0;
  for (const [b, status] of jobs) {
    const r1 = await apiUpdate({ action: 'update', id: b.id, fields: { status } });
    if (r1) { done++; b.status = status; } else fail++;
    if (p) p.innerHTML = `<div class="notebox2 plain">กำลังปิด… ${done + fail}/${jobs.length}</div>`;
    // เน็ตหลุดหรือรหัสหมดอายุกลางทาง: หยุด ไม่ไล่ยิงต่ออีกเป็นร้อยครั้ง
    if (fail >= 3 && !done) break;
  }
  closeSheet();
  await afterAction(() => {}, `ปิดรายการเก่าแล้ว ${done} รายการ` + (fail ? ` · ไม่สำเร็จ ${fail} (กดปิดรายการเก่าอีกครั้งได้)` : ''), fail > 0);
}
async function doExtend(id){
  const b = bookingById(id); if(!b) return;
  const nco = addDays(effCheckout(b), 1);
  if(String(b.room_no||'').trim() && !roomFreeFor(b.room_no, effCheckout(b), nco, b.id)){ toast(`ห้อง ${roomLabel(b.room_no)} มีแขกจองต่อ ต่อคืนไม่ได้`, true); return; }
  const r1 = await apiUpdate({ action: 'update', id: b.id, fields: { checkout: nco } });
  if(!r1) return;
  await afterAction(() => { b.checkout = nco; }, `ต่อคืน ${displayName(b)} ถึง ${fmtDY(nco)}`);
  openBooking(id);
}
async function setClean(no, dirty){
  const r1 = await apiUpdate({ action: 'roomclean', room: no, clean: dirty ? 'รอทำความสะอาด' : 'สะอาด' });
  if(!r1) return false;
  await afterAction(() => { if(dirty) CLEAN[no]='dirty'; else delete CLEAN[no]; const rr = (DATA.rooms||[]).find(x=>String(x.room||'').trim()===no); if(rr) rr.clean = dirty?'รอทำความสะอาด':'สะอาด'; },
    dirty ? hk('toastDirty', hkRoom(roomLabel(no))) : hk('toastClean', hkRoom(roomLabel(no))));
  return true;
}
// ห้องที่จัดให้การจองนี้ได้ (ว่างตลอดช่วงพัก) — ไม่มีเลย = หน้าจอต้องบอกเหตุผล ไม่ใช่ปล่อยให้ทุกห้องเป็นสีจางแล้วกดไม่ติดเฉย ๆ
// (พนักงานแจ้งว่า "ใส่ข้อมูลไม่ได้" แล้วไปสร้างรายการใหม่แทน → ได้รายการซ้ำ)
const assignFreeRooms = b => isYMD(b.checkin) ? ROOMS.filter(r => roomFreeFor(r.no, b.checkin, effCheckout(b), b.id)) : ROOMS.slice();
function startAssign(id){ state.assign = id; const b = bookingById(id); closeSheet(); if(state.view!=='rooms' && state.view!=='timeline') go('rooms'); else render(); renderAssignBar(); if(b) { const n = assignFreeRooms(b).length; if(n) toast(`เลือกห้องให้ ${displayName(b)} (${fmtD(b.checkin)}–${fmtD(effCheckout(b))})`); else toast(`ไม่มีห้องว่างช่วง ${fmtD(b.checkin)}–${fmtD(effCheckout(b))} — ทุกห้องมีการจองอื่นอยู่`, true); } }
function cancelAssign(){ state.assign = null; renderAssignBar(); render(); }
async function doAssign(no){
  const b = bookingById(state.assign); if(!b) return;
  if(!roomFreeFor(no, b.checkin, effCheckout(b), b.id)){ toast(`ห้อง ${roomLabel(no)} ไม่ว่างช่วง ${fmtD(b.checkin)}–${fmtD(effCheckout(b))}`, true); return; }
  const from = String(b.room_no||'').trim();
  // ออกจากโหมดจัดห้องและโชว์ผลทันที (กันกดซ้ำ) — ถ้าชีตปฏิเสธจะย้อนกลับให้
  state.assign = null; renderAssignBar();
  b.room_no = no; render();
  const r1 = await apiUpdate({ action: 'update', id: b.id, fields: { room_no: no } });
  if(!r1){ b.room_no = from; render(); toast(`จัดห้อง ${roomLabel(no)} ไม่สำเร็จ — ลองใหม่อีกครั้ง`, true); return; }
  // ย้ายแขกที่พักอยู่ = ห้องเดิมต้องเข้าคิวทำความสะอาด
  const needQ = !!from && isInhouse(b);
  const q = needQ ? await apiUpdate({ action: 'roomclean', room: from, clean: 'รอทำความสะอาด' }) : null;
  await afterAction(() => { b.room_no = no; if(needQ && q) CLEAN[from] = 'dirty'; },
    (from ? `ย้าย ${displayName(b)} จากห้อง ${roomLabel(from)} ไป ${roomLabel(no)} แล้ว` : `จัด ${displayName(b)} เข้าห้อง ${roomLabel(no)} แล้ว`) + (needQ && !q ? cleanQueueFail(from) : ''), needQ && !q);
}
function renderAssignBar(){ const bar = $('assignBar'); const b = state.assign && bookingById(state.assign); if(!b){ bar.classList.remove('on'); bar.innerHTML=''; return; } const freeN = assignFreeRooms(b).length; bar.classList.toggle('none-free', !freeN); bar.innerHTML = `${ic(freeN ? 'move' : 'alert')}<span>${freeN ? `กำลังจัดห้องให้ <b>${esc(displayName(b))}</b> · ${fmtD(b.checkin)}–${fmtD(effCheckout(b))} (${nightsOf(b)} คืน) — แตะห้องที่ขึ้นเส้นประ` : `<b>ไม่มีห้องว่าง</b>ช่วง ${fmtD(b.checkin)}–${fmtD(effCheckout(b))} สำหรับ <b>${esc(displayName(b))}</b> — ทุกห้องมีแขกหรือการจองอื่นอยู่แล้ว ถ้าแขกคนนี้ถูกลงไว้อีกรายการหนึ่งแล้ว ให้ยกเลิกรายการที่ซ้ำ`}</span><button class="btn sm" data-act="cancel-assign">ยกเลิก</button>`; bar.classList.add('on'); paintIcons(bar); }

/* ---------- sheets ---------- */
/* ประวัติการแก้จาก audit_log (เจ้าของเท่านั้น) — แปลงเป็นประโยคอ่านง่าย */
const ACTOR_LABEL = { admin:'เจ้าของ', staff:'พนักงาน', assistant:'ผู้ช่วย', housekeeper:'แม่บ้าน', web:'แขก (เว็บ)', script:'ระบบ (อีเมล/ชีต)' };
// ประวัติที่มาจากบัญชีรายคนมีชื่อคนกด — แสดงชื่อแทนคำว่า "พนักงาน"
const actorName = a => a.who ? a.who : (ACTOR_LABEL[a.actor] || a.actor || '—');
function auditLine(a){
  const f = a.fields || {}; const parts = [];
  if (a.action === 'add') parts.push('สร้างรายการ' + (f.source ? ` · ${f.source}` : ''));
  else if (a.action === 'sync') parts.push('เติมข้อมูลจากอีเมล' + (f.status ? ` · สถานะ ${f.status}` : ''));
  else if (a.action === 'update') {
    if ('room_no' in f) parts.push(f.room_no ? `จัดห้อง ${roomLabel(String(f.room_no))}` : 'เอาห้องออก');
    if ('status' in f) parts.push(`สถานะ → ${f.status || '—'}`);
    if ('checkin' in f || 'checkout' in f) parts.push(`วัน → ${f.checkin ? fmtD(f.checkin) : '…'} – ${f.checkout ? fmtD(f.checkout) : '…'}`);
    if ('amount' in f && !isStaff()) parts.push(`ยอด → ฿${baht(bahtNum(f.amount))}`);
    if ('paid' in f || 'pay_status' in f) parts.push(`ชำระ → ${f.pay_status || (f.paid ? '฿'+baht(bahtNum(f.paid)) : '—')}`);
    for (const k of ['name','phone','guests','note']) if (k in f) parts.push({name:'ชื่อ',phone:'เบอร์',guests:'ผู้พัก',note:'โน้ต'}[k] + ' แก้ไข');
    if (!parts.length) parts.push('แก้ไขข้อมูล');
  } else parts.push(a.action);
  return parts.join(' · ');
}
function auditFor(id, limit=8){
  return AUDIT.filter(a => String(a.target) === String(id) && ['add','update','sync'].includes(a.action)).slice(0, limit);
}
function fmtAt(iso){ const d = new Date(iso); if (isNaN(d)) return String(iso||'').slice(0,16); return d.toLocaleString('th-TH', { timeZone:'Asia/Bangkok', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }); }
function openBooking(id){
  const b = bookingById(id); if(!b) return;
  const r = String(b.room_no||'').trim() ? roomOf(b.room_no) : null;
  const acts = [];
  const A = (act, label, cls='', icon='') => acts.push(`<button class="btn ${cls}" data-act="${act}" data-id="${esc(b.id)}" data-label="${esc(label)}">${icon?ic(icon):''}${label}</button>`);
  const k = stKey(b);
  if(k==='confirmed'){ if(b.checkin<=TODAY && (!isYMD(b.checkout) || b.checkout>TODAY)) A('checkin','เช็คอิน','primary','login'); if(isYMD(b.checkin) && b.checkin<=TODAY) A('noshow','ไม่มา','ghost'); if(isYMD(b.checkin) && b.checkin<TODAY && effCheckout(b)<=TODAY) A('stayed','พักแล้ว (ลืมกดเช็คอิน)','','check'); A('assign', String(b.room_no||'').trim()?'ย้ายห้อง':'จัดห้อง', String(b.room_no||'').trim()?'':'warn','move'); A('msg','ข้อความยืนยัน','','message'); A('edit','แก้ไข','','edit'); if(isDirect(b)) A('unconfirm','กลับเป็นรอยืนยัน','soft'); A('cancel','ยกเลิกการจอง','danger'); }
  else if(k==='inhouse'){ A('checkout','เช็คเอาต์','primary','logout'); A('extend','ต่ออีก 1 คืน','','plus'); A('assign','ย้ายห้อง','','move'); A('thanks','ข้อความขอบคุณ + ขอรีวิว','','message'); A('edit','แก้ไข','','edit'); }
  else if(k==='pending'){ A('confirm-open','ยืนยันการจอง','good','check'); A('msg','ส่งข้อความ','','message'); A('edit','แก้ไข','','edit'); A('cancel','ปฏิเสธ/ยกเลิก','danger'); }
  else if(k==='needsinfo'){ A('edit','เติมข้อมูลจาก Pulse','primary','edit'); A('cancel','ยกเลิกการจอง','danger'); }
  else { if(k==='out') A('thanks','ข้อความขอบคุณ + ขอรีวิว','','message'); A('edit','แก้ไข','','edit'); if(k==='cancel') A('restore','กู้คืนเป็นยืนยันแล้ว','soft'); }
  const log = [`<div><b>สร้างรายการ</b> ${isDirect(b)?'จองตรง / เว็บไซต์ / LINE':'นำเข้าจากอีเมล Booking.com'}${b.created?`<div class="t">${esc(String(b.created).slice(0,16))}</div>`:''}</div>`];
  if(k==='inhouse'||k==='out') log.push(`<div><b>เช็คอิน</b> ห้อง ${esc(roomLabel(b.room_no))}<div class="t">${fmtDY(b.checkin)}</div></div>`);
  if(k==='out') log.push(`<div><b>เช็คเอาต์</b><div class="t">${fmtDY(effCheckout(b))}</div></div>`);
  if(k==='cancel') log.push(`<div><b>ยกเลิก</b><div class="t">${esc(noteWithoutReq(b))}</div></div>`);
  // ประวัติจริงจากฐานข้อมูล (ใครแก้อะไรเมื่อไหร่) — มีเฉพาะเจ้าของและเมื่อใช้ฐานข้อมูล
  const hist = auditFor(b.id);
  if (hist.length) log.push(`<div><b>ประวัติการแก้</b>${hist.map(a => `<div class="t">${esc(fmtAt(a.at))} · ${esc(actorName(a))} · ${esc(auditLine(a))}</div>`).join('')}</div>`);
  const req = guestReqOf(b), nt = noteWithoutReq(b);
  openSheet({
    title: esc(displayName(b)),
    sub: `${srcMark(b)} <span class="mono">#${esc(b.id)}</span> ${statusPill(b.status)}`,
    body: `<div class="stay"><div><div class="l">เช็คอิน</div><div class="v">${fmtDY(b.checkin)}</div><div class="faint" style="font-size:12px">${isYMD(b.checkin)?TH_DOW[dow(b.checkin)]+(relDay(b.checkin)?' · '+relDay(b.checkin):''):'ต้องเติมข้อมูล'}</div></div><div class="arrow"><b>${isYMD(b.checkout)?nightsOf(b):'?'}</b>คืน</div><div style="text-align:right"><div class="l">เช็คเอาต์</div><div class="v">${isYMD(b.checkout)?fmtDY(b.checkout):'ไม่ทราบ'}</div><div class="faint" style="font-size:12px">${isYMD(b.checkout)?TH_DOW[dow(b.checkout)]+(relDay(b.checkout)?' · '+relDay(b.checkout):''):'ต้องเติมข้อมูล'}</div></div></div>
      <dl class="kv"><dt>ห้อง</dt><dd>${String(b.room_no||'').trim() ? `${esc(roomLabel(b.room_no))} <span class="faint" style="font-weight:400">· ${esc(r?r.type:'')}${CLEAN[b.room_no]==='dirty'?' · <span class="pill dirty">รอทำความสะอาด</span>':''}</span>` : (active(b)&&!isCheckedOut(b)?`<span class="pill arr">ยังไม่จัดห้อง</span>`:'—')}</dd>
      <dt>ผู้เข้าพัก</dt><dd>${String(b.guests||'').trim()?esc(b.guests)+' คน':'<span class="faint">ไม่ระบุ</span>'}${roomsCount(b)>1?` · ${roomsCount(b)} ห้อง`:''}</dd>
      <dt>เบอร์โทร</dt><dd>${String(b.phone||'').trim()?`<a href="tel:${esc(b.phone)}" class="mono">${esc(b.phone)}</a><div class="contact-row"><a class="btn sm" href="tel:${esc(b.phone)}">${ic('phone')}โทร</a><a class="btn sm wa" href="https://wa.me/${waNum(b.phone)}" target="_blank" rel="noopener">${ic('whatsapp')}WhatsApp</a><button class="btn sm ghost" data-act="copy-text" data-text="${esc(b.phone)}">${ic('copy')}คัดลอกเบอร์</button></div>`:'<span class="faint">—</span>'}</dd>
      ${arrivalOf(b)?`<dt>เวลามาถึง</dt><dd>${esc(arrivalOf(b))}${isSelfCheckin(arrivalOf(b))?' <span class="faint" style="font-weight:400">· เช็คอินด้วยตัวเอง</span>':''}</dd>`:''}
      ${guestEmailOf(b)?`<dt>อีเมล</dt><dd><a href="${esc(mailtoOf(b))}" class="mono">${esc(guestEmailOf(b))}</a><div class="contact-row"><a class="btn sm" href="${esc(mailtoOf(b))}">${ic('mail')}ตอบทางอีเมล</a><button class="btn sm ghost" data-act="copy-text" data-text="${esc(guestEmailOf(b))}">${ic('copy')}คัดลอกอีเมล</button></div></dd>`:''}
      ${isStaff()?'':`<dt>ยอด</dt><dd class="num">${hasAmt(b)?'฿'+baht(bahtNum(b.amount))+(isYMD(b.checkout)?` <span class="faint">(฿${baht(Math.round(bahtNum(b.amount)/nightsOf(b)))}/คืน)</span>`:''):'<span class="faint">ไม่ระบุ</span>'}</dd>`}
      ${isStaff()||!hasAmt(b)?'':`<dt>ชำระ</dt><dd>${payPill(b)}${bahtNum(b.paid)?` <span class="faint" style="font-weight:400">รับแล้ว ฿${baht(bahtNum(b.paid))}${bahtNum(b.amount)>bahtNum(b.paid)?` · ค้าง ฿${baht(bahtNum(b.amount)-bahtNum(b.paid))}`:''}</span>`:''}${['unpaid','deposit'].includes(payState(b))?`<div class="contact-row"><button class="btn sm good" data-act="pay-full" data-id="${esc(b.id)}">${ic('check')}รับเงินครบแล้ว</button></div>`:''}</dd>`}
      <dt>ช่องทาง</dt><dd>${esc(b.source||'—')}</dd></dl>
      ${req?`<div class="notebox" style="border-color:var(--arr-line);background:var(--arr-bg);color:var(--arr-ink)">⚠ คำขอแขก: ${esc(req)}</div>`:''}
      ${nt?`<div class="notebox" style="margin-top:${req?'8px':'0'}">${esc(nt)}</div>`:''}
      <div class="acts-grid">${acts.join('')}</div>
      <div class="timeline-log">${log.join('')}</div>`,
  });
}
// แผ่นห้องของแม่บ้าน: สถานะห้อง ปุ่มสะอาดแล้ว/แจ้งทำความสะอาด และบันทึกของห้อง — ไม่มีชื่อแขก ไม่มีปุ่มเช็คอิน/เช็คเอาต์/จอง
function openRoomHK(no){
  const r = roomOf(no); if(!r) return; const rs = roomState(no);
  const who = rs.state === 'dep' ? hk('outToday') : rs.inHouse ? hk('occupied') : rs.arriving ? hk('arrToday') : hk('vacant');
  // ห้องที่ออกวันนี้และมีแขกใหม่เข้าวันเดียวกัน: บอกว่าแขกใหม่มาวันนี้ (สำคัญกว่า "แขกถัดไป")
  const sameDay = rs.state === 'dep' && roomBookings(no).some(b => !isInhouse(b) && !isCheckedOut(b) && b.checkin === TODAY);
  const next = sameDay ? hk('urgentAnon') : rs.arriving ? '' : rs.state === 'occ' ? (rs.dirty ? hk('greenTitle') : '') : rs.next ? hk('nextGuest', hkRel(rs.next.checkin).toLowerCase()) : hk('noNext');
  const req = guestReqOf(rs.arriving || rs.inHouse || {});
  openSheet({
    title: `${hk('roomWord')} ${esc(hkRoom(roomLabel(no)))} <small class="faint" style="font-size:13px;font-weight:400">${hk(r.twin ? 'twin' : 'dbl')}</small>`,
    sub: `<span class="pill ${rs.dirty ? 'dirty' : 'occ plain'}">${rs.dirty ? hk('needsClean') : hk('isClean')}</span> <span class="faint">${esc([who, next].filter(Boolean).join(' · '))}</span>`,
    body: `${req ? `<div class="notebox" style="border-color:var(--arr-line);background:var(--arr-bg);color:var(--arr-ink);margin-bottom:12px">⚠ ${esc(req)}</div>` : ''}
      <div class="acts-grid" style="margin-top:0">${rs.dirty ? `<button class="btn good" data-act="clean-done" data-no="${esc(no)}">${ic('check')}${hk('cleanDone')}</button>` : `<button class="btn" data-act="clean-flag" data-no="${esc(no)}">${ic('broom')}${hk('flagClean')}</button>`}</div>
      <div class="f" style="margin-top:18px"><label for="roomNote">${hk('roomNote')}</label><textarea id="roomNote" placeholder="${hk('roomNotePh')}">${esc(ROOM_NOTES[no]||'')}</textarea></div>`,
    foot: `<button class="btn primary" data-act="save-room-note" data-no="${esc(no)}">${hk('save')}</button><button class="btn" data-act="close-sheet">${hk('close')}</button>`,
  });
}
function openRoom(no){
  if (isHK()) return openRoomHK(no);
  const r = roomOf(no); if(!r) return; const rs = roomState(no);
  const upcoming = roomBookings(no).filter(b => !isCheckedOut(b) && !isInhouse(b) && effCheckout(b) > TODAY).sort((a,b)=>String(a.checkin)<String(b.checkin)?-1:1).slice(0,4);
  const acts = [];
  if(rs.inHouse) acts.push(`<button class="btn primary" data-act="checkout" data-id="${esc(rs.inHouse.id)}">${ic('logout')}เช็คเอาต์ ${esc(displayName(rs.inHouse).split(' ')[0])}</button>`);
  if(rs.arriving) acts.push(`<button class="btn ${rs.dirty?'':'primary'}" data-act="checkin" data-id="${esc(rs.arriving.id)}">${ic('login')}เช็คอิน ${esc(displayName(rs.arriving).split(' ')[0])}</button>`);
  acts.push(rs.dirty ? `<button class="btn good" data-act="clean-done" data-no="${esc(no)}">${ic('check')}${hk('cleanDone')}</button>` : `<button class="btn" data-act="clean-flag" data-no="${esc(no)}">${ic('broom')}${hk('flagClean')}</button>`);
  if(!rs.inHouse) acts.push(`<button class="btn soft" data-act="new-at" data-no="${esc(no)}" data-d="${TODAY}">${ic('plus')}จองห้องนี้</button>`);
  openSheet({
    title: `ห้อง ${esc(roomLabel(no))} <small class="faint" style="font-size:13px;font-weight:400">${esc(r.type)}${r.twin?' · 2 เตียง':''}${r.tag?' · '+esc(r.tag):''}</small>`,
    sub: `<span class="pill ${rs.state}">${ST_LABEL[rs.state]}</span>${rs.dirty&&rs.state!=='dirty'?'<span class="pill dirty">รอทำความสะอาด</span>':''}`,
    body: `${rs.inHouse ? `<div class="card" style="padding:12px 14px;margin-bottom:12px;box-shadow:none"><div class="faint" style="font-size:12px;letter-spacing:.04em">แขกในห้องตอนนี้</div><div style="display:flex;align-items:center;gap:8px;margin-top:4px"><b style="font-size:16px">${esc(displayName(rs.inHouse))}</b>${srcMark(rs.inHouse)}</div><div class="muted" style="font-size:13px;margin-top:3px">${fmtD(rs.inHouse.checkin)} → ${fmtD(effCheckout(rs.inHouse))} · คืนที่ ${Math.min(diffDays(rs.inHouse.checkin,TODAY)+1, nightsOf(rs.inHouse))}/${nightsOf(rs.inHouse)}${String(rs.inHouse.guests||'').trim()?' · '+esc(rs.inHouse.guests)+' คน':''}</div>${rs.inHouse.note?`<div class="notebox" style="margin-top:8px">${esc(rs.inHouse.note)}</div>`:''}<div style="margin-top:10px"><button class="btn sm ghost" data-act="open-booking" data-id="${esc(rs.inHouse.id)}">ดูการจอง ${ic('arrow')}</button></div></div>` : ''}
      ${rs.arriving ? `<div class="card" style="padding:12px 14px;margin-bottom:12px;box-shadow:none;border-color:var(--arr-line);background:var(--arr-bg)"><div style="font-size:12px;letter-spacing:.04em;color:var(--arr-ink)">เช็คอินวันนี้</div><div style="display:flex;align-items:center;gap:8px;margin-top:4px"><b style="font-size:16px">${esc(displayName(rs.arriving))}</b>${srcMark(rs.arriving)}</div><div class="muted" style="font-size:13px;margin-top:3px">${nightsOf(rs.arriving)} คืน · ออก ${fmtD(effCheckout(rs.arriving))}${rs.arriving.note?' · '+esc(rs.arriving.note):''}</div></div>` : ''}
      <div class="acts-grid" style="margin-top:0">${acts.join('')}</div>
      <h4 style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3);margin:18px 0 6px">การจองถัดไป</h4>
      ${upcoming.length ? upcoming.map(b => `<div data-act="open-booking" data-id="${esc(b.id)}" style="display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line-soft);cursor:pointer;font-size:13px"><span class="mono" style="color:var(--ink-2)">${fmtD(b.checkin)}–${fmtD(effCheckout(b))}</span><b style="font-weight:600">${esc(displayName(b))}</b><span style="margin-left:auto">${statusPill(b.status)}</span></div>`).join('') : '<div class="faint" style="font-size:13px">ยังไม่มีการจองถัดไป</div>'}
      <div class="f" style="margin-top:18px"><label for="roomNote">บันทึกของห้อง</label><textarea id="roomNote" placeholder="เช่น แอร์เสียงดัง / ก๊อกน้ำรั่ว">${esc(ROOM_NOTES[no]||'')}</textarea></div>`,
    foot: `<button class="btn primary" data-act="save-room-note" data-no="${esc(no)}">บันทึก</button><button class="btn" data-act="close-sheet">ปิด</button>`,
  });
}
/* บันทึกของห้องทั้งหมดในรายการเดียว (ธ.ค. 2569): เดิมต้องเปิดดูทีละห้อง ของเสียที่แม่บ้านจดไว้จึงไม่มีใครเห็นจนเปิดห้องนั้น
   แก้เสร็จแล้วกด "แก้แล้ว" 2 ครั้ง = ลบบันทึกของห้องนั้น (สถานะความสะอาดไม่เปลี่ยน) */
const roomNoteList = () => ROOMS.filter(r => ROOM_NOTES[r.no]).map(r => ({ no: r.no, note: ROOM_NOTES[r.no] }));
function openRoomNotes(){
  const list = roomNoteList();
  openSheet({ title: 'บันทึกของห้อง', sub: list.length ? `${list.length} ห้องมีบันทึก · ของเสีย ของขาด หรือเรื่องที่ต้องตามแก้` : 'ไม่มีห้องที่มีบันทึกค้างอยู่',
    body: list.length ? `<div class="rn-list">${list.map(x => { const rs = roomState(x.no); return `<div class="rn-row"><button class="rn-no" data-act="open-room" data-no="${esc(x.no)}" aria-label="เปิดห้อง ${esc(roomLabel(x.no))}">${esc(roomLabel(x.no))}</button><div class="rn-main"><div class="rn-text">${esc(x.note)}</div><div class="rn-meta">${ST_LABEL[rs.state]}${rs.dirty && rs.state !== 'dirty' ? ' · รอทำความสะอาด' : ''}</div></div><button class="btn sm" data-act="note-clear" data-no="${esc(x.no)}">แก้แล้ว</button></div>`; }).join('')}</div><p class="faint" style="font-size:var(--fs-sm);margin-top:12px">เพิ่มหรือแก้บันทึก: แตะเลขห้อง แล้วพิมพ์ในช่อง "บันทึกของห้อง" แม่บ้านจดจากแอปของแม่บ้านได้เช่นกัน</p>`
      : `<div class="q-empty">${ic('checkCircle')}ทุกห้องไม่มีเรื่องค้าง</div><p class="faint" style="font-size:var(--fs-sm);margin-top:12px">จดเรื่องของห้องได้โดยแตะเลขห้องในผังห้องหรือไทม์ไลน์ แล้วพิมพ์ในช่อง "บันทึกของห้อง"</p>`,
    foot: `<button class="btn" data-act="close-sheet">ปิด</button>` });
}
async function clearRoomNote(no){
  const r1 = await apiUpdate({ action: 'roomclean', room: no, clean: CLEAN[no]==='dirty' ? 'รอทำความสะอาด' : 'สะอาด', note: '' });
  if(!r1) return;
  await afterAction(() => { delete ROOM_NOTES[no]; const rr = (DATA.rooms||[]).find(x=>String(x.room||'').trim()===no); if(rr) rr.note = ''; }, `ลบบันทึกของห้อง ${roomLabel(no)} แล้ว`);
  if ($('sheet').classList.contains('on') && document.querySelector('#sheetBody .rn-list, #sheetBody .q-empty')) openRoomNotes();
}
async function saveRoomNote(no){
  const note = $('roomNote').value.trim();
  const r1 = await apiUpdate({ action: 'roomclean', room: no, clean: CLEAN[no]==='dirty' ? 'รอทำความสะอาด' : 'สะอาด', note });
  if(!r1) return;
  closeSheet();
  await afterAction(() => { if(note) ROOM_NOTES[no] = note; else delete ROOM_NOTES[no]; const rr = (DATA.rooms||[]).find(x=>String(x.room||'').trim()===no); if(rr) rr.note = note; }, L('บันทึกโน้ตห้องแล้ว', 'Room note saved'));
}
function formHTML(b){
  const roomOpts = [`<option value="">— ยังไม่จัดห้อง —</option>`].concat(ROOMS.map(r => `<option value="${esc(r.no)}" ${String(b.room_no||'')===r.no?'selected':''}>${esc(r.label)} · ${esc(r.type)}${r.tag?' · '+esc(r.tag):''}</option>`)).join('');
  return `<div class="f-stack">
    <div class="f"><label for="fName">ชื่อผู้เข้าพัก</label><input id="fName" value="${esc(b.name||'')}" placeholder="ตามที่ปรากฏใน Pulse / เว็บไซต์"></div>
    <div class="f-grid"><div class="f"><label for="fIn">เช็คอิน</label><input id="fIn" type="date" value="${esc(b.checkin||'')}"></div><div class="f"><label for="fOut">เช็คเอาต์</label><input id="fOut" type="date" value="${esc(b.checkout||'')}"></div></div>
    <div class="f"><label for="fRoom">ห้อง</label><select id="fRoom">${roomOpts}</select><span class="help">ระบบจะเตือนถ้าห้องไม่ว่างในช่วงวันที่เลือก</span></div>
    <div class="f-grid"><div class="f"><label for="fGuests">จำนวนผู้เข้าพัก</label><input id="fGuests" inputmode="numeric" value="${esc(b.guests||'')}" placeholder="2"></div>${isStaff()?'<div></div>':`<div class="f"><label for="fAmt">ยอด (฿)</label><input id="fAmt" inputmode="decimal" value="${esc(b.amount||'')}" placeholder="เช่น 2,700"></div>`}</div>
    <div class="f"><label for="fPhone">เบอร์โทร</label><input id="fPhone" value="${esc(b.phone||'')}" placeholder="ถ้ามี"></div>
    ${isStaff()?'':`<div class="f-grid"><div class="f"><label for="fPaid">รับเงินแล้ว (฿)</label><input id="fPaid" inputmode="decimal" value="${esc(b.paid||'')}" placeholder="0 = ยังไม่รับ"></div><div class="f"><label for="fPay">สถานะชำระ</label><select id="fPay">${PAY_OPTIONS.map(o => `<option value="${esc(o)}" ${String(b.pay_status||'')===o?'selected':''}>${o||'อัตโนมัติ (ดูจากยอดที่รับ)'}</option>`).join('')}</select></div></div>`}
    <div class="f"><label for="fNote">หมายเหตุ</label><textarea id="fNote" placeholder="คำขอพิเศษ เวลาถึง ฯลฯ">${esc(b.note||'')}</textarea></div></div>`;
}
function openEdit(id){
  const b = bookingById(id); if(!b) return;
  openSheet({ title: needsFix(b) ? 'เติมข้อมูลจาก Pulse' : 'แก้ไขการจอง', sub: `${srcMark(b)} <span class="mono">#${esc(b.id)}</span>${needsFix(b)?' <span class="faint">เปิดแอป Pulse → ค้นเลขจองนี้ → คัดลอกชื่อและวันจริงมาใส่</span>':''}`, body: formHTML(b), foot: `<button class="btn primary" data-act="save-edit" data-id="${esc(b.id)}">บันทึก</button><button class="btn" data-act="close-sheet">ปิด ไม่บันทึก</button>` });
}
function readForm(){ const v = id => { const el = $(id); return el ? el.value.trim() : ''; }; return { name:v('fName'), checkin:v('fIn'), checkout:v('fOut'), room_no:v('fRoom'), guests:v('fGuests'), amount:v('fAmt'), phone:v('fPhone'), note:v('fNote'), paid:v('fPaid'), pay_status:v('fPay') }; }
function validateForm(f, excludeId){
  if(!f.checkin) return 'กรุณาใส่วันเช็คอิน';
  if(f.checkout && f.checkout <= f.checkin) return 'วันเช็คเอาต์ต้องหลังวันเช็คอิน';
  if(f.room_no && f.checkout && !roomFreeFor(f.room_no, f.checkin, f.checkout, excludeId)) return `ห้อง ${roomLabel(f.room_no)} ไม่ว่างช่วง ${fmtD(f.checkin)}–${fmtD(f.checkout)}`;
  return '';
}
const WARN_RE = /อ่านวันที่จากอีเมลไม่ได้|รอเติมชื่อจาก Pulse|ยืนยันวันจริง|เปิดแอป Pulse/;
const stripWarn = note => String(note||'').split('|').map(s => s.trim()).filter(s => s && !WARN_RE.test(s)).join(' | ');
async function saveEdit(id){
  const b = bookingById(id); if(!b) return;
  const f = readForm(); const err = validateForm(f, id); if(err){ toast(err, true); return; }
  const fields = { name: f.name, checkin: f.checkin, checkout: f.checkout, room_no: f.room_no, phone: f.phone, guests: f.guests, note: f.note };
  if(!isStaff()){ fields.amount = f.amount; fields.paid = f.paid; fields.pay_status = f.pay_status; }
  // เติมครบแล้ว: ล้างโน้ตเตือนของตัวแกะอีเมล + เปลี่ยนสถานะจาก "รอเติมชื่อ" เป็นยืนยันแล้ว
  // ลบเฉพาะท่อนคำเตือนของตัวแกะอีเมล — ท่อนอื่น (คำขอแขก · สิ่งที่พนักงานเพิ่งพิมพ์) ต้องอยู่ครบ
  // เดิมล้างทั้งช่อง: พิมพ์ "แพ้ถั่ว ขอห้องชั้นล่าง" พร้อมเติมชื่อ/วัน แล้วโน้ตหายหมด
  if(fields.name && f.checkin && f.checkout && WARN_RE.test(String(f.note||''))) fields.note = stripWarn(f.note);
  if(needsFix(b) && fields.name && f.checkin && f.checkout && /รอเติม/.test(String(b.status||''))) fields.status = 'ยืนยันแล้ว';
  // ส่งเฉพาะช่องที่เปลี่ยนจริง — กันเผลอลบค่าเดิมด้วยค่าว่าง
  Object.keys(fields).forEach(k => { if(String(fields[k]) === String(b[k] == null ? '' : b[k])) delete fields[k]; });
  if(!Object.keys(fields).length){ closeSheet(); return; }
  const r1 = await apiUpdate({ action: 'update', id: b.id, fields });
  if(!r1) return;
  closeSheet();
  await afterAction(() => Object.assign(b, fields), 'บันทึกแล้ว');
}
function openNew(no, d){
  const b = { name:'', checkin: d||TODAY, checkout: addDays(d||TODAY, 1), room_no: no||'', guests:'', amount:'', phone:'', note:'' };
  openSheet({ title:'จองใหม่ (จองตรง)', sub:`<span class="faint">สำหรับ walk-in / LINE / โทรจอง — การจองจาก Booking.com ให้ใช้ "นำเข้าไฟล์"</span>`,
    body: `<div class="f-grid" style="margin-bottom:12px"><div class="f"><label for="fSrc">ช่องทาง</label><select id="fSrc"><option>จองตรง</option><option>Walk-in</option><option>โทรจอง</option><option>เว็บไซต์ (จองตรง)</option><option>Booking.com</option><option>Agoda</option></select></div><div class="f"><label for="fStatus">สถานะ</label><select id="fStatus"><option>ยืนยันแล้ว</option><option>รอยืนยัน</option><option>เข้าพักอยู่</option></select></div></div>` + formHTML(b),
    foot:`<button class="btn primary" data-act="save-new">สร้างการจอง</button><button class="btn" data-act="close-sheet">ปิด ไม่บันทึก</button>` });
  // แตะช่องวันนี้ในห้องที่เลือกไว้ = มักเป็น walk-in · ยังไม่มีห้อง (ปุ่มจองใหม่) → ยืนยันแล้ว เพราะ "เข้าพักอยู่" ต้องมีห้อง
  if((d||TODAY) === TODAY && no) $('fStatus').value = 'เข้าพักอยู่';
}
async function saveNew(){
  const f = readForm();
  if(!f.name){ toast('กรุณาใส่ชื่อผู้เข้าพัก', true); return; }
  if(!f.checkout){ toast('กรุณาใส่วันเช็คเอาต์', true); return; }
  if(/เข้าพัก/.test($('fStatus').value) && !f.room_no){ toast(errTh('room-required'), true); $('fRoom').focus(); return; }
  if(/เข้าพัก/.test($('fStatus').value) && f.room_no && CLEAN[f.room_no]==='dirty'){ toast(`ห้อง ${roomLabel(f.room_no)} ยังรอทำความสะอาด — กดสะอาดแล้วก่อน หรือเลือกสถานะยืนยันแล้ว`, true); return; }
  const err = validateForm(f); if(err){ toast(err, true); return; }
  const body = { action: 'add', name: f.name, checkin: f.checkin, checkout: f.checkout, room_no: f.room_no,
    phone: f.phone, guests: f.guests, source: $('fSrc').value, status: $('fStatus').value,
    amount: isStaff() ? '' : f.amount, note: f.note, paid: isStaff() ? '' : f.paid, pay_status: isStaff() ? '' : f.pay_status };
  const r1 = await apiUpdate(body);
  if(!r1) return;
  closeSheet();
  await afterAction(() => { BOOKINGS.push({ ...body, id: r1.id || ('LOCAL-' + f.name), rooms: 1, created: '' }); }, `สร้างการจอง ${f.name} แล้ว`);
}
/* ยืนยันคำขอจองตรง: จัดห้อง + เปลี่ยนสถานะ แล้วเปิดข้อความส่งลูกค้าต่อทันที */
function openConfirm(id){
  const b = bookingById(id); if(!b) return;
  const roomOpts = [`<option value="">— ยังไม่จัดห้อง —</option>`].concat(ROOMS.map(r => `<option value="${esc(r.no)}" ${String(b.room_no||'')===r.no?'selected':''}>${esc(r.label)} · ${esc(r.type)}</option>`)).join('');
  openSheet({
    title: 'ยืนยันคำขอจองตรง',
    sub: `${srcMark(b)} <span class="mono">#${esc(b.id)}</span>`,
    body: `<div class="stay"><div><div class="l">เช็คอิน</div><div class="v">${fmtDY(b.checkin)}</div></div><div class="arrow"><b>${isYMD(b.checkout)?nightsOf(b):'?'}</b>คืน</div><div style="text-align:right"><div class="l">เช็คเอาต์</div><div class="v">${fmtDY(b.checkout)}</div></div></div>
      <dl class="kv"><dt>ผู้จอง</dt><dd>${esc(displayName(b))}${String(b.phone||'').trim()?` · <a href="tel:${esc(b.phone)}" class="mono">${esc(b.phone)}</a>`:''}</dd>
      ${isStaff()||!hasAmt(b)?'':`<dt>ยอด</dt><dd class="num">฿${baht(bahtNum(b.amount))}</dd>`}</dl>
      ${b.note?`<div class="notebox">${esc(b.note)}</div>`:''}
      <div class="f" style="margin-top:14px"><label for="cfRoom">จัดห้องให้ (เลือกภายหลังได้)</label><select id="cfRoom">${roomOpts}</select></div>
      <label class="cf-agree"><input type="checkbox" id="cfAgree" data-act="cf-agree"><span>คุยกับแขกแล้ว — แจ้งราคาและแขกตกลงจองวันนี้</span></label>
      <p class="faint" style="font-size:12.5px;margin:6px 0 0">ยังไม่ได้คุย → ปิดหน้านี้แล้วกดไอคอนข้อความในแถวการจอง ทักแขกเพื่อแจ้งราคาก่อน</p>`,
    foot: `<button class="btn good" data-act="confirm-save" data-id="${esc(b.id)}" disabled>${ic('check')}ยืนยันการจอง</button><button class="btn danger" data-act="cancel" data-id="${esc(b.id)}" data-label="ปฏิเสธ/ยกเลิก">ปฏิเสธ/ยกเลิก</button><button class="btn" data-act="close-sheet">ปิด</button>`,
  });
}
async function saveConfirm(id){
  const b = bookingById(id); if(!b) return;
  if(!$('cfAgree') || !$('cfAgree').checked){ toast('ติ๊กก่อนว่าคุยกับแขกและแขกตกลงแล้ว', true); return; }
  const room = $('cfRoom').value;
  const fields = { status: 'ยืนยันแล้ว' };
  if(String(room) !== String(b.room_no||'')) fields.room_no = room;
  const snap = { ...b, status: 'ยืนยันแล้ว', room_no: room || b.room_no || '' };
  const r1 = await apiUpdate({ action: 'update', id: b.id, fields });
  if(!r1) return;
  closeSheet();
  await afterAction(() => Object.assign(b, fields), `ยืนยันการจองของ ${displayName(b)} แล้ว`);
  openMsg(null, snap); // ยืนยันในระบบแล้ว ลูกค้ายังไม่รู้ — เปิดข้อความให้คัดลอกไปตอบทันที
}
/* ข้อความยืนยันส่งลูกค้า (TH/EN + ช่องลิงก์จ่ายเงิน) — logic เดิมจากเวอร์ชันก่อน */
function buildConfirmMsg(b, lang, payLink){
  const nights = nightsOf(b);
  const amt = bahtNum(b.amount);
  const gs = String(b.guests||'').trim();
  const lines = lang === 'en' ? [
    `Hello ${b.name || ''}! Your booking at House of Happiness is confirmed 🏡`,
    ``,
    `📅 Check-in: ${fmtEN(b.checkin)} (from 14:00 — staff until 18:00, self check-in after)`,
    `📅 Check-out: ${fmtEN(b.checkout)} (by 12:00)`,
    `🛏 ${nights || '-'} night(s)${String(b.room_no||'').trim() ? ` · Room ${roomLabel(b.room_no)}` : ''}${gs ? ` · ${gs} guest(s)` : ''}`,
  ] : [
    `สวัสดีค่ะ คุณ${b.name || ''} 🙏 ขอยืนยันการจองที่ House of Happiness ค่ะ`,
    ``,
    `📅 เช็คอิน: ${fmtD(b.checkin)} (14:00 เป็นต้นไป — พนักงานอยู่ถึง 18:00 หลังจากนั้นเช็คอินด้วยตัวเอง)`,
    `📅 เช็คเอาต์: ${fmtD(b.checkout)} (ภายใน 12:00)`,
    `🛏 ${nights || '-'} คืน${String(b.room_no||'').trim() ? ` · ห้อง ${roomLabel(b.room_no)}` : ''}${gs ? ` · ผู้เข้าพัก ${gs} ท่าน` : ''}`,
  ];
  if (amt) lines.push(lang === 'en'
    ? `💰 Total: ฿${amt.toLocaleString()}${payLink ? '' : ' — pay at the hotel (cash / bank transfer / PromptPay)'}`
    : `💰 ยอดชำระ: ฿${amt.toLocaleString()}${payLink ? '' : ' — ชำระที่โรงแรม (เงินสด / โอน / พร้อมเพย์)'}`);
  if (payLink) lines.push(lang === 'en' ? `💳 Pay online: ${payLink}` : `💳 ชำระออนไลน์ได้ที่: ${payLink}`);
  lines.push(
    lang === 'en' ? `🔖 Booking no.: ${b.id || '-'}` : `🔖 หมายเลขการจอง: ${b.id || '-'}`,
    `📍 ${lang === 'en' ? 'Map' : 'แผนที่'}: ${MAP_LINK}`,
    ``);
  // ไกด์ 3 เรื่องที่แขกใหม่ใช้บ่อยสุด — ?src=line ให้รู้ว่ามาจากข้อความนี้ (ดูใน Analytics)
  const g = (slug) => `${SITE_URL}/${lang === 'en' ? 'en/' : ''}${slug}.html?src=line`;
  lines.push(...(lang === 'en' ? [
    `📖 While you wait, three guides we wrote for our guests:`,
    `• From the airport: ${g('airport-guide')}`,
    `• Getting around from Khlong San: ${g('getting-around-bangkok')}`,
    `• Your first day — a ฿5 ferry to Chinatown: ${g('heritage-walk')}`,
  ] : [
    `📖 ระหว่างรอวันเดินทาง อ่านไกด์ที่เราเขียนให้แขกได้เลยค่ะ`,
    `• มาจากสนามบิน: ${g('airport-guide')}`,
    `• เดินทางในกรุงเทพจากคลองสาน: ${g('getting-around-bangkok')}`,
    `• วันแรกไปไหนดี ข้ามเรือ 5 บาทไปเยาวราช: ${g('heritage-walk')}`,
  ]), ``,
    lang === 'en'
      ? `Please let us know your arrival time so we can be ready for you. See you soon! 😊`
      : `รบกวนแจ้งเวลาที่จะมาถึงล่วงหน้านะคะ ทีมงานจะเตรียมห้องรอ แล้วเจอกันค่ะ 😊`);
  return lines.join('\n');
}
// ข้อความหลังเช็คเอาต์: ขอบคุณ + ขอรีวิว Google + ครั้งหน้าทักเราตรง (ไม่มีส่วนลดราคา — ไม่ขัด rate parity)
// GOOGLE_REVIEW_URL: ตอนนี้เป็นลิงก์ค้นหาที่พักใน Google Maps (แขกกดแท็บรีวิวต่อได้)
// ถ้าเจ้าของมีลิงก์ "ขอรีวิว" จาก Google Business Profile (g.page/r/…/review) ให้วางแทนที่นี่ — แขกจะเปิดหน้าเขียนรีวิวทันที
const GOOGLE_REVIEW_URL = "https://www.google.com/maps/search/?api=1&query=House%20of%20Happiness%20Khlong%20San%20Bangkok";
function buildThanksMsg(b, lang){
  const nm = String(b.name||'').trim();
  return (lang === 'en' ? [
    `Thank you for staying with us${nm ? ', ' + nm : ''}! 🙏`,
    `If you have a minute, a short Google review helps a small family place like ours a lot: ${GOOGLE_REVIEW_URL}`,
    `Next time, message us directly on LINE @060hvzok or WhatsApp +66 99 441 9465 — you'll talk to the owners. You can also book on our website: ${SITE_URL}/en/booking.html?src=thanks`,
    `Safe travels! 😊`,
  ] : [
    `ขอบคุณที่มาพักกับเรานะคะ${nm ? ' คุณ' + nm : ''} 🙏`,
    `ถ้าสะดวก ช่วยรีวิวสั้น ๆ บน Google ให้หน่อยนะคะ ช่วยที่พักเล็ก ๆ อย่างเรามากค่ะ: ${GOOGLE_REVIEW_URL}`,
    `ครั้งหน้าทักเราตรงที่ LINE @060hvzok หรือ WhatsApp 099-441-9465 ได้เลย คุยกับเจ้าของโดยตรงค่ะ หรือจองผ่านเว็บของเรา: ${SITE_URL}/booking.html?src=thanks`,
    `เดินทางปลอดภัยนะคะ 😊`,
  ]).join('\n');
}
/* ---------- คิวข้อความถึงแขก: ก่อนวันเข้าพัก (พรุ่งนี้เข้า) + ขอบคุณหลังเช็คเอาต์ ----------
   ระบบไม่ได้ส่งเอง — ทีมงานคัดลอก/เปิด WhatsApp แล้วกดส่งเอง
   "ส่งแล้ว" จำไว้ในเครื่องนี้ (localStorage) 14 วัน — คนละเครื่องจะไม่เห็นเครื่องหมายของกันและกัน */
const MSG_SENT_KEY = 'hoh-msg-sent';
const ARRIVAL_LABEL = { before14:['ก่อน 14:00','before 2 PM'], '14-16':['14:00–16:00','2–4 PM'], '16-18':['16:00–18:00','4–6 PM'], '18-20':['18:00–20:00','6–8 PM'], '20-22':['20:00–22:00','8–10 PM'], after22:['หลัง 22:00','after 10 PM'] };
const isSelfCheckin = a => /^(18-20|20-22|after22)$/.test(a) || /^(18|20|หลัง)/.test(a);
function msgSentMap(){ try { return JSON.parse(localStorage.getItem(MSG_SENT_KEY) || '{}') || {}; } catch(_) { return {}; } }
function isMsgSent(b, kind){ return !!msgSentMap()[kind + ':' + b.id]; }
function markMsgSent(b, kind){
  try {
    const m = msgSentMap(); m[kind + ':' + b.id] = TODAY;
    for (const k in m) if (!isYMD(m[k]) || diffDays(m[k], TODAY) > 14) delete m[k];
    localStorage.setItem(MSG_SENT_KEY, JSON.stringify(m));
  } catch(_) {}
}
function guestMsgQueue(){
  const tmr = addDays(TODAY, 1), yst = addDays(TODAY, -1);
  const pre = BOOKINGS.filter(b => isConfirmedSt(b) && b.checkin === tmr).map(b => ({ b, kind: 'pre' }));
  const thx = BOOKINGS.filter(b => active(b) && isCheckedOut(b) && [TODAY, yst].includes(effCheckout(b))).map(b => ({ b, kind: 'thx' }));
  return [...pre, ...thx].sort((x, y) => isMsgSent(x.b, x.kind) - isMsgSent(y.b, y.kind));
}
const guestLang = b => isDirect(b) && !/[a-z]/i.test(String(b.name||'')) ? 'th' : 'en';
// ข้อความก่อนวันเข้าพัก 1 วัน — ข้อเท็จจริงเดียวกับข้อความยืนยัน (เช็คอิน 14:00 · พนักงานถึง 18:00 · หลังจากนั้นเช็คอินเอง · ปกติถึง 22:00)
function buildPreArrivalMsg(b, lang){
  const nm = String(b.name||'').trim(), en = lang === 'en';
  const arr = arrivalOf(b), lbl = ARRIVAL_LABEL[arr] ? ARRIVAL_LABEL[arr][en ? 1 : 0] : arr;
  const L = [en ? `See you tomorrow${nm ? ', ' + nm : ''}! 🙏` : `พรุ่งนี้เจอกันแล้วนะคะ${nm ? ' คุณ' + nm : ''} 🙏`,
    en ? `📅 Check-in ${fmtEN(b.checkin)} from 14:00 · staff on site until 18:00` : `📅 เช็คอิน ${fmtD(b.checkin)} ตั้งแต่ 14:00 · พนักงานอยู่ถึง 18:00`];
  if (arr === 'after22') L.push(en ? `You mentioned arriving ${lbl} — regular check-in ends at 22:00, so please tell us your flight or arrival time and we'll confirm the arrangements.` : `แจ้งไว้ว่าจะถึง${lbl} — เช็คอินปกติถึง 22:00 รบกวนบอกเวลาที่จะถึงจริงหรือเที่ยวบิน เราจะยืนยันวิธีเข้าพักให้ก่อนนะคะ`);
  else if (arr && isSelfCheckin(arr)) L.push(en ? `You mentioned arriving ${lbl} — that's after 18:00, so we'll send the self check-in steps ahead.` : `แจ้งไว้ว่าจะถึงช่วง ${lbl} — หลัง 18:00 เป็นเช็คอินด้วยตัวเอง เราจะส่งขั้นตอนให้ก่อนนะคะ`);
  else if (arr) L.push(en ? `Thanks for letting us know you'll arrive ${lbl}. If that changes, just message us.` : `ขอบคุณที่แจ้งว่าจะถึงช่วง ${lbl} นะคะ ถ้าเวลาเปลี่ยนทักบอกเราได้เลยค่ะ`);
  else L.push(en ? `Just tell us your arrival time — if it's after 18:00 we'll send self check-in steps ahead.` : `ถึงกี่โมงบอกเราได้เลย ถ้าหลัง 18:00 เราจะส่งวิธีเช็คอินด้วยตัวเองให้ก่อนค่ะ`);
  L.push(en ? `✈️ Coming from the airport? Routes and taxi prices: ${SITE_URL}/en/airport-guide.html?src=line` : `✈️ มาจากสนามบิน ดูวิธีเดินทาง+ราคาแท็กซี่: ${SITE_URL}/airport-guide.html?src=line`,
    `📍 ${en ? 'Map' : 'แผนที่'}: ${MAP_LINK}`);
  return L.join('\n');
}
const GUEST_MSG = {
  pre: { title: 'ข้อความก่อนวันเข้าพัก', tag: 'พรุ่งนี้เข้า', when: 'ส่งวันนี้ (ก่อนวันเข้าพัก 1 วัน) — แขกจะได้วางแผนเดินทางและบอกเวลามาถึง', build: buildPreArrivalMsg },
  thx: { title: 'ข้อความขอบคุณหลังเช็คเอาต์', tag: 'ขอบคุณ + รีวิว', when: 'ส่งวันเช็คเอาต์หรือวันถัดไป แขกมักรีวิวตอนยังจำได้', build: buildThanksMsg },
};
function openGuestMsg(id, kind){
  const b = bookingById(id), K = GUEST_MSG[kind]; if(!b || !K) return;
  msgCtx = { b, kind, lang: guestLang(b) };
  const phone = String(b.phone||'').trim();
  openSheet({
    title: K.title,
    sub: `<span class="faint">ระบบไม่ได้ส่งเอง — ${isDirect(b) ? 'คัดลอกไปวางในแชท LINE / WhatsApp ของแขก' : 'คัดลอกไปวางในแชทของ Booking.com (แขกจองผ่าน Booking.com)'} · ${K.when}</span>`,
    body: `<div class="seg" style="margin-bottom:12px"><button class="${msgCtx.lang==='th'?'on':''}" data-act="msg-lang" data-l="th">ภาษาไทย</button><button class="${msgCtx.lang==='en'?'on':''}" data-act="msg-lang" data-l="en">English</button></div>
      <div class="f"><label for="msgBox">ข้อความ (แก้ก่อนส่งได้)</label><textarea id="msgBox" rows="8" style="min-height:170px;font-family:var(--mono);font-size:12.5px"></textarea></div>`,
    foot: `<button class="btn primary" data-act="copy-msg">${ic('copy')}คัดลอกข้อความ</button>${phone && waNum(phone).length >= 10 ? `<button class="btn good" data-act="wa-msg">${ic('message')}เปิด WhatsApp ${esc(phone)}</button>` : ''}<button class="btn" data-act="close-sheet">ปิด</button>`,
  });
  const refresh = () => { $('msgBox').value = K.build(msgCtx.b, msgCtx.lang); };
  refresh();
  msgCtx.refresh = refresh;
}
function openThanks(id){ openGuestMsg(id, 'thx'); }
// หลังคัดลอก/เปิด WhatsApp จากคิวข้อความ → ทำเครื่องหมายส่งแล้ว แล้ววาดหน้าวันนี้ใหม่
function noteGuestMsgSent(){
  if (!msgCtx || !msgCtx.kind) return;
  markMsgSent(msgCtx.b, msgCtx.kind);
  if (document.getElementById('g-msg')) renderToday();
}
let msgCtx = null;
/* ---------- ติดต่อแขก / คัดลอก ---------- */
// เบอร์ไทย 08x → 668x สำหรับลิงก์ wa.me (ตัดทุกอย่างที่ไม่ใช่ตัวเลข)
function waNum(p){ let d = String(p||'').replace(/\D/g,''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('0')) d = '66' + d.slice(1); return d; }
function copyText(t, okMsg, fallbackEl){
  return (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject())
    .then(() => toast(okMsg || 'คัดลอกแล้ว'))
    .catch(() => { try { if (fallbackEl) { fallbackEl.select(); document.execCommand('copy'); toast(okMsg || 'คัดลอกแล้ว'); } else throw 0; } catch(_) { toast('คัดลอกไม่ได้ — เลือกข้อความแล้วคัดลอกเอง', true); } });
}

/* ---------- สรุปงานวันนี้ (ส่งกลุ่ม LINE ทีมงาน/แม่บ้าน) ---------- */
function buildDailySummary(){
  const q = todayQueue();
  const tonight = Math.min(sellableRooms(), occupiedOn(TODAY)), free = sellableRooms() - tonight;
  const L = [`🏠 House of Happiness — สรุปงาน ${fmtLong(TODAY)}`, ''];
  const row = b => { const rm = String(b.room_no||'').trim() ? `ห้อง ${roomLabel(b.room_no)}` : 'ยังไม่จัดห้อง'; const req = guestReqOf(b); return `• ${rm} — ${displayName(b)} (${isYMD(b.checkout)?nightsOf(b):'?'} คืน · ${isDirect(b)?'จองตรง':'Booking.com'})${req?` ⚠ ${req}`:''}`; };
  const sec = (title, items, mapFn, empty) => { L.push(`${title} ${items.length}`); if (items.length) items.forEach(x => L.push(mapFn(x))); else if (empty) L.push(`• ${empty}`); L.push(''); };
  if (q.overdue.length) sec('🔴 เลยวันเช็คเอาต์ ยังไม่ได้กดออก', q.overdue, row);
  sec('📥 เช็คอินวันนี้', q.arrivals, row, 'ไม่มีแขกเข้า');
  sec('📤 เช็คเอาต์วันนี้', q.departures, row, 'ไม่มีแขกออก');
  sec('🧹 รอทำความสะอาด', q.dirty, r => `• ห้อง ${roomLabel(r.no)}${roomState(r.no).arriving ? ' — ด่วน แขกเข้าวันนี้' : ''}`, 'สะอาดหมดทุกห้อง');
  if (q.pending.length) sec('⏳ รอยืนยัน', q.pending, b => `• ${displayName(b)} — ${fmtRange(b.checkin, b.checkout)}${String(b.phone||'').trim()?` · ${b.phone}`:''}`);
  if (q.unassigned.length) sec('🗂 รอจัดห้อง (วันถัดไป)', q.unassigned, b => `• ${displayName(b)} — เข้า ${fmtDY(b.checkin)} (${relDay(b.checkin)})`);
  const od = ordersOn(TODAY);
  if (od.length) sec('🍽 รูมเซอร์วิสวันนี้ (เงินสดตอนส่ง)', od, o => `• ${o.time} ห้อง ${o.room} — ${o.name}: ${orderItems(o).join(', ')} = ฿${baht(bahtNum(o.total))}${orderPending(o)?' (ยังไม่ยืนยันในแชท)':''}`);
  L.push(`🛏 พักคืนนี้ ${tonight}/${sellableRooms()} ห้อง · ว่าง ${free}`);
  return L.join('\n');
}
function openSummary(){
  const t = buildDailySummary();
  openSheet({
    title: 'สรุปงานวันนี้',
    sub: '<span class="faint">คัดลอกไปวางในกลุ่ม LINE ทีมงาน / แม่บ้าน — แก้ข้อความก่อนส่งได้</span>',
    body: `<div class="f"><textarea id="sumBox" rows="14" style="min-height:280px;font-family:var(--mono);font-size:12.5px;line-height:1.5">${esc(t)}</textarea></div>`,
    foot: `<button class="btn primary" data-act="copy-sum">${ic('copy')}คัดลอก</button>${navigator.share ? `<button class="btn" data-act="share-sum">${ic('share')}แชร์</button>` : ''}<button class="btn" data-act="print-today">${ic('printer')}พิมพ์</button><button class="btn" data-act="close-sheet">ปิด</button>`,
  });
}

/* ---------- คีย์ลัด (คอม) ---------- */
const SHORTCUTS = [['/', 'ค้นหา'], ['N', 'จองใหม่'], ['T', 'ไปหน้า "วันนี้"'], ['R', 'รีเฟรชข้อมูล'], ['[  ]', 'เลื่อนช่วงก่อนหน้า / ถัดไป (ไทม์ไลน์ · ปฏิทิน · รายรับ-รายจ่าย)'], ['Esc', 'ปิดแผง / ยกเลิกโหมดจัดห้อง'], ['?', 'เปิดรายการคีย์ลัดนี้']];
function openShortcuts(){
  openSheet({ title: 'คีย์ลัด', sub: '<span class="faint">ใช้ได้เมื่อไม่ได้พิมพ์อยู่ในช่องกรอก</span>',
    body: `<div class="kbd-list">${SHORTCUTS.map(([k, d]) => `<div><kbd>${esc(k)}</kbd><span>${esc(d)}</span></div>`).join('')}</div>`,
    foot: `<button class="btn" data-act="close-sheet">ปิด</button>` });
}

function openMsg(id, snap){
  const b = snap || bookingById(id); if(!b) return;
  msgCtx = { b, lang: 'th' };
  openSheet({
    title: 'ข้อความยืนยันส่งลูกค้า',
    sub: `<span class="faint">ระบบไม่ได้ส่งเอง — คัดลอกไปวางในแชท LINE / WhatsApp ที่ลูกค้าทักมา${String(b.phone||'').trim()?` (โทร ${esc(b.phone)})`:''}</span>`,
    body: `<div class="seg" style="margin-bottom:12px"><button class="on" data-act="msg-lang" data-l="th">ภาษาไทย</button><button data-act="msg-lang" data-l="en">English</button></div>
      <div class="f" style="margin-bottom:10px"><label for="msgPay">ลิงก์จ่ายเงิน (ถ้ามี — วางแล้วข้อความจะแทรกให้)</label><input id="msgPay" placeholder="https://… (เว้นว่าง = ชำระที่โรงแรม)"></div>
      <div class="f"><label for="msgBox">ข้อความ (แก้ก่อนคัดลอกได้)</label><textarea id="msgBox" rows="13" style="min-height:250px;font-family:var(--mono);font-size:12.5px"></textarea></div>`,
    foot: `<button class="btn primary" data-act="copy-msg">${ic('copy')}คัดลอกข้อความ</button><button class="btn" data-act="close-sheet">ปิด</button>`,
  });
  const refresh = () => { $('msgBox').value = buildConfirmMsg(msgCtx.b, msgCtx.lang, $('msgPay').value.trim()); };
  $('msgPay').oninput = refresh;
  refresh();
  msgCtx.refresh = refresh;
}
function openExpense(){
  openSheet({ title:'บันทึกรายจ่าย', sub:`<span class="faint">${fmtMonth(state.expMonth || TODAY.slice(0,7))}</span>`,
    body:`<div class="f-stack"><div class="f-grid"><div class="f"><label for="eDate">วันที่</label><input id="eDate" type="date" value="${TODAY}"></div><div class="f"><label for="eCat">หมวด</label><select id="eCat">${EXP_CATS.map(c=>`<option>${c}</option>`).join('')}</select></div></div><div class="f-grid"><div class="f"><label for="eAmt">จำนวนเงิน (฿)</label><input id="eAmt" inputmode="decimal" placeholder="0"></div><div class="f"><label for="ePay">วิธีจ่าย</label><select id="ePay"><option>เงินสด</option><option>โอน</option><option>บัตร</option></select></div></div><div class="f"><label for="eTo">จ่ายให้ (ร้าน/คน)</label><input id="eTo" placeholder="เช่น Makro"></div><div class="f"><label for="eNote">หมายเหตุ</label><input id="eNote" placeholder="ถ้ามี"></div></div>`,
    foot:`<button class="btn primary" data-act="save-expense">บันทึก</button><button class="btn" data-act="close-sheet">ปิด ไม่บันทึก</button>` });
}
async function saveExpense(){
  const date = $('eDate').value, amount = $('eAmt').value.trim();
  if(!date || !bahtNum(amount)){ toast('ใส่วันที่และจำนวนเงินก่อน', true); return; }
  const body = { action: 'expadd', date, amount, category: $('eCat').value, method: $('ePay').value, vendor: $('eTo').value.trim(), note: $('eNote').value.trim() };
  const r1 = await apiUpdate(body);
  if(!r1) return;
  closeSheet();
  state.expMonth = date.slice(0,7);
  await afterAction(() => { (DATA.expenses = DATA.expenses || []).push({ ...body, id: r1.id || ('LOCAL-' + Math.random().toString(36).slice(2,8)) }); }, 'บันทึกรายจ่ายแล้ว');
}
async function deleteExpense(id){
  const r1 = await apiUpdate({ action: 'expdel', id });
  if(!r1) return;
  await afterAction(() => { DATA.expenses = (DATA.expenses||[]).filter(x => x.id !== id); }, 'ลบรายจ่ายแล้ว');
}
/* ติดตั้งเป็นแอป (ธ.ค. 2569 เจ้าหน้าที่ขอใช้เป็นแอป): Android/Chrome มีหน้าต่างติดตั้งของเบราว์เซอร์ให้เรียกได้ปุ่มเดียว
   iPhone และเบราว์เซอร์ในแอป LINE ไม่มี จึงบอกขั้นตอนตามเครื่องที่ใช้อยู่ · เปิดจากไอคอนแอปอยู่แล้วไม่แสดงปุ่ม */
let installEvt = null;
const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
window.addEventListener('appinstalled', () => { installEvt = null; toast(L('ติดตั้งแอปแล้ว เปิดจากไอคอนบนหน้าจอมือถือได้เลย', 'App installed. Open it from your home screen.')); });
const installItem = () => isStandalone() ? '' : `<button class="item" data-act="install">${ic('download')}${L('ติดตั้งเป็นแอป', 'Install as an app')}</button>`;
async function installApp(){
  if (installEvt) { const ev = installEvt; installEvt = null; closeSheet(); try { ev.prompt(); await ev.userChoice; } catch(_){} return; }
  const ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua), inApp = /\bLine\/|FBAN|FBAV|Instagram/i.test(ua);
  const steps = inApp ? [L('แตะเมนู ⋮ หรือ ⋯ ของหน้านี้ แล้วเลือก "เปิดในเบราว์เซอร์"', 'Tap the ⋮ or ⋯ menu of this page and choose "Open in browser"'), L('เมื่อเปิดใน Chrome หรือ Safari แล้ว กลับมาที่เมนูนี้อีกครั้ง', 'Once it opens in Chrome or Safari, come back to this menu')]
    : ios ? [L('เปิดหน้านี้ใน Safari', 'Open this page in Safari'), L('แตะปุ่มแชร์ (สี่เหลี่ยมมีลูกศรชี้ขึ้น)', 'Tap the Share button (a square with an arrow)'), L('เลือก "เพิ่มไปยังหน้าจอโฮม" แล้วแตะ "เพิ่ม"', 'Choose "Add to Home Screen", then tap "Add"')]
    : [L('แตะเมนู ⋮ มุมขวาบนของ Chrome', 'Tap the ⋮ menu at the top right of Chrome'), L('เลือก "เพิ่มลงในหน้าจอหลัก" หรือ "ติดตั้งแอป"', 'Choose "Add to Home screen" or "Install app"'), L('แตะ "ติดตั้ง" เพื่อยืนยัน', 'Tap "Install" to confirm')];
  openSheet({ title: L('ติดตั้งเป็นแอป', 'Install as an app'), sub: L('ได้ไอคอนบนหน้าจอมือถือ เปิดเต็มจอ ไม่ต้องพิมพ์ที่อยู่เว็บ', 'An icon on your home screen. Opens full screen, no web address to type.'),
    body: `<ol class="install-steps">${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol><p class="faint" style="font-size:var(--fs-sm);margin-top:12px">${L('ชื่อเมนูอาจต่างกันเล็กน้อยตามรุ่นมือถือ', 'Menu names can differ slightly between phones.')}</p>`,
    foot: `<button class="btn" data-act="close-sheet">${L('ปิด', 'Close')}</button>` });
}
function openMore(){
  if (isHK()) {
    openSheet({ title: hk('more'), sub:`<span class="faint" id="moreWho">${esc(me() ? (me().name || me().email) : '')}</span>`, body:`<div class="more-menu" style="display:block">${me() ? `<button class="item" data-act="change-pw">${ic('lock')}${hk('changePw')}</button>` : ''}<button class="item" data-act="hk-lang" data-l="${hkLang === 'en' ? 'th' : 'en'}">${ic('globe')}${hkLang === 'en' ? 'ภาษาไทย' : 'English'}</button>${installItem()}<button class="item" data-act="theme">${ic('moon')}${hk('theme')}</button><button class="item" data-act="refresh">${ic('refresh')}${hk('refresh')}</button><button class="item" data-act="logout">${ic('logout')}${hk('logout')}</button></div>`, foot:`<button class="btn" data-act="close-sheet">${hk('close')}</button>` });
    return;
  }
  // แถบล่างของมือถือ: วันนี้ · ไทม์ไลน์ · แผนแม่บ้าน · รายการจอง — ที่เหลืออยู่ในเมนูนี้ (รูมเซอร์วิสและผังห้องย้ายมาตามที่เจ้าของขอ ธ.ค. 2569)
  const todo = ordersTodo().length, late = ordersTodo().some(orderLate);
  const freeN = sellableRooms() - Math.min(sellableRooms(), occupiedOn(TODAY));
  const items = [['orders','รูมเซอร์วิส','bell', todo ? `<span class="mm-b${late ? ' late' : ''}">${todo}</span>` : ''],['rooms','ผังห้อง','grid', `<span class="mm-n">${freeN} ว่าง</span>`],['calendar','ปฏิทิน','calendar','']].concat(isStaff()?[]:[['money','รายรับ-รายจ่าย','wallet','']]);
  // บนมือถือไม่มีแถบข้าง จึงไม่มีที่ไหนบอกว่าเครื่องนี้เข้าอยู่ในฐานะอะไร — เจ้าของที่เข้าด้วยรหัสพนักงานจะหาเมนูของเจ้าของไม่เจอ
  const asWho = me() ? `${role() === 'admin' ? me().email : (me().name || me().email)} · ${ROLE_LABEL[role()] || 'เจ้าหน้าที่'}` : (ROLE_LABEL[role()] || 'เจ้าหน้าที่');
  openSheet({ title:'เพิ่มเติม', sub:`<span class="faint" id="moreWho">เข้าอยู่ในฐานะ: ${esc(asWho)}</span>`, body:`<div class="more-menu" style="display:block">${items.map(([v,l,i,x]) => `<button class="item" data-act="go" data-v="${v}">${ic(i)}${l}${x}${ic('chevR')}</button>`).join('')}<button class="item" data-act="summary">${ic('copy')}สรุปงานวันนี้ (ส่ง LINE)</button><button class="item" data-act="dups">${ic('copy')}ตรวจรายการซ้ำ${dupPairs().length ? `<span class="mm-b">${dupPairs().length}</span>` : ''}</button><button class="item" data-act="room-notes">${ic('list')}บันทึกของห้อง${roomNoteList().length ? `<span class="mm-b">${roomNoteList().length}</span>` : ''}</button>${isStaff() ? '' : `<button class="item" data-act="accounts">${ic('users')}บัญชีทีมงาน</button><button class="item" data-act="team">${ic('list')}การใช้งานของทีม</button>`}${me() ? `<button class="item" data-act="change-pw">${ic('lock')}เปลี่ยนรหัสผ่าน</button>` : ''}${installItem()}<button class="item" data-act="theme">${ic('moon')}สลับโหมดสว่าง/มืด</button><button class="item" data-act="refresh">${ic('refresh')}รีเฟรชข้อมูล</button><button class="item" data-act="logout">${ic('logout')}ออกจากระบบ</button></div>` });
}

/* ---------- ภาษาของงานแม่บ้าน (ไทย / English) — จำไว้ในเครื่องนี้ ใช้กับหน้าแผนแม่บ้านและการ์ดแม่บ้าน ---------- */
const HK_LANG_KEY = 'hoh-hk-lang';
let hkLang = (() => { try { return localStorage.getItem(HK_LANG_KEY) === 'en' ? 'en' : 'th'; } catch(_) { return 'th'; } })();
const HK_TXT = {
  th: {
    plan:'แผนแม่บ้าน', planSub:'ห้องเข้า-ออกล่วงหน้า · ใช้เตรียมผ้าปู ผ้าห่ม ผ้าขนหนู', planMore:'แผนแม่บ้าน (ล่วงหน้า)',
    days:'วัน', range:'ช่วงวัน', lang:'ภาษา', copyLine:'คัดลอกส่ง LINE', print:'พิมพ์', copy:'คัดลอก', share:'แชร์', close:'ปิด',
    out:'ออก', in:'เข้า', stay:'พักต่อ', today:'วันนี้', tomorrow:'พรุ่งนี้', inDays:n => `อีก ${n} วัน`,
    dbl:'เตียงใหญ่', twin:'2 เตียง', none:'ยังไม่จัดห้อง', guests:n => `${n} คน`,
    firstBadge:'ทำก่อน', deepBadge:'ตรวจละเอียด', nightsN:n => `พัก ${n} คืน`, doneTag:'ออกแล้ว', guessTag:'ไม่ทราบวันออก', lateTag:'เลยกำหนดออก',
    noMove:'ไม่มีห้องเข้า-ออก', linen:'ผ้าที่ต้องเปลี่ยน', rushLine:n => `เข้าต่อวันเดียวกัน ${n} ห้อง (ต้องเสร็จก่อน 14:00)`,
    totalOut:n => `ห้องออกรวม ${n} วัน`, peak:n => `วันที่ออกมากที่สุด · ${n} ห้อง`, noOut:'ยังไม่มีห้องออกในช่วงนี้', rushStat:'ออกแล้วมีแขกเข้าต่อวันเดียวกัน',
    noneHidden:n => `ไม่รวมการจองที่ยังไม่จัดห้อง ${n} รายการ`, noneShown:n => `รวมการจองที่ยังไม่จัดห้อง ${n} รายการอยู่ด้วย`, showNone:'แสดง', hideNone:'ซ่อน',
    linenAll:n => `ผ้าที่ต้องเปลี่ยนรวม ${n} วัน`, guessN:n => `ไม่ทราบวันออก ${n}`, showRooms:'ดูเลขห้อง', hideRooms:'ซ่อนเลขห้อง',
    lineLang:'ภาษาของข้อความ',
    undated:n => `มี ${n} การจองที่ยังไม่มีวันที่ ตัวเลขด้านล่างอาจขาดไป`, tellOwner:'แจ้งเจ้าของให้นำเข้าไฟล์ Booking', importBtn:'นำเข้าไฟล์ Booking',
    foot:'นับจากการจองในระบบ ณ ตอนนี้ · การจองใหม่ แขกพักต่อ หรือออกก่อนกำหนดจะเปลี่ยนตัวเลข เปิดดูซ้ำทุกเช้า · แตะเลขห้องเพื่อดูการจอง',
    txtNone:n => `ยังไม่จัดห้อง ${n}`, rptTitle:d => `รายงานประจำวัน · ${d}`, rptPlan:d => `แผนวัน ${d}`, rptIn:'เช็คอิน', rptOut:'เช็คเอาต์', rptOcc:'ห้องที่มีแขกพัก', rptRooms:n => `${n} ห้อง`,
    rptRush:r => `ทำก่อน: ${r} (มีแขกเข้าต่อวันเดียวกัน)`, rptDeep:r => `ตรวจละเอียด (พัก ${DEEP_NIGHTS} คืนขึ้นไป): ${r}`, rptNote:d => `รายการวัน ${d} อาจเปลี่ยนถ้ามีการจองใหม่`,
    sheetTitle:'แผนแม่บ้านล่วงหน้า', sheetSub:'คัดลอกไปวางในกลุ่ม LINE แม่บ้าน — แก้ข้อความก่อนส่งได้',
    hkHome:'ห้องที่ต้องทำวันนี้', hkTab:'ห้องรอทำ', hkPlanTab:'แผน', more:'เพิ่มเติม', changePw:'เปลี่ยนรหัสผ่าน', theme:'สลับโหมดสว่าง/มืด', refresh:'รีเฟรชข้อมูล', logout:'ออกจากระบบ', save:'บันทึก',
    urgentAnon:'มีแขกเช็คอินวันนี้', secFirst:'ทำก่อน', secGreen:'ป้ายเขียว · แขกพักอยู่', secWait:'ทำทีหลังได้', greenTitle:'แขกขอให้ทำความสะอาด', greenBadge:'ป้ายเขียว', notOut:'แขกยังไม่ได้เช็คเอาต์', guestLeft:'แขกออกแล้ว', arrivesAt:t => `แขกเข้า ${t}`, tBefore:t => `ก่อน ${t}`, tAfter:t => `หลัง ${t}`,
    capFull:n => `วันนี้ ${n} ห้อง เต็มกำลังพอดี`, capOver:n => `วันนี้ ${n} ห้อง ทีมทำได้ ${HK_CAP} ถึง ${HK_CAP_MAX} ห้อง`, capWait:r => `เลื่อนไปพรุ่งนี้ได้: ${r}`, capTell:n => `ยังเกินอีก ${n} ห้อง แจ้งเจ้าของ`, capMust:n => `มี ${n} ห้องที่แขกเข้าวันนี้ เกินกำลัง แจ้งเจ้าของทันที`, sumClean:'รอทำ', sumOut:'ออกวันนี้', sumIn:'เข้าวันนี้', stillIn:'ออกวันนี้ · ยังไม่ได้เช็คเอาต์', flagMore:'แจ้งห้องที่ต้องทำเพิ่ม',
    planSubHk:'ห้องออกและห้องเข้า', footHk:'นับจากการจองในระบบ ณ ตอนนี้ · ตัวเลขเปลี่ยนได้ เปิดดูซ้ำทุกเช้า', roomWord:'ห้อง', needsClean:'รอทำความสะอาด', isClean:'สะอาด', roomNote:'บันทึกของห้อง', roomNotePh:'เช่น แอร์เสียงดัง / ก๊อกน้ำรั่ว',
    hk:'แม่บ้าน', planAhead:'แผนล่วงหน้า', flagRoom:'แจ้งห้อง', dirtyN:n => `${n} ห้องรอทำความสะอาด`, allClean:'สะอาดหมดทุกห้อง', noDirty:'ไม่มีห้องค้างทำความสะอาด',
    urgent:nm => `ด่วน — ${nm} เช็คอินวันนี้`, nextGuest:w => `แขกถัดไป ${w}`, noNext:'ยังไม่มีแขกถัดไป', cleanDone:'สะอาดแล้ว', flagClean:'แจ้งทำความสะอาด',
    flagHint:'ห้องแขวนป้ายเขียว หรือห้องที่ต้องทำเพิ่ม: แตะห้องนั้นสองครั้ง', occupied:'มีแขกพัก', arrToday:'เช็คอินวันนี้', vacant:'ว่าง', tapAgain:'แตะอีกครั้งเพื่อยืนยัน', tapAgainShort:'แตะอีกครั้ง', outToday:'ออกวันนี้',
    tDouble:'ดับเบิล', tTwin:'ทวิน', toastDirty:r => `แจ้งทำความสะอาดห้อง ${r} แล้ว`, toastClean:r => `ห้อง ${r} สะอาดแล้ว ✓`,
  },
  en: {
    plan:'Housekeeping plan', planSub:'Check-outs and arrivals ahead · for preparing sheets, duvets and towels', planMore:'แผนแม่บ้าน · Housekeeping plan',
    days:'days', range:'Days ahead', lang:'Language', copyLine:'Copy for LINE', print:'Print', copy:'Copy', share:'Share', close:'Close',
    out:'Out', in:'In', stay:'Stay', today:'Today', tomorrow:'Tomorrow', inDays:n => `In ${n} days`,
    dbl:'Double bed', twin:'Twin beds', none:'No room yet', guests:n => `${n} ${Number(n) === 1 ? 'guest' : 'guests'}`,
    firstBadge:'Clean first', deepBadge:'Deep check', nightsN:n => `${n} ${Number(n) === 1 ? 'night' : 'nights'}`, doneTag:'Checked out', guessTag:'Check-out date unknown', lateTag:'Overdue check-out',
    noMove:'No check-outs or arrivals', linen:'Linen to change', rushLine:n => `${n} ${n === 1 ? 'room has' : 'rooms have'} a new guest the same day (ready before 14:00)`,
    totalOut:n => `Check-outs in ${n} days`, peak:n => `Busiest day · ${n} ${n === 1 ? 'room' : 'rooms'} out`, noOut:'No check-outs in this period', rushStat:'Out and in on the same day',
    noneHidden:n => `${n} ${n === 1 ? 'booking' : 'bookings'} without a room ${n === 1 ? 'is' : 'are'} not included`, noneShown:n => `Includes ${n} ${n === 1 ? 'booking' : 'bookings'} without a room`, showNone:'Show', hideNone:'Hide',
    linenAll:n => `Linen to change in ${n} days`, guessN:n => `${n} date unknown`, showRooms:'Show rooms', hideRooms:'Hide rooms',
    lineLang:'Message language',
    undated:n => `${n} ${n === 1 ? 'booking has' : 'bookings have'} no dates yet. The numbers below may be incomplete.`, tellOwner:'Ask the owner to import the Booking.com file.', importBtn:'Import Booking file',
    foot:'Based on bookings in the system right now · New bookings, extensions and early check-outs change the numbers, so check again every morning · Tap a room number to see the booking',
    txtNone:n => `no room yet ${n}`, rptTitle:d => `Daily Report · ${d}`, rptPlan:d => `Plan for ${d}`, rptIn:'Check-ins', rptOut:'Check-outs', rptOcc:'Occupied rooms', rptRooms:n => `${n} ${n === 1 ? 'room' : 'rooms'}`,
    rptRush:r => `Clean first: ${r} (new guest the same day)`, rptDeep:r => `Deep check (stayed ${DEEP_NIGHTS}+ nights): ${r}`, rptNote:d => `${d} may change if new bookings come in.`,
    sheetTitle:'Housekeeping plan', sheetSub:'Copy and paste into the housekeeping LINE group. You can edit the text first.',
    hkHome:'Rooms to clean today', hkTab:'To clean', hkPlanTab:'Plan', more:'More', changePw:'Change password', theme:'Light / dark mode', refresh:'Refresh', logout:'Sign out', save:'Save',
    urgentAnon:'Guest arrives today', secFirst:'Clean first', secGreen:'Green tag · guest in room', secWait:'Can wait', greenTitle:'Guest asked for cleaning', greenBadge:'Green tag', notOut:'Guest not checked out yet', guestLeft:'Guest left', arrivesAt:t => `Guest arrives ${t}`, tBefore:t => `before ${t}`, tAfter:t => `after ${t}`,
    capFull:n => `${n} rooms today: a full day.`, capOver:n => `${n} rooms today. The team can do ${HK_CAP} to ${HK_CAP_MAX}.`, capWait:r => `Can wait until tomorrow: ${r}.`, capTell:n => `Still ${n} too many: tell the owner.`, capMust:n => `${n} rooms have a guest arriving today. Too many: tell the owner now.`, sumClean:'To clean', sumOut:'Out today', sumIn:'In today', stillIn:'Checking out today · not checked out yet', flagMore:'Add a room to clean',
    planSubHk:'Check-outs and arrivals', footHk:'Based on bookings in the system right now · Numbers can change, so check again every morning', roomWord:'Room', needsClean:'Needs cleaning', isClean:'Clean', roomNote:'Room note', roomNotePh:'e.g. noisy air-con / leaking tap',
    hk:'Housekeeping', planAhead:'Plan ahead', flagRoom:'Flag room', dirtyN:n => `${n} ${n === 1 ? 'room' : 'rooms'} to clean`, allClean:'All rooms clean', noDirty:'No rooms waiting to be cleaned',
    urgent:nm => `Urgent — ${nm} checks in today`, nextGuest:w => `Next guest ${w}`, noNext:'No next guest yet', cleanDone:'Cleaned', flagClean:'Needs cleaning',
    flagHint:'Green tag on the door, or a room to clean again: tap the room twice', occupied:'Occupied', arrToday:'Arrives today', vacant:'Vacant', tapAgain:'Tap again to confirm', tapAgainShort:'Tap again', outToday:'Checks out today',
    tDouble:'Double', tTwin:'Twin', toastDirty:r => `Room ${r} marked for cleaning`, toastClean:r => `Room ${r} is clean ✓`,
  },
};
const hk = (k, ...a) => { const v = (HK_TXT[hkLang] || HK_TXT.th)[k]; return typeof v === 'function' ? v(...a) : v; };
const EN_DOW_AB = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], EN_MON_AB = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const hkDate = ymd => hkLang === 'en' ? `${EN_DOW_AB[dow(ymd)]} ${toD(ymd).getDate()} ${EN_MON_AB[toD(ymd).getMonth()]}` : `${TH_DOW_AB[dow(ymd)]} ${fmtD(ymd)}`;
const hkDay = ymd => hkLang === 'en' ? `${toD(ymd).getDate()} ${EN_MON_AB[toD(ymd).getMonth()]}` : fmtD(ymd);
const hkRel = ymd => { const n = diffDays(TODAY, ymd); return n === 0 ? hk('today') : n === 1 ? hk('tomorrow') : n > 1 ? hk('inDays', n) : relDay(ymd); };
// ชื่อห้องตึกงิ้วในโหมดภาษาอังกฤษของงานแม่บ้าน: "งิ้ว3" → "Niu3" (ชื่อที่เจ้าของกำหนด ธ.ค. 2569) — แม่บ้านที่อ่านไทยไม่ได้จะได้อ่านเลขห้องออก
// ใช้เฉพาะงานแม่บ้าน (การ์ดแม่บ้าน · หน้าแผน · ข้อความส่ง LINE) หน้าอื่นยังใช้ชื่อห้องตามระบบ
const hkRoom = label => hkLang === 'en' ? String(label == null ? '' : label).replace(/งิ้ว\s*/g, 'Niu') : String(label == null ? '' : label);
const hkLangSeg = () => `<div class="seg hk-lang" role="group" aria-label="${hk('lang')}"><button data-act="hk-lang" data-l="th" class="${hkLang==='th'?'on':''}" lang="th">ไทย</button><button data-act="hk-lang" data-l="en" class="${hkLang==='en'?'on':''}" lang="en">EN</button></div>`;
// บทบาทแม่บ้านมีค่าภาษาของตัวเองแยกจากพนักงาน: ค่าเริ่มต้นเป็นอังกฤษเสมอ (เจ้าของกำหนด ธ.ค. 2569) เปลี่ยนเป็นไทยได้และจำไว้ในเครื่อง
const HK_ROLE_LANG_KEY = 'hoh-hk-role-lang';
function setHkLang(l){
  hkLang = l === 'en' ? 'en' : 'th';
  try { localStorage.setItem(isHK() ? HK_ROLE_LANG_KEY : HK_LANG_KEY, hkLang); } catch(_){}
  paintOnline();
  render();
}
// ป้ายคงที่ใน index.html ที่เป็นของงานแม่บ้าน (เมนู · หัวการ์ด) เปลี่ยนตามภาษาที่เลือก
function paintHkLabels(){
  const set = (id, t) => { const el = $(id); if (el) el.textContent = t; };
  // เมนูของเจ้าของ/เจ้าหน้าที่เป็นภาษาไทยเสมอ: ปุ่ม EN บนการ์ดแม่บ้านเปลี่ยนเฉพาะเนื้อหาที่ส่งให้แม่บ้านอ่าน
  // (ธ.ค. 2569 ภาพจากมือถือเจ้าของ: แถบล่างเป็นไทยทุกปุ่ม ยกเว้นปุ่มนี้ที่ขึ้น "Housekeeping")
  set('navPlanLbl', isHK() ? hk('plan') : 'แผนแม่บ้าน'); set('tabPlanLbl', isHK() ? hk('hkPlanTab') : 'แผนแม่บ้าน');
  // แม่บ้าน (เจ้าของเลือก ธ.ค. 2569): ปุ่มแรก = ไม้กวาด + "ห้องรอทำ" (เลขแดงคือจำนวนห้องรอทำ) · ปุ่มสอง = ปฏิทิน + "แผน" — บทบาทอื่นคงพระอาทิตย์ "วันนี้" กับไม้กวาด "แผนแม่บ้าน"
  const tabIc = (view, name) => document.querySelectorAll(`#tabbar button[data-view="${view}"] .ic, .nav a[data-view="${view}"] .ic`).forEach(el => { if (el.dataset.cur !== name) { el.dataset.cur = name; el.innerHTML = ICONS[name]; } });
  tabIc('today', isHK() ? 'broom' : 'sun'); tabIc('plan', isHK() ? 'calendar' : 'broom');
  // แม่บ้าน: ป้ายเมนูที่เหลืออยู่เปลี่ยนตามภาษาด้วย (บทบาทอื่นคงภาษาไทยตามเดิม)
  const hkUi = isHK();
  set('navTodayLbl', hkUi ? hk('hkTab') : 'วันนี้'); set('tabTodayLbl', hkUi ? hk('hkTab') : 'วันนี้'); set('tabMoreLbl', hkUi ? hk('more') : 'เพิ่มเติม'); set('hkTitle', hk('hk')); set('hkPlanLbl', hk('planAhead')); set('hkFlagLbl', hk('flagRoom'));
  if (hkUi) {
    const txt = (el, t) => { if (!el) return; const n = [...el.childNodes].reverse().find(x => x.nodeType === 3 && x.textContent.trim()); if (n) n.textContent = t; };
    txt($('refreshBtn'), L('รีเฟรช', 'Refresh')); txt($('logoutBtn'), L('ออก', 'Sign out')); txt(document.querySelector('.side-act[data-act="change-pw"]'), L('เปลี่ยนรหัสผ่าน', 'Change password'));
    const bs = document.querySelector('.sidebar .brand-sub'); if (bs) bs.textContent = L('หลังบ้าน · กรุงเทพฯ', 'Back office · Bangkok');
  }
  const sw = $('hkLangBtn'); if (sw) { sw.textContent = hkLang === 'en' ? 'ไทย' : 'EN'; sw.dataset.l = hkLang === 'en' ? 'th' : 'en'; sw.setAttribute('aria-label', hkLang === 'en' ? 'เปลี่ยนเป็นภาษาไทย' : 'Switch to English'); }
}

/* ---------- แผนแม่บ้านล่วงหน้า: ห้องออก/เข้า/พักต่อ รายวัน — ใช้เตรียมผ้าปู ผ้าห่ม ผ้าขนหนู ---------- */
// การจอง 1 รายการ → รายห้อง (การจองหลายห้องระบุเลขห้องได้ห้องเดียว ห้องที่เหลือ = ยังไม่จัดห้อง)
function planUnits(b){
  const no = String(b.room_no||'').trim(), r = no ? roomOf(no) : null;
  const first = { b, no, label: no ? hkRoom(roomLabel(no)) : '', bed: no ? (r && r.twin ? 'twin' : 'dbl') : 'none' };
  return [first].concat(Array.from({ length: roomsCount(b) - 1 }, () => ({ b, no:'', label:'', bed:'none' })));
}
// การจองที่ยังไม่จัดห้อง: ค่าเริ่มต้นคือไม่นับและไม่แสดงในแผนแม่บ้าน (เจ้าของขอ ธ.ค. 2569 — หลายรายการเป็นรายการซ้ำของแขกที่พนักงานลงใหม่พร้อมห้องแล้ว
// ทำให้ตัวเลขห้องออก/เข้าสูงเกินจริง) หน้าแผนบอกจำนวนที่ไม่รวมไว้บรรทัดเดียว และกด "แสดง" เพื่อดูแบบรวมได้
const planShowNone = () => !!state.planShowNone;
function planDay(d){
  const dated = b => active(b) && isYMD(b.checkin);
  const keep = u => planShowNone() || !!u.no;
  // ออกวันนี้ที่กดเช็คเอาต์ไปแล้วยังนับ (ผ้าชุดนั้นต้องเปลี่ยนวันนี้) · วันถัดไปนับเฉพาะที่ยังไม่ออก
  // แขกที่เลยวันออกแล้วยังไม่กดเช็คเอาต์ = นับเป็นห้องออกวันนี้ (ไม่งั้นหายจากแผนทั้งที่ต้องเปลี่ยนผ้า)
  const outDay = b => isOverdue(b) ? TODAY : stayEnd(b);
  const outsAll = BOOKINGS.filter(b => dated(b) && outDay(b) === d && (!isCheckedOut(b) || d === TODAY)).flatMap(planUnits);
  const insAll = BOOKINGS.filter(b => dated(b) && b.checkin === d && !isCheckedOut(b)).flatMap(planUnits);
  const outs = outsAll.filter(keep), ins = insAll.filter(keep);
  const noneIds = outsAll.concat(insAll).filter(u => !u.no).map(u => String(u.b.id));
  const stay = BOOKINGS.filter(b => coversNight(b, d) && b.checkin < d).reduce((n, b) => n + (planShowNone() ? roomsCount(b) : (String(b.room_no||'').trim() ? 1 : 0)), 0);
  const inRooms = new Set(ins.map(u => u.no).filter(Boolean));
  outs.forEach(u => { u.rush = !!u.no && inRooms.has(u.no); u.done = isCheckedOut(u.b); u.guess = !isYMD(u.b.checkout); u.late = isOverdue(u.b); u.nights = isYMD(u.b.checkin) ? diffDays(u.b.checkin, d) : 0; u.deep = u.nights >= DEEP_NIGHTS; });
  const beds = { dbl:0, twin:0, none:0 }; outs.forEach(u => beds[u.bed]++);
  const byRoom = (a, b) => (a.no ? 0 : 1) - (b.no ? 0 : 1) || String(a.label).localeCompare(String(b.label), 'th', { numeric:true });
  return { d, outs: outs.sort(byRoom), ins: ins.sort(byRoom), stay, beds, rush: outs.filter(u => u.rush).length, noneIds };
}
function planData(){
  const days = Array.from({ length: state.planDays }, (_, i) => planDay(addDays(TODAY, i)));
  const beds = { dbl:0, twin:0, none:0 }; days.forEach(x => Object.keys(beds).forEach(k => beds[k] += x.beds[k]));
  const totalOut = days.reduce((n, x) => n + x.outs.length, 0);
  const peak = days.reduce((m, x) => x.outs.length > m.outs.length ? x : m, days[0]);
  return { days, beds, totalOut, peak, rush: days.reduce((n, x) => n + x.rush, 0), undated: BOOKINGS.filter(undated).length, none: new Set(days.flatMap(x => x.noneIds)).size };
}
const bedLine = beds => ['dbl','twin','none'].filter(k => beds[k]).map(k => `${hk(k)} ${beds[k]}`).join(' · ');
function renderPlan(){
  const P = planData(), n = state.planDays;
  // ป้ายห้อง: เลขห้องตัวใหญ่ → ป้ายงาน (ทำก่อน · ตรวจละเอียด) → รายละเอียดสั้น ๆ · ทุกป้ายกว้างเท่ากันเรียงเป็นตาราง อ่านไล่ตาได้
  // ห้องออกไม่บอกจำนวนแขก (ผ้านับตามเตียง) · ห้องเข้าบอกจำนวนแขกไว้เตรียมผ้าขนหนู
  const chip = (u, kind) => {
    const g = String(u.b.guests||'').trim(), out = kind === 'out';
    const tags = [out && u.rush ? `<i class="tg first">${hk('firstBadge')}</i>` : '', out && u.deep ? `<i class="tg deep">${hk('deepBadge')}</i>` : ''].filter(Boolean);
    const meta = [u.bed === 'twin' ? hk('twin') : '', !out && g ? hk('guests', g) : '', out && u.done ? hk('doneTag') : '', out && u.guess ? hk('guessTag') : '', out && u.late ? hk('lateTag') : ''].filter(Boolean);
    return `<button class="plan-chip ${u.bed} ${out && u.rush ? 'rush' : ''} ${out && u.deep ? 'deep' : ''} ${out && u.done ? 'done' : ''}" data-act="open-booking" data-id="${esc(u.b.id)}" title="${esc(displayName(u.b))}"><b>${u.no ? esc(u.label) : hk('none')}</b>${tags.length ? `<span class="tags">${tags.join('')}</span>` : ''}${meta.length ? `<span class="meta">${esc(meta.join(' · '))}</span>` : ''}</button>`;
  };
  // ห้องที่ยังไม่จัด: รวมเป็นป้ายเดียว "ยังไม่จัดห้อง × 3" — เดิมเป็นป้ายหน้าตาเหมือนกันเรียงซ้ำ ๆ กินที่และไม่ได้บอกอะไรเพิ่ม
  const noneChip = (us, kind) => { const g = kind === 'out' ? us.filter(u => u.guess).length : 0; return `<span class="plan-chip none many"><b>${hk('none')} × ${us.length}</b>${g ? `<span class="meta">${esc(hk('guessN', g))}</span>` : ''}</span>`; };
  const chips = (us, kind) => { const named = us.filter(u => u.no), none = us.filter(u => !u.no); return named.map(u => chip(u, kind)).join('') + (none.length > 1 ? noneChip(none, kind) : none.map(u => chip(u, kind)).join('')); };
  // มือถือ: วันนี้ พรุ่งนี้ มะรืน กางเลขห้องไว้ · วันที่ไกลกว่านั้นโชว์ตัวเลขกับผ้าที่ต้องเปลี่ยน แตะเพื่อดูเลขห้อง (บนคอมและตอนพิมพ์กางครบทุกวัน)
  state.planOpen = state.planOpen || {};
  const dayRow = (x, i) => `<div class="plan-day ${x.d === TODAY ? 'today' : ''} ${dow(x.d) === 0 || dow(x.d) === 6 ? 'we' : ''} ${i >= PLAN_OPEN_DAYS && !state.planOpen[x.d] ? 'fold' : ''} ${!x.outs.length && !x.ins.length ? 'nomove' : ''}" data-d="${x.d}">
      <div class="plan-date"><b>${hkDate(x.d)}</b><span>${hkRel(x.d)}</span></div>
      <div class="plan-nums"><div class="out"><b>${x.outs.length}</b><span>${hk('out')}</span></div><div class="in"><b>${x.ins.length}</b><span>${hk('in')}</span></div><div><b>${x.stay}</b><span>${hk('stay')}</span></div></div>
      <div class="plan-rooms">
        ${x.outs.length ? `<div class="plan-line out"><span class="lbl">${hk('out')}</span><div class="chips">${chips(x.outs, 'out')}</div></div>` : ''}
        ${x.ins.length ? `<div class="plan-line in"><span class="lbl">${hk('in')}</span><div class="chips">${chips(x.ins, 'in')}</div></div>` : ''}
        ${!x.outs.length && !x.ins.length ? `<div class="faint plan-none">${hk('noMove')}</div>` : ''}
        ${x.outs.length ? `<div class="plan-beds"><span>${hk('linen')}:</span> ${esc(bedLine(x.beds))}</div>` : ''}
        ${x.rush ? `<div class="plan-rushnote">${ic('clock')}${esc(hk('rushLine', x.rush))}</div>` : ''}
        ${i >= PLAN_OPEN_DAYS && (x.outs.length || x.ins.length) ? `<button class="plan-fold" data-act="plan-fold" data-d="${x.d}" aria-expanded="${!!state.planOpen[x.d]}">${state.planOpen[x.d] ? hk('hideRooms') : hk('showRooms')}${ic(state.planOpen[x.d] ? 'chevU' : 'chevD')}</button>` : ''}
      </div>
    </div>`;
  const hkUi = isHK();
  $('planPage').lang = hkLang;
  $('planPage').innerHTML = `
    <div class="plan-tools">
      <div class="seg" role="group" aria-label="${hk('range')}">${[7,14].map(d => `<button data-act="plan-days" data-d="${d}" class="${n===d?'on':''}">${d} ${hk('days')}</button>`).join('')}</div>
      ${hkUi ? '' : `${hkLangSeg()}
      <span class="grow"></span>
      <button class="btn primary" data-act="plan-copy">${ic('copy')}${hk('copyLine')}</button>
      <button class="btn" data-act="plan-print">${ic('printer')}${hk('print')}</button>`}
    </div>
    <div class="plan-stats">
      <div class="team-stats">
        <div><b>${P.totalOut}</b><span>${hk('totalOut', n)}</span></div>
        <div><b>${P.peak.outs.length ? hkDate(P.peak.d) : '—'}</b><span>${P.peak.outs.length ? hk('peak', P.peak.outs.length) : hk('noOut')}</span></div>
        <div><b>${P.rush}</b><span>${hk('rushStat')}</span></div>
      </div>
      ${P.totalOut ? `<div class="plan-sumline">${hk('linenAll', n)}: <b>${esc(bedLine(P.beds))}</b></div>` : ''}
    </div>
    <div class="card plan-list">${P.days.map(dayRow).join('')}</div>
    ${P.none ? `<div class="plan-none-note"><span>${esc(hk(planShowNone() ? 'noneShown' : 'noneHidden', P.none))}</span><button class="btn sm ghost" data-act="plan-none">${planShowNone() ? hk('hideNone') : hk('showNone')}</button></div>` : ''}
    ${P.undated ? `<div class="notebox2 plan-warn">${esc(hk('undated', P.undated).replace(/ด้านล่าง|below/, m => m === 'below' ? 'above' : 'ด้านบน'))} ${isStaff() ? esc(hk('tellOwner')) : `<button data-act="open-import">${hk('importBtn')}</button>`}</div>` : ''}
    ${hkUi ? `<div class="plan-acts"><button class="btn" data-act="plan-copy">${ic('copy')}${hk('copyLine')}</button><button class="btn" data-act="plan-print">${ic('printer')}${hk('print')}</button></div>` : ''}
    <p class="faint plan-foot">${hk(hkUi ? 'footHk' : 'foot')}</p>`;
}
// ข้อความส่งกลุ่ม LINE แม่บ้าน = "รายงานประจำวัน": พนักงานส่งราว 22:00 แม่บ้านเปิดอ่านเช้าวันถัดไปราว 08:00
// จึงเขียนวันที่ชัด ๆ ทุกหัวข้อ ไม่ใช้คำว่า วันนี้/พรุ่งนี้ (คนอ่านอ่านคนละวันกับคนส่ง) · มีแค่วันนี้ (สรุป) กับวันถัดไป (งานที่ต้องทำ)
// หน้าจอยังดูล่วงหน้าได้ 7 หรือ 14 วันตามเดิม
const PLAN_OPEN_DAYS = 3;
// แขกที่พักตั้งแต่ 5 คืนขึ้นไป (เกิน 4 คืน): ตอนออกต้องตรวจห้องละเอียดกว่าปกติ เช่น มด — เจ้าของกำหนด ธ.ค. 2569
const DEEP_NIGHTS = 5;
// ภาษาของข้อความที่ส่งกลุ่ม LINE: ค่าเริ่มต้นเป็นอังกฤษตามที่เจ้าของขอ (แยกจากภาษาของหน้าจอ) สลับเป็นไทยได้ในแผ่นคัดลอก จำไว้ในเครื่อง
const LINE_LANG_KEY = 'hoh-hk-line-lang';
let lineLang = (() => { try { return localStorage.getItem(LINE_LANG_KEY) === 'th' ? 'th' : 'en'; } catch(_) { return 'en'; } })();
function buildPlanText(lang){
  const prev = hkLang;
  hkLang = lang === 'th' ? 'th' : lang === 'en' ? 'en' : lineLang;
  try { return planTextBody(); } finally { hkLang = prev; }
}
function planTextBody(){
  const t = planDay(TODAY), n = planDay(addDays(TODAY, 1)), L = [];
  // เลขห้องอย่างเดียว ไม่มีชื่อแขก · แม่บ้านรู้อยู่แล้วว่าห้องไหนสองเตียง จึงไม่ต้องติดป้ายเตียง
  const list = us => { const named = us.filter(u => u.no).map(u => u.label), none = us.filter(u => !u.no).length; return named.concat(none ? [hk('txtNone', none)] : []).join(', '); };
  const row = (label, us) => `${label}: ${hk('rptRooms', us.length)}${us.length ? ` (${list(us)})` : ''}`;
  L.push(hk('rptTitle', hkDate(t.d)));
  L.push(row(hk('rptIn'), t.ins));
  // ห้องที่มีแขกพักในคืนของวันรายงาน = พักต่อจากวันก่อน + เข้าวันนั้น · ไม่ใช้คำว่า tonight/คืนนี้ เพราะคนอ่านอ่านเช้าวันถัดไป
  L.push(`${hk('rptOcc')}: ${hk('rptRooms', t.stay + t.ins.length)}`);
  L.push(row(hk('rptOut'), t.outs));
  L.push('');
  L.push(hk('rptPlan', hkDate(n.d)));
  L.push(row(hk('rptIn'), n.ins));
  L.push(row(hk('rptOut'), n.outs));
  // ห้องที่ออกแล้วมีแขกใหม่เข้าวันเดียวกัน ต้องทำก่อน
  const rush = n.outs.filter(u => u.rush && u.no).map(u => u.label);
  if (rush.length) L.push(hk('rptRush', rush.join(', ')));
  // แขกพักนาน: ห้องต้องตรวจละเอียดตอนออก
  const deep = n.outs.filter(u => u.deep && u.no).map(u => u.label);
  if (deep.length) L.push(hk('rptDeep', deep.join(', ')));
  L.push('');
  L.push(hk('rptNote', hkDate(n.d)));
  return L.join('\n');
}
function openPlanText(){
  const seg = `<div class="seg line-lang" role="group" aria-label="${hk('lineLang')}"><button data-act="line-lang" data-l="en" class="${lineLang==='en'?'on':''}" lang="en">English</button><button data-act="line-lang" data-l="th" class="${lineLang==='th'?'on':''}" lang="th">ไทย</button></div>`;
  openSheet({ title: hk('sheetTitle'), sub: `<span class="faint">${hk('sheetSub')}</span>`,
    body: `<div class="line-lang-row"><span class="faint">${hk('lineLang')}</span>${seg}</div><div class="f"><textarea id="sumBox" rows="16" style="min-height:320px;font-family:var(--mono);font-size:12.5px;line-height:1.5">${esc(buildPlanText())}</textarea></div>`,
    foot: `<button class="btn primary" data-act="copy-sum">${ic('copy')}${hk('copy')}</button>${navigator.share ? `<button class="btn" data-act="share-sum">${ic('share')}${hk('share')}</button>` : ''}<button class="btn" data-act="close-sheet">${hk('close')}</button>` });
}

/* ---------- รายการซ้ำ (เจ้าของและพนักงาน · ปุ่มรวมทีเดียวหลายคู่มีเฉพาะเจ้าของ) ----------
   ที่มา: การจองจาก Booking.com เข้าระบบแบบยังไม่จัดห้อง · พอแขกมาถึง พนักงานลงรายการใหม่พร้อมห้อง แทนที่จะจัดห้องให้รายการเดิม
   ผล: แขกคนเดียวมีสองรายการ → ห้องว่างบนเว็บน้อยกว่าจริง · รายรับนับสองครั้ง · แผนแม่บ้านและคิว "เลยวันเข้า" บวม
   เครื่องมือนี้แค่ "จับคู่ให้ดู" — ไม่รวมและไม่ยกเลิกอะไรเองทั้งสิ้น ต้องกดยืนยันทีละคู่ (เจ้าของกดรวมเฉพาะคู่ที่ชื่อและวันเข้าตรงกันทุกตัวทีเดียวได้)
   พนักงานไม่เห็นและส่งยอดเงินไม่ได้ → ส่ง merge_from ไปด้วย ให้เซิร์ฟเวอร์ย้ายยอดเงินจากรายการที่ยกเลิกเข้ารายการที่เก็บเอง */
const DUP_SKIP_KEY = 'hoh-dup-skip';
const dupSkipped = () => { try { return new Set(JSON.parse(localStorage.getItem(DUP_SKIP_KEY) || '[]')); } catch(_) { return new Set(); } };
const dupKey = (a, b) => [String(a.id), String(b.id)].sort().join('|');
const isOtaId = b => /^BDC-\d{6,}/.test(String(b.id||''));
const nameTokens = s => String(s||'').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9฀-๿]+/g, ' ').trim().split(' ').filter(t => t.length >= 2);
// 2 = ชื่อเดียวกันทุกคำ (ไม่สนลำดับ/ตัวพิมพ์/เครื่องหมาย) · 1 = ชื่อสั้นเป็นส่วนหนึ่งของชื่อยาว (เช่น "Luc" กับ "Luc Abbot-Davies") · 0 = ไม่ตรง
function nameMatch(a, b){
  const A = Array.isArray(a) ? a : nameTokens(a), B = Array.isArray(b) ? b : nameTokens(b);
  if (!A.length || !B.length) return 0;
  if (A.slice().sort().join(' ') === B.slice().sort().join(' ')) return 2;
  const [S, L] = A.length <= B.length ? [A, B] : [B, A];
  return S.every(t => L.includes(t)) && S.some(t => t.length >= 3) ? 1 : 0;
}
function dupPairs(){
  const skip = dupSkipped();
  const act = BOOKINGS.filter(b => active(b) && isYMD(b.checkin) && String(b.name||'').trim());
  const withRoom = act.filter(b => String(b.room_no||'').trim());
  const noRoom = act.filter(b => !String(b.room_no||'').trim() && !isCheckedOut(b) && !isInhouse(b));
  const used = new Set(), pairs = [];
  if (!noRoom.length || !withRoom.length) return pairs;
  const tok = new Map(act.map(b => [b, nameTokens(b.name)])); // แตกชื่อครั้งเดียวต่อรายการ (ฟังก์ชันนี้ถูกเรียกทุกครั้งที่วาดหน้าวันนี้)
  for (const u of noRoom) {
    let best = null;
    for (const k of withRoom) {
      if (used.has(k.id)) continue;
      const gap = Math.abs(diffDays(u.checkin, k.checkin)); if (gap > 1) continue;
      const nm = nameMatch(tok.get(u), tok.get(k)); if (!nm || skip.has(dupKey(u, k))) continue;
      // มั่นใจ = ชื่อตรงทุกคำ + วันเข้าเดียวกัน + ฝั่งหนึ่งเป็นเลขจอง Booking.com อีกฝั่งเป็นรายการที่ลงมือ
      // (เลขจอง Booking.com ทั้งคู่ = อาจเป็นแขกคนเดียวจอง 2 ห้องจริง ๆ → ให้เจ้าของดูเอง ไม่อยู่ในปุ่มรวมทีเดียว)
      const sure = nm === 2 && gap === 0 && isOtaId(u) !== isOtaId(k);
      const score = nm * 2 + (gap === 0 ? 2 : 0) + (sure ? 3 : 0);
      if (!best || score > best.score) best = { u, k, score, sure, nm, gap };
    }
    if (best) { used.add(best.k.id); pairs.push(best); }
  }
  // ที่ยังมีผลกับวันนี้/ข้างหน้าขึ้นก่อน แล้วค่อยเป็นของเก่า (ใหม่ → เก่า)
  const live = p => effCheckout(p.k) >= TODAY ? 0 : 1;
  return pairs.sort((a, b) => live(a) - live(b) || (a.sure === b.sure ? 0 : a.sure ? -1 : 1) || String(b.k.checkin).localeCompare(String(a.k.checkin)));
}
// แผนการรวมของหนึ่งคู่: เก็บรายการไหน ยกเลิกรายการไหน และต้องย้ายข้อมูลอะไรเข้ารายการที่เก็บ
function dupPlan(p){
  const { u, k } = p;
  // เก็บรายการที่มีเลขจอง Booking.com ไว้ (อีเมลยกเลิก/แก้ไข และไฟล์ Extranet จับคู่ด้วยเลขนี้) · ถ้าไม่มีฝั่งไหนเป็นพิเศษ เก็บรายการที่มีห้อง
  const keep = isOtaId(u) && !isOtaId(k) ? u : k, drop = keep === u ? k : u;
  const fields = {}, empty = v => !String(v == null ? '' : v).trim();
  if (keep === u) {
    fields.room_no = k.room_no;
    // รายการที่พนักงานลงเองสะท้อนของจริง (เช็คอินแล้ว/ออกแล้ว/ต่อคืน) → ใช้สถานะและวันของรายการนั้น
    if (isInhouse(k) || isCheckedOut(k)) { fields.status = k.status; if (isYMD(k.checkin)) fields.checkin = k.checkin; if (isYMD(k.checkout)) fields.checkout = k.checkout; }
    else if (isPending(u) || /รอเติม/.test(String(u.status||''))) fields.status = 'ยืนยันแล้ว';
    if (!isYMD(u.checkout) && isYMD(k.checkout)) fields.checkout = k.checkout;
  }
  for (const f of ['phone', 'guests', 'amount', 'paid', 'pay_status']) if (empty(keep[f]) && !empty(drop[f])) fields[f] = drop[f];
  const notes = [String(keep.note||'').trim(), String(drop.note||'').trim(), `รวมกับรายการซ้ำ #${drop.id}`].filter(Boolean);
  fields.note = notes.filter((x, i) => notes.indexOf(x) === i).join(' | ');
  Object.keys(fields).forEach(f => { if (String(fields[f]) === String(keep[f] == null ? '' : keep[f])) delete fields[f]; });
  const dropNote = [String(drop.note||'').trim(), `รายการซ้ำของ #${keep.id} (รวมแล้ว)`].filter(Boolean).join(' | ');
  return { keep, drop, fields, dropNote, after: Object.assign({}, keep, fields) };
}
async function mergeDup(p){
  const m = dupPlan(p), prev = { status: m.drop.status, note: m.drop.note || '' };
  // ยกเลิกตัวซ้ำก่อน (ปล่อยห้อง) แล้วค่อยย้ายห้อง/สถานะเข้ารายการที่เก็บ — ถ้าขั้นที่สองพลาด คืนตัวซ้ำกลับตามเดิม จะได้ไม่มีแขกหายจากผังห้อง
  const r1 = await apiUpdate({ action: 'update', id: m.drop.id, fields: { status: 'ยกเลิก', note: m.dropNote } });
  if (!r1) return false;
  {
    const r2 = await apiUpdate({ action: 'update', id: m.keep.id, fields: m.fields, merge_from: m.drop.id });
    if (!r2) {
      const back = await apiUpdate({ action: 'update', id: m.drop.id, fields: prev });
      toast(back ? 'รวมไม่สำเร็จ — คืนรายการเดิมแล้ว ลองใหม่อีกครั้ง' : `รวมไม่สำเร็จ และคืนรายการ #${m.drop.id} ไม่ได้ — เปิดรายการนั้นแล้วกดกู้คืนเอง`, true);
      return false;
    }
  }
  Object.assign(m.drop, { status: 'ยกเลิก', note: m.dropNote }); Object.assign(m.keep, m.fields);
  return true;
}
const DUP_PAGE = 20;
function dupCard(p, i){
  const m = dupPlan(p);
  const line = (b, tag) => `<div class="dup-line ${tag}"><span class="dup-tag">${tag === 'keep' ? 'เก็บ' : 'ยกเลิก'}</span><div><div class="dup-nm">${esc(displayName(b))} ${srcMark(b)} <span class="mono faint">#${esc(b.id)}</span></div><div class="dup-meta">${fmtRange(b.checkin, effCheckout(b))} · ${String(b.room_no||'').trim() ? 'ห้อง ' + esc(roomLabel(b.room_no)) : 'ยังไม่จัดห้อง'} · ${esc(b.status || '')}${hasAmt(b) ? ` · ฿${baht(bahtNum(b.amount))}` : ''}${createdYMD(b) ? ` · สร้าง ${fmtD(createdYMD(b))}` : ''}</div></div></div>`;
  const a = m.after;
  return `<div class="dup-card" data-i="${i}">
    <div class="dup-h"><b>${esc(displayName(p.k))}</b><span class="pill ${p.sure ? 'occ' : 'pend'} plain">${p.sure ? 'ชื่อและวันเข้าตรงกัน' : (isOtaId(p.u) && isOtaId(p.k) ? 'อาจเป็นแขกจอง 2 ห้อง' : 'น่าจะซ้ำ ตรวจก่อน')}</span></div>
    ${line(m.keep, 'keep')}${line(m.drop, 'drop')}
    <div class="dup-after">หลังรวม: <b>#${esc(a.id)}</b> · ห้อง ${esc(roomLabel(a.room_no))} · ${esc(a.status||'')} · ${fmtRange(a.checkin, effCheckout(a))}</div>
    <div class="dup-acts"><button class="btn sm primary" data-act="dup-merge" data-i="${i}" data-label="รวมเป็นรายการเดียว">รวมเป็นรายการเดียว</button><button class="btn sm ghost" data-act="dup-skip" data-i="${i}">ไม่ซ้ำ</button></div>
  </div>`;
}
let DUP_LIST = [];
function openDups(){
  DUP_LIST = dupPairs();
  const sure = DUP_LIST.filter(p => p.sure).length, n = DUP_LIST.length;
  openSheet({ title: 'ตรวจรายการซ้ำ', sub: `<span class="faint">${n ? `พบ ${n} คู่ที่น่าจะเป็นแขกคนเดียวกัน` : 'ไม่พบรายการที่น่าจะซ้ำ'}</span>`,
    body: n ? `<div class="timeline-log" style="margin-top:0">
        <div><b>จับคู่อย่างไร</b> รายการที่ยังไม่จัดห้อง กับรายการที่มีห้องแล้ว ชื่อเดียวกัน และวันเข้าตรงกันหรือห่างกันไม่เกิน 1 วัน</div>
        <div><b>กดรวมแล้วเกิดอะไร</b> เก็บรายการที่มีเลขจอง Booking.com ไว้ ย้ายห้อง สถานะ และเงินที่รับแล้วจากอีกรายการเข้ามา แล้วยกเลิกรายการที่ซ้ำ</div>
        <div><b>ไม่ได้ลบ</b> รายการที่ถูกยกเลิกยังอยู่ กู้คืนได้จากรายการจอง · ระบบไม่รวมอะไรเอง ต้องกดยืนยันทุกครั้ง</div>
      </div>
      ${sure > 1 && !isStaff() ? `<div class="notebox2 plain dup-bulk">มี <b>${sure}</b> คู่ที่ชื่อและวันเข้าตรงกันทุกตัว และฝั่งหนึ่งเป็นรายการที่ลงมือ <button class="btn sm" data-act="dup-merge-all" id="dupAll" data-label="รวมทั้ง ${sure} คู่">รวมทั้ง ${sure} คู่</button></div>` : ''}
      <div class="import-progress" id="dupProgress"></div>
      <div class="dup-list">${DUP_LIST.slice(0, DUP_PAGE).map(dupCard).join('')}</div>
      ${n > DUP_PAGE ? `<p class="faint" style="font-size:12px;margin-top:10px">แสดง ${DUP_PAGE} คู่แรกจาก ${n} คู่ · จัดการชุดนี้แล้วคู่ถัดไปจะขึ้นมาเอง</p>` : ''}`
      : `<div class="q-empty" style="padding:0">${ic('checkCircle')}ไม่พบแขกที่มีสองรายการในช่วงวันเดียวกัน</div>`,
    foot: `<button class="btn" data-act="close-sheet">ปิด</button>` });
}
async function doDupMerge(i){
  const p = DUP_LIST[i]; if (!p) return;
  const ok = await mergeDup(p);
  if (!ok) return;
  await afterAction(() => {}, `รวมรายการของ ${displayName(p.k)} แล้ว · ยกเลิกรายการที่ซ้ำ 1 รายการ`);
  openDups();
}
function doDupSkip(i){
  const p = DUP_LIST[i]; if (!p) return;
  const set = dupSkipped(); set.add(dupKey(p.u, p.k));
  try { localStorage.setItem(DUP_SKIP_KEY, JSON.stringify([...set].slice(-500))); } catch(_){}
  toast('จำไว้แล้วว่าคู่นี้ไม่ซ้ำ');
  openDups(); render();
}
async function doDupMergeAll(){
  if (isStaff()) return;
  const list = dupPairs().filter(p => p.sure);
  if (!list.length) return;
  const prog = $('dupProgress'), btn = $('dupAll'); if (btn) btn.disabled = true;
  let done = 0, fail = 0;
  for (const p of list) {
    if (await mergeDup(p)) done++; else fail++;
    if (prog) prog.innerHTML = `<div class="notebox2 plain">กำลังรวม… ${done + fail}/${list.length}</div>`;
    if (fail >= 3 && !done) break; // เน็ตหลุด/รหัสหมดอายุ: หยุด ไม่ไล่ยิงต่อ
  }
  await afterAction(() => {}, `รวมแล้ว ${done} คู่` + (fail ? ` · ไม่สำเร็จ ${fail}` : ''), fail > 0);
  openDups();
}

/* ---------- บัญชีทีมงาน (เจ้าของเท่านั้น): พนักงานแต่ละคนเข้าด้วยอีเมลและรหัสของตัวเอง ----------
   ทำไม: รหัสรวมตัวเดียวทั้งร้าน ทำให้ไม่รู้ว่าใครกด และคนลาออกต้องเปลี่ยนรหัสแล้วแจ้งทุกคนใหม่
   รหัสชั่วคราวแสดงครั้งเดียวตอนสร้าง/รีเซ็ต — ระบบไม่เก็บรหัสแบบอ่านกลับได้ จึงดูย้อนหลังไม่ได้ */
const ACCT_ROLES = [['staff', 'เจ้าหน้าที่', 'ทุกเมนูยกเว้นการเงิน'], ['assistant', 'ผู้ช่วยเจ้าหน้าที่', 'ดูได้เท่าเจ้าหน้าที่ แต่แก้ไขไม่ได้'], ['housekeeper', 'แม่บ้าน', 'เห็นเฉพาะห้องที่ต้องทำและแผนแม่บ้าน ไม่เห็นชื่อแขก']];
let ACCT = null, ACCT_TEMP = null;
async function openAccounts(){
  if (isStaff()) return;
  // รหัสชั่วคราวแสดงครั้งเดียว: เปิดหน้านี้ใหม่ต้องไม่เห็นรหัสของรอบก่อน
  ACCT_TEMP = null;
  openSheet({ title:'บัญชีทีมงาน', sub:'<span class="faint">กำลังโหลด…</span>', body:'<div class="q-empty" style="padding:0">กำลังโหลดรายชื่อ…</div>' });
  const r = await apiAuth({ action: 'users' });
  if (!r.ok) { openSheet({ title:'บัญชีทีมงาน', sub:'', body:`<div class="notebox2">${esc(authErr(r))}</div>` }); return; }
  ACCT = r.j; renderAccounts();
}
function acctMessage(t){
  return `เข้าหลังบ้าน House of Happiness\nลิงก์: ${location.origin}/admin/\nอีเมล: ${t.email}\nรหัสชั่วคราว: ${t.password}\nเข้าครั้งแรกระบบจะให้ตั้งรหัสใหม่ของตัวเอง`;
}
function renderAccounts(){
  const users = (ACCT && ACCT.users) || [], sh = (ACCT && ACCT.sharedStaff) || {};
  const row = u => {
    const state = !u.active ? ['ปิดอยู่', 'off'] : u.must_change ? ['ยังไม่ได้ตั้งรหัสของตัวเอง', 'wait'] : ['ใช้งานอยู่', 'on'];
    return `<div class="acct ${u.active ? '' : 'off'}" data-id="${u.id}">
      <div class="acct-h"><b>${esc(u.name)}</b><span class="pill plain ${state[1] === 'on' ? 'occ' : state[1] === 'wait' ? 'pend' : ''}">${state[0]}</span></div>
      <div class="acct-m">${esc(u.email)} · ${ROLE_LABEL[u.role] || esc(u.role)} · ${u.last_login ? 'เข้าล่าสุด ' + esc(fmtAt(u.last_login)) : 'ยังไม่เคยเข้า'}</div>
      <div class="acct-a"><button class="btn sm" data-act="acct-reset" data-id="${u.id}">ออกรหัสใหม่</button>${ACCT_ROLES.filter(r => r[0] !== u.role).map(r => `<button class="btn sm" data-act="acct-role" data-id="${u.id}" data-role="${r[0]}">เปลี่ยนเป็น${r[1]}</button>`).join('')}<button class="btn sm" data-act="acct-toggle" data-id="${u.id}" data-on="${u.active ? 1 : 0}">${u.active ? 'ปิดบัญชี' : 'เปิดบัญชี'}</button>${u.active ? '' : `<button class="btn sm ghost danger" data-act="acct-del" data-id="${u.id}">ลบ</button>`}</div>
    </div>`;
  };
  const temp = ACCT_TEMP ? `<div class="notebox2 acct-temp" role="status"><b>รหัสชั่วคราวของ ${esc(ACCT_TEMP.name)}</b> แสดงครั้งเดียว ปิดหน้านี้แล้วดูย้อนหลังไม่ได้
      <div class="f" style="margin-top:8px"><label for="acctMsg" class="sr-only">ข้อความส่งให้พนักงาน</label><textarea id="acctMsg" rows="5" readonly>${esc(acctMessage(ACCT_TEMP))}</textarea></div>
      <button class="btn sm primary" data-act="acct-copy" style="margin-top:8px">${ic('copy')}คัดลอกข้อความ</button></div>` : '';
  const shared = !sh.configured ? '' : `<div class="acct-shared notebox2 plain"><b>รหัสรวมของพนักงาน: ${sh.off ? 'ปิดแล้ว' : 'ยังใช้ได้'}</b><br>
      ${sh.off ? 'ตอนนี้พนักงานเข้าได้ด้วยบัญชีของตัวเองเท่านั้น' : 'ทุกคนที่รู้รหัสรวมยังเข้าได้ และระบบไม่รู้ว่าใครกด เมื่อทุกคนมีบัญชีของตัวเองแล้วควรปิด'}
      <div style="margin-top:8px"><button class="btn sm" data-act="acct-shared" data-off="${sh.off ? 0 : 1}" ${!sh.off && !users.some(u => u.active && !u.must_change) ? 'disabled title="ต้องมีอย่างน้อย 1 บัญชีที่ตั้งรหัสแล้ว"' : ''}>${sh.off ? 'เปิดรหัสรวมคืน' : 'ปิดรหัสรวม'}</button></div>
      ${!sh.off && !users.some(u => u.active && !u.must_change) ? '<div class="faint" style="font-size:12px;margin-top:6px">ปิดได้เมื่อมีอย่างน้อย 1 คนเข้าด้วยบัญชีของตัวเองและตั้งรหัสแล้ว</div>' : ''}</div>`;
  // บัญชีเจ้าของ: เจ้าของตั้งอีเมลและรหัสเอง (ระบบเก็บรหัสแบบอ่านกลับไม่ได้) · รหัสเจ้าของเดิมยังใช้ได้เสมอ ไว้กู้บัญชีเมื่อลืมรหัส
  const ow = ACCT && ACCT.owner, viaEmail = !!(ACCT && ACCT.viaEmail);
  const pwFields = `<div class="f"><label for="owPass">${ow ? 'รหัสผ่านใหม่ (เว้นว่าง = ไม่เปลี่ยน)' : 'รหัสผ่าน'}</label><input id="owPass" type="password" autocomplete="new-password" aria-describedby="owHelp"><span class="help" id="owHelp">อย่างน้อย 8 ตัว ตั้งเองและอย่าบอกใคร</span></div>
        <div class="f"><label for="owPass2">พิมพ์รหัสผ่านอีกครั้ง</label><input id="owPass2" type="password" autocomplete="new-password"></div>`;
  const owner = `<div class="acct-owner">
      <h3 class="acct-t" style="margin-top:0">บัญชีเจ้าของ</h3>
      <p class="acct-note">${ow ? `เข้าด้วยอีเมล <b>${esc(ow.email)}</b>${ow.last_login ? ' · เข้าล่าสุด ' + esc(fmtAt(ow.last_login)) : ' · ยังไม่เคยเข้าด้วยอีเมล'}` : 'ยังไม่ได้ตั้ง ตั้งอีเมลและรหัสของคุณ แล้วเข้าด้วยอีเมลได้เหมือนพนักงาน'}<br><span class="faint">รหัสเจ้าของเดิมยังใช้ได้เสมอ เก็บไว้ใช้เมื่อลืมรหัสผ่านนี้</span></p>
      <div class="f-stack">
        <div class="f"><label for="owEmail">อีเมลของเจ้าของ</label><input id="owEmail" type="email" inputmode="email" autocapitalize="none" spellcheck="false" autocomplete="off" value="${ow ? esc(ow.email) : ''}"></div>
        ${ow && viaEmail ? '<p class="faint" style="font-size:12px;margin:0">เปลี่ยนรหัสผ่าน: ปิดหน้านี้ แล้วกด "เปลี่ยนรหัสผ่าน" ในเมนู</p>' : pwFields}
        <button class="btn ${ow ? '' : 'primary'}" data-act="owner-save">${ow ? 'บันทึกบัญชีเจ้าของ' : 'ตั้งบัญชีเจ้าของ'}</button>
      </div>
    </div>
    <div class="acct-owner acct-master" style="margin-top:12px">
      <h3 class="acct-t" style="margin-top:0">รหัสเจ้าของ</h3>
      <p class="acct-note">รหัสที่ใช้เข้าโดยเว้นช่องอีเมล และใช้เข้ามาตั้งรหัสใหม่เมื่อลืมรหัสผ่านของบัญชีด้านบน · ${ACCT && ACCT.masterChanged ? 'ตอนนี้ใช้รหัสที่ตั้งในหน้านี้' : 'ตอนนี้ใช้รหัสที่ตั้งมาจากระบบ'}<br><span class="faint">เปลี่ยนแล้วรหัสเดิมใช้ไม่ได้ทันที จดรหัสใหม่เก็บไว้ในที่ปลอดภัย · ถ้าเคยใส่รหัสนี้เป็น ADMIN_KEY ใน Apps Script ต้องแก้ที่นั่นด้วย</span></p>
      <div class="f-stack">
        <div class="f"><label for="mpNew">รหัสเจ้าของใหม่</label><input id="mpNew" type="password" autocomplete="new-password" aria-describedby="mpHelp"><span class="help" id="mpHelp">อย่างน้อย 8 ตัว และต้องไม่เหมือนรหัสของพนักงาน</span></div>
        <div class="f"><label for="mpNew2">พิมพ์รหัสเจ้าของใหม่อีกครั้ง</label><input id="mpNew2" type="password" autocomplete="new-password"></div>
        <button class="btn" data-act="master-save">เปลี่ยนรหัสเจ้าของ</button>
      </div>
    </div>`;
  openSheet({ title:'บัญชีทีมงาน', sub:`<span class="faint">${users.length ? `${users.filter(u => u.active).length} บัญชีพนักงานที่เปิดอยู่` : 'ยังไม่มีบัญชีพนักงาน'}</span>`,
    body:`${temp}${owner}
      <h3 class="acct-t">พนักงาน</h3>
      <div class="acct-list">${users.length ? users.map(row).join('') : '<div class="q-empty" style="padding:0">ยังไม่มีบัญชีพนักงาน เพิ่มคนแรกด้านล่าง</div>'}</div>
      <h3 class="acct-t">เพิ่มพนักงาน</h3>
      <div class="f-stack">
        <div class="f"><label for="acName">ชื่อที่ใช้เรียก</label><input id="acName" maxlength="60" autocomplete="off"></div>
        <div class="f"><label for="acEmail">อีเมล</label><input id="acEmail" type="email" inputmode="email" autocapitalize="none" spellcheck="false" autocomplete="off"></div>
        ${ACCT_ROLES.length > 1 ? `<div class="f"><label for="acRole">บทบาท</label><select id="acRole">${ACCT_ROLES.map(([v, l, d]) => `<option value="${v}">${l} · ${d}</option>`).join('')}</select></div>` : ''}
        <button class="btn primary" data-act="acct-add">สร้างบัญชีและออกรหัสชั่วคราว</button>
        <p class="faint" style="font-size:12px;margin:0">ระบบไม่ส่งอีเมลให้พนักงาน คุณคัดลอกรหัสชั่วคราวไปส่งเองทาง LINE · พนักงานเข้าครั้งแรกแล้วต้องตั้งรหัสใหม่</p>
      </div>
      ${shared}` });
}
async function saveOwnerAccount(){
  const email = $('owEmail').value.trim().toLowerCase(), p1 = $('owPass') ? $('owPass').value : '', p2 = $('owPass2') ? $('owPass2').value : '';
  const had = !!(ACCT && ACCT.owner);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { toast('อีเมลไม่ถูกต้อง', true); $('owEmail').focus(); return; }
  if (!had && !p1) { toast('ตั้งรหัสผ่านด้วย', true); $('owPass').focus(); return; }
  if (p1 && p1.length < 8) { toast(AUTH_ERR['password-too-short'], true); $('owPass').focus(); return; }
  if (p1 !== p2) { toast('รหัสผ่านสองช่องไม่ตรงกัน', true); $('owPass2').focus(); return; }
  const r = await apiAuth(p1 ? { action: 'ownerset', email, password: p1 } : { action: 'ownerset', email });
  if (!r.ok) { toast(authErr(r), true); return; }
  await refreshAccounts(had ? 'บันทึกบัญชีเจ้าของแล้ว' : `ตั้งบัญชีเจ้าของแล้ว — ครั้งต่อไปเข้าด้วย ${email} กับรหัสที่ตั้ง`);
}
// เปลี่ยนรหัสเจ้าของ (รหัสหลัก): รหัสเดิมใช้ไม่ได้ทันที · ถ้าเครื่องนี้เข้าอยู่ด้วยรหัสเดิม เปลี่ยนกุญแจในเครื่องเป็นรหัสใหม่ให้เลย จะได้ไม่หลุดออก
async function saveMasterPassword(){
  const p1 = $('mpNew').value.trim(), p2 = $('mpNew2').value.trim();
  if (p1.length < 8) { toast(AUTH_ERR['password-too-short'], true); $('mpNew').focus(); return; }
  if (p1 !== p2) { toast('รหัสสองช่องไม่ตรงกัน', true); $('mpNew2').focus(); return; }
  const r = await apiAuth({ action: 'masterset', password: p1 });
  if (!r.ok) { toast(authErr(r), true); return; }
  if (r.j.rekey) { let remembered = false; try { remembered = !!localStorage.getItem(KEY_STORE); } catch(_){} saveKey(p1, remembered); }
  await refreshAccounts('เปลี่ยนรหัสเจ้าของแล้ว — รหัสเดิมใช้ไม่ได้อีก จดรหัสใหม่เก็บไว้');
}
async function addAccount(){
  const name = $('acName').value.trim(), email = $('acEmail').value.trim().toLowerCase(), role = $('acRole') ? $('acRole').value : ACCT_ROLES[0][0];
  if (!name) { toast('ใส่ชื่อก่อน', true); $('acName').focus(); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { toast('อีเมลไม่ถูกต้อง', true); $('acEmail').focus(); return; }
  const r = await apiAuth({ action: 'useradd', name, email, role });
  if (!r.ok) { toast(authErr(r), true); return; }
  ACCT_TEMP = { name, email, password: r.j.tempPassword };
  await refreshAccounts(`สร้างบัญชีของ ${name} แล้ว`);
}
async function refreshAccounts(msg, warn){
  const r = await apiAuth({ action: 'users' });
  if (r.ok) ACCT = r.j;
  renderAccounts();
  if (msg) toast(msg, warn);
}
async function setAccount(id, fields){
  const r = await apiAuth({ action: 'userset', id, fields });
  if (!r.ok) { toast(authErr(r), true); return; }
  ACCT_TEMP = null;
  await refreshAccounts('active' in fields ? (fields.active ? 'เปิดบัญชีแล้ว' : 'ปิดบัญชีแล้ว — เครื่องของคนนี้จะหลุดออกภายในครึ่งนาที') : 'role' in fields ? `เปลี่ยนบทบาทเป็น${ROLE_LABEL[fields.role]}แล้ว — คนนี้ต้องเข้าระบบใหม่` : 'บันทึกแล้ว');
}
async function resetAccount(id){
  const u = ((ACCT && ACCT.users) || []).find(x => x.id === id);
  const r = await apiAuth({ action: 'userreset', id });
  if (!r.ok) { toast(authErr(r), true); renderAccounts(); return; }
  ACCT_TEMP = { name: u ? u.name : '', email: u ? u.email : '', password: r.j.tempPassword };
  await refreshAccounts('ออกรหัสชั่วคราวใหม่แล้ว — รหัสเดิมใช้ไม่ได้');
}
async function deleteAccount(id){
  const r = await apiAuth({ action: 'userdel', id });
  if (!r.ok) { toast(authErr(r), true); renderAccounts(); return; }
  ACCT_TEMP = null;
  await refreshAccounts('ลบบัญชีแล้ว');
}
async function setSharedStaff(off){
  const r = await apiAuth({ action: 'sharedstaff', off });
  if (!r.ok) { toast(authErr(r), true); renderAccounts(); return; }
  await refreshAccounts(off ? 'ปิดรหัสรวมแล้ว — คนที่เข้าด้วยรหัสรวมจะหลุดออกภายในครึ่งนาที' : 'เปิดรหัสรวมคืนแล้ว');
}

/* ---------- การใช้งานของทีม (เจ้าของเท่านั้น) — นับจากการกดบันทึกใน audit_log ไม่นับการเปิดดู ---------- */
const TEAM_KIND = { checkin:'เช็คอิน', checkout:'เช็คเอาต์', assign:'จัด/ย้ายห้อง', clean:'แม่บ้าน', order:'รูมเซอร์วิส', add:'จองใหม่', noshow:'ไม่มา', pay:'รับเงิน', expense:'รายจ่าย', edit:'แก้ข้อมูล' };
function teamStats(){
  const a = DATA && DATA.activity;
  if (isStaff() || !a || !Array.isArray(a.rows)) return null;
  const rows = a.rows, sum = f => rows.filter(f).reduce((n,x) => n + (Number(x.n)||0), 0);
  const from7 = addDays(TODAY, -6), from14 = addDays(TODAY, -13);
  // พนักงาน = ทุกคนที่ไม่ใช่เจ้าของ (รวมแม่บ้าน)
  const staffRows = rows.filter(x => x.actor !== 'admin');
  return {
    a, rows,
    staff7: sum(x => x.actor !== 'admin' && x.day >= from7),
    staff30: sum(x => x.actor !== 'admin'),
    owner30: sum(x => x.actor === 'admin'),
    staffLast: staffRows.map(x => x.last).filter(Boolean).sort().pop() || '',
    staffDays14: new Set(staffRows.filter(x => x.day >= from14).map(x => x.day)).size,
  };
}
function teamNote(){
  const t = teamStats(); if (!t) return '';
  const btn = `<button data-act="team">ดูการใช้งานทีม</button>`;
  if (!t.staffLast) return `<div class="notebox2">👥 ยังไม่พบงานที่พนักงานกดบันทึกในหลังบ้าน ${t.a.days} วันล่าสุด ${btn}</div>`;
  const ago = Math.floor((Date.now() - new Date(t.staffLast).getTime()) / 86400000);
  return `<div class="notebox2 ${ago >= 2 ? '' : 'plain'}">👥 พนักงานบันทึกงานล่าสุด ${esc(fmtAt(t.staffLast))}${ago >= 2 ? ` (${ago} วันก่อน)` : ''} · 7 วัน ${t.staff7} ครั้ง ${btn}</div>`;
}
function openTeam(){
  const t = teamStats();
  if (!t) { toast('ยังไม่มีข้อมูลการใช้งาน (ต้องใช้ฐานข้อมูล และเข้าด้วยรหัสเจ้าของ)', true); return; }
  const byDay = {};
  const side = x => x.actor === 'admin' ? 'admin' : 'staff';
  t.rows.forEach(x => { const d = byDay[x.day] || (byDay[x.day] = { staff:0, admin:0, kinds:{} }); d[side(x)] = (d[side(x)]||0) + x.n; if (side(x) === 'staff') d.kinds[x.kind] = (d.kinds[x.kind]||0) + x.n; });
  const days = Array.from({ length: 14 }, (_, i) => addDays(TODAY, -i));
  const max = Math.max(1, ...days.map(d => (byDay[d] || {}).staff || 0));
  const dayRows = days.map(d => {
    const v = byDay[d] || { staff:0, admin:0, kinds:{} };
    const kinds = Object.entries(v.kinds).sort((a,b) => b[1]-a[1]).map(([k,n]) => `${TEAM_KIND[k]||k} ${n}`).join(' · ');
    return `<div class="team-day ${d===TODAY?'today':''}"><span>${TH_DOW_AB[dow(d)]} ${fmtD(d)}</span><span class="tbar" aria-hidden="true"><i style="width:${Math.round((v.staff||0)/max*100)}%"></i></span><span class="n ${v.staff?'':'zero'}">${v.staff||0}</span><span class="n ${v.admin?'':'zero'}">${v.admin||0}</span>${kinds ? `<span class="kinds">${esc(kinds)}</span>` : ''}</div>`;
  }).join('');
  const kindTot = {};
  t.rows.forEach(x => { const k = kindTot[x.kind] || (kindTot[x.kind] = { staff:0, admin:0 }); k[side(x)] = (k[side(x)]||0) + x.n; });
  // รายคน: มีเฉพาะงานที่กดจากบัญชีของตัวเอง (รหัสรวมไม่รู้ว่าใครกด จึงรวมอยู่ในแถว "รหัสรวม")
  const from7 = addDays(TODAY, -6), people = {};
  t.rows.filter(x => x.actor !== 'admin').forEach(x => { const p = people[x.who || ''] || (people[x.who || ''] = { n7:0, n30:0, last:'' }); p.n30 += x.n; if (x.day >= from7) p.n7 += x.n; if (x.last > p.last) p.last = x.last; });
  const peopleRows = Object.keys(people).sort((a, b) => people[b].n30 - people[a].n30).map(w => `<tr><td>${w ? esc(w) : '<span class="faint">รหัสรวม (ไม่รู้ว่าใคร)</span>'}</td><td>${people[w].n7}</td><td>${people[w].n30}</td><td>${people[w].last ? esc(fmtAt(people[w].last)) : '—'}</td></tr>`).join('');
  const kindRows = Object.keys(TEAM_KIND).filter(k => kindTot[k]).map(k => `<tr><td>${TEAM_KIND[k]}</td><td>${kindTot[k].staff||0}</td><td>${kindTot[k].admin||0}</td></tr>`).join('');
  const q = todayQueue();
  const dirtyOld = q.dirty.length;
  const gaps = [
    q.late.length ? `เลยวันเข้าแต่ยังไม่กดเช็คอิน ${q.late.length} รายการ` : '',
    q.overdue.length ? `เลยวันออกแต่ยังไม่กดเช็คเอาต์ ${q.overdue.length} รายการ` : '',
    dirtyOld ? `ห้องรอทำความสะอาด ${dirtyOld} ห้อง` : '',
  ].filter(Boolean);
  openSheet({ title:'การใช้งานของทีม', sub:`${t.a.days} วันล่าสุด · นับเฉพาะการกดบันทึก`, body:`
    <div class="team-stats"><div><b>${t.staff7}</b><span>งานที่พนักงานบันทึก 7 วัน</span></div><div><b>${t.staffDays14}/14</b><span>วันที่พนักงานใช้ระบบ</span></div><div><b>${t.staffLast ? esc(fmtAt(t.staffLast)) : '—'}</b><span>พนักงานบันทึกล่าสุด</span></div></div>
    ${Object.keys(people).some(w => w) ? `<h3 style="margin:18px 0 0;font-size:var(--fs-sm)">รายคน</h3><table class="team-kinds team-people"><thead><tr><th>ชื่อ</th><th>7 วัน</th><th>${t.a.days} วัน</th><th>ล่าสุด</th></tr></thead><tbody>${peopleRows}</tbody></table>` : ''}
    <h3 style="margin:18px 0 0;font-size:var(--fs-sm)">14 วันล่าสุด</h3>
    <div class="team-days"><div class="team-day head"><span>วัน</span><span></span><span class="n">พนักงาน</span><span class="n">เจ้าของ</span></div>${dayRows}</div>
    <h3 style="margin:18px 0 0;font-size:var(--fs-sm)">ประเภทงาน (${t.a.days} วัน)</h3>
    ${kindRows ? `<table class="team-kinds"><thead><tr><th>งาน</th><th>พนักงาน</th><th>เจ้าของ</th></tr></thead><tbody>${kindRows}</tbody></table>` : `<div class="faint" style="margin-top:6px">ยังไม่มีงานที่บันทึก</div>`}
    <div class="notebox2 ${gaps.length ? '' : 'plain'}" style="margin-top:16px">${gaps.length ? `<b>งานที่ยังค้างในระบบตอนนี้</b><br>${gaps.map(esc).join('<br>')}<br><span class="faint">ถ้าแขกเข้า-ออกจริงแล้ว แปลว่าพนักงานยังไม่ได้กดในหลังบ้าน</span>` : 'ไม่มีงานค้างในระบบตอนนี้'}</div>
    <p class="faint" style="font-size:12px;margin-top:12px">นับทุกครั้งที่กดบันทึก เช่น เช็คอิน จัดห้อง แม่บ้าน รูมเซอร์วิส ไม่นับการเปิดดูเฉย ๆ${t.a.since ? ` · ประวัติเริ่มเก็บ ${esc(fmtAt(t.a.since))}` : ''}</p>` });
}

/* ---------- Export CSV (มี BOM เปิดใน Excel ภาษาไทยไม่เพี้ยน + กัน formula injection) ---------- */
function safeCsvCell(v){
  let s = String(v == null ? '' : v);
  // ตัวเลขติดลบล้วน ๆ (เช่น คงเหลือ -4200) ไม่ใช่สูตร — ใส่ ' นำหน้าแล้ว Excel จะมองเป็นข้อความ รวมยอดไม่ได้
  if (/^[\t\r ]*[=+\-@]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function dlCSV(name, header, lines){
  const csv = '\uFEFF' + [header].concat(lines).map(row => row.map(safeCsvCell).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function exportBookingsCSV(){
  const rows = bkFiltered();
  if(!rows.length){ toast('ไม่มีรายการให้ดาวน์โหลด', true); return; }
  dlCSV(`bookings-${TODAY}.csv`,
    ['เช็คอิน','เช็คเอาต์','คืน','ห้อง','ชื่อผู้เข้าพัก','เบอร์โทร','ช่องทาง','หมายเลขจอง','ยอด(บาท)','สถานะ','หมายเหตุ'],
    rows.map(b => [b.checkin||'', b.checkout||'', isYMD(b.checkout)?nightsOf(b):'', b.room_no||'', b.name||'', b.phone||'', b.source||'', b.id||'', String(b.amount||'').replace(/,/g,''), b.status||'', b.note||'']));
  toast(`ดาวน์โหลด ${rows.length} รายการแล้ว`);
}
function exportExpensesCSV(){
  const ym = state.expMonth || TODAY.slice(0,7);
  const exps = (DATA.expenses||[]).filter(x => String(x.date||'').startsWith(ym)).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  if(!exps.length){ toast('เดือนนี้ยังไม่มีรายจ่าย', true); return; }
  dlCSV(`expenses-${ym}.csv`, ['วันที่','หมวด','จ่ายให้','วิธีจ่าย','จำนวน(บาท)','หมายเหตุ'],
    exps.map(x => [x.date||'', x.category||'', x.vendor||'', x.method||'', String(x.amount||'').replace(/,/g,''), x.note||'']));
  toast(`ดาวน์โหลดรายจ่าย ${exps.length} รายการแล้ว`);
}
function exportSummaryCSV(){
  const ym = state.expMonth || TODAY.slice(0,7);
  const bookings = BOOKINGS.filter(b => isRevenue(b) && String(b.checkin||'').startsWith(ym));
  const exps = (DATA.expenses||[]).filter(x => String(x.date||'').startsWith(ym));
  // ตัวเลขต้องตรงกับหน้า "รายรับ-รายจ่าย": รายรับ = ห้องพัก (ตามเดือนเช็คอิน) + รูมเซอร์วิส
  const roomInc = bookings.reduce((s,b)=>s+bahtNum(b.amount),0);
  const rsInc = rsIncome(ym), revenue = roomInc + rsInc;
  const expenseTotal = exps.reduce((s,x)=>s+bahtNum(x.amount),0);
  const nights = bookings.reduce((s,b)=>s+(isYMD(b.checkout)?nightsOf(b):0),0);
  const ms = monthStats(ym);
  const byCategory = {};
  exps.forEach(x => { const c = x.category || 'อื่นๆ'; byCategory[c] = (byCategory[c]||0) + bahtNum(x.amount); });
  dlCSV(`monthly-summary-${ym}.csv`, ['รายการ','จำนวน','ยอด(บาท)'], [
    ['เดือน', fmtMonth(ym), ''],
    ['จำนวนการจอง', bookings.length, ''],
    ['คืนรวมของการจองที่เช็คอินเดือนนี้', nights, ''],
    ['คืนที่มีแขกพักในเดือนนี้ (ตามปฏิทิน)', ms.nights, ''],
    ['อัตราเข้าพัก (%)', ms.occ, ''],
    ['รายรับห้องพัก (ตามเดือนเช็คอิน)', '', roomInc],
    ['รายรับรูมเซอร์วิส', '', rsInc],
    ['รายรับรวม', '', revenue],
    ['รายจ่าย', '', expenseTotal],
    ['คงเหลือ (กำไรขั้นต้น)', '', revenue - expenseTotal],
    ...Object.entries(byCategory).sort((a,b)=>b[1]-a[1]).map(([c,a]) => [`รายจ่าย: ${c}`, '', a]),
  ]);
  toast('ดาวน์โหลดสรุปเดือนแล้ว');
}

/* ---------- นำเข้าไฟล์ Booking.com Extranet (.xlsx/.csv) — logic เดิม ---------- */
function parseCSV(text){
  text = text.replace(/^\uFEFF/, '');
  const firstLine = text.slice(0, text.indexOf('\n') + 1 || text.length);
  const delim = [',', ';', '\t'].map(d => [d, (firstLine.match(new RegExp('\\' + d, 'g')) || []).length]).sort((a,b) => b[1]-a[1])[0][0];
  const rows = [];
  let cur = [''], inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i+1] === '"') { cur[cur.length-1] += '"'; i++; } else inQ = false; }
      else cur[cur.length-1] += c;
    } else if (c === '"') inQ = true;
    else if (c === delim) cur.push('');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i+1] === '\n') i++;
      if (cur.length > 1 || cur[0] !== '') rows.push(cur);
      cur = [''];
    } else cur[cur.length-1] += c;
  }
  if (cur.length > 1 || cur[0] !== '') rows.push(cur);
  return rows;
}
function normDate(s){
  s = String(s||'').trim().split(' ')[0];
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return s;
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) return `${m[3]}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`;
  return '';
}
const digitsOf = v => String(v||'').replace(/\D/g, '');
function findImportCols(header){
  const H = header.map(h => String(h||'').toLowerCase());
  const find = re => H.findIndex(h => re.test(h));
  return {
    resno:    find(/book.?number|reservation.?number|เลขที่การจอง|หมายเลขการจอง|หมายเลขที่พัก|เลขอ้างอิง/),
    checkin:  find(/check.?-?in|arrival|เช็ค.?อิน|วันเข้าพัก/),
    checkout: find(/check.?-?out|departure|เช็ค.?เอ|วันออก/),
    name:     find(/guest.?name|booker|ชื่อผู้เข้าพัก|ชื่อลูกค้า|^ชื่อ/),
    // ไฟล์ Extranet จริง (ธ.ค. 2569) มีคอลัมน์ "Booked by" แยก และบางแถวช่อง "Guest name(s)" ว่าง → ใช้ชื่อผู้จองแทน
    booker:   find(/booked.?by|ชื่อผู้จอง|ผู้ทำการจอง/),
    status:   find(/^status|สถานะ/),
    price:    find(/^price|total.?(price|amount)|ราคา|ยอดรวม/),
    // คอลัมน์สถานะการชำระ (Payment status / Paid) — ถ้าแขกจ่ายผ่าน Booking.com แล้ว จะได้ไม่ค้างอยู่ใน "ค้างชำระ"
    pay:      find(/payment.?status|^paid|สถานะการชำระ|การชำระเงิน|ชำระเงิน/),
    // ใช้ตอนสร้างรายการใหม่ที่ไม่อยู่ในระบบ (อีเมลตกหล่น) — ไม่มีคอลัมน์ก็ข้ามได้
    rooms:    find(/^rooms?$|จำนวนห้อง/),
    persons:  find(/^persons?$|^people$|^adults?$|จำนวนผู้เข้าพัก|^ผู้เข้าพัก$/),
    unit:     find(/unit.?type|room.?type|ประเภทห้อง|ประเภทที่พัก/),
    phone:    find(/phone|โทรศัพท์|เบอร์/),
  };
}
const IMPORT_CANCEL_RE = /cancel|ยกเลิก/i, IMPORT_NOSHOW_RE = /no.?show|ไม่มา/i;
const importPaid = pv => /paid|fully|ชำระแล้ว|จ่ายแล้ว|virtual.?card|payments? (by|via) booking/i.test(pv) && !/not.?paid|unpaid|ยังไม่|pay.?at/i.test(pv);
let _xlsxPromise = null;
function loadXLSX(){
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (_xlsxPromise) return _xlsxPromise;
  _xlsxPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/assets/xlsx.core.min.js';
    s.onload = () => window.XLSX ? resolve(window.XLSX) : reject(new Error('โหลดตัวอ่าน Excel ไม่สำเร็จ'));
    s.onerror = () => { _xlsxPromise = null; reject(new Error('โหลดตัวอ่าน Excel ไม่ได้ — ตรวจอินเทอร์เน็ต')); };
    document.head.appendChild(s);
  });
  return _xlsxPromise;
}
async function readSpreadsheet(file){
  const XLSX = await loadXLSX();
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false, blankrows: false });
}
function openImport(){
  const li = localStorage.getItem(LAST_IMPORT);
  openSheet({ title:'นำเข้าไฟล์ Booking.com', sub:`<span class="faint">Extranet → Reservations → Download (.xlsx / .csv)</span>`,
    body:`<button class="dropzone" data-act="pick-file" style="width:100%">${ic('file')}<div style="margin-top:6px;font-weight:500;color:var(--ink)">แตะเพื่อเลือกไฟล์ หรือลากมาวาง</div><div style="font-size:12px;margin-top:2px">รองรับ .xlsx และ .csv</div></button>
    <h4 style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3);margin:18px 0 6px">ระบบจะทำอะไรบ้าง</h4>
    <div class="timeline-log" style="margin-top:0"><div><b>จับคู่เลขจอง</b> รายการที่มีอยู่แล้วจะอัปเดตชื่อ/วัน/ยอด ไม่สร้างซ้ำ</div><div><b>เติมข้อมูลที่ขาด</b> รายการ "รอเติมชื่อจาก Pulse" ที่เลขตรงกันจะถูกเติมให้อัตโนมัติ</div><div><b>เพิ่มรายการที่อีเมลตกหล่น</b> เลขจองที่ยังไม่อยู่ในระบบจะถูกสร้างใหม่ (ข้ามรายการที่ยกเลิก)</div><div><b>รายงานก่อนบันทึก</b> แสดงจำนวนที่จะอัปเดตและเพิ่มใหม่ให้ตรวจก่อนกดยืนยัน</div></div>
    <div class="notebox" style="margin-top:14px">นำเข้าครั้งล่าสุด: ${isYMD(li) ? fmtDY(li) + (relDay(li)?` (${relDay(li)})`:'') : 'ยังไม่เคยนำเข้า'}</div>
    ${(() => { const n = BOOKINGS.filter(undated).length; return n && !isStaff() ? `<div class="notebox2 plain" style="margin-top:10px">ยังมี ${n} รายการที่ไม่มีวันที่ — นำเข้าไฟล์ก่อน แล้วรายการเก่าที่เหลือ <button data-act="archive-open">เก็บถาวร…</button></div>` : ''; })()}
    <div class="import-progress" id="importProgress"></div>`,
    foot:`<button class="btn primary" data-act="pick-file">เลือกไฟล์…</button><button class="btn" data-act="close-sheet">ปิด</button>` });
}
let importJobs = null;
async function handleImportFile(file){
  if (!file || !DATA) return;
  if (DATA.demo) { toast('โหมดตัวอย่าง — เชื่อมชีตจริงก่อนจึงนำเข้าได้', true); return; }
  let rows;
  try {
    if (/\.xlsx?$/i.test(file.name)) { toast('กำลังอ่านไฟล์ Excel…'); rows = await readSpreadsheet(file); }
    else rows = parseCSV(await file.text());
  } catch (e) { toast('อ่านไฟล์ไม่สำเร็จ: ' + ((e && e.message) || e), true); return; }
  if (!rows || rows.length < 2) { toast('อ่านไฟล์ไม่ได้ — ต้องเป็นไฟล์รายการจองจาก Extranet', true); return; }
  const cols = findImportCols(rows[0]);
  if (cols.resno < 0 || cols.checkin < 0 || cols.checkout < 0) { toast('ไม่รู้จักหัวตารางของไฟล์นี้ — ส่งไฟล์ให้ผู้ดูแลระบบปรับตัวอ่านได้', true); return; }
  const byDigits = {};
  BOOKINGS.forEach(b => { const d = digitsOf(b.id); if (d.length >= 6) byDigits[d] = b; });
  const cell = (r, k) => cols[k] >= 0 ? String(r[cols[k]] == null ? '' : r[cols[k]]).trim() : '';
  // ชื่อแขก: ช่อง Guest name ก่อน · ว่างแล้วใช้ "Booked by" ซึ่ง Extranet เขียนแบบ "นามสกุล, ชื่อ" → กลับเป็น "ชื่อ นามสกุล"
  const guestName = r => { const g = cell(r, 'name'); if (g || cols.booker < 0 || cols.booker === cols.name) return g; const b = cell(r, 'booker'), m = b.match(/^([^,]+),\s*([^,]+)$/); return m ? `${m[2].trim()} ${m[1].trim()}` : b; };
  // รายการในไฟล์ที่จะมาพัก/พักแล้ว: ออกแล้ว = เช็คเอาต์แล้ว (เป็นประวัติ) · ยังไม่ออก = ยืนยันแล้ว (พนักงานเช็คอินตามปกติ)
  const stayStatus = co => co <= TODAY ? 'เช็คเอาต์แล้ว' : 'ยืนยันแล้ว';
  const jobs = [], seen = new Set();
  let updates = 0, creates = 0, skipCancel = 0, skipNoDates = 0;
  for (const r of rows.slice(1)) {
    const resno = digitsOf(r[cols.resno]);
    if (resno.length < 6 || seen.has(resno)) continue;
    seen.add(resno);
    const ci = normDate(r[cols.checkin]), co = normDate(r[cols.checkout]);
    const st = cell(r, 'status'), cancelled = IMPORT_CANCEL_RE.test(st), noShow = IMPORT_NOSHOW_RE.test(st);
    const b = byDigits[resno];
    if (!b) {
      // อีเมลจองตกหล่น → สร้างรายการใหม่ด้วยเลขแบบเดียวกับ Apps Script (BDC-เลขจอง) อีเมลมาทีหลังก็ไม่ซ้ำ
      if (cancelled || noShow) { skipCancel++; continue; }
      if (!ci || !co || co <= ci) { skipNoDates++; continue; }
      const unit = cell(r, 'unit'), amt = cell(r, 'price').replace(/[^\d.]/g, ''), persons = digitsOf(cell(r, 'persons')), nRooms = digitsOf(cell(r, 'rooms'));
      const body = { action: 'add', id: 'BDC-' + resno, source: 'Booking.com', name: guestName(r), checkin: ci, checkout: co,
        status: stayStatus(co), guests: persons, rooms: nRooms && Number(nRooms) > 0 ? nRooms : '1', phone: cell(r, 'phone'), room_no: '',
        note: [unit ? `ประเภทห้อง: ${unit}` : '', `นำเข้าจากไฟล์ Extranet ${TODAY}`].filter(Boolean).join(' | ') };
      if (!isStaff()) { if (amt) body.amount = Math.round(Number(amt)).toLocaleString(); if (cols.pay >= 0 && importPaid(cell(r, 'pay'))) body.pay_status = 'จ่ายผ่าน Booking'; }
      jobs.push({ create: true, id: body.id, body });
      creates++;
      continue;
    }
    const fields = {};
    if (ci && b.checkin !== ci) fields.checkin = ci;
    if (co && b.checkout !== co) fields.checkout = co;
    if (cols.name >= 0 || cols.booker >= 0) { const nm = guestName(r); if (nm && !String(b.name||'').trim()) fields.name = nm; }
    if (cols.price >= 0 && !isStaff()) {
      const amt = cell(r, 'price').replace(/[^\d.]/g, '');
      if (amt && !String(b.amount||'').trim()) fields.amount = Math.round(Number(amt)).toLocaleString();
    }
    if (cols.persons >= 0) { const g = digitsOf(cell(r, 'persons')); if (g && !String(b.guests||'').trim()) fields.guests = g; }
    if (cols.phone >= 0) { const ph = cell(r, 'phone'); if (ph && !String(b.phone||'').trim()) fields.phone = ph; }
    const willCi = fields.checkin || b.checkin, willCo = fields.checkout || b.checkout;
    const willHaveDates = isYMD(willCi) && isYMD(willCo);
    if (cancelled && !/ยกเลิก|cancel/i.test(String(b.status||''))) fields.status = 'ยกเลิก';
    else if (noShow && !isCancelled(b) && !isInhouse(b) && !isCheckedOut(b)) fields.status = 'ไม่มา';
    // เก็บถาวรไว้เพราะไม่มีวันที่ แต่ไฟล์บอกวันแล้ว = การจองจริง → ฟื้นกลับ
    else if (!cancelled && willHaveDates && isArchived(b)) fields.status = stayStatus(willCo);
    // "รอเติมชื่อจาก Pulse" ที่ไฟล์เติมครบแล้ว → ยืนยันแล้ว (หรือเช็คเอาต์แล้วถ้าพ้นวันออก)
    else if (!cancelled && willHaveDates && /รอเติม/.test(String(b.status||'')) && (fields.name || String(b.name||'').trim())) fields.status = stayStatus(willCo);
    // แขก Booking.com ที่ไฟล์บอกว่าจ่ายแล้ว (Payments by Booking / virtual card / fully paid) → ตั้ง "จ่ายผ่าน Booking" ให้เอง (เฉพาะที่ยังไม่มีสถานะชำระ)
    if (cols.pay >= 0 && !isStaff() && !isDirect(b)) {
      if (importPaid(cell(r, 'pay')) && ['unpaid','none'].includes(payState(b)) && !String(b.pay_status||'').trim()) fields.pay_status = 'จ่ายผ่าน Booking';
    }
    if (willHaveDates && /อ่านวันที่จากอีเมลไม่ได้/.test(String(b.note||''))) fields.note = stripWarn(b.note);
    if (Object.keys(fields).length) { jobs.push({ id: b.id, fields }); updates++; }
  }
  const skipped = [skipCancel ? `ยกเลิก/ไม่มา ${skipCancel}` : '', skipNoDates ? `ไม่มีวันที่ ${skipNoDates}` : ''].filter(Boolean).join(' · ');
  if (!jobs.length) {
    localStorage.setItem(LAST_IMPORT, TODAY);
    render();
    toast(`ข้อมูลตรงกันหมดแล้ว ไม่มีอะไรต้องอัปเดต${skipped ? ` (ข้ามรายการใหม่: ${skipped})` : ''}`);
    return;
  }
  importJobs = jobs;
  const p = $('importProgress');
  const what = [updates ? `อัปเดต <b>${updates}</b>` : '', creates ? `เพิ่มใหม่ <b>${creates}</b>` : ''].filter(Boolean).join(' · ');
  if (p) p.innerHTML = `<div class="notebox2">พบ ${what} รายการ${skipped ? ` (ข้ามรายการใหม่: ${skipped})` : ''} · ใช้เวลาประมาณ ${Math.ceil(jobs.length*1.5)} วินาที<div style="margin-top:8px"><button class="btn primary sm" data-act="run-import">เริ่มนำเข้า ${jobs.length} รายการ</button></div></div>`;
  else toast(`พบ ${jobs.length} รายการที่จะนำเข้า — เปิดหน้านำเข้าเพื่อยืนยัน`, true);
}
async function runImport(){
  const jobs = importJobs || [];
  if (!jobs.length) return;
  importJobs = null;
  const p = $('importProgress');
  let upd = 0, add = 0, fail = 0;
  for (const j of jobs) {
    const r1 = j.create ? await apiUpdate(j.body) : await apiUpdate({ action: 'update', id: j.id, fields: j.fields });
    if (!r1) fail++; else if (j.create) add++; else upd++;
    if (p) p.innerHTML = `<div class="notebox2 plain">กำลังนำเข้า… ${upd+add+fail}/${jobs.length}</div>`;
  }
  if (upd + add) localStorage.setItem(LAST_IMPORT, TODAY);
  closeSheet();
  await reload();
  toast(`นำเข้าเสร็จ: อัปเดต ${upd} · เพิ่มใหม่ ${add} รายการ` + (fail ? ` · ล้มเหลว ${fail}` : ''));
}

/* ---------- ลากแถบบนไทม์ไลน์ (desktop): ขึ้น-ลง = ย้ายห้อง · ขอบขวา = เลื่อนวันออก ---------- */
let tlDrag = null, suppressTlClick = false;
const dragTag = document.createElement('div');
dragTag.className = 'drag-tag';
document.body.appendChild(dragTag);
function clearDropRows(){ document.querySelectorAll('.tl-row.droptarget').forEach(el => el.classList.remove('droptarget')); }
function endTlDrag(e, cancelled){
  if (!tlDrag) return;
  const d = tlDrag;
  tlDrag = null;
  d.bar.classList.remove('dragging');
  d.bar.style.pointerEvents = '';
  dragTag.style.display = 'none';
  clearDropRows();
  if (!d.moved || cancelled) return;
  suppressTlClick = true;
  setTimeout(() => { suppressTlClick = false; }, 250);
  if (!d.target) return;
  if (d.mode === 'move') {
    if (String(d.target) === String(d.b.room_no||'')) return;
    if (!roomFreeFor(d.target, d.b.checkin, effCheckout(d.b), d.b.id)) { toast(`ห้อง ${roomLabel(d.target)} ไม่ว่างช่วงนั้น`, true); return; }
    state.assign = d.b.id;
    doAssign(d.target); // ใช้เส้นทางเดียวกับโหมดจัดห้อง (payload + roomclean ห้องเดิม)
  } else {
    const co = d.target, was = effCheckout(d.b);
    if (co === was) return;
    if (!(co > d.b.checkin)) { toast('วันออกต้องอยู่หลังวันเช็คอิน', true); return; }
    if (String(d.b.room_no||'').trim() && !roomFreeFor(d.b.room_no, d.b.checkin, co, d.b.id)) { toast(`ห้อง ${roomLabel(d.b.room_no)} มีแขกจองต่อช่วงนั้น`, true); return; }
    (async () => {
      const r1 = await apiUpdate({ action: 'update', id: d.b.id, fields: { checkout: co } });
      if (r1) await afterAction(() => { d.b.checkout = co; }, `เลื่อนวันออกของ ${displayName(d.b)} จาก ${fmtD(was)} เป็น ${fmtDY(co)}`);
    })();
  }
}
function initTlDrag(){
  const wrap = $('tl');
  wrap.addEventListener('pointerdown', e => {
    if (innerWidth < 900 || e.button !== 0 || isRO()) return;
    const bar = e.target.closest('.bar');
    if (!bar) return;
    const b = bookingById(bar.dataset.id);
    if (!b || isCheckedOut(b)) return;
    const r = bar.getBoundingClientRect();
    tlDrag = { bar, b, mode: e.clientX > r.right - 14 ? 'resize' : 'move', x0: e.clientX, y0: e.clientY, moved: false, target: null };
    try { bar.setPointerCapture(e.pointerId); } catch(_){}
  });
  wrap.addEventListener('pointermove', e => {
    if (!tlDrag) {
      if (innerWidth < 900) return;
      const bar = e.target.closest('.bar');
      if (bar) { const r = bar.getBoundingClientRect(); bar.style.cursor = e.clientX > r.right - 14 ? 'ew-resize' : 'grab'; }
      return;
    }
    if (!tlDrag.moved) {
      if (Math.hypot(e.clientX - tlDrag.x0, e.clientY - tlDrag.y0) < 6) return;
      tlDrag.moved = true;
      tlDrag.bar.classList.add('dragging');
      tlDrag.bar.style.pointerEvents = 'none'; // ให้ elementFromPoint ทะลุไปเจอแถวข้างใต้
    }
    dragTag.style.display = 'block';
    dragTag.style.left = (e.clientX + 14) + 'px';
    dragTag.style.top = (e.clientY + 16) + 'px';
    clearDropRows();
    if (tlDrag.mode === 'move') {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const row = el && el.closest ? el.closest('.tl-row') : null;
      if (!row || !row.dataset.rowno) { tlDrag.target = null; dragTag.textContent = '—'; return; }
      tlDrag.target = row.dataset.rowno;
      row.classList.add('droptarget');
      dragTag.textContent = 'ย้ายไปห้อง ' + roomLabel(tlDrag.target);
    } else {
      // นับเป็น "ลากไปกี่ช่องวัน" จากจุดที่จับ — เดิมคิดจากตำแหน่งเมาส์ในราง แต่ขอบขวาของแถบอยู่กลางช่องวันออก
      // จับขอบแล้วขยับแค่ 6px วันออกก็เลื่อนไป 1 วันและบันทึกทันที ตอนนี้ต้องลากเกินครึ่งช่องถึงจะเปลี่ยนวัน
      const cell = Number($('tl').dataset.cell) || 96;
      const delta = Math.round((e.clientX - tlDrag.x0) / cell);
      const cur = effCheckout(tlDrag.b), co = addDays(cur, delta);
      if (!delta) { tlDrag.target = null; dragTag.textContent = `ออก ${fmtDY(cur)} (วันเดิม) · ลากต่อเพื่อเปลี่ยน`; }
      else if (co > tlDrag.b.checkin) { tlDrag.target = co; const n = diffDays(tlDrag.b.checkin, co); dragTag.textContent = `ออก ${fmtDY(co)} (${n} คืน) · เดิม ${fmtD(cur)}`; }
      else { tlDrag.target = null; dragTag.textContent = 'ต้องอยู่หลังวันเช็คอิน'; }
    }
  });
  wrap.addEventListener('pointerup', e => endTlDrag(e, false));
  wrap.addEventListener('pointercancel', e => endTlDrag(e, true));
}

/* ---------- events (delegation แบบต้นแบบ) ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if(!el) return;
  const act = el.dataset.act, id = el.dataset.id, no = el.dataset.no;
  if (isRO() && RO_ACTS.includes(act)) { e.stopPropagation(); toast(RO_MSG); return; }
  if(act==='open-booking'){ if(suppressTlClick || isHK()) return; e.stopPropagation(); openBooking(id); }
  else if(act==='open-room'){ e.stopPropagation(); openRoom(no); }
  else if(act==='checkin') doCheckIn(id);
  else if(act==='clean-checkin'){ e.stopPropagation(); if(el.disabled) return; el.disabled = true; doCleanCheckIn(id).finally(() => { if(el.isConnected) el.disabled = false; }); }
  else if(act==='checkout') doCheckOut(id);
  else if(act==='confirm-open'){ e.stopPropagation(); openConfirm(id); }
  else if(act==='confirm-save') once('confirm-save:'+id, () => saveConfirm(id));
  else if(act==='cancel'){ if(el.dataset.armed){ doCancel(id); } else { el.dataset.armed='1'; el.textContent='แตะอีกครั้งเพื่อยืนยันการยกเลิก'; el.classList.add('armed'); setTimeout(()=>{ if(el.isConnected){ delete el.dataset.armed; el.textContent = el.dataset.label || 'ยกเลิกการจอง'; el.classList.remove('armed'); } }, 4000); } }
  else if(act==='restore') doRestore(id);
  else if(act==='stayed'){ e.stopPropagation(); doStayed(id); }
  else if(act==='noshow'){ e.stopPropagation(); if(el.dataset.armed){ doNoShow(id); } else { el.dataset.armed='1'; el.textContent='แตะอีกครั้ง = ไม่มา'; el.classList.add('armed'); setTimeout(()=>{ if(el.isConnected){ delete el.dataset.armed; el.textContent = el.dataset.label || 'ไม่มา'; el.classList.remove('armed'); } }, 4000); } }
  else if(act==='archive-open'){ e.stopPropagation(); openArchive(); }
  else if(act==='archive-days'){ state.archiveDays = Number(el.dataset.d) || 30; paintArchive(); }
  else if(act==='archive-run'){ if(el.disabled) return; if(el.dataset.armed){ runArchive(); } else { el.dataset.armed='1'; el.textContent = `แตะอีกครั้งเพื่อยืนยัน — ${archiveCandidates(state.archiveDays).length} รายการ`; setTimeout(()=>{ if(el.isConnected && el.dataset.armed){ delete el.dataset.armed; paintArchive(); } }, 4000); } }
  else if(act==='closeold-open'){ e.stopPropagation(); openCloseOld(); }
  else if(act==='closeold-run'){ if(el.disabled) return; if(el.dataset.armed){ once('closeold', runCloseOld); } else { el.dataset.armed='1'; el.classList.add('armed'); el.textContent = 'แตะอีกครั้งเพื่อยืนยัน'; setTimeout(()=>{ if(el.isConnected && el.dataset.armed && !el.disabled){ delete el.dataset.armed; el.classList.remove('armed'); el.textContent = el.dataset.label; } }, 4000); } }
  else if(act==='q-more'){ e.stopPropagation(); const k = el.dataset.g; state.qOpen = state.qOpen || {}; state.qOpen[k] = !state.qOpen[k]; renderToday(); paintIcons($('view-today')); if(!state.qOpen[k]){ const t = $(k); if(t) t.scrollIntoView({ block: 'nearest' }); } }
  else if(act==='unconfirm') doUnconfirm(id);
  else if(act==='cf-agree'){ const btn = document.querySelector('[data-act="confirm-save"]'); if(btn) btn.disabled = !el.checked; }
  else if(act==='extend') doExtend(id);
  else if(act==='assign'){ e.stopPropagation(); if(state.assign===id) cancelAssign(); else startAssign(id); }
  else if(act==='assign-to'){ e.stopPropagation(); doAssign(no); }
  else if(act==='cancel-assign') cancelAssign();
  else if(act==='clean-done'){ e.stopPropagation(); if(el.disabled) return; el.disabled = true; setClean(no, false).then(ok => { if(!ok && el.isConnected) el.disabled = false; }); }
  else if(act==='clean-flag'){ e.stopPropagation(); if(el.dataset.armed){ setClean(no, true); } else { const old = el.innerHTML; el.dataset.armed='1'; el.innerHTML = el.closest('#sheet') ? hk('tapAgain') : el.classList.contains('hk-left') ? hk('tapAgainShort') : `${esc(hkRoom(roomLabel(no)))}<small>${hk('tapAgainShort')}</small>`; setTimeout(()=>{ if(el.isConnected){ delete el.dataset.armed; el.innerHTML = old; } }, 3000); } }
  else if(act==='edit') openEdit(id);
  else if(act==='save-edit') saveEdit(id);
  else if(act==='new-at'){ e.stopPropagation(); openNew(no, el.dataset.d); }
  else if(act==='save-new') once('save-new', saveNew);
  else if(act==='msg'){ e.stopPropagation(); openMsg(id); }
  else if(act==='thanks'){ e.stopPropagation(); openThanks(id); }
  else if(act==='guest-msg'){ e.stopPropagation(); openGuestMsg(id, el.dataset.kind); }
  else if(act==='wa-msg'){ if(msgCtx){ window.open(`https://wa.me/${waNum(msgCtx.b.phone)}?text=${encodeURIComponent($('msgBox').value)}`, '_blank', 'noopener'); noteGuestMsgSent(); } }
  else if(act==='msg-lang'){ document.querySelectorAll('[data-act="msg-lang"]').forEach(b => b.classList.toggle('on', b===el)); if(msgCtx){ msgCtx.lang = el.dataset.l; msgCtx.refresh(); } }
  else if(act==='copy-msg'){ const t = $('msgBox').value; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(()=>{ toast('คัดลอกแล้ว — ไปวางในแชทลูกค้าได้เลย'); noteGuestMsgSent(); }).catch(()=>{ try { $('msgBox').select(); document.execCommand('copy'); toast('คัดลอกแล้ว'); } catch(_) { toast('คัดลอกไม่ได้ — เลือกข้อความแล้วคัดลอกเอง', true); } }); }
  else if(act==='close-sheet') closeSheet();
  else if(act==='summary'){ e.stopPropagation(); openSummary(); }
  else if(act==='install'){ e.stopPropagation(); installApp(); }
  else if(act==='team'){ e.stopPropagation(); openTeam(); }
  else if(act==='accounts'){ e.stopPropagation(); openAccounts(); }
  else if(act==='change-pw'){ closeSheet(); showSetPassword(false); }
  else if(act==='acct-add'){ once('acct-add', addAccount); }
  else if(act==='owner-save'){ once('owner-save', saveOwnerAccount); }
  else if(act==='master-save'){ once('master-save', saveMasterPassword); }
  else if(act==='acct-copy'){ copyText($('acctMsg').value, 'คัดลอกแล้ว — ส่งให้พนักงานทาง LINE ได้เลย', $('acctMsg')); }
  else if(act==='acct-toggle'){ once('acct-set', () => setAccount(Number(el.dataset.id), { active: el.dataset.on !== '1' })); }
  else if(act==='acct-role'){ once('acct-set', () => setAccount(Number(el.dataset.id), { role: el.dataset.role })); }
  else if(act==='acct-reset' || act==='acct-del' || act==='acct-shared'){
    // กดสองครั้ง: รีเซ็ตรหัส ลบบัญชี และปิดรหัสรวม ทำให้คนเข้าระบบไม่ได้ทันที
    if(el.dataset.armed){ el.disabled = true; once(act, () => act==='acct-reset' ? resetAccount(Number(el.dataset.id)) : act==='acct-del' ? deleteAccount(Number(el.dataset.id)) : setSharedStaff(el.dataset.off === '1')); }
    else { el.dataset.armed='1'; el.classList.add('armed'); el.dataset.label = el.textContent; el.textContent='แตะอีกครั้งเพื่อยืนยัน'; setTimeout(()=>{ if(el.isConnected && el.dataset.armed && !el.disabled){ delete el.dataset.armed; el.classList.remove('armed'); el.textContent = el.dataset.label; } }, 4000); }
  }
  else if(act==='dups'){ e.stopPropagation(); openDups(); }
  else if(act==='dup-skip'){ doDupSkip(Number(el.dataset.i)); }
  else if(act==='dup-merge'){ if(el.dataset.armed){ el.disabled = true; once('dup-merge', () => doDupMerge(Number(el.dataset.i))); } else { el.dataset.armed='1'; el.classList.add('armed'); el.textContent='แตะอีกครั้งเพื่อยืนยัน'; setTimeout(()=>{ if(el.isConnected && el.dataset.armed && !el.disabled){ delete el.dataset.armed; el.classList.remove('armed'); el.textContent = el.dataset.label; } }, 4000); } }
  else if(act==='dup-merge-all'){ if(el.disabled) return; if(el.dataset.armed){ once('dup-merge-all', doDupMergeAll); } else { el.dataset.armed='1'; el.classList.add('armed'); el.textContent='แตะอีกครั้งเพื่อยืนยัน'; setTimeout(()=>{ if(el.isConnected && el.dataset.armed && !el.disabled){ delete el.dataset.armed; el.classList.remove('armed'); el.textContent = el.dataset.label; } }, 4000); } }
  else if(act==='plan-days'){ state.planDays = Number(el.dataset.d) === 14 ? 14 : 7; renderPlan(); paintIcons($('view-plan')); }
  else if(act==='plan-copy'){ openPlanText(); }
  else if(act==='plan-none'){ e.stopPropagation(); state.planShowNone = !state.planShowNone; renderPlan(); paintIcons($('view-plan')); }
  else if(act==='plan-fold'){ e.stopPropagation(); state.planOpen = state.planOpen || {}; state.planOpen[el.dataset.d] = !state.planOpen[el.dataset.d]; renderPlan(); paintIcons($('view-plan')); }
  else if(act==='hk-lang'){ e.stopPropagation(); setHkLang(el.dataset.l); }
  else if(act==='line-lang'){ lineLang = el.dataset.l === 'th' ? 'th' : 'en'; try { localStorage.setItem(LINE_LANG_KEY, lineLang); } catch(_){} document.querySelectorAll('[data-act="line-lang"]').forEach(b => b.classList.toggle('on', b.dataset.l === lineLang)); const box = $('sumBox'); if(box) box.value = buildPlanText(); }
  else if(act==='plan-print'){ window.print(); }
  else if(act==='open-order'){ e.stopPropagation(); openOrder(id); }
  else if(act==='orders-all'){ e.stopPropagation(); openOrdersAll(); }
  else if(act==='order-confirm'){ e.stopPropagation(); setOrder(id, { status:'ยืนยันแล้ว' }, 'ยืนยันออเดอร์แล้ว — อย่าลืมตอบแขกในแชท'); }
  else if(act==='order-done'){ e.stopPropagation(); const o = orderById(id); if(o) setOrder(id, { status:'ส่งแล้ว', paid: String(bahtNum(o.total)) }, `ส่งแล้ว · รับเงินสด ฿${baht(bahtNum(o.total))}`); }
  else if(act==='order-cancel'){ e.stopPropagation(); if(el.dataset.armed){ setOrder(id, { status:'ยกเลิก' }, 'ยกเลิกออเดอร์แล้ว'); } else { el.dataset.armed='1'; el.textContent='แตะอีกครั้งเพื่อยืนยันการยกเลิก'; } }
  else if(act==='order-restore'){ e.stopPropagation(); setOrder(id, { status:'ยืนยันแล้ว' }, 'กู้คืนออเดอร์แล้ว'); }
  else if(act==='unpaid'){ openUnpaid(); }
  else if(act==='pay-full'){ e.stopPropagation(); payFull(id); }
  else if(act==='pay-ota'){ e.stopPropagation(); payOta(id); }
  else if(act==='pay-ota-all'){ e.stopPropagation(); if(el.dataset.armed){ payOtaAll(); } else { el.dataset.armed='1'; el.classList.add('warn'); toast(`แตะอีกครั้งเพื่อยืนยัน — ${el.dataset.n} รายการจะหายจากค้างชำระ`); setTimeout(()=>{ if(el.isConnected){ delete el.dataset.armed; el.classList.remove('warn'); } }, 3000); } }
  else if(act==='hk-toggle'){ state.hkFlag = !state.hkFlag; $('hkFlag').classList.toggle('hide', !state.hkFlag); el.setAttribute('aria-expanded', String(state.hkFlag)); if(state.hkFlag && isHK()) $('hkFlag').scrollIntoView({ block:'nearest' }); }
  else if(act==='copy-sum'){ copyText($('sumBox').value, L('คัดลอกแล้ว — ไปวางในกลุ่ม LINE ได้เลย', 'Copied. Paste it in the LINE group'), $('sumBox')); }
  else if(act==='share-sum'){ const t = $('sumBox').value; if(navigator.share) navigator.share({ text: t }).catch(()=>{}); else copyText(t, null, $('sumBox')); }
  else if(act==='print-today'){ closeSheet(); if(state.view!=='today') go('today'); setTimeout(() => window.print(), 150); }
  else if(act==='copy-text'){ e.stopPropagation(); copyText(el.dataset.text || ''); }
  else if(act==='shortcuts'){ openShortcuts(); }
  else if(act==='save-room-note') saveRoomNote(no);
  else if(act==='room-notes'){ e.stopPropagation(); openRoomNotes(); }
  else if(act==='note-clear'){ e.stopPropagation(); if(el.dataset.armed){ once('note-clear:' + no, () => clearRoomNote(no)); } else { const old = el.innerHTML; el.dataset.armed = '1'; el.innerHTML = 'แตะอีกครั้ง'; setTimeout(() => { if(el.isConnected){ delete el.dataset.armed; el.innerHTML = old; } }, 3000); } }
  else if(act==='scroll'){ const t = document.querySelector(el.dataset.to); if(t){ t.scrollIntoView({behavior:'smooth', block:'start'}); t.style.background='var(--brand-tint)'; setTimeout(()=>t.style.background='',900); } }
  else if(act==='toggle-tray'){ state.trayOpen = !state.trayOpen; renderTimeline(); paintIcons($('view-timeline')); }
  else if(act==='room-filter'){ state.roomFilter = el.dataset.k; renderRooms(); paintIcons($('view-rooms')); }
  else if(act==='cal-day'){ state.calDay = el.dataset.d; state.calMonth = el.dataset.d.slice(0,7); if(state.view!=='calendar') go('calendar'); else { renderCalendar(); paintIcons($('view-calendar')); } }
  else if(act==='bk-status'){ state.bkStatus = el.dataset.s; renderBookings(); paintIcons($('view-bookings')); }
  else if(act==='go'){ closeSheet(); go(el.dataset.v); }
  else if(act==='theme'){ toggleTheme(); }
  else if(act==='refresh'){ closeSheet(); doRefresh(); }
  else if(act==='logout'){ closeSheet(); logout(); }
  else if(act==='open-import'){ go('bookings'); openImport(); }
  else if(act==='pick-file'){ $('importFile').click(); }
  else if(act==='run-import') once('run-import', runImport);
  else if(act==='save-expense') once('save-expense', saveExpense);
  else if(act==='exp-del'){ e.stopPropagation(); if(el.dataset.armed){ deleteExpense(id); } else { el.dataset.armed='1'; el.style.color='var(--dirty)'; toast('แตะอีกครั้งเพื่อลบรายจ่ายนี้', true); setTimeout(()=>{ if(el.isConnected){ delete el.dataset.armed; el.style.color=''; } }, 3000); } }
});
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
document.querySelectorAll('.nav a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); go(a.dataset.view); }));
document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => b.dataset.view==='more' ? openMore() : go(b.dataset.view)));
$('sheetClose').addEventListener('click', closeSheet);
$('backdrop').addEventListener('click', closeSheet);
document.addEventListener('keydown', e => {
  if(e.key==='Escape'){ if($('sheet').classList.contains('on')) closeSheet(); else if(state.assign) cancelAssign(); }
  const typing = /input|textarea|select/i.test(document.activeElement.tagName);
  if(e.key==='/' && DATA && !typing && !isHK()){ e.preventDefault(); $('q').focus(); }
  if(!DATA || typing || e.metaKey || e.ctrlKey || e.altKey) return;
  // แม่บ้านไม่มีคีย์ลัดสร้างการจอง/ค้นหา
  if(isHK() && e.key.toLowerCase()!=='r' && e.key.toLowerCase()!=='t') return;
  if($('sheet').classList.contains('on') && e.key!=='?') return;
  const k = e.key.toLowerCase();
  if(k==='n'){ e.preventDefault(); openNew('', TODAY); }
  else if(k==='t'){ e.preventDefault(); go('today'); }
  else if(k==='r'){ e.preventDefault(); doRefresh(); }
  else if(e.key==='?'){ e.preventDefault(); if($('sheet').classList.contains('on')) closeSheet(); else openShortcuts(); }
  else if(e.key==='[' || e.key===']'){
    const dir = e.key==='[' ? 'Prev' : 'Next';
    const btn = { timeline:'tl', calendar:'cal', money:'exp' }[state.view];
    if(btn){ e.preventDefault(); $(btn+dir).click(); }
  }
});
$('shortcutsBtn') && $('shortcutsBtn').addEventListener('click', openShortcuts);
$('syncChip') && $('syncChip').addEventListener('click', doRefresh);
$('pwEye') && $('pwEye').addEventListener('click', () => {
  const p = $('passInput'), show = p.type === 'password';
  p.type = show ? 'text' : 'password';
  $('pwEye').innerHTML = ICONS[show ? 'eyeOff' : 'eye'];
  $('pwEye').setAttribute('aria-label', show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน');
  p.focus();
});

/* ---------- ข้อมูลสดอัตโนมัติ + สถานะออฟไลน์ ----------
   หลังบ้านมักเปิดค้างบนแท็บเล็ตหน้าเคาน์เตอร์ทั้งวัน — กลับมาดูทีไรต้องเป็นข้อมูลล่าสุด */
const STALE_MS = 90 * 1000, AUTO_MS = 5 * 60 * 1000;
function maybeReload(force){
  if (!DATA || !getKey() || document.hidden || navigator.onLine === false) return;
  // ไม่รีเฟรชทับมือคนใช้: กำลังจัดห้อง / เปิดแผงอยู่ / เพิ่งกดบันทึกไม่ถึง 15 วิ
  if (state.assign || $('sheet').classList.contains('on') || Date.now() - LAST_ACTION < 15000) return;
  if (force || Date.now() - SYNC_TS > STALE_MS) reload();
}
function paintOnline(){ const off = navigator.onLine === false; document.body.classList.toggle('offline', off); const bar = $('offlineBar'); if (bar) { bar.hidden = !off; const t = bar.querySelector('.txt'); if (t && DATA) t.textContent = L('ออฟไลน์ — แสดงข้อมูลล่าสุดที่โหลดไว้ · การแก้ไขจะบันทึกไม่ได้จนกว่าเน็ตกลับมา', 'Offline. Showing the last loaded data. Changes cannot be saved until the internet is back'); } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) maybeReload(false); });
setInterval(() => maybeReload(false), AUTO_MS);
window.addEventListener('online', () => { paintOnline(); if (DATA) { toast('กลับมาออนไลน์ — กำลังดึงข้อมูลล่าสุด'); maybeReload(true); } });
window.addEventListener('offline', paintOnline);
paintOnline();
$('q').addEventListener('input', e => { state.q = e.target.value; if(state.view!=='bookings' && state.q.trim()){ go('bookings'); } else if(state.view==='bookings'){ renderBookings(); paintIcons($('view-bookings')); } });
$('newBtn').addEventListener('click', () => { if (isRO()) return toast(RO_MSG); openNew('', TODAY); });
$('refreshBtn').addEventListener('click', doRefresh);
$('logoutBtn').addEventListener('click', logout);
$('themeBtn').addEventListener('click', () => toggleTheme());
$('tlPrev').addEventListener('click', () => { state.tlStart = addDays(state.tlStart || addDays(TODAY,-1), -state.tlDays); renderTimeline(); paintIcons($('view-timeline')); });
$('tlNext').addEventListener('click', () => { state.tlStart = addDays(state.tlStart || addDays(TODAY,-1), state.tlDays); renderTimeline(); paintIcons($('view-timeline')); });
$('tlToday').addEventListener('click', () => { state.tlStart = addDays(TODAY, -1); renderTimeline(); paintIcons($('view-timeline')); });
document.querySelectorAll('.seg [data-days]').forEach(b => b.addEventListener('click', () => { state.tlDays = Number(b.dataset.days); state.tlCompact = state.tlDays >= 28; renderTimeline(); paintIcons($('view-timeline')); }));
$('calPrev').addEventListener('click', () => { const [y,m] = state.calMonth.split('-').map(Number); const d = new Date(y, m-2, 1); state.calMonth = toYMD(d).slice(0,7); state.calDay = state.calMonth+'-01'; renderCalendar(); paintIcons($('view-calendar')); });
$('calNext').addEventListener('click', () => { const [y,m] = state.calMonth.split('-').map(Number); const d = new Date(y, m, 1); state.calMonth = toYMD(d).slice(0,7); state.calDay = state.calMonth+'-01'; renderCalendar(); paintIcons($('view-calendar')); });
$('bkSource').addEventListener('change', e => { state.bkSource = e.target.value; renderBookings(); paintIcons($('view-bookings')); });
$('bkRange').addEventListener('change', e => { state.bkRange = e.target.value; renderBookings(); paintIcons($('view-bookings')); });
$('bkCancel').addEventListener('change', e => { state.bkCancel = e.target.checked; renderBookings(); paintIcons($('view-bookings')); });
$('exportBtn').addEventListener('click', exportBookingsCSV);
$('importBtn').addEventListener('click', openImport);
$('importFile').addEventListener('change', async ev => { const f = ev.target.files[0]; ev.target.value = ''; await handleImportFile(f); });
$('expAdd').addEventListener('click', openExpense);
$('expCsv').addEventListener('click', exportExpensesCSV);
$('sumCsv').addEventListener('click', exportSummaryCSV);
$('expPrev').addEventListener('click', () => { const [y,m] = (state.expMonth||TODAY.slice(0,7)).split('-').map(Number); const d = new Date(y, m-2, 1); state.expMonth = toYMD(d).slice(0,7); renderMoney(); paintIcons($('view-money')); });
$('expNext').addEventListener('click', () => { const [y,m] = (state.expMonth||TODAY.slice(0,7)).split('-').map(Number); const d = new Date(y, m, 1); state.expMonth = toYMD(d).slice(0,7); renderMoney(); paintIcons($('view-money')); });
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if(v==='clean' && DATA){ go('today'); return; } if(VIEWS[v] && v!==state.view && DATA) go(v); });
let resizeT;
// แถบที่อยู่ของเบราว์เซอร์มือถือโผล่/หาย = ความสูงจอเปลี่ยน → ปรับความสูงตารางไทม์ไลน์ตามทันที
if (window.visualViewport) window.visualViewport.addEventListener('resize', () => fitTimeline());
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if(state.view==='timeline' && DATA){ renderTimeline(); paintIcons($('view-timeline')); } }, 150); });
initTlDrag();

/* ---------- ธีม ---------- */
function applyTheme(t, save){
  document.documentElement.setAttribute('data-theme', t);
  if (save) { try { localStorage.setItem(THEME_KEY, t); } catch(_){} }
  if (DATA) renderNav();
}
function toggleTheme(){ applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true); }
applyTheme(localStorage.getItem(THEME_KEY) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'), false);

/* ---------- auth & init ---------- */
function showApp(){
  // ยังใช้รหัสชั่วคราวที่เจ้าของออกให้ → ต้องตั้งรหัสของตัวเองก่อนเข้าใช้งาน
  if (me() && me().must_change) { showSetPassword(true); return; }
  $('splash').style.display = 'none';
  $('pwView').style.display = 'none';
  $('loginView').style.display = 'none';
  $('appView').style.display = '';
  $('tabbar').style.display = '';
  const v = location.hash.slice(1);
  state.view = VIEWS[v] ? v : 'today';
  if (state.view==='money' && isStaff()) state.view = 'today';
  if (isHK() && HK_VIEWS.indexOf(state.view) < 0) state.view = 'today';
  // ภาษาของงานแม่บ้านตามบทบาทที่เข้าอยู่: แม่บ้าน = อังกฤษ เว้นแต่เคยกดเลือกไทยเองในเครื่องนี้ · บทบาทอื่น = ค่าที่เครื่องนี้จำไว้ (ค่าเริ่มต้นไทย)
  // ตั้งใหม่ทุกครั้งที่เข้า เพราะเครื่องเดียวอาจสลับคนใช้ (พนักงานเข้าต่อจากแม่บ้าน ต้องไม่ติดภาษาอังกฤษมา)
  { let saved = null; try { saved = localStorage.getItem(isHK() ? HK_ROLE_LANG_KEY : HK_LANG_KEY); } catch(_){} hkLang = isHK() ? (saved === 'th' ? 'th' : 'en') : (saved === 'en' ? 'en' : 'th'); }
  render();
}
const EMAIL_STORE = 'hoh-login-email';
/* หน้าเข้าระบบและหน้าตั้งรหัส สองภาษา — พนักงานบางคนอ่านไทยไม่ได้ และยังไม่ได้เข้าแอปจึงยังไม่มีปุ่มสลับภาษาในแอปให้ใช้
   ค่าเริ่มต้น: ภาษาที่เคยเลือกในเครื่องนี้ → ภาษาของงานแม่บ้านที่เคยเลือก → ภาษาของเครื่อง (ไม่ใช่ไทย = อังกฤษ) */
const AUTH_LANG_KEY = 'hoh-auth-lang';
let authLang = (() => {
  try { const s = localStorage.getItem(AUTH_LANG_KEY); if (s === 'th' || s === 'en') return s; if (localStorage.getItem(HK_LANG_KEY) === 'en') return 'en'; } catch(_){}
  return /^th\b/i.test(String(navigator.language || 'th')) ? 'th' : 'en';
})();
const AUTH_TXT = {
  th: { title:'เข้าสู่ระบบหลังบ้าน', sub:'ผังห้อง · เช็คอิน-เช็คเอาต์ · การจอง', email:'อีเมล', emailHelp:'เจ้าของที่ยังไม่ได้ตั้งอีเมล: เว้นช่องนี้ว่างได้', pass:'รหัสผ่าน', showPass:'แสดงรหัสผ่าน', remember:'จำเครื่องนี้ไว้ — ไม่ต้องใส่รหัสทุกครั้งที่เปิด', signIn:'เข้าสู่ระบบ', signingIn:'กำลังเข้าสู่ระบบ…',
    foot:'เฉพาะทีมงาน · ข้อมูลแขกเป็นความลับ · ติดตั้งเป็นแอปได้จากเมนูเบราว์เซอร์', other:'English', needPass:'ใส่รหัสผ่านก่อน', badPass:'รหัสผ่านไม่ถูกต้อง (ถ้ามีบัญชีของตัวเอง ให้ใส่อีเมลด้วย)', tryAgain:'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง', offline:'เชื่อมต่อไม่ได้ — ลองรีเฟรชหน้า',
    pwFirst:'ตั้งรหัสผ่านของคุณ', pwChange:'เปลี่ยนรหัสผ่าน', pwFirstSub:n => `${n} · รหัสที่เจ้าของให้มาเป็นรหัสชั่วคราว ตั้งรหัสของคุณเองก่อนเริ่มใช้งาน`, curTemp:'รหัสชั่วคราวที่ได้รับ', cur:'รหัสผ่านปัจจุบัน', next:'รหัสผ่านใหม่', nextHelp:'อย่างน้อย 8 ตัว ตั้งเองและอย่าบอกใคร', again:'พิมพ์รหัสผ่านใหม่อีกครั้ง',
    savePw:'บันทึกรหัสผ่านใหม่', saving:'กำลังบันทึก…', cancel:'ยกเลิก', signOut:'ออกจากระบบ', needCur:'ใส่รหัสผ่านปัจจุบันก่อน', mismatch:'รหัสผ่านใหม่สองช่องไม่ตรงกัน', badCur:'รหัสผ่านปัจจุบันไม่ถูกต้อง', saved:'ตั้งรหัสผ่านใหม่แล้ว', noNet:'เชื่อมต่อไม่ได้ — ตรวจอินเทอร์เน็ตแล้วลองใหม่', failed:'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง' },
  en: { title:'Back office sign in', sub:'Rooms · Check-in and check-out · Bookings', email:'Email', emailHelp:'Owner without an email yet: leave this empty', pass:'Password', showPass:'Show password', remember:'Remember this device', signIn:'Sign in', signingIn:'Signing in…',
    foot:'Staff only · Guest data is confidential', other:'ภาษาไทย', needPass:'Enter your password', badPass:'Wrong password. If you have your own account, enter your email too', tryAgain:'Something went wrong. Please try again', offline:'Cannot connect. Refresh the page',
    pwFirst:'Set your password', pwChange:'Change password', pwFirstSub:n => `${n} · The password you received is temporary. Set your own before you start`, curTemp:'Temporary password you received', cur:'Current password', next:'New password', nextHelp:'At least 8 characters. Choose your own and do not share it', again:'Type the new password again',
    savePw:'Save new password', saving:'Saving…', cancel:'Cancel', signOut:'Sign out', needCur:'Enter your current password', mismatch:'The two new passwords do not match', badCur:'The current password is wrong', saved:'New password saved', noNet:'Cannot connect. Check the internet and try again', failed:'That did not work. Please try again' },
};
const AUTH_ERR_EN = { 'bad-credentials':'Wrong email or password', 'too-many-attempts':'Too many wrong tries. Wait 10 minutes and try again', 'accounts-need-database':'Personal accounts are not ready yet. Ask the owner', 'password-too-short':'The new password must be at least 8 characters', 'password-same':'The new password must be different from the old one', 'db-unavailable':'The system is busy. Please try again' };
const at = (k, ...a) => { const v = (AUTH_TXT[authLang] || AUTH_TXT.th)[k]; return typeof v === 'function' ? v(...a) : v; };
function paintAuth(){
  const set = (id, t) => { const el = $(id); if (el) el.textContent = t; };
  document.querySelectorAll('#loginView, #pwView').forEach(el => el.setAttribute('lang', authLang));
  set('loginTitle', at('title')); set('loginSub', at('sub')); set('emailLbl', at('email')); set('emailHelp', at('emailHelp')); set('rememberLbl', at('remember')); set('loginBtn', at('signIn')); set('loginFoot', at('foot'));
  const p = $('passInput'); if (p) p.placeholder = at('pass');
  set('passLbl', at('pass'));
  const eye = $('pwEye'); if (eye && !/ซ่อน|Hide/.test(eye.getAttribute('aria-label') || '')) eye.setAttribute('aria-label', at('showPass'));
  set('pwNewLbl', at('next')); set('pwHelp', at('nextHelp')); set('pwNew2Lbl', at('again')); set('pwBtn', at('savePw'));
  document.querySelectorAll('[data-auth-lang]').forEach(b => { b.textContent = at('other'); b.setAttribute('lang', authLang === 'en' ? 'th' : 'en'); });
  if ($('pwView').style.display !== 'none') paintSetPassword();
}
document.querySelectorAll('[data-auth-lang]').forEach(b => b.addEventListener('click', () => {
  authLang = authLang === 'en' ? 'th' : 'en';
  try { localStorage.setItem(AUTH_LANG_KEY, authLang); } catch(_){}
  $('loginErr').textContent = ''; $('pwErr').textContent = '';
  paintAuth();
}));
function showLogin(){
  $('splash').style.display = 'none';
  $('appView').style.display = 'none';
  $('tabbar').style.display = 'none';
  $('pwView').style.display = 'none';
  $('loginView').style.display = '';
  paintAuth();
  probeDemoHint();
  // จำอีเมลครั้งก่อนไว้ (ไม่จำรหัสผ่าน) — พนักงานพิมพ์แค่รหัส
  let last = ''; try { last = localStorage.getItem(EMAIL_STORE) || ''; } catch(_){}
  $('emailInput').value = last;
  focusSoon(last ? $('passInput') : $('emailInput'));
}
// วางเคอร์เซอร์ให้หลังหน้าจอขึ้น — แต่ถ้าผู้ใช้ (หรือตัวช่วยกรอกรหัส) แตะช่องไหนไปแล้ว ห้ามย้ายเคอร์เซอร์
// เดิมย้ายเสมอ: คนที่แตะช่องรหัสแล้วเริ่มพิมพ์ทันที ตัวหนังสือไปลงช่องอีเมลแทน (และรหัสโผล่ให้เห็นบนจอ)
function focusSoon(el){
  setTimeout(() => {
    const a = document.activeElement;
    if (!el || (a && /^(input|textarea|select|button)$/i.test(a.tagName))) return;
    el.focus();
  }, 50);
}
async function apiAuth(body, key){
  try {
    const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-key': key === undefined ? getKey() : key }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return { status: r.status, ok: r.ok && j && j.ok === true, j: j || {} };
  } catch(_) { return { status: 0, ok: false, j: {} }; }
}
const AUTH_ERR = { 'bad-credentials':'อีเมลหรือรหัสผ่านไม่ถูกต้อง', 'too-many-attempts':'ใส่ผิดหลายครั้ง รอ 10 นาทีแล้วลองใหม่', 'accounts-need-database':'ระบบบัญชีรายคนยังไม่พร้อมใช้ ให้เจ้าของตรวจการตั้งค่าฐานข้อมูล', 'password-too-short':'รหัสผ่านใหม่ต้องยาวอย่างน้อย 8 ตัว', 'password-same':'รหัสผ่านใหม่ต้องไม่เหมือนรหัสเดิม', 'email-exists':'อีเมลนี้มีบัญชีอยู่แล้ว', 'bad-email-or-name':'ใส่ชื่อและอีเมลให้ถูกต้อง', 'bad-role':'บทบาทไม่ถูกต้อง', 'owner-only':'เฉพาะเจ้าของ', 'db-unavailable':'ระบบขัดข้องชั่วคราว ลองใหม่อีกครั้ง', 'not-found':'ไม่พบบัญชีนี้ ลองเปิดหน้านี้ใหม่', 'use-change-password':'เปลี่ยนรหัสผ่านได้ที่เมนู "เปลี่ยนรหัสผ่าน"', 'password-required':'ตั้งรหัสผ่านด้วย', 'same-as-staff':'ห้ามตั้งเหมือนรหัสของพนักงาน' };
const authErr = r => r.status === 0 ? 'เชื่อมต่อไม่ได้ — ตรวจอินเทอร์เน็ตแล้วลองใหม่' : (AUTH_ERR[r.j.error] || 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง');
// ข้อความผิดพลาดบนหน้าเข้าระบบ/ตั้งรหัส ตามภาษาที่เลือกบนหน้านั้น
const authErrL = r => authLang !== 'en' ? authErr(r) : r.status === 0 ? at('noNet') : (AUTH_ERR_EN[r.j.error] || at('failed'));
// รหัสที่เพิ่งพิมพ์ตอนล็อกอิน — เก็บในหน่วยความจำเท่านั้น ใช้เติมช่อง "รหัสปัจจุบัน" ตอนบังคับตั้งรหัสใหม่ทันทีหลังเข้า
let JUST_TYPED_PW = '';
async function loginWithEmail(email, password){
  const r = await apiAuth({ action: 'login', email, password }, '');
  if (!r.ok) { $('loginErr').textContent = authErrL(r); return false; }
  try { localStorage.setItem(EMAIL_STORE, email); } catch(_){}
  // ใส่อีเมลมาด้วยแต่ใช้รหัสหลักของเจ้าของ/รหัสรวม → เข้าแบบเดิม (รหัสนั้นเป็นกุญแจ ไม่มีโทเค็น)
  if (r.j.legacy) return tryLogin(password.trim(), false);
  JUST_TYPED_PW = password;
  return tryLogin(r.j.token, false);
}
/* ตั้งรหัสผ่านใหม่: forced = ยังใช้รหัสชั่วคราว (ยกเลิกไม่ได้ ออกจากระบบได้อย่างเดียว) */
let PW_FORCED = false;
function showSetPassword(forced){
  PW_FORCED = !!forced;
  // แม่บ้าน: หน้าตั้งรหัสเป็นอังกฤษ เว้นแต่กดเลือกภาษาไทยเองไว้ที่หน้าเข้าระบบ
  if (isHK()) { let saved = null; try { saved = localStorage.getItem(AUTH_LANG_KEY); } catch(_){} if (saved !== 'th') authLang = 'en'; }
  $('splash').style.display = 'none';
  $('loginView').style.display = 'none';
  $('appView').style.display = 'none';
  $('tabbar').style.display = 'none';
  $('pwView').style.display = '';
  paintAuth();
  $('pwErr').textContent = '';
  $('pwCur').value = forced ? JUST_TYPED_PW : ''; $('pwNew').value = ''; $('pwNew2').value = '';
  // เพิ่งกดปุ่มเข้าสู่ระบบ/เมนูมา โฟกัสยังค้างที่ปุ่มของหน้าที่ถูกซ่อน → ปล่อยก่อน แล้วค่อยวางเคอร์เซอร์ถ้ายังไม่มีใครแตะช่องไหน
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  focusSoon($('pwCur').value ? $('pwNew') : $('pwCur'));
}
function paintSetPassword(){
  const who = me() ? (me().name || me().email) : '';
  $('pwTitle').textContent = PW_FORCED ? at('pwFirst') : at('pwChange');
  $('pwSub').textContent = PW_FORCED ? at('pwFirstSub', who) : who;
  $('pwCurLbl').textContent = PW_FORCED ? at('curTemp') : at('cur');
  $('pwCancel').textContent = PW_FORCED ? at('signOut') : at('cancel');
}
$('pwCancel').addEventListener('click', () => { if (PW_FORCED) logout(); else showApp(); });
$('pwForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  const cur = $('pwCur').value, next = $('pwNew').value, again = $('pwNew2').value, err = $('pwErr');
  err.textContent = '';
  if (!cur) { err.textContent = at('needCur'); $('pwCur').focus(); return; }
  if (next.length < 8) { err.textContent = authErrL({ status: 400, j: { error: 'password-too-short' } }); $('pwNew').focus(); return; }
  if (next !== again) { err.textContent = at('mismatch'); $('pwNew2').focus(); return; }
  const btn = $('pwBtn'); btn.disabled = true; btn.textContent = at('saving');
  const r = await apiAuth({ action: 'password', current: cur, password: next });
  btn.disabled = false; btn.textContent = at('savePw');
  if (!r.ok) { err.textContent = r.j.error === 'bad-credentials' ? at('badCur') : authErrL(r); return; }
  JUST_TYPED_PW = '';
  if (DATA && DATA.me) DATA.me.must_change = false;
  try { sessionStorage.setItem(DATA_CACHE, JSON.stringify(DATA)); } catch(_){}
  showApp();
  toast(at('saved'));
});
async function probeDemoHint(){
  try {
    const r = await fetch('/api/data', { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (j && j.demo) $('demoHint').classList.add('show');
  } catch(_){}
}
async function tryLogin(key, silent){
  try {
    const r = await fetch('/api/data', { headers: { 'x-admin-key': key }, cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) {
      saveKey(key, !$('rememberMe') || $('rememberMe').checked);
      adopt(j);
      try { sessionStorage.setItem(DATA_CACHE, JSON.stringify(j)); } catch(_){}
      showApp();
      return true;
    }
    if (j && j.demo) $('demoHint').classList.add('show');
    if (!silent) $('loginErr').textContent = r.status === 401 ? at('badPass') : r.status === 429 ? authErrL({ status: 429, j: { error: 'too-many-attempts' } }) : at('tryAgain');
  } catch(_) {
    if (!silent) $('loginErr').textContent = at('offline');
  }
  return false;
}
// คืนผล: 'ok' | 'auth' (รหัสหมดอายุ ออกจากระบบแล้ว) | 'fail' (เน็ต/เซิร์ฟเวอร์) — ให้ปุ่มรีเฟรชบอกผลจริง
async function reload(){
  const key = getKey();
  try {
    const r = await fetch('/api/data', { headers: { 'x-admin-key': key }, cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) {
      adopt(j);
      try { sessionStorage.setItem(DATA_CACHE, JSON.stringify(j)); } catch(_){}
      render();
      return 'ok';
    }
    if (r.status === 401) { logout(); return 'auth'; } // รหัสหมดอายุ/ถูกเปลี่ยน — อย่าปล่อยให้ดูข้อมูลค้าง
    return 'fail';
  } catch(_){ return 'fail'; }
}
async function doRefresh(){
  if (navigator.onLine === false) { toast(L('ออฟไลน์อยู่ — แสดงข้อมูลล่าสุดที่โหลดไว้ รอเน็ตกลับมาแล้วลองใหม่', 'You are offline. This is the last loaded data'), true); return; }
  toast(L('กำลังรีเฟรช…', 'Refreshing…'));
  const r = await reload();
  if (r === 'ok') toast(L('อัปเดตแล้ว', 'Up to date'));
  else if (r === 'fail') toast(L(`รีเฟรชไม่สำเร็จ — ข้อมูลที่เห็นเป็นของเวลา ${SYNC_AT || '—'} ตรวจอินเทอร์เน็ตแล้วลองใหม่`, `Refresh failed. This data is from ${SYNC_AT || '—'}. Check the internet and try again`), true);
}
function logout(){
  // บัญชีรายคน: ลบเซสชันฝั่งเซิร์ฟเวอร์ด้วย (ไม่รอผล — ออกจากระบบต้องไม่ค้างเพราะเน็ต)
  const k = getKey(); if (k.indexOf('s_') === 0) apiAuth({ action: 'logout' }, k);
  JUST_TYPED_PW = '';
  clearKey();
  sessionStorage.removeItem(DATA_CACHE);
  DATA = null;
  showLogin();
}
$('loginForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  $('loginErr').textContent = '';
  const email = $('emailInput').value.trim().toLowerCase();
  // มีอีเมล = บัญชีรายคน (รหัสผ่านส่งตามที่พิมพ์ ไม่ตัดช่องว่าง) · ไม่มีอีเมล = รหัสเจ้าของหรือรหัสรวมแบบเดิม
  const key = email ? $('passInput').value : $('passInput').value.trim();
  if (!key) { $('loginErr').textContent = at('needPass'); return; }
  const btn = $('loginBtn');
  btn.disabled = true; btn.textContent = at('signingIn');
  const ok = email ? await loginWithEmail(email, key) : await tryLogin(key, false);
  if (ok) $('passInput').value = '';
  btn.disabled = false; btn.textContent = at('signIn');
});
(async function init(){
  paintIcons(document.body);
  const key = getKey();
  // เปิดจากแคชก่อน (เข้าได้ทันทีแม้เน็ตช้า) แล้วค่อยดึงข้อมูลสดมาทับ
  const cached = sessionStorage.getItem(DATA_CACHE);
  if (key && cached) {
    try { adopt(JSON.parse(cached)); showApp(); } catch(_){}
    reload();
    return;
  }
  if (key) { const ok = await tryLogin(key, true); if (ok) return; }
  showLogin();
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
