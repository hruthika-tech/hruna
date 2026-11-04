import { Footer } from "@/components/layout/Footer";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { CoutureHero } from "@/components/landing/couture/CoutureHero";
import { CoutureJourney } from "@/components/landing/couture/CoutureJourney";
import { CoutureDesignerBook } from "@/components/landing/couture/CoutureDesignerBook";
import { CoutureMoodboard } from "@/components/landing/couture/CoutureMoodboard";
import { SectionMorph } from "@/components/landing/couture/SectionMorph";
import { SectionCircularCarousel } from "@/components/landing/couture/SectionCircularCarousel";
import "@/components/landing/couture/couture.css";
import { CoutureWhyHruna } from "@/components/landing/couture/CoutureWhyHruna";
import { CoutureFinalCTA } from "@/components/landing/couture/CoutureFinalCTA";
import { LazyBackgrounds } from "@/components/landing/couture/LazyBackgrounds";
import { createClient } from "@/lib/supabase/server";
import { listApprovedDesigners, listDresses, getPlatformStats } from "@/lib/customer/discovery";
import { redirect } from "next/navigation";
import { strayEmailLinkPath } from "@/lib/auth/auth-flows";
import { pageMetadata, siteJsonLd } from "@/lib/seo";

// The homepage owns "custom-made clothing from independent designers in India" (Discover owns the
// designer directory, About the how-it-works process); the site-wide defaults in lib/seo.ts stay the
// brand tagline.
export const metadata = pageMetadata({
  title: "HRUNA — Custom Clothing from Independent Fashion Designers in India",
  absoluteTitle: true,
  description:
    "Custom-made clothing from independent fashion designers, boutiques and tailors in India. Browse verified studios, compare proposals, get a piece made for you.",
  path: "/",
});

// The landing page is a thin server-side orchestrator: fetch real data once, hand it down to six
// section components (components/landing/sections/) rather than one giant page file. No mock/seed
// data anywhere — every designer, dress and stat below is real.
export default async function LandingPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  // An email verification link that Supabase sent to the bare Site URL (its redirect_to wasn't
  // allow-listed) is finished by /auth/confirm instead of being dropped here — see strayEmailLinkPath.
  const one = (name: string) => {
    const v = searchParams[name];
    return Array.isArray(v) ? v[0] : v;
  };
  const strayLink = strayEmailLinkPath(one);
  if (strayLink) redirect(strayLink);

  const supabase = createClient();
  const [designers, dresses, stats] = await Promise.all([
    listApprovedDesigners(supabase, 6),
    listDresses(supabase, 10),
    getPlatformStats(supabase),
  ]);
  const designersById = new Map(designers.map((d) => [d.id, d]));

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: siteJsonLd() }} />
      {/* The phone hero's embroidered backdrop is the largest paint on phones but lives in CSS
          (.hc-m-hero-bg), so the browser would only find it after the stylesheet. Phones only (the
          backdrop is md:hidden); browsers without AVIF skip this and use the WebP from the CSS. */}
      <link rel="preload" as="image" href="/images/couture/mobile/hero-pink-tile-1500.avif" type="image/avif" media="(max-width: 767px)" fetchPriority="high" />
      <LazyBackgrounds />
      <LandingHeader />
      {/* Indian-couture visual experiment (homepage only): sections 01–04 use the couture
          variants in components/landing/couture/; the original section components are unchanged
          in components/landing/sections/ and can be swapped back here. */}
      <CoutureHero />
      <CoutureJourney />
      <SectionCircularCarousel />
      <CoutureDesignerBook designers={designers} />
      <SectionMorph
        label="Couture in the palace"
        transition="swirl"
        from="#5c1526"
        to="#3d0d18"
        images={["/images/couture/palace-trio.png", "/images/couture/hero-palace-blue-ensemble.png", "/images/couture/sketch-lotus-gowns.png"]}
      />
      <CoutureMoodboard dresses={dresses} designersById={designersById} />
      <CoutureWhyHruna stats={stats} />
      <CoutureFinalCTA />
      {/* Homepage-only saree background for the shared footer (couture.css .hc-footer). */}
      <div className="hc-footer">
        <Footer />
      </div>
    </div>
  );
}
