import type { Metadata } from "next";
import type { SupportedLocale } from "./i18n/locales.ts";
import { SITE_URL } from "./site.ts";

export const articles = [
  {
    slug: "what-is-carbona",
    title: { en: "What is CARBONA?", ar: "ما هي كربونة؟" },
    summary: { en: "An introduction to CARBONA and its focus on Egyptian industry.", ar: "مقدمة عن كربونة وتركيزها على الصناعة المصرية." },
    body: {
      en: ["CARBONA is an Egyptian ClimateTech platform for industrial carbon footprint management and environmental intelligence.", "It helps businesses organize activity data, understand emissions across scopes and prepare sustainability reporting. Results depend on the data and emission factors used."],
      ar: ["كربونة منصة مصرية للتكنولوجيا المناخية تهدف إلى إدارة البصمة الكربونية للصناعة وتوفير المعلومات البيئية.", "تساعد الشركات على تنظيم بيانات النشاط وفهم الانبعاثات عبر النطاقات وإعداد تقارير الاستدامة. تعتمد النتائج على البيانات ومعاملات الانبعاث المستخدمة."],
    },
  },
  {
    slug: "scope-1-2-3",
    title: { en: "Scope 1, 2 and 3 emissions explained", ar: "شرح انبعاثات النطاق الأول والثاني والثالث" },
    summary: { en: "A practical introduction to the three emissions scopes.", ar: "مقدمة عملية لفهم نطاقات الانبعاثات الثلاثة." },
    body: {
      en: ["Scope 1 covers direct emissions from sources an organization owns or controls, such as fuel burned in on-site equipment.", "Scope 2 covers indirect emissions from purchased electricity, steam, heating and cooling. Scope 3 covers other value-chain emissions, including purchased goods and transport.", "Define organizational boundaries and collect activity data before applying appropriate emission factors."],
      ar: ["يشمل النطاق الأول الانبعاثات المباشرة من المصادر التي تملكها المؤسسة أو تتحكم فيها، مثل احتراق الوقود في المعدات.", "يشمل النطاق الثاني الانبعاثات غير المباشرة من الكهرباء والحرارة والتبريد المشتراة. ويشمل النطاق الثالث باقي انبعاثات سلسلة القيمة، مثل السلع المشتراة والنقل.", "حدد حدود المؤسسة واجمع بيانات النشاط قبل تطبيق معاملات الانبعاث المناسبة."],
    },
  },
  {
    slug: "carbon-data-for-factories",
    title: { en: "Organizing carbon data for Egyptian factories", ar: "تنظيم بيانات الكربون للمصانع المصرية" },
    summary: { en: "Where industrial teams can start when organizing emissions data.", ar: "خطوات أولية لفرق الصناعة لتنظيم بيانات الانبعاثات." },
    body: {
      en: ["Start with a defined reporting period and list the facilities and processes included. Gather fuel invoices, electricity bills and production records for that period.", "Record units, sources and missing values consistently. Keep the emission factor and its source alongside each calculation so the result can be reviewed.", "For sustainability reporting, explain the boundaries, assumptions and gaps alongside the totals."],
      ar: ["ابدأ بتحديد فترة التقرير والمرافق والعمليات المشمولة. اجمع فواتير الوقود والكهرباء وسجلات الإنتاج للفترة نفسها.", "سجل الوحدات والمصادر والقيم الناقصة بشكل متسق. احتفظ بمعامل الانبعاث ومصدره مع كل حساب لتسهيل المراجعة.", "عند إعداد تقارير الاستدامة، وضح الحدود والافتراضات والفجوات بجانب الإجماليات."],
    },
  },
] as const;

export function editorialMetadata(locale: SupportedLocale, path: string, title: string, description: string): Metadata {
  const url = (lang: SupportedLocale) => new URL(`/${lang}/${path}`, SITE_URL).toString();
  return {
    title: `${title} | CARBONA`, description,
    alternates: { canonical: url(locale), languages: { en: url("en"), ar: url("ar"), "x-default": url("en") } },
    openGraph: { title, description, url: url(locale), siteName: "CARBONA", type: "website" },
    twitter: { card: "summary", title, description },
  };
}
