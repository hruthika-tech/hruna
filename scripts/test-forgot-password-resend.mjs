// HRUNA — "Resend reset link" on the /forgot-password success screen, in a real browser against the
// LOCAL stack (real Supabase recovery emails, read back from Mailpit):
//   • the resend reuses the address already entered (no second email field) and goes through the
//     same /api/auth/forgot-password route (Supabase resetPasswordForEmail, /reset-password redirect);
//   • loading, success and error states, announced via role="status" / role="alert";
//   • a 30 s cooldown (countdown, disabled button) after the first email and after each resend, and
//     after a rate-limit refusal — but not after other failures;
//   • rapid repeated clicks send ONE request;
//   • a known and an unknown address get identical screens and messages (no account enumeration),
//     and only the known one receives email;
//   • the resent email's link still lands on the /reset-password form;
//   • the server-side Supabase limit answers an immediate repeat with 429 + a friendly message;
//   • no horizontal overflow at 320 / 360 / 390 px.
// The 30 s waits use Playwright's fake clock (network stays real).
// Prereqs: see scripts/lib/test-auth.mjs (local stack + the app on HRUNA_TEST_APP_URL; the auth link
// allow-list needs the app on 127.0.0.1:3000). Run: node scripts/test-forgot-password-resend.mjs

import { APP_URL, MAILPIT_URL, assertLocalTestEnvironment } from "./lib/test-auth.mjs";

await assertLocalTestEnvironment();
const KNOWN = "aanya@lilirve.dev"; // seeded customer (supabase/seed.sql)
const UNKNOWN = `nobody-${Date.now()}@example.com`;
const SUBJECT = "Reset Your HRUNA Password";
const ROUTE = "**/api/auth/forgot-password";
const SHOTS = process.env.HRUNA_TEST_SHOTS_DIR;

