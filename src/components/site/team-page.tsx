import Image from "next/image";
import {
  ArrowUpRight, BrainCircuit, Code2, Compass, Layers3, Network, Palette, Smartphone, Workflow,
} from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { teamContent } from "@/lib/team-content";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { TeamInteraction } from "./team-interaction";
import styles from "./team-page.module.css";

const areaIcons = [Compass, Code2, Layers3, BrainCircuit, Smartphone, Network, Palette];

export function TeamPage({ locale }: { locale: SupportedLocale }) {
  const c = teamContent[locale];
  const other = locale === "en" ? "ar" : "en";
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <nav className={styles.nav} aria-label={locale === "ar" ? "التنقل الرئيسي" : "Main navigation"}>
          <a href={`/${locale}`} aria-label={c.home}><Logo tone="dark" size="sm" /></a>
          <div className={styles.navLinks}>
            <a className={styles.aboutNav} href={`/${locale}/about`}>{c.about}</a>
            <a className={styles.language} href={`/${other}/team`} hrefLang={other} lang={other}>{c.language}</a>
          </div>
        </nav>
      </header>
      <main id="main-content">
        <section className={styles.hero} aria-labelledby="team-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}><span /> CARBONA</p>
            <h1 id="team-title">{c.title}</h1>
            <p className={styles.subtitle}>{c.subtitle}</p>
            <p className={styles.intro}>{c.intro}</p>
            <a className={styles.heroLink} href="#expertise">{c.expertise} <span aria-hidden="true">↓</span></a>
          </div>
          <div className={styles.art}>
            <Image src="/images/team/carbona-team.webp" alt="CARBONA development team — the people behind the platform." width={2400} height={1800} sizes="(max-width: 759px) 90vw, 42vw" className={styles.teamPhoto} priority />
          </div>
        </section>
        <TeamInteraction locale={locale} />
        <section className={styles.expertise} id="expertise" aria-labelledby="expertise-title">
          <div className={styles.sectionHeading}>
            <p className={styles.kicker}>01 / CARBONA</p>
            <h2 id="expertise-title">{c.expertise}</h2>
            <p>{c.expertiseIntro}</p>
          </div>
          <ul className={styles.cards}>
            {c.areas.map((area, i) => {
              const Icon = areaIcons[i];
              return <li key={area} className={styles.card}><Icon size={24} strokeWidth={1.6} aria-hidden="true" /><h3>{area}</h3></li>;
            })}
          </ul>
        </section>
        <section className={styles.purpose} aria-label={locale === "ar" ? "الرسالة والرؤية" : "Mission and vision"}>
          <div><p className={styles.kicker}>02 / CARBONA</p><h2>{c.mission}</h2><p>{c.missionText}</p></div>
          <div><p className={styles.kicker}>03 / CARBONA</p><h2>{c.vision}</h2><p>{c.visionText}</p></div>
        </section>
        <section className={styles.cta}>
          <div><h2>{c.discover}</h2><p>{c.closing}</p></div>
          <a href={`/${locale}`}>{c.home} <ArrowUpRight size={18} aria-hidden="true" /></a>
        </section>
      </main>
      <footer className={styles.footer}>
        <a href={`/${locale}`}>{c.home}</a><a href={`/${locale}/about`}>{c.about}</a>
      </footer>
    </div>
  );
}
