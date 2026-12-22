import { profileCopy } from "@/lib/team-profiles";
import type { SupportedLocale } from "@/lib/i18n/locales";
import styles from "./profile-biography.module.css";

export function ProfileBiography({ text, locale }: { text: string; locale: SupportedLocale }) {
  const c = profileCopy[locale];
  if (text.length <= 180) return <p className={styles.text}>{text}</p>;

  const paragraphEnd = text.indexOf("\n\n");
  const sentenceEnd = text.indexOf(". ", 110);
  const split = paragraphEnd > 0 && paragraphEnd <= 260
    ? paragraphEnd
    : sentenceEnd > 0 && sentenceEnd <= 260
      ? sentenceEnd + 1
      : text.lastIndexOf(" ", 180);
  if (split <= 0) return <p className={styles.text}>{text}</p>;

  return <div className={styles.biography}>
    <p className={styles.text}>{text.slice(0, split).trim()}</p>
    <details className={styles.more}>
      <summary>
        <span className={styles.readMore}>{c.readMore}</span>
        <span className={styles.readLess}>{c.readLess}</span>
      </summary>
      <p className={styles.text}>{text.slice(split).trim()}</p>
    </details>
  </div>;
}
