// HRUNA — verified designer profile sharing, end to end against a LOCAL seeded stack.
//   Eligibility: a studio is public (and shareable) only while designer_verifications.overall_status
//   = 'approved'. Every other status (not_submitted / pending / rejected / suspended) is a noindex 404
//   for anonymous visitors and customers — page and /api/studio — while its own designer and admins
//   still see it, with a "not public yet" notice and no Share button. Suspending an approved designer
//   makes an already-shared link 404 on the next request.
//   Public page: anonymous load, server-rendered title/description/canonical/OG/Twitter tags, a
//   publicly fetchable OG image, no private fields in the HTML.
//   Share button (real Chromium): native share used and cancellations silent; popover fallback when
//   unsupported; copy link success + failure fallback; WhatsApp link encoding; Instagram copy;
//   keyboard (open / Escape / focus return); no sideways scroll at 360 / 390px; dashboard button.
// It temporarily changes overall_status on seeded designers d1…002 and d1…001 and restores them.
// Prereqs: the app on HRUNA_TEST_APP_URL against a LOCAL seeded Supabase (DB container
// HRUNA_TEST_DB_CONTAINER), HRUNA_TEST_SEED_PASSWORD. Run: node scripts/test-profile-sharing.mjs

import { execSync } from "node:child_process";
import { APP_URL, assertLocalTestEnvironment, signInWithPassword, seedPassword } from "./lib/test-auth.mjs";
import { profileShareMessage, whatsappShareUrl } from "../lib/share/profile-share.ts";

await assertLocalTestEnvironment(); // local app + local Supabase only — aborts otherwise
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(APP_URL)) throw new Error(`Refusing non-local app ${APP_URL}`);
const DB_CONTAINER = process.env.HRUNA_TEST_DB_CONTAINER ?? "supabase_db_lilirve-app";
const SITE = "https://www.hruna.in";

let passed = 0;
let failed = 0;
const check = (name, ok, detail) => {
  if (ok) {
    passed++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } else {
    failed++;
    console.log(`  \x1b[31m✗\x1b[0m ${name}${detail !== undefined ? `\n      ${JSON.stringify(detail).slice(0, 400)}` : ""}`);
  }
};

const sql = (q) => execSync(`docker exec ${DB_CONTAINER} psql -U postgres -d postgres -At -v ON_ERROR_STOP=1 -c "${q}"`, { encoding: "utf8" }).trim();
const statusOf = (id) => sql(`select overall_status from public.designer_verifications where designer_id = '${id}'`);
const setStatus = (id, s) => sql(`update public.designer_verifications set overall_status = '${s}' where designer_id = '${id}'`);

const MEERA = "d1000000-0000-0000-0000-000000000001"; // approved
const RAMESH = "d1000000-0000-0000-0000-000000000002"; // used to walk through every other status
const original = { [MEERA]: statusOf(MEERA), [RAMESH]: statusOf(RAMESH) };
if (original[MEERA] !== "approved") throw new Error(`seed expectation: ${MEERA} approved, got ${original[MEERA]}`);

const get = async (path, cookie) => {
  const res = await fetch(`${APP_URL}${path}`, { redirect: "manual", headers: cookie ? { cookie } : {} });
  return { status: res.status, type: res.headers.get("content-type") ?? "", text: await res.text() };
};
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const headOf = (html) => html.split("</head>")[0];
const tagList = (html, tag) => headOf(html).match(new RegExp(`<${tag}\\b[^>]*>`, "g")) ?? [];
const attr = (t, n) => { const m = t.match(new RegExp(`\\s${n}="([^"]*)"`)); return m ? decode(m[1]) : null; };
const meta = (html, key) => { const t = tagList(html, "meta").find((m) => attr(m, "name") === key || attr(m, "property") === key); return t ? attr(t, "content") : null; };
const SHARE_BTN = /aria-haspopup="dialog"[^>]*>(?:(?!<\/button>)[\s\S])*Share Profile<\/button>/;
const hasShare = (html) => SHARE_BTN.test(html);
const NOTICE = "This studio isn&#x27;t public yet";

