// Unit tests for lib/share/profile-share.ts — the share message, the native-share payload and the
// WhatsApp link. No app, no database. Run with: node --test scripts/test-profile-share-unit.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { SHARE_TAGLINE, nativeShareData, profileShareMessage, whatsappShareUrl } from "../lib/share/profile-share.ts";

const STUDIO_URL = "https://www.hruna.in/studio/d1000000-0000-0000-0000-000000000001";

test("the share message names the studio, links it and carries the HRUNA tagline", () => {
  const m = profileShareMessage("Atelier Meera", STUDIO_URL);
  assert.equal(
    m,
    `Discover Atelier Meera on HRUNA!\n\nExplore their fashion portfolio, designs and custom clothing services.\n\nVisit their studio: ${STUDIO_URL}\n\n${SHARE_TAGLINE}`
  );
  assert.equal(SHARE_TAGLINE, "Where Vision Meets Craft — HRUNA.");
});

test("the native share payload sends the URL once, separately from the text", () => {
  const d = nativeShareData("Atelier Meera", STUDIO_URL);
  assert.equal(d.url, STUDIO_URL);
  assert.equal(d.title, "Atelier Meera on HRUNA");
  assert.ok(d.text.startsWith("Discover Atelier Meera on HRUNA!"));
  assert.ok(!d.text.includes(STUDIO_URL), "the link must not appear twice when a share target appends the url");
});

test("the WhatsApp link is wa.me with a fully encoded message that decodes back exactly", () => {
  const msg = profileShareMessage(`Ana & "Co" — Bridal/Couture 100% ✨ #1?`, STUDIO_URL);
  const link = whatsappShareUrl(msg);
  assert.ok(link.startsWith("https://wa.me/?text="));
  const encoded = link.slice("https://wa.me/?text=".length);
  assert.ok(!/[\s&#?"]/.test(encoded), "no raw spaces, newlines, &, #, ? or quotes may leak into the query");
  assert.equal(new URL(link).searchParams.get("text"), msg);
});
