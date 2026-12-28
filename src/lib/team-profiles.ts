import type { SupportedLocale } from "./i18n/locales";

export type TeamProfile = {
  id: string;
  /** Optional public slug. Keep it stable once shared. */
  slug?: string;
  /** Set only after the supplied identity and profile details are verified. */
  verified?: boolean;
  name: string | null;
  role: Partial<Record<SupportedLocale, string>> | null;
  specialization: Partial<Record<SupportedLocale, string>> | null;
  biography: Partial<Record<SupportedLocale, string>> | null;
  tagline?: Partial<Record<SupportedLocale, string>>;
  skills?: string[];
  roleDetails?: { title: Record<SupportedLocale, string>; items: Record<SupportedLocale, string[]> }[];
  brand?: string;
  photo: { src: string; alt: string } | null;
  github: string | null;
  linkedin: string | null;
};

export function profileSlug(profile: TeamProfile) {
  return profile.slug ?? profile.id;
}

export function findTeamProfile(slug: string) {
  return teamProfiles.find((profile) => profileSlug(profile) === slug);
}

// Set verified after the identity is confirmed.
export const teamProfiles: TeamProfile[] = [
  {
    id: "member-01",
    slug: "ibrahim-abdelaziz",
    verified: false,
    name: "Ibrahim Abdelaziz",
    role: { en: "Team Leader | AI Engineer", ar: "قائد الفريق | مهندس الذكاء الاصطناعي" },
    specialization: {
      en: "Agentic AI & Retrieval-Augmented Generation (RAG)",
      ar: "الذكاء الاصطناعي الوكيلي والتوليد المعزز بالاسترجاع (RAG)",
    },
    biography: null,
    photo: { src: "/images/team/ibrahim-abdelaziz.webp", alt: "Portrait of Ibrahim Abdelaziz" },
    github: null,
    linkedin: "https://www.linkedin.com/in/ibrahim-abdelaziz-571227290/",
  },
  {
    id: "member-02",
    slug: "mahmoud-sabry-elkhwass",
    verified: false,
    name: "Mahmoud Sabry Elkhwass",
    role: { en: "Full-Stack Developer", ar: "مطوّر متكامل" },
    specialization: {
      en: "Software Engineering & Application Development",
      ar: "هندسة البرمجيات وتطوير التطبيقات",
    },
    tagline: {
      en: "Building intelligent technology for a sustainable future.",
      ar: "نبني تكنولوجيا ذكية من أجل مستقبل مستدام.",
    },
    biography: {
      en: "Software developer passionate about building scalable digital products and intelligent solutions. Experienced in frontend and backend development, application architecture, APIs, databases, and security.\n\nContributing to CARBONA, an Egyptian ClimateTech platform combining software engineering and artificial intelligence to help industries measure, understand, and reduce their carbon footprint.",
      ar: "مطوّر برمجيات شغوف ببناء منتجات رقمية قابلة للتوسع وحلول ذكية. لديه خبرة في تطوير الواجهات الأمامية والخلفية، وهندسة التطبيقات، وواجهات برمجة التطبيقات، وقواعد البيانات، والأمان.\n\nيساهم في كربونة، وهي منصة مصرية للتكنولوجيا المناخية تجمع بين هندسة البرمجيات والذكاء الاصطناعي لمساعدة الصناعات على قياس بصمتها الكربونية وفهمها وتقليلها.",
    },
    skills: ["Python", "Flask", "React", "TypeScript", "Node.js", "PostgreSQL", "APIs", "Database Architecture", "Application Security"],
    brand: "MR.CODER",
    photo: { src: "/images/team/mahmoud-sabry-elkhwass.webp", alt: "Portrait of Mahmoud Sabry Elkhwass" },
    github: null,
    linkedin: "https://www.linkedin.com/in/mahmoud-sabry-mahmoud-ali-elkhwass-535223285/",
  },
  {
    id: "member-03",
    slug: "mohamed-nabil",
    verified: false,
    name: "Mohamed Nabil",
    role: { en: "Flutter Developer", ar: "مطوّر Flutter" },
    specialization: null,
    biography: null,
    photo: { src: "/images/team/mohamed-nabil.webp", alt: "Portrait of Mohamed Nabil" },
    github: null,
    linkedin: "https://www.linkedin.com/in/mohamed-nabil-4a51022a4/",
  },
  {
    id: "member-04",
    slug: "abdo-zakaria",
    verified: false,
    name: "Abdo Zakaria",
    role: { en: "Full-Stack Developer", ar: "مطوّر متكامل" },
    specialization: null,
    biography: null,
    photo: { src: "/images/team/abdo-zakaria.webp", alt: "Portrait of Abdo Zakaria" },
    github: null,
    linkedin: "https://www.linkedin.com/in/abdozakaria/",
  },
  {
    id: "member-05",
    slug: "ibrahim-tharwat",
    verified: false,
    name: "Ibrahim Tharwat",
    role: { en: "Machine Learning", ar: "تعلّم الآلة" },
    specialization: null,
    biography: null,
    photo: { src: "/images/team/ibrahim-tharwat.webp", alt: "Portrait of Ibrahim Tharwat" },
    github: null,
    linkedin: "https://www.linkedin.com/in/ibrahim-tharwat/?locale=ar",
  },
  {
    id: "member-06",
    slug: "arwa-salah",
    verified: false,
    name: "Arwa Salah",
    role: { en: "AI Data Scientist", ar: "عالمة بيانات الذكاء الاصطناعي" },
    specialization: null,
    biography: null,
    skills: ["LLM", "Power BI", "Machine Learning"],
    photo: { src: "/images/team/arwa-salah.webp", alt: "Portrait of Arwa Salah" },
    github: null,
    linkedin: "https://www.linkedin.com/in/arwa-salah-80a22b227/",
  },
  {
    id: "member-07",
    slug: "shams-mohamed",
    verified: false,
    name: "Shams Mohamed",
    role: { en: "AI & Machine Learning | Deep Learning | Business Analysis", ar: "الذكاء الاصطناعي وتعلّم الآلة | التعلّم العميق | تحليل الأعمال" },
    specialization: null,
    biography: null,
    photo: { src: "/images/team/shams-mohamed.webp", alt: "Portrait of Shams Mohamed" },
    github: null,
    linkedin: "https://www.linkedin.com/in/shams-mohamed-dev/",
  },
  {
    id: "member-08",
    slug: "rehab-ibrahim",
    verified: false,
    name: "Rehab Ibrahim",
    role: { en: "Database Architecture & Social Media Marketing", ar: "هندسة قواعد البيانات والتسويق عبر وسائل التواصل الاجتماعي" },
    specialization: null,
    biography: null,
    roleDetails: [
      {
        title: { en: "Technical Role", ar: "الدور التقني" },
        items: {
          en: ["Database Architecture & Design", "ERD Modeling & Database Schema Design", "Database Relationships & Data Structuring"],
          ar: ["هندسة وتصميم قواعد البيانات", "نمذجة مخططات الكيانات والعلاقات وتصميم مخطط قاعدة البيانات", "علاقات قواعد البيانات وهيكلة البيانات"],
        },
      },
      {
        title: { en: "Marketing Role", ar: "الدور التسويقي" },
        items: {
          en: ["Social Media Strategy & Content Planning", "Social Media Management", "Brand Awareness & Digital Marketing"],
          ar: ["استراتيجية التواصل الاجتماعي وتخطيط المحتوى", "إدارة وسائل التواصل الاجتماعي", "الوعي بالعلامة التجارية والتسويق الرقمي"],
        },
      },
    ],
    photo: { src: "/images/team/rehab-ibrahim.webp", alt: "Portrait of Rehab Ibrahim" },
    github: null,
    linkedin: "https://www.linkedin.com/in/rehab-ebrahim-1179a7294/",
  },
  {
    id: "member-09",
    slug: "alaa-mohammed",
    verified: false,
    name: "Alaa Mohammed",
    role: { en: "Cybersecurity Group Member", ar: "عضو مجموعة الأمن السيبراني" },
    specialization: { en: "Blue Team Cybersecurity", ar: "الأمن السيبراني للفريق الأزرق" },
    biography: {
      en: "I'm Alaa Mohammed, a computer science student pursuing blue team cybersecurity. I'm part of the cybersecurity group at CARBONA, working together to protect companies' emissions data, prevent misuse of the AI assistant, and keep carbon calculations and reports accurate and tamper-proof.",
      ar: "أنا آلاء محمد، أدرس علوم الحاسب وأسعى للتخصص في الأمن السيبراني للفريق الأزرق. أشارك في مجموعة الأمن السيبراني في كربونة، التي تعمل على حماية بيانات انبعاثات الشركات، ومنع إساءة استخدام مساعد الذكاء الاصطناعي، وضمان دقة حسابات وتقارير الكربون وحمايتها من التلاعب.",
    },
    photo: { src: "/images/team/alaa-mohammed.webp", alt: "Portrait of Alaa Mohammed" },
    github: null,
    linkedin: "https://www.linkedin.com/in/%D8%A2%D9%84%D8%A7%D8%A1-%D9%85%D8%AD%D9%85%D8%AF-9a328a328/",
  },
  {
    id: "member-10",
    slug: "heba-allah-medhat",
    verified: false,
    name: "Heba Allah Medhat",
    role: { en: "Cybersecurity | Application Security", ar: "الأمن السيبراني | أمن التطبيقات" },
    specialization: { en: "Application Security", ar: "أمن التطبيقات" },
    biography: {
      en: "Member of the Security Team at CARBONA, responsible for reviewing backend security and identifying potential vulnerabilities.",
      ar: "عضوة في فريق الأمن في كربونة، مسؤولة عن مراجعة أمن الواجهة الخلفية وتحديد نقاط الضعف المحتملة.",
    },
    roleDetails: [{
      title: { en: "Key Contributions", ar: "أبرز المساهمات" },
      items: {
        en: [
          "Conducted backend security code reviews.",
          "Assessed authentication, authorization, and organization-level data isolation.",
          "Identified and documented security weaknesses.",
          "Prepared security findings and remediation recommendations.",
        ],
        ar: [
          "أجرت مراجعات أمنية لشيفرة الواجهة الخلفية.",
          "قيّمت المصادقة والتفويض وعزل البيانات على مستوى المؤسسة.",
          "حددت نقاط الضعف الأمنية ووثقتها.",
          "أعدّت نتائج المراجعة الأمنية وتوصيات المعالجة.",
        ],
      },
    }],
    skills: ["Application Security", "Secure Code Review", "Vulnerability Assessment"],
    photo: { src: "/images/team/heba-allah-medhat.webp", alt: "Portrait of Heba Allah Medhat" },
    github: null,
    linkedin: "https://www.linkedin.com/in/heba-allah-medhat-ab3aa82a9/",
  },
  {
    id: "member-11",
    slug: "tasnim-maher",
    verified: false,
    name: "Tasnim Maher",
    role: { en: "Hardware & Security", ar: "الأجهزة والأمن" },
    specialization: null,
    biography: null,
    roleDetails: [
      {
        title: { en: "Technical Role (Hardware)", ar: "الدور التقني (الأجهزة)" },
        items: {
          en: ["Hardware Design & Sensor Integration", "Circuit Assembly & Device Calibration", "Testing, Troubleshooting & Documentation"],
          ar: ["تصميم الأجهزة ودمج المستشعرات", "تجميع الدوائر ومعايرة الأجهزة", "الاختبار واستكشاف الأعطال والتوثيق"],
        },
      },
      {
        title: { en: "Technical Role (Security)", ar: "الدور التقني (الأمن)" },
        items: {
          en: ["System & Data Security", "Secure Data Transmission & Access Control", "Vulnerability Testing & Data Integrity"],
          ar: ["أمن الأنظمة والبيانات", "نقل البيانات الآمن والتحكم في الوصول", "اختبار الثغرات وسلامة البيانات"],
        },
      },
    ],
    photo: { src: "/images/team/tasnim-maher.webp", alt: "Portrait of Tasnim Maher" },
    github: null,
    linkedin: "https://www.linkedin.com/in/tasnim-maher-61430529b/",
  },
  {
    id: "member-12",
    slug: "raheem-muhammed",
    verified: false,
    name: "Raheem Muhammed",
    role: { en: "Flutter Developer", ar: "مطوّر Flutter" },
    specialization: null,
    biography: null,
    photo: { src: "/images/team/raheem-muhammed.webp", alt: "Portrait of Raheem Muhammed" },
    github: null,
    linkedin: "https://www.linkedin.com/in/raheem-muhammed-2b9317354/",
  },
  {
    id: "member-13",
    slug: "eslam-hany",
    verified: false,
    name: "Eslam Hany",
    role: { en: "Mobile App Developer", ar: "مطوّر تطبيقات موبايل" },
    specialization: null,
    biography: null,
    photo: { src: "/images/team/eslam-hany.webp", alt: "Portrait of Eslam Hany" },
    github: null,
    linkedin: "https://www.linkedin.com/in/eslam-hany-/",
  },
  ...Array.from({ length: 1 }, (_, index) => ({
    id: `member-${String(index + 14).padStart(2, "0")}`,
    name: null,
    role: null,
    specialization: null,
    biography: null,
    photo: null,
    github: null,
    linkedin: null,
  })),
];