const cookies = {
  customer: await signInWithPassword("aanya@lilirve.dev"),
  admin: await signInWithPassword("admin@lilirve.dev"),
  owner: await signInWithPassword("ramesh@lilirve.dev"),
  meera: await signInWithPassword("meera@lilirve.dev"),
};

try {
  console.log("\n=== Approved studio: public, shareable, server-rendered metadata ===");
  {
    const r = await get(`/studio/${MEERA}`);
    const name = sql(`select studio_name from public.designer_profiles where id = '${MEERA}'`);
    const canonical = attr(tagList(r.text, "link").find((l) => attr(l, "rel") === "canonical") ?? "", "href");
    check("anonymous visitor: 200 and the studio renders", r.status === 200 && r.text.includes(name), r.status);
    check("anonymous visitor: Share Profile button is server-rendered", hasShare(r.text));
    check("no 'not public yet' notice on an approved studio", !r.text.includes(NOTICE));
    check("<title> names the studio", decode(headOf(r.text).match(/<title>([^<]*)<\/title>/)?.[1] ?? "").startsWith(name));
    check("canonical is the absolute https studio URL", canonical === `${SITE}/studio/${MEERA}`, canonical);
    check("og:url = canonical, og:type website, og:site_name HRUNA", meta(r.text, "og:url") === canonical && meta(r.text, "og:type") === "website" && meta(r.text, "og:site_name") === "HRUNA", { u: meta(r.text, "og:url"), t: meta(r.text, "og:type"), s: meta(r.text, "og:site_name") });
    check("og:title and og:description present", (meta(r.text, "og:title") ?? "").startsWith(name) && !!meta(r.text, "og:description") && !!meta(r.text, "description"));
    check("twitter:card summary_large_image", meta(r.text, "twitter:card") === "summary_large_image", meta(r.text, "twitter:card"));
    check("indexable (no robots noindex)", !/noindex/.test(meta(r.text, "robots") ?? ""), meta(r.text, "robots"));
    const og = meta(r.text, "og:image");
    check("og:image is an absolute URL", /^https?:\/\//.test(og ?? ""), og);
    if (og) {
      // Production images are on the public Supabase bucket or www.hruna.in; locally the bucket is
      // on 127.0.0.1, and the brand fallback is served by the app itself.
      const local = og.startsWith(SITE) ? og.replace(SITE, APP_URL) : og;
      const img = await fetch(local);
      check("og:image is publicly fetchable without auth, as an image", img.ok && /^image\//.test(img.headers.get("content-type") ?? ""), { og, status: img.status, type: img.headers.get("content-type") });
      check("og:image is not a signed/private URL", !/token=|\/object\/sign\//.test(og), og);
    }
    const api = await get(`/api/studio/${MEERA}`);
    check("/api/studio/<approved> → 200 for anonymous", api.status === 200 && JSON.parse(api.text).designer?.verified === true);

    console.log("\n=== Approved studio: no private data in the public HTML ===");
    const email = sql(`select u.email from auth.users u join public.designer_profiles p on p.user_id = u.id where p.id = '${MEERA}'`);
    const userId = sql(`select user_id from public.designer_profiles where id = '${MEERA}'`);
    const fileIds = sql(`select concat_ws(',', avatar_file_id, banner_file_id) from public.designer_profiles where id = '${MEERA}'`).split(",").filter(Boolean);
    const leaks = [
      [`account email (${email})`, r.text.includes(email)],
      // Public image URLs are <bucket>/<owner user id>/… by the existing upload convention
      // (app/api/uploads/route.ts) — the id is allowed there, nowhere else.
      ["owner user_id outside public image paths", r.text.replace(new RegExp(`(%2F|/)${userId}(%2F|/)`, "g"), "").includes(userId)],
      ["storage file ids", fileIds.some((f) => r.text.includes(f))],
      ["signed storage URLs", /\/object\/sign\//.test(r.text)],
      ["verification fields", /identity_status|portfolio_review_note|profile_review_note|identity_failure_reason|overall_status/.test(r.text)],
      ["request-image bucket", /request-images|verification-documents/.test(r.text)],
    ].filter(([, bad]) => bad).map(([n]) => n);
    check("HTML has no account email, user id, file ids, signed URLs or verification data", leaks.length === 0, leaks);
  }

  console.log("\n=== Every non-approved status: hidden from the public, visible to owner + admin ===");
  for (const status of ["not_submitted", "pending", "rejected", "suspended"]) {
    setStatus(RAMESH, status);
    const anon = await get(`/studio/${RAMESH}`);
    const cust = await get(`/studio/${RAMESH}`, cookies.customer);
    const otherDesigner = await get(`/studio/${RAMESH}`, cookies.meera);
    const apiAnon = await get(`/api/studio/${RAMESH}`);
    const apiCust = await get(`/api/studio/${RAMESH}`, cookies.customer);
    check(`${status}: anonymous → 404 page, noindex, no studio content`, anon.status === 404 && /noindex/.test(meta(anon.text, "robots") ?? "") && !anon.text.includes("Naidu Tailoring Works") && !hasShare(anon.text), anon.status);
    check(`${status}: customer → 404 page`, cust.status === 404 && !cust.text.includes("Naidu Tailoring Works"), cust.status);
    check(`${status}: another designer → 404 page`, otherDesigner.status === 404, otherDesigner.status);
    check(`${status}: /api/studio → 404 for anonymous and customer`, apiAnon.status === 404 && apiCust.status === 404, [apiAnon.status, apiCust.status]);
    const own = await get(`/studio/${RAMESH}`, cookies.owner);
    const adm = await get(`/studio/${RAMESH}`, cookies.admin);
    check(`${status}: owner sees it (200) with the notice, noindex, NO share button`, own.status === 200 && own.text.includes(NOTICE) && !hasShare(own.text) && /noindex/.test(meta(own.text, "robots") ?? ""), own.status);
    check(`${status}: admin sees it (200) with the notice, NO share button`, adm.status === 200 && adm.text.includes(NOTICE) && !hasShare(adm.text), adm.status);
    const dash = await get("/designer/studio", cookies.owner);
    check(`${status}: owner's dashboard has no share button`, dash.status === 200 && !hasShare(dash.text), dash.status);
  }
  setStatus(RAMESH, "approved");
  {
    const r = await get(`/studio/${RAMESH}`);
    check("same designer once approved: public 200 with Share button (badge reflects live status)", r.status === 200 && hasShare(r.text) && !r.text.includes(NOTICE), r.status);
  }
  setStatus(RAMESH, original[RAMESH]);

  console.log("\n=== Suspension after sharing: an already-shared link stops working ===");
  {
    const before = await get(`/studio/${MEERA}`);
    setStatus(MEERA, "suspended");
    const after = await get(`/studio/${MEERA}`);
    const afterApi = await get(`/api/studio/${MEERA}`);
    setStatus(MEERA, "approved");
    const restored = await get(`/studio/${MEERA}`);
    check("shared link: 200 → 404 immediately after suspension (page + API)", before.status === 200 && after.status === 404 && afterApi.status === 404, [before.status, after.status, afterApi.status]);
    check("reinstated designer: link works again", restored.status === 200 && hasShare(restored.text), restored.status);
  }

  console.log("\n=== Designer dashboard ===");
  {
    const d = await get("/designer/studio", cookies.meera);
    check("approved designer's My Studio has a Share Profile button", d.status === 200 && hasShare(d.text), d.status);
  }
} finally {
  setStatus(MEERA, original[MEERA]);
  setStatus(RAMESH, original[RAMESH]);
}

// ---------------------------------------------------------------- browser
const { chromium, devices } = await import("playwright");
const browser = await chromium.launch();
const STUDIO_URL = `${SITE}/studio/${MEERA}`;
const studioName = sql(`select studio_name from public.designer_profiles where id = '${MEERA}'`);
const MESSAGE = profileShareMessage(studioName, STUDIO_URL);

async function page(opts = {}, init) {
  const ctx = await browser.newContext({ ...opts, permissions: ["clipboard-read", "clipboard-write"] });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  await p.goto(`${APP_URL}/studio/${MEERA}`, { waitUntil: "networkidle", timeout: 90000 });
  return { ctx, p };
}
const trigger = (p) => p.locator('button[aria-haspopup="dialog"]', { hasText: "Share Profile" });
// The visible toast stack (hooks/use-toast.tsx) plus the button's own screen-reader live region.
const toastText = (p) => p.evaluate(() => [...document.querySelectorAll("div.fixed.bottom-6, [aria-live]")].map((e) => e.textContent.trim()).filter(Boolean).join(" | "));
const liveText = (p) => p.evaluate(() => [...document.querySelectorAll("[aria-live]")].map((e) => e.textContent.trim()).join(" | "));

try {
  console.log("\n=== Browser: native share (mobile) ===");
  {
    const { ctx, p } = await page(devices["Pixel 7"], () => {
      window.__shared = [];
      navigator.share = async (d) => { window.__shared.push(d); };
      navigator.canShare = () => true;
    });
    await trigger(p).click();
    await p.waitForTimeout(300);
    const shared = await p.evaluate(() => window.__shared);
    check("native share called once with the canonical URL and studio title", shared.length === 1 && shared[0].url === STUDIO_URL && shared[0].title === `${studioName} on HRUNA`, shared);
    check("no popover opened when the native sheet was used", !(await p.locator('[role="dialog"]').isVisible()));
    await ctx.close();
  }
  {
    const { ctx, p } = await page(devices["Pixel 7"], () => {
      navigator.share = async () => { throw new DOMException("cancelled", "AbortError"); };
    });
    await trigger(p).click();
    await p.waitForTimeout(400);
    const t = await toastText(p);
    check("user cancels native share: silent (no popover, no error toast)", !(await p.locator('[role="dialog"]').isVisible()) && !/couldn|error|fail/i.test(t), t);
    await ctx.close();
  }
  {
    const { ctx, p } = await page(devices["Pixel 7"], () => {
      navigator.share = async () => { throw new DOMException("denied", "NotAllowedError"); };
    });
    await trigger(p).click();
    check("native share failing for another reason falls back to the share menu", await p.locator('[role="dialog"]').isVisible());
    await ctx.close();
  }

  console.log("\n=== Browser: desktop fallback menu ===");
  {
    const { ctx, p } = await page({ viewport: { width: 1280, height: 900 } }, () => { delete Navigator.prototype.share; delete navigator.share; });
    const t = trigger(p);
    check("trigger is collapsed initially", (await t.getAttribute("aria-expanded")) === "false");
    await t.click();
    const dlg = p.locator('[role="dialog"]');
    check("unsupported native share: the menu opens", await dlg.isVisible());
    check("aria-expanded true and aria-controls points at the menu", (await t.getAttribute("aria-expanded")) === "true" && (await t.getAttribute("aria-controls")) === (await dlg.getAttribute("id")));
    const items = await dlg.locator("button, a").allTextContents();
    check("menu offers Copy link, WhatsApp and Instagram (and no 'Share via…' without native support)", items.some((s) => /copy link/i.test(s)) && items.some((s) => /whatsapp/i.test(s)) && items.some((s) => /instagram/i.test(s)) && !items.some((s) => /share via/i.test(s)), items);
    check("menu shows the read-only studio link", (await dlg.locator("input[readonly]").inputValue()) === STUDIO_URL);

    const wa = dlg.locator("a", { hasText: /whatsapp/i });
    const href = await wa.getAttribute("href");
    check("WhatsApp link = wa.me with the encoded share message", href === whatsappShareUrl(MESSAGE) && new URL(href).searchParams.get("text") === MESSAGE, href);
    check("WhatsApp opens in a new tab with noopener", (await wa.getAttribute("target")) === "_blank" && /noopener/.test((await wa.getAttribute("rel")) ?? ""));

    await dlg.locator("button", { hasText: /copy link/i }).click();
    await p.waitForTimeout(300);
    check("Copy link: clipboard holds the studio URL", (await p.evaluate(() => navigator.clipboard.readText())) === STUDIO_URL);
    check("Copy link: 'Profile link copied!' toast", /Profile link copied!/.test(await toastText(p)), await toastText(p));
    check("Copy link: result announced to screen readers (aria-live)", /Profile link copied!/.test(await liveText(p)), await liveText(p));

    if (!(await dlg.isVisible())) await t.click();
    await dlg.locator("button", { hasText: /instagram/i }).click();
    await p.waitForTimeout(300);
    const clip = (await p.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n"); // Windows clipboard uses CRLF
    check("Instagram: copies the promotional message (never claims to post)", clip === MESSAGE && /paste it into your Instagram/i.test(await toastText(p)) && !/posted|shared to instagram/i.test(await toastText(p)), { clip, toast: await toastText(p) });

    // Outside click closes.
    if (!(await dlg.isVisible())) await t.click();
    await p.mouse.click(10, 500);
    check("click outside closes the menu", !(await dlg.isVisible()));
    await ctx.close();
  }

  console.log("\n=== Browser: clipboard failure ===");
  {
    const { ctx, p } = await page({ viewport: { width: 1280, height: 900 } }, () => {
      delete Navigator.prototype.share; delete navigator.share;
      Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("denied")), readText: () => Promise.resolve("") } });
      document.execCommand = () => false;
    });
    await trigger(p).click();
    await p.locator('[role="dialog"] button', { hasText: /copy link/i }).click();
    await p.waitForTimeout(300);
    const sel = await p.evaluate(() => { const el = document.activeElement; return el?.tagName === "INPUT" ? el.value.slice(el.selectionStart, el.selectionEnd) : null; });
    check("failure toast shown", /Couldn.t copy automatically/.test(await toastText(p)), await toastText(p));
    check("the link field is focused and fully selected for manual copy", sel === STUDIO_URL, sel);
    await ctx.close();
  }

  console.log("\n=== Browser: keyboard ===");
  {
    const { ctx, p } = await page({ viewport: { width: 1280, height: 900 } }, () => { delete Navigator.prototype.share; delete navigator.share; });
    await trigger(p).focus();
    await p.keyboard.press("Enter");
    await p.waitForTimeout(150);
    const focusedInMenu = await p.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
    check("Enter opens the menu and moves focus into it", (await p.locator('[role="dialog"]').isVisible()) && focusedInMenu);
    await p.keyboard.press("Tab");
    check("Tab moves between menu items", await p.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')));
    await p.keyboard.press("Escape");
    await p.waitForTimeout(150);
    const back = await p.evaluate(() => document.activeElement?.getAttribute("aria-haspopup") === "dialog");
    check("Escape closes the menu and returns focus to the trigger", !(await p.locator('[role="dialog"]').isVisible()) && back);
    await ctx.close();
  }

  console.log("\n=== Browser: mobile layout ===");
  for (const width of [360, 390]) {
    const { ctx, p } = await page({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, () => { delete Navigator.prototype.share; delete navigator.share; });
    const t = trigger(p);
    const b = await t.boundingBox();
    check(`${width}px: share button on screen, ≥44px tall`, b && b.x >= 0 && b.x + b.width <= width + 1 && b.height >= 44, b);
    await t.tap();
    const d = await p.locator('[role="dialog"]').boundingBox();
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    check(`${width}px: menu fits within the viewport, no sideways scroll`, d && d.x >= 0 && d.x + d.width <= width + 1 && sw <= width, { d, sw });
    await ctx.close();
  }

  console.log("\n=== Browser: designer dashboard ===");
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
    const p = await ctx.newPage();
    await p.goto(`${APP_URL}/login`, { waitUntil: "networkidle", timeout: 90000 });
    await p.fill("#email", "meera@lilirve.dev");
    await p.fill("#password", seedPassword());
    await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click('button[type="submit"]')]);
    await p.goto(`${APP_URL}/designer/studio`, { waitUntil: "networkidle" });
    await trigger(p).click();
    await p.locator('[role="dialog"] button', { hasText: /copy link/i }).click();
    await p.waitForTimeout(300);
    check("dashboard: menu opens directly and Copy link copies the public URL", (await p.evaluate(() => navigator.clipboard.readText())) === STUDIO_URL);
    await ctx.close();
  }
} finally {
  await browser.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
