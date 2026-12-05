import Link from "next/link";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { DressLineArt } from "@/components/brand/DressLineArt";

// Shared frame for every authentication screen (login, create account, verify email, forgot / reset /
// set password, email change, link errors, switch account). Purely presentational — the pages own all
// auth logic.
//
// Brand: deep burgundy + warm ivory. `--hruna-primary` re-tints every `primary` utility inside this
// frame (buttons, links, input focus rings) to the logo burgundy — see tailwind.config.ts — so the
// forms themselves stay untouched. Phones get the logo + form only (no decoration competing with the
// fields); from lg the burgundy side panel carries the cream dress line-art and the quote.
export function AuthShell({
  children,
  quote = "“Every garment begins as a private conversation between vision and craft.”",
}: {
  children: React.ReactNode;
  quote?: string;
}) {
  return (
    <div
      className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-surface"
      style={{ "--hruna-primary": "84 0 32" } as React.CSSProperties}
    >
      <div className="flex flex-col px-6 sm:px-10 md:px-20 py-10 md:py-14">
        <Link
          href="/"
          className="font-display text-2xl tracking-[0.2em] text-brand-burgundy mb-10 md:mb-14 flex items-center gap-3 w-fit"
        >
          <BrandLogo size={40} priority /> HRUNA
        </Link>
        {/* Top-aligned, not vertically centred: several pages render a short loading state first,
            and a centred card would jump up when the full form replaces it (layout shift). */}
        <div className="w-full max-w-sm sm:max-w-[30rem] mx-auto lg:mx-0 lg:mt-[4vh]">
          {/* A soft card from sm up; on phones the form keeps the full width (no card padding). */}
          <div className="motion-safe:animate-[slideUp_0.35s_ease-out] sm:rounded-2xl sm:bg-white/85 sm:border sm:border-brand-burgundy/10 sm:px-12 sm:py-11 sm:shadow-[0_1px_2px_rgb(84_0_32/0.04),0_18px_40px_-20px_rgb(84_0_32/0.18)] [&_h1]:text-brand-burgundy">
            {children}
          </div>
        </div>
      </div>
      <aside className="relative hidden lg:flex flex-col items-center justify-center overflow-hidden bg-brand-burgundy px-16 py-16 text-brand-cream">
        {/* A faint lighter glow behind the drawing, so the panel isn't one flat block of colour. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_42%,rgb(255_255_255/0.07),transparent_70%)]"
        />
        <DressLineArt
          tone="cream"
          height={420}
          // Not `priority`: the panel is display:none below lg, and a lazy image there never loads.
          responsive
          className="relative h-[min(44vh,420px)] w-auto"
        />
        <div aria-hidden="true" className="relative mt-10 h-px w-16 bg-scrapbook-rose" />
        <p className="relative mt-8 max-w-md text-center font-display text-2xl italic leading-snug">{quote}</p>
        <p className="relative mt-6 text-[11px] font-medium tracking-[0.32em] text-scrapbook-rose">
          WHERE VISION MEETS CRAFT
        </p>
      </aside>
    </div>
  );
}
