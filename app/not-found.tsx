import Link from "next/link";
import { LinkButton } from "@/components/ui/Button";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { DressLineArt } from "@/components/brand/DressLineArt";

export default function NotFound() {
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center text-center px-6 py-16"
      // Burgundy `primary` here too (see AuthShell / tailwind.config.ts), matching the logo and art.
      style={{ "--hruna-primary": "84 0 32" } as React.CSSProperties}
    >
      <Link href="/" className="font-display text-xl tracking-[0.2em] text-brand-burgundy flex items-center gap-2.5 mb-12">
        <BrandLogo variant="secondary" size={30} /> HRUNA
      </Link>
      <DressLineArt height={120} className="mb-8" />
      <p className="font-display text-6xl text-brand-burgundy mb-4">404</p>
      <h1 className="text-headline-md mb-3">This page hasn't been designed yet</h1>
      <p className="text-ink-variant mb-8 max-w-sm">The page you're looking for doesn't exist or may have moved.</p>
      <LinkButton href="/home">Back to Home</LinkButton>
    </div>
  );
}
