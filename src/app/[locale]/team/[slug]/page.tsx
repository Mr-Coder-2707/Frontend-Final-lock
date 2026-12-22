import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Logo } from "@/components/shared/logo";
import { ShareProfile } from "@/components/site/share-profile";
import { ProfileBiography } from "@/components/site/profile-biography";
import { ProfileRoleDetails } from "@/components/site/profile-role-details";
import styles from "@/components/site/team-profile.module.css";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { findTeamProfile, profileCopy, profileSlug, teamProfiles } from "@/lib/team-profiles";
import {
  profileMetadata, profilePresentation, profileStructuredData, profileUrl,
} from "@/lib/team-profile-seo";

type Props = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return teamProfiles.map((profile) => ({ slug: profileSlug(profile) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const profile = findTeamProfile(slug);
  return isSupportedLocale(locale) && profile ? profileMetadata(locale, profile) : {};
}

export default async function TeamMemberPage({ params }: Props) {
  const { locale, slug } = await params;
  const profile = findTeamProfile(slug);
  if (!isSupportedLocale(locale) || !profile) notFound();
  const c = profileCopy[locale];
  const { index, name, role, biography } = profilePresentation(locale, profile);
  const other = locale === "en" ? "ar" : "en";
  return <div className={styles.page}>
    <header className={styles.header}>
      <nav className={styles.nav} aria-label={locale === "ar" ? "التنقل الرئيسي" : "Main navigation"}>
        <a href={`/${locale}`} aria-label={locale === "ar" ? "الرئيسية" : "Home"}><Logo size="sm" /></a>
        <div className={styles.navLinks}>
          <a className={styles.language} href={`/${other}/team/${encodeURIComponent(profileSlug(profile))}`} hrefLang={other} lang={other}>
            {other === "ar" ? "العربية" : "English"}
          </a>
        </div>
      </nav>
    </header>
    <main id="main-content" className={styles.content}>
      <a className={styles.back} href={`/${locale}/team`}>← {c.back}</a>
      <section className={styles.hero} aria-labelledby="member-name">
        <div className={styles.portrait}>
          {profile.photo ? <Image src={profile.photo.src} alt={profile.photo.alt} fill sizes="(max-width: 760px) 140px, 270px" /> : (
            <div className={styles.placeholder} aria-label={c.portraitPending}><span>{String(index + 1).padStart(2, "0")}</span></div>
          )}
        </div>
        <div>
          <p className={styles.eyebrow}>CARBONA{profile.brand ? ` · ${profile.brand}` : ""}</p>
          <h1 id="member-name">{name}</h1>
          <p className={styles.role}>{role ?? c.unavailable}</p>
          {profile.tagline?.[locale] && <p className={styles.tagline}>{profile.tagline[locale]}</p>}
          <ShareProfile url={profileUrl(locale, profile)} title={name} locale={locale} />
        </div>
      </section>
      {profile.skills?.length ? <section className={styles.skills} aria-labelledby="skills-title">
        <h2 id="skills-title">{c.skills}</h2>
        <ul>{profile.skills.map((skill) => <li key={skill} dir="auto">{skill}</li>)}</ul>
      </section> : null}
      <section className={styles.bio} aria-labelledby="bio-title">
        <h2 id="bio-title">{c.biography}</h2>
        {biography ? <ProfileBiography text={biography} locale={locale} /> : <p>{c.pending}</p>}
        <dl>
          <div><dt>{c.role}</dt><dd>{role ?? c.unavailable}</dd></div>
          <div><dt>{c.specialization}</dt><dd>{profile.specialization?.[locale] ?? c.unavailable}</dd></div>
        </dl>
        {profile.roleDetails && <ProfileRoleDetails details={profile.roleDetails} locale={locale} />}
        {(profile.github || profile.linkedin) && <div className={styles.socials}>
          {profile.github && <a href={profile.github}>GitHub</a>}
          {profile.linkedin && <a href={profile.linkedin}>LinkedIn</a>}
        </div>}
      </section>
    </main>
    <footer className={styles.footer}><a href={`/${locale}/team`}>{c.back}</a></footer>
    <script type="application/ld+json" dangerouslySetInnerHTML={{
      __html: JSON.stringify(profileStructuredData(locale, profile)).replace(/</g, "\\u003c"),
    }} />
  </div>;
}
