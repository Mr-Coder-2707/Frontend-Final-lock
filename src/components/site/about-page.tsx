import { SocialLinks } from "./social-links";
import { Logo } from "@/components/shared/logo";
import { ArrowUpRight } from "lucide-react";
import { aboutContent } from "@/lib/about-content";
import type { SupportedLocale } from "@/lib/i18n/locales";
import styles from "./about-page.module.css";

export function AboutPage({ locale }: { locale: SupportedLocale }) {
  const c = aboutContent[locale];
  const home = "/" + locale;
  const product = home + "#product";
  const contact = home + "#contact";
  return (
    <div className={styles.page} lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <header className={styles.header}>
        <nav className={styles.nav} aria-label={locale === "ar" ? "التنقل الرئيسي" : "Main navigation"}>
          <a href={home} aria-label={c.home}><Logo size="sm" /></a>
          <div className={styles.navLinks}>
            <a href={home + "/team"}>{c.team}</a>
            <a href={"/" + (locale === "ar" ? "en" : "ar") + "/about"} hrefLang={locale === "ar" ? "en" : "ar"} lang={locale === "ar" ? "en" : "ar"}>{locale === "ar" ? "English" : "العربية"}</a>
          </div>
        </nav>
      </header>
      <main>
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <div className={styles.eyebrow}><span />{c.eyebrow}</div>
            <h1>{c.headline}</h1>
            <p className={styles.lead}>{c.definition}</p>
            <a className={styles.button} href={product}>{c.explore} <ArrowUpRight size={16} aria-hidden="true" className={styles.arrow} /></a>
          </div>
          <figure className={styles.visual}>
            <svg viewBox="0 0 420 300" aria-hidden="true" className={styles.orbit}>
              <defs>
                <pattern id="about-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="currentColor" strokeWidth=".6" opacity=".25" />
                </pattern>
              </defs>
              <rect width="420" height="300" fill="url(#about-grid)" />
              <g transform="translate(210 145)" fill="none">
                {[112, 96, 80, 64, 48].map((r) => <ellipse key={r} rx={r * 1.38} ry={r * .72} transform="rotate(-24)" stroke="currentColor" strokeWidth="1.2" opacity={r === 80 ? .9 : .48} />)}
                <path d="M-144 70 Q-35 -15 142 -73" stroke="#d7b871" strokeWidth="2" />
                <circle cx="-99" cy="39" r="4" fill="#d7b871" />
                <circle cx="99" cy="-49" r="4" fill="#d7b871" />
              </g>
            </svg>
            <figcaption>
              <div className={styles.diagramSteps}>{c.diagram.map((step, i) => <span key={step}><small>{String(i + 1).padStart(2, "0")}</small>{step}</span>)}</div>
            </figcaption>
          </figure>
        </section>
        <div className={styles.body}>
          <section className={styles.editorial}>
            <div className={styles.sectionLabel}><span>01</span>{c.whoTitle}</div>
            <div><h2>{c.whoTitle}</h2><p>{c.whoText}</p></div>
          </section>
          <section className={styles.section}>
            <div className={styles.sectionLabel}><span>02</span>{c.problemTitle}</div>
            <h2>{c.problemTitle}</h2>
            <div className={styles.columns}>{c.problems.map((item, i) => <article key={item.title} className={styles.item}><span className={styles.number}>0{i + 1}</span><h3>{item.title}</h3><p>{item.text}</p></article>)}</div>
          </section>
          <section className={styles.section}>
            <div className={styles.sectionLabel}><span>03</span>{c.solutionTitle}</div>
            <h2>{c.solutionTitle}</h2><p className={styles.measure}>{c.solutionText}</p>
            <div className={styles.columns}>{c.scopes.map((item) => <article key={item.title} className={styles.scope}><h3>{item.title}</h3><p>{item.text}</p></article>)}</div>
          </section>
          <section className={styles.section}>
            <div className={styles.sectionLabel}><span>04</span>{c.techTitle}</div>
            <h2>{c.techTitle}</h2>
            <div className={styles.rows}>{c.technologies.map((item, i) => <article key={item.title}><span className={styles.number}>0{i + 1}</span><h3>{item.title}</h3><p>{item.text}</p></article>)}</div>
          </section>
          <section className={styles.pair}>
            <article><div className={styles.sectionLabel}>05</div><h2>{c.missionTitle}</h2><p>{c.mission}</p></article>
            <article><div className={styles.sectionLabel}>06</div><h2>{c.visionTitle}</h2><p>{c.vision}</p></article>
          </section>
          <section className={styles.editorial}>
            <div className={styles.sectionLabel}><span>07</span>{c.audienceTitle}</div>
            <div><h2>{c.audienceTitle}</h2><ul className={styles.audience}>{c.audiences.map((a) => <li key={a}>{a}</li>)}</ul></div>
          </section>
          <section className={styles.team}>
            <div className={styles.sectionLabel}><span>08</span>{c.team}</div>
            <h2>{c.teamTitle}</h2><p>{c.teamText}</p>
            <a className={styles.textLink} href={home + "/team"}>{c.teamLink} <ArrowUpRight size={16} aria-hidden="true" className={styles.arrow} /></a>
          </section>
          <section className={styles.section}>
            <div className={styles.sectionLabel}><span>09</span>FAQ</div>
            <h2>{c.faqTitle}</h2>
            <div className={styles.faq}>{c.faq.map((item) => <details key={item.question}><summary>{item.question}<span aria-hidden="true" /></summary><p>{item.answer}</p></details>)}</div>
          </section>
        </div>
        <section className={styles.closing}>
          <div><h2>{c.closingTitle}</h2><p>{c.closingText}</p></div>
          <div className={styles.actions}><a className={styles.button} href={product}>{c.explore} <ArrowUpRight size={16} aria-hidden="true" className={styles.arrow} /></a><a className={styles.lightLink} href={contact}>{c.contact}</a></div>
        </section>
      </main>
      <footer className={styles.footer}><a href={home}>{c.home}</a><a href={home + "/team"}>{c.team}</a><a href={home + "/community"}>{locale === "ar" ? "المجتمع" : "Community"}</a><a href={contact}>{c.contact}</a><SocialLinks locale={locale} /></footer>
    </div>
  );
}
