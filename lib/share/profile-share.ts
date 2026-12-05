// Text and links for sharing a designer's public studio (components/designer/ShareProfileButton.tsx).
// Pure functions — no imports — so scripts/test-profile-share-unit.mjs can test them directly.
// The studio URL itself is always built server-side from the canonical host (lib/seo.ts absoluteUrl).

export const SHARE_TAGLINE = "Where Vision Meets Craft — HRUNA.";

/** The full promotional message, used for WhatsApp and "copy message" (Instagram bios/captions/DMs). */
export function profileShareMessage(studioName: string, url: string): string {
  return [
    `Discover ${studioName} on HRUNA!`,
    "Explore their fashion portfolio, designs and custom clothing services.",
    `Visit their studio: ${url}`,
    SHARE_TAGLINE,
  ].join("\n\n");
}

/** Payload for navigator.share(): the URL travels separately (share targets attach it themselves),
 *  so the text leaves it out to avoid the link appearing twice. */
export function nativeShareData(studioName: string, url: string): { title: string; text: string; url: string } {
  return {
    title: `${studioName} on HRUNA`,
    text: `Discover ${studioName} on HRUNA! Explore their fashion portfolio, designs and custom clothing services. ${SHARE_TAGLINE}`,
    url,
  };
}

/** WhatsApp's documented click-to-chat share link with a prefilled message (no account access). */
export function whatsappShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