let passed = 0, failed = 0;
const check = (name, ok, detail) => {
  if (ok) { passed++; console.log(`  \x1b[32m✓\x1b[0m ${name}`); }
  else { failed++; console.log(`  \x1b[31m✗\x1b[0m ${name}${detail === undefined ? "" : `\n      ${JSON.stringify(detail).slice(0, 400)}`}`); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Recovery emails to `to` that arrived after `since` (newest first). */
async function recoveryMails(to, since) {
  const list = await (await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}&limit=50`)).json();
  return (list.messages ?? []).filter(
    (m) => m.To?.some((t) => t.Address.toLowerCase() === to.toLowerCase()) && m.Subject === SUBJECT && Date.parse(m.Created) >= since - 1500
  );
}
async function waitForMails(to, since, n) {
  for (let i = 0; i < 40; i++) {
    const m = await recoveryMails(to, since);
    if (m.length >= n) return m;
    await sleep(300);
  }
  return recoveryMails(to, since);
}

const { chromium } = await import("playwright");
const browser = await chromium.launch();

/** A page with a fake clock, a request counter for the reset route, and console-error capture. */
async function open({ width = 1440, height = 900, mobile = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage();
  await page.clock.install();
  const requests = [];
  const errors = [];
  page.on("request", (r) => { if (r.url().includes("/api/auth/forgot-password")) requests.push(r.postDataJSON?.() ?? null); });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${APP_URL}/forgot-password`, { waitUntil: "networkidle" });
  return { context, page, requests, errors };
}
const button = (page) => page.getByTestId("resend-reset-link");
const statusText = async (page) => (await page.getByTestId("resend-status").innerText()).trim();
async function submit(page, email) {
  await page.fill("#email", email);
  await page.click('button[type="submit"]');
  await page.getByTestId("forgot-password-sent").waitFor({ timeout: 15000 });
}

console.log("\n=== 1. First request → success screen with a resend button on cooldown ===");
const t0 = Date.now();
const A = await open();
{
  const { page, requests } = A;
  await submit(page, KNOWN);
  check("1a. 'Check your email' screen shows the address that was entered", (await page.locator("h1").innerText()).includes("Check your email") && (await page.getByTestId("forgot-password-sent").innerText()).includes(KNOWN));
  check("1b. No second email field on the success screen (the address is reused)", (await page.locator('input[type="email"]').count()) === 0);
  check("1c. Resend button is visible and disabled during the first 30 s", (await button(page).isVisible()) && (await button(page).isDisabled()));
  check("1d. Countdown reads 'Resend available in 30 seconds'", /Resend available in (30|29) seconds/.test(await button(page).innerText()), await button(page).innerText());
  await page.clock.fastForward(10_000);
  check("1e. Countdown ticks down (≈20 s left after 10 s)", /Resend available in (20|19|21) seconds/.test(await button(page).innerText()), await button(page).innerText());
  await button(page).click({ force: true }).catch(() => undefined);
  await sleep(300);
  check("1f. Clicking during the cooldown sends nothing", requests.length === 1, requests.length);
  const mails = await waitForMails(KNOWN, t0, 1);
  check("1g. The first reset email was delivered", mails.length === 1, mails.length);
}

console.log("\n=== 2. Successful resend: loading state, one request for many clicks, success, new cooldown ===");
{
  const { page, requests } = A;
  await page.clock.fastForward(21_000);
  check("2a. After 30 s the button is enabled and reads 'Resend reset link'", (await button(page).isEnabled()) && (await button(page).innerText()).trim() === "Resend reset link", await button(page).innerText());
  // Hold the request for a moment so the loading state is observable.
  await page.route(ROUTE, async (route) => { await sleep(1200); await route.continue(); });
  const before = requests.length;
  const t1 = Date.now();
  await button(page).click();
  // Hammer it while the request is in flight.
  for (let i = 0; i < 5; i++) await button(page).click({ force: true, timeout: 500 }).catch(() => undefined);
  await sleep(150);
  check("2b. Loading state: button shows 'Sending…' and is disabled", (await button(page).innerText()).includes("Sending") && (await button(page).isDisabled()), await button(page).innerText());
  check("2c. Loading is announced in the polite status region", (await statusText(page)).includes("Sending a new reset link"), await statusText(page));
  await page.getByTestId("resend-status").filter({ hasText: "on its way" }).waitFor({ timeout: 15000 });
  await page.unroute(ROUTE);
  check("2d. Six rapid clicks → exactly ONE request", requests.length - before === 1, requests.length - before);
  check("2e. The resend reused the entered address", requests.at(-1)?.email === KNOWN, requests.at(-1));
  check("2f. Success message (generic, no account confirmation) in role=status", /If an account exists for that email, a new reset link is on its way/.test(await statusText(page)), await statusText(page));
  check("2g. A new 30 s cooldown started", (await button(page).isDisabled()) && /Resend available in (30|29) seconds/.test(await button(page).innerText()), await button(page).innerText());
  const mails = await waitForMails(KNOWN, t1, 1);
  check("2h. The resent reset email was delivered", mails.length >= 1, mails.length);

  console.log("\n=== 3. The resent link still opens the password-reset flow ===");
  const full = await (await fetch(`${MAILPIT_URL}/api/v1/message/${mails[0].ID}`)).json();
  const href = [...(full.HTML ?? "").matchAll(/href="([^"]+)"/g)].map((x) => x[1].replace(/&amp;/g, "&")).find((h) => h.includes("token_hash="));
  check("3a. The email links to /auth/confirm with type=recovery", !!href && new URL(href).pathname === "/auth/confirm" && new URL(href).searchParams.get("type") === "recovery", href);
  if (href) {
    const u = new URL(href);
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await p.goto(`${APP_URL}${u.pathname}${u.search}`, { waitUntil: "networkidle" });
    await p.waitForSelector('#password, [role="alert"]', { timeout: 30000 }).catch(() => undefined);
    check("3b. Following it lands on /reset-password with the new-password form", new URL(p.url()).pathname === "/reset-password" && (await p.locator("#password").count()) === 1 && (await p.locator("#confirmPassword").count()) === 1, p.url());
    await ctx.close(); // the password itself is not changed
  }
}

console.log("\n=== 4. Failed resends: friendly errors, announced; cooldown only for rate limits ===");
{
  const { page, requests } = A;
  await page.clock.fastForward(31_000);
  await page.route(ROUTE, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ status: "error", code: "reset_unavailable", message: "We couldn't send a reset link just now. Please try again in a moment." }) }));
  await button(page).click();
  await page.getByTestId("resend-error").waitFor({ timeout: 10000 });
  check("4a. Service failure → friendly error in role=alert", (await page.getByRole("alert").filter({ hasText: "couldn't send a reset link" }).count()) === 1);
  check("4b. …the status region drops the old success text", (await statusText(page)) === "", await statusText(page));
  check("4c. …and the button is usable again right away (no cooldown for a failed send)", (await button(page).isEnabled()) && (await button(page).innerText()).trim() === "Resend reset link");

  await page.unroute(ROUTE);
  await page.route(ROUTE, (route) => route.abort("internetdisconnected"));
  await button(page).click();
  await page.getByTestId("resend-error").filter({ hasText: "couldn't reach HRUNA" }).waitFor({ timeout: 10000 }).catch(() => undefined);
  check("4d. Network failure → 'couldn't reach HRUNA' error", (await page.getByTestId("resend-error").innerText()).includes("couldn't reach HRUNA"), await page.getByTestId("resend-error").innerText().catch(() => ""));

  await page.unroute(ROUTE);
  await page.route(ROUTE, (route) => route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ status: "error", code: "rate_limited", message: "Too many attempts. Please wait a moment and try again." }) }));
  await button(page).click();
  await page.getByTestId("resend-error").filter({ hasText: "Too many attempts" }).waitFor({ timeout: 10000 }).catch(() => undefined);
  check("4e. Rate-limited (429) → 'Too many attempts' error", (await page.getByTestId("resend-error").innerText()).includes("Too many attempts"));
  check("4f. …and the 30 s cooldown starts", (await button(page).isDisabled()) && /Resend available in (30|29) seconds/.test(await button(page).innerText()), await button(page).innerText());
  await page.unroute(ROUTE);
  check("4g. No uncaught page errors on the success screen", A.errors.length === 0, A.errors);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/forgot-resend-error-1440.png` });
  await A.context.close();
  void requests;
}

console.log("\n=== 5. Supabase's own limit is enforced server-side ===");
{
  // Two immediate requests for the same address: Supabase refuses the second (local max_frequency),
  // and the route turns that into a 429 with a friendly message — the UI cooldown is not the guard.
  const post = () => fetch(`${APP_URL}/api/auth/forgot-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: KNOWN }) });
  // Sent one after the other (as clicks would be). Two requests fired at the very same instant can
  // both slip past Supabase's per-user check; a user's clicks never do.
  const r1 = await post();
  const r2 = await post();
  const statuses = [r1.status, r2.status].sort();
  const bodies = await Promise.all([r1.json(), r2.json()]);
  const limited = bodies.find((b) => b.code === "rate_limited");
  check("5a. An immediate repeat for the same address: first accepted, second refused with 429 'Too many attempts'", r1.status === 200 && r2.status === 429 && /Too many attempts/.test(limited?.message ?? ""), { statuses, bodies });
}

