import christmasStyles from "./campaigns/christmas-campaign.module.css";
import { PROTOCOL_PRODUCT_HREF } from "@/lib/campaigns/christmas-2026";
import { protocolEditionAnchors } from "./campaigns/protocol-merchandising";
import { HomepageDemos } from "./homepage-demos";

const CLOUDINARY_HERO_VIDEO_URL = "https://res.cloudinary.com/drrx9rcec/video/upload/v1788403254/DEAT_AKA_-_init_for_AKA_SOUNDS_PAGEmp4_jt6pmj.mp4";

export function HomepageVisualIntro({ protocol = false }: { protocol?: boolean }) {
  const heroVideoUrl = process.env.NEXT_PUBLIC_HERO_VIDEO_URL || CLOUDINARY_HERO_VIDEO_URL;
  const mobileVideoUrl = process.env.NEXT_PUBLIC_HERO_VIDEO_MOBILE_URL ||
    (heroVideoUrl === CLOUDINARY_HERO_VIDEO_URL ? "/assets/visual-intro-mobile.mp4" : heroVideoUrl);

  return (
    <section className="visual-intro" aria-labelledby="visual-intro-title">
      <div className="visual-intro-fallback" aria-hidden="true" />
      <video
        className="visual-intro-media"
        poster="/assets/visual-intro-poster.webp"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        tabIndex={-1}
        aria-hidden="true"
      >
        <source media="(prefers-reduced-motion: no-preference) and (max-width: 960px)" src={mobileVideoUrl} type="video/mp4" />
        <source media="(prefers-reduced-motion: no-preference)" src={heroVideoUrl} />
      </video>
      <div className="visual-intro-overlay" aria-hidden="true" />
      <div className="visual-intro-vignette" aria-hidden="true" />
      <div className="visual-intro-copy">
        <p className="visual-intro-kicker">{protocol ? "HARD TECHNO / RAWSTYLE / UPTEMPO" : "LATEST VISUAL RELEASE"}</p>
        <h1 className="visual-intro-title" id="visual-intro-title">
          <span>AKA SOUNDS</span>
        </h1>
        <p className="visual-intro-tagline">{protocol ? "Serum 2 presets, sample packs & FL Studio projects" : "SOUND DESIGN FOR HEAVY MUSIC."}</p>
        {protocol ? (
          <>
            <HomepageDemos />
            <div className={christmasStyles.heroActions}>
              <a className="visual-intro-scroll" href="#sample-packs">EXPLORE PACKS <span aria-hidden="true">↓</span></a>
              <a className="visual-intro-scroll" href={`${PROTOCOL_PRODUCT_HREF}#${protocolEditionAnchors.free}`}>FREE STARTER PACK <span aria-hidden="true">↗</span></a>
            </div>
          </>
        ) : (
          <a className="visual-intro-scroll" href="#featured-product">EXPLORE AKA SOUNDS <span>↓</span></a>
        )}
      </div>
    </section>
  );
}
