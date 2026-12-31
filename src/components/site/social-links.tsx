import { socialProfiles } from "@/lib/social-profiles";
import type { SupportedLocale } from "@/lib/i18n/locales";

export function SocialLinks({ locale }: { locale: SupportedLocale }) {
  return <div className="flex flex-wrap gap-x-5 gap-y-3">
    {socialProfiles.map(p => <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer" aria-label={p.label[locale]} className="underline underline-offset-4">{p.name}</a>)}
  </div>;
}
