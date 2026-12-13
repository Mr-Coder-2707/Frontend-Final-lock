import { ar } from "@/lib/i18n/ar";
import { en } from "@/lib/i18n/en";
import type { SupportedLocale } from "@/lib/i18n/locales";

const VISUALS = [
  {
    src: "/images/brand/carbona-about-sustainability.webp",
    width: 1152,
    height: 864,
    item: "about",
  },
  {
    src: "/images/sustainability/carbona-carbon-footprint.webp",
    width: 1152,
    height: 864,
    item: "footprint",
  },
  {
    src: "/images/platform/carbona-ai-sustainability.webp",
    width: 1152,
    height: 864,
    item: "ai",
  },
  {
    src: "/images/industry/carbona-industrial-sustainability.webp",
    width: 1152,
    height: 864,
    item: "industry",
  },
  {
    src: "/images/platform/carbona-platform-overview-artwork.webp",
    width: 1024,
    height: 1024,
    item: "platform",
  },
] as const;

export function GalleryVisuals({ locale }: { locale: SupportedLocale }) {
  const content = locale === "ar" ? ar.landing.visuals : en.landing.visuals;

  return (
    <section aria-labelledby="landing-visuals-title" className="bg-secondary/60 py-16 sm:py-20">
      <div className="shell">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-forest-700">
            {content.eyebrow}
          </p>
          <h1 id="landing-visuals-title" className="display mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            {content.title}
          </h1>
          <p className="mt-4 text-muted-foreground">{content.subtitle}</p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {VISUALS.map((visual) => {
            const basePath = visual.src.replace(/\.webp$/, "");
            const sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";

            return (
              <figure key={visual.src} className="h-full overflow-hidden rounded-xl border border-border bg-card">
                <picture>
                  <source
                    type="image/webp"
                    srcSet={`${basePath}-480.webp 480w, ${basePath}-768.webp 768w, ${visual.src} ${visual.width}w`}
                    sizes={sizes}
                  />
                  {/* Static JPEG fallback for browsers without WebP support. */}
                  <img
                    src={`${basePath}.jpg`}
                    alt={content.items[visual.item].alt}
                    width={visual.width}
                    height={visual.height}
                    sizes={sizes}
                    className="h-auto w-full"
                    loading="lazy"
                    decoding="async"
                  />
                </picture>
                <figcaption className="p-4 text-sm leading-relaxed text-muted-foreground">
                  {content.items[visual.item].caption}
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}
