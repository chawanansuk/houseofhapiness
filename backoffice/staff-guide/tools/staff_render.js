// ตรวจหน้าคู่มือ (จอคอม + มือถือ ไม่ล้นจอ) และสร้าง PDF · ใช้: node staff_render.js <โฟลเดอร์เก็บภาพตรวจ>
// index.html เป็นเนื้อหาของ Artifact (ไม่มี doctype) จึงห่อเป็น _render.html ชั่วคราวแล้วลบทิ้ง
const fs = require("fs"), path = require("path"), { chromium } = require("playwright");
(async () => { const dir = path.join(__dirname, ".."), tmp = path.join(dir, "_render.html"), S = process.argv[2] || dir;
  fs.writeFileSync(tmp, '<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>' + fs.readFileSync(path.join(dir, "index.html"), "utf8") + "</body></html>");
  const b = await chromium.launch(), f = "file://" + tmp;
  try {
    for (const [w, n] of [[1280, "desk"], [390, "phone"]]) { const p = await b.newPage({ viewport: { width: w, height: 900 } }); await p.goto(f); await p.waitForTimeout(1200);
      console.log(n, "overflow", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), "height", await p.evaluate(() => document.body.scrollHeight), "broken imgs", await p.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).length));
      await p.screenshot({ path: `${S}/staff-guide-${n}.png`, fullPage: true }); await p.close(); }
    const p = await b.newPage(); await p.goto(f); await p.waitForTimeout(1200); await p.emulateMedia({ media: "print", colorScheme: "light" });
    await p.pdf({ path: path.join(dir, "staff-guide.pdf"), format: "A4", printBackground: true, margin: { top: "12mm", bottom: "12mm", left: "12mm", right: "12mm" } });
  } finally { await b.close(); fs.unlinkSync(tmp); } })();
