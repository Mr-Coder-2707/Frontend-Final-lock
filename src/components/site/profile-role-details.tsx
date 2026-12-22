import type { SupportedLocale } from "@/lib/i18n/locales";
import type { TeamProfile } from "@/lib/team-profiles";
import styles from "./profile-role-details.module.css";

export function ProfileRoleDetails({ details, locale }: {
  details: NonNullable<TeamProfile["roleDetails"]>;
  locale: SupportedLocale;
}) {
  return <div className={styles.details}>
    {details.map((detail) => <section key={detail.title.en}>
      <h3>{detail.title[locale]}</h3>
      <ul>{detail.items[locale].map((item) => <li key={item}>{item}</li>)}</ul>
    </section>)}
  </div>;
}
