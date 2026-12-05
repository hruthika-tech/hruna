import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * The official HRUNA logos (generated from the supplied artwork in brand-source/ by
 * scripts/brand/build-brand-assets.py — never redrawn):
 *  - primary:   cream H + hanger on a deep burgundy square. Main branding: headers, auth, footer,
 *               dark surfaces. Shown as a tile with softly rounded corners (well clear of the H).
 *  - secondary: burgundy H with a cream hanger on transparent. Compact placements on light surfaces.
 *
 * Shown beside the "HRUNA" wordmark, which stays the accessible name, so the image is decorative.
 * `size` is the rendered HEIGHT in px; the width follows the logo's own aspect ratio. Fixed size, so it
 * never shifts layout; shrink-0 so a tight header never squashes it. Pass `responsive` with h-/w-
 * classes to size it per breakpoint instead (`size` then only sets the intrinsic size served).
 */
const LOGOS = {
  primary: { src: "/brand/hruna-logo-primary.png", w: 512, h: 512, shape: "rounded-[22%]" },
  secondary: { src: "/brand/hruna-logo-secondary.png", w: 542, h: 512, shape: "" },
} as const;

export type BrandLogoVariant = keyof typeof LOGOS;

export function BrandLogo({
  variant = "primary",
  size = 32,
  className,
  priority = false,
  responsive = false,
}: {
  variant?: BrandLogoVariant;
  size?: number;
  className?: string;
  priority?: boolean;
  responsive?: boolean;
}) {
  const logo = LOGOS[variant];
  const width = Math.round((size * logo.w) / logo.h);
  return (
    <Image
      src={logo.src}
      alt=""
      aria-hidden="true"
      width={width}
      height={size}
      priority={priority}
      // Always above the fold or in an open menu: fetch right away (not lazy), but only pages that
      // pass `priority` also preload it — the landing page keeps its preload budget for the hero.
      loading={priority ? undefined : "eager"}
      className={cn("shrink-0 object-contain", logo.shape, className)}
      style={responsive ? undefined : { width, height: size }}
    />
  );
}
