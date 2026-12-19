// Screenshots every view at desktop and phone sizes in both themes into docs/media/.
// Usage: PW=<path to a playwright install> node tools/shoot.mjs <port> [views,comma]
// Set SWIFT=1 to render in software instead of on the GPU.
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || "playwright");
const port = process.argv[2] || "8123";
const views = (process.argv[3] || "body,nervous,skeleton,muscles,pathway,index").split(",");
const sizes = [[1280, 800, false], [375, 812, true]];
const out = new URL("../docs/media/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
fs.mkdirSync(out, { recursive: true });
const args = process.env.SWIFT ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"];
const browser = await chromium.launch({ args });
const errors = [];
for (const [w, h, mobile] of sizes) {
  for (const theme of ["dark", "light"]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: mobile, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(`${w} ${theme}: ${m.text()}`); });
    page.on("pageerror", (e) => errors.push(`${w} ${theme} pageerror: ${e.message}`));
    await page.goto(`http://127.0.0.1:${port}/?theme=${theme}&notour#v=${views[0]}`);
    await page.waitForFunction(() => window.__atlas, null, { timeout: 30000 });
    for (const v of views) {
      await page.evaluate((v) => {
        const a = window.__atlas;
        if (v === "pathway") {
          const d = a.d();
          const example = d.name.findIndex((_, i) => d.kind[i] === 1 && d.region[i] === d.regions.indexOf("Forearm") && d.innervatedBy[i].length);
          if (example >= 0) a.select(example, { card: false });
        } else a.select(-1);
        a.setView(v);
      }, v);
      await page.waitForTimeout(800);
      const file = `${out}${v}-${w}x${h}-${theme}.png`;
      await page.screenshot({ path: file, timeout: 120000 });
      console.log("saved", file);
    }
    await ctx.close();
  }
}
await browser.close();
if (errors.length) console.log("CONSOLE ISSUES:\n" + [...new Set(errors)].join("\n"));
