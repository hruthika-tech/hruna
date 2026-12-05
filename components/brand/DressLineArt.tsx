import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * HRUNA's dress line-art — a secondary, decorative brand element (never the logo). Two colourways of
 * the same supplied drawing: `burgundy` for light surfaces, `cream` for dark ones. Always decorative
 * (alt="", aria-hidden), never interactive, and always object-contain so it keeps its own proportions.
 *
 * `height` is the rendered height in px (the width follows the drawing's aspect ratio) and also sets
 * the size the image optimiser serves. Pass `responsive` with h- + w-auto classes to size it per
 * breakpoint instead.
 */
const ART = {
  burgundy: { src: "/brand/hruna-dress-lineart.png", w: 907, h: 800 },
  cream: { src: "/brand/hruna-dress-lineart-cream.png", w: 818, h: 800 },
} as const;

export function DressLineArt({
  tone = "burgundy",
  height,
  className,
  priority = false,
  responsive = false,
}: {
  tone?: keyof typeof ART;
  height: number;
  className?: string;
  priority?: boolean;
  responsive?: boolean;
}) {
  const art = ART[tone];
  const width = Math.round((height * art.w) / art.h);
  return (
    <Image
      src={art.src}
      alt=""
      aria-hidden="true"
      width={width}
      height={height}
      priority={priority}
      draggable={false}
      className={cn("pointer-events-none select-none object-contain", className)}
      style={responsive ? undefined : { height, width: "auto" }}
    />
  );
}