export const profileCopy = {
  en: {
    heading: "Meet the CARBONA team",
    hint: "Hover or select to explore the team",
    touchHint: "Tap to explore the team",
    pending: "Explore the published team roles and profiles.",
    member: "Team member",
    placeholder: "Profile placeholder",
    role: "Role",
    specialization: "Specialization",
    biography: "Biography",
    unavailable: "Awaiting verification",
    close: "Close profile",
    profiles: "Team profiles",
    expand: "Expand team avatars",
    collapse: "Collapse team avatars",
    viewProfile: "View full profile",
    share: "Share profile",
    copy: "Copy link",
    copied: "Link copied",
    copyFailed: "Could not copy. Select and copy the link below.",
    back: "Back to the team",
    portraitPending: "Portrait pending",
    skills: "Skills",
    brand: "Brand",
    readMore: "Read more",
    readLess: "Show less",
  },
  ar: {
    heading: "تعرّف على فريق كربونة",
    hint: "مرّر المؤشر أو انقر لاستكشاف الفريق",
    touchHint: "المس لاستكشاف الفريق",
    pending: "تعرّف على الأدوار والملفات المنشورة لأعضاء الفريق.",
    member: "عضو الفريق",
    placeholder: "ملف مؤقت",
    role: "الدور المهني",
    specialization: "التخصص",
    biography: "نبذة مهنية",
    unavailable: "بانتظار التحقق",
    close: "إغلاق الملف",
    profiles: "ملفات الفريق",
    expand: "توسيع صور الفريق",
    collapse: "طي صور الفريق",
    viewProfile: "عرض الملف الكامل",
    share: "مشاركة الملف",
    copy: "نسخ الرابط",
    copied: "تم نسخ الرابط",
    copyFailed: "تعذّر النسخ. حدّد الرابط وانسخه أدناه.",
    back: "العودة إلى الفريق",
    portraitPending: "الصورة قيد الإضافة",
    skills: "المهارات",
    brand: "العلامة الشخصية",
    readMore: "قراءة المزيد",
    readLess: "إخفاء",
  },
} satisfies Record<SupportedLocale, unknown>;

export function profileName(profile: TeamProfile, index: number, locale: SupportedLocale) {
  const number = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false }).format(index + 1);
  return profile.name ?? `${profileCopy[locale].member} ${number}`;
}
