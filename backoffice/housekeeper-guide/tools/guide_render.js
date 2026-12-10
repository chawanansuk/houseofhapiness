const { chromium } = require("playwright");
(async () => { const b = await chromium.launch(); const f = "file:///home/user/houseofhapiness/backoffice/housekeeper-guide/_render.html"; const S = process.argv[2];
  for (const [w, n] of [[1280, "desk"], [390, "phone"]]) { const p = await b.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 }); await p.goto(f); await p.waitForTimeout(1200);
    console.log(n, "overflow", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), "height", await p.evaluate(() => document.body.scrollHeight));
    await p.screenshot({ path: `${S}/guide-${n}.png`, fullPage: true }); await p.close(); }
  const p = await b.newPage(); await p.goto(f); await p.waitForTimeout(1200);
  await p.emulateMedia({ media: "print", colorScheme: "light" });
  await p.pdf({ path: "/home/user/houseofhapiness/backoffice/housekeeper-guide/housekeeper-guide.pdf", format: "A4", printBackground: true, margin: { top: "12mm", bottom: "12mm", left: "12mm", right: "12mm" } });
  await b.close(); })();
