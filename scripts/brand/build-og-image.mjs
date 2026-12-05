// HRUNA default share image (public/brand/hruna-og.png, 1200x630) — the primary logo
// (public/brand/hruna-logo-primary.png, made by build-brand-assets.py from the supplied artwork, used
// as-is; only its square corners are rounded, well clear of the H) beside the HRUNA wordmark, tagline
// and site, on the brand ivory. Same layout as the previous share
// image, rendered with the site's own typefaces (Playfair Display / DM Sans) in headless Chromium,
// then flattened to an opaque RGB PNG.
// Run from the app root: node scripts/brand/build-og-image.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const emblem = readFileSync(`${root}public/brand/hruna-logo-primary.png`).toString("base64");
const out = `${root}public/brand/hruna-og.png`;

const html = `<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;1,400&family=DM+Sans:wght@500&display=block" rel="stylesheet">
<style>
  html,body{margin:0;width:1200px;height:630px;background:#F8F6EE}
  .frame{position:absolute;inset:30px;border:1.5px solid rgba(84,0,32,.35)}
  .emblem{position:absolute;left:118px;top:135px;width:360px;height:360px;border-radius:22%}
  .text{position:absolute;left:592px;top:0;height:630px;display:flex;flex-direction:column;justify-content:center}
  .word{font-family:'Playfair Display',serif;font-weight:500;font-size:112px;letter-spacing:.12em;color:#540020;line-height:1}
  .rule{width:120px;height:2px;background:#D3968C;margin:34px 0 28px}
  .tag{font-family:'Playfair Display',serif;font-style:italic;font-size:42px;color:#0A3323}
  .cats{font-family:'DM Sans',sans-serif;font-weight:500;font-size:19px;letter-spacing:.16em;color:#3F5B4E;margin-top:34px}
  .url{font-family:'DM Sans',sans-serif;font-weight:500;font-size:19px;letter-spacing:.16em;color:#7A4238;margin-top:16px}
</style></head><body>
<div class="frame"></div>
<img class="emblem" src="data:image/png;base64,${emblem}" alt="">
<div class="text"><div class="word">HRUNA</div><div class="rule"></div><div class="tag">Where Vision Meets Craft</div>
<div class="cats">DESIGNERS · BOUTIQUES · TAILORS</div><div class="url">WWW.HRUNA.IN</div></div>
</body></html>`;

const { chromium } = await import("playwright");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family} ${f.style} ${f.weight}`));
if (!fonts.some((f) => f.includes("Playfair")) || !fonts.some((f) => f.includes("DM Sans"))) throw new Error(`fonts not loaded: ${fonts}`);
const png = await page.screenshot({ type: "png", omitBackground: false });
await browser.close();
writeFileSync(out, png);
// Opaque RGB (the share image has no transparency; crawlers handle RGB PNGs everywhere).
execFileSync("python", ["-c", "import sys;from PIL import Image;Image.open(sys.argv[1]).convert('RGB').save(sys.argv[1],optimize=True)", out]);
console.log("wrote", out, "fonts:", fonts.join(", "));