console.log("\n=== 6. Unknown address: identical experience, no email ===");
{
  const tU = Date.now();
  const U = await open();
  await submit(U.page, UNKNOWN);
  const sentText = (await U.page.getByTestId("forgot-password-sent").innerText()).replace(UNKNOWN, "<email>");
  await U.page.clock.fastForward(31_000);
  await button(U.page).click();
  await U.page.getByTestId("resend-status").filter({ hasText: "on its way" }).waitFor({ timeout: 15000 });
  const msg = await statusText(U.page);
  check("6a. Same success screen as a registered address", /Check your email/.test(sentText) && /If an account exists for <email>/.test(sentText), sentText);
  check("6b. Same resend success message as a registered address", msg.startsWith("If an account exists for that email, a new reset link is on its way."), msg);
  await sleep(1500);
  check("6c. No email is sent to an unregistered address", (await recoveryMails(UNKNOWN, tU)).length === 0);
  await U.context.close();
}

console.log("\n=== 7. Mobile layout ===");
for (const width of [320, 360, 390]) {
  const M = await open({ width, height: 760, mobile: true });
  await submit(M.page, UNKNOWN);
  const box = await button(M.page).boundingBox();
  const overflow = await M.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const labelFits = await button(M.page).evaluate((b) => b.scrollWidth <= b.clientWidth + 1);
  check(`7a. ${width}px: no horizontal overflow, button fully on screen, countdown label fits`, overflow === 0 && box && box.x >= 0 && box.x + box.width <= width && labelFits, { overflow, box, labelFits });
  if (SHOTS) await M.page.screenshot({ path: `${SHOTS}/forgot-resend-${width}.png`, fullPage: true });
  await M.context.close();
}
if (SHOTS) {
  const D = await open();
  await submit(D.page, UNKNOWN);
  await D.page.screenshot({ path: `${SHOTS}/forgot-resend-cooldown-1440.png` });
  await D.page.clock.fastForward(31_000);
  await D.page.screenshot({ path: `${SHOTS}/forgot-resend-ready-1440.png` });
  await button(D.page).click();
  await D.page.getByTestId("resend-status").filter({ hasText: "on its way" }).waitFor({ timeout: 15000 });
  await D.page.screenshot({ path: `${SHOTS}/forgot-resend-success-1440.png` });
  await D.context.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
