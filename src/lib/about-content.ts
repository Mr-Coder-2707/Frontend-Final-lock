import type { SupportedLocale } from "./i18n/locales.ts";

type Entry = { title: string; text: string };
type AboutContent = {
  title: string; description: string; eyebrow: string; headline: string; definition: string;
  explore: string; contact: string; home: string; about: string; team: string;
  diagram: string[]; whoTitle: string; whoText: string; problemTitle: string; problems: Entry[];
  solutionTitle: string; solutionText: string; scopes: Entry[];
  techTitle: string; technologies: Entry[]; missionTitle: string; mission: string;
  visionTitle: string; vision: string; audienceTitle: string; audiences: string[];
  teamTitle: string; teamText: string; teamLink: string;
  faqTitle: string; faq: { question: string; answer: string }[];
  closingTitle: string; closingText: string;
};

export const aboutContent: Record<SupportedLocale, AboutContent> = {
  en: {
    title: "About CARBONA | Egyptian ClimateTech for Industry",
    description: "Discover CARBONA, the Egyptian ClimateTech platform for industrial carbon footprint management, emissions analysis and sustainability reporting.",
    eyebrow: "Company profile",
    headline: "Carbon intelligence for Egyptian industry",
    definition: "CARBONA is an Egyptian ClimateTech platform that helps industrial businesses measure, understand and reduce their carbon footprint through digital carbon management and environmental intelligence.",
    explore: "Explore the platform", contact: "Contact CARBONA", home: "Home", about: "About CARBONA", team: "Meet the team",
    diagram: ["Activity data", "Emissions analysis", "Reporting"],
    whoTitle: "Who we are",
    whoText: "CARBONA brings software, data and environmental thinking together for Egyptian industry. We help teams turn operational information into a clearer view of their carbon impact.",
    problemTitle: "The challenge",
    problems: [
      { title: "Fragmented data", text: "Energy, fuel and production records often sit in separate files, making a consistent emissions view difficult to maintain." },
      { title: "Limited visibility", text: "Teams need to understand which activities contribute to emissions and how results change over time." },
      { title: "Reporting pressure", text: "Preparing sustainability reports and responding to environmental information requests can be demanding, especially for exporters." },
    ],
    solutionTitle: "From operations to carbon insight",
    solutionText: "CARBONA organizes activity data, calculates emissions using relevant factors, and presents analyses and reports that teams can review. Scope classifications distinguish where emissions arise.",
    scopes: [
      { title: "Scope 1", text: "Direct emissions from sources owned or controlled by the organization, such as fuel burned in on-site equipment." },
      { title: "Scope 2", text: "Indirect emissions from the generation of purchased electricity, steam, heating or cooling." },
      { title: "Scope 3", text: "Other indirect value-chain emissions, including relevant purchased goods, transport and other activities." },
    ],
    techTitle: "Our technology",
    technologies: [
      { title: "Digital carbon management", text: "Organize energy, fuel and production activity data alongside emissions calculations and reporting." },
      { title: "Analytics and assistance", text: "Explore emissions patterns and use AI-powered assistance to interpret available information. Review results against the underlying data." },
      { title: "Device monitoring", text: "The platform includes device connection and monitoring workflows for supported hardware. Availability depends on the device and configuration." },
    ],
    missionTitle: "Our mission", mission: "Make industrial carbon information easier to measure, understand and use in day-to-day sustainability decisions.",
    visionTitle: "Our vision", vision: "An Egyptian and regional industrial sector where reliable carbon insight supports informed progress toward lower-emission operations.",
    audienceTitle: "Who we serve",
    audiences: ["Factories and industrial businesses", "Export-oriented companies", "Sustainability and environmental managers", "Teams preparing environmental reports"],
    teamTitle: "The people behind CARBONA",
    teamText: "Our multidisciplinary team brings together product, engineering, AI and design expertise. Explore the published team profiles to learn more.",
    teamLink: "Explore the CARBONA team", faqTitle: "Frequently asked questions",
    faq: [
      { question: "What is CARBONA?", answer: "CARBONA is an Egyptian ClimateTech platform for industrial carbon footprint management and environmental intelligence." },
      { question: "What does CARBONA do?", answer: "It helps organize activity data, calculate and analyze emissions, and prepare sustainability reports." },
      { question: "Is CARBONA an Egyptian platform?", answer: "Yes. CARBONA focuses on the needs of Egyptian industrial businesses and sustainability teams." },
      { question: "How does CARBONA measure carbon emissions?", answer: "Activity data such as fuel or electricity use is combined with relevant emission factors. Results depend on the inputs and factors used." },
      { question: "What are Scope 1, Scope 2 and Scope 3?", answer: "Scope 1 covers direct emissions, Scope 2 covers emissions from purchased energy, and Scope 3 covers other indirect value-chain emissions." },
      { question: "Who can use CARBONA?", answer: "Factories, industrial businesses, exporters and sustainability professionals can use it to organize and review carbon information." },
      { question: "How does CARBONA help industrial businesses?", answer: "It brings activity data and emissions analysis together to help teams identify sources and review changes over time." },
      { question: "Does CARBONA provide sustainability reports?", answer: "The platform includes reporting tools for presenting emissions information. Report completeness depends on the data provided." },
      { question: "How can businesses contact CARBONA?", answer: "Email Carbona.info@gmail.com or call +20 11 55328297." },
    ],
    closingTitle: "Measure emissions. Manage impact. Reduce your footprint.",
    closingText: "Explore the platform or contact the CARBONA team to learn more.",
  },
  ar: {
    title: "عن كربونة CARBONA | تكنولوجيا المناخ للصناعة المصرية",
    description: "تعرّف على كربونة، المنصة المصرية لإدارة البصمة الكربونية للصناعة وتحليل الانبعاثات وإعداد تقارير الاستدامة.",
    eyebrow: "نبذة عن الشركة", headline: "ذكاء بيئي للصناعة المصرية",
    definition: "كربونة (CARBONA) منصة تكنولوجيا مناخية مصرية تساعد الشركات الصناعية على قياس بصمتها الكربونية وفهمها وخفضها من خلال الإدارة الرقمية للكربون والذكاء البيئي.",
    explore: "استكشف المنصة", contact: "تواصل مع كربونة", home: "الرئيسية", about: "عن كربونة", team: "تعرّف على الفريق",
    diagram: ["بيانات النشاط", "تحليل الانبعاثات", "التقارير"],
    whoTitle: "من نحن",
    whoText: "تجمع كربونة بين البرمجيات والبيانات والفكر البيئي لخدمة الصناعة المصرية. نساعد الفرق على تحويل المعلومات التشغيلية إلى صورة أوضح لأثرها الكربوني.",
    problemTitle: "التحدي الذي نعالجه",
    problems: [
      { title: "بيانات متفرقة", text: "قد تتوزع سجلات الطاقة والوقود والإنتاج على ملفات منفصلة، مما يصعّب متابعة الانبعاثات بصورة متسقة." },
      { title: "رؤية غير مكتملة", text: "تحتاج الفرق إلى فهم مصادر الانبعاثات ومتابعة تغير النتائج بمرور الوقت." },
      { title: "متطلبات التقارير", text: "يتطلب إعداد تقارير الاستدامة والاستجابة لطلبات المعلومات البيئية جهدًا، خصوصًا للشركات المصدّرة." },
    ],
    solutionTitle: "من بيانات التشغيل إلى فهم الانبعاثات",
    solutionText: "تنظّم كربونة بيانات النشاط وتحسب الانبعاثات باستخدام المعاملات المناسبة وتعرض التحليلات والتقارير للمراجعة. وتوضح النطاقات مصادر الانبعاثات المختلفة.",
    scopes: [
      { title: "النطاق الأول", text: "الانبعاثات المباشرة من مصادر تملكها المؤسسة أو تتحكم فيها، مثل الوقود المحترق في معدات الموقع." },
      { title: "النطاق الثاني", text: "الانبعاثات غير المباشرة الناتجة عن توليد الكهرباء أو البخار أو التدفئة أو التبريد المشتراة." },
      { title: "النطاق الثالث", text: "الانبعاثات غير المباشرة الأخرى في سلسلة القيمة، مثل السلع المشتراة والنقل والأنشطة ذات الصلة." },
    ],
    techTitle: "تقنيتنا",
    technologies: [
      { title: "إدارة رقمية للكربون", text: "تنظيم بيانات الطاقة والوقود والإنتاج إلى جانب حساب الانبعاثات وإعداد التقارير." },
      { title: "التحليلات والمساعدة الذكية", text: "استكشاف أنماط الانبعاثات والاستعانة بمساعد مدعوم بالذكاء الاصطناعي لفهم المعلومات المتاحة، مع مراجعة البيانات الأصلية." },
      { title: "متابعة الأجهزة", text: "تتضمن المنصة مسارات لربط الأجهزة المدعومة ومتابعتها، بحسب نوع الجهاز وإعداده." },
    ],
    missionTitle: "رسالتنا", mission: "تيسير قياس المعلومات الكربونية الصناعية وفهمها واستخدامها في قرارات الاستدامة اليومية.",
    visionTitle: "رؤيتنا", vision: "صناعة مصرية وإقليمية تستند إلى معلومات كربونية موثوقة لاتخاذ قرارات أفضل نحو عمليات أقل انبعاثًا.",
    audienceTitle: "من نخدم",
    audiences: ["المصانع والشركات الصناعية", "الشركات المصدّرة", "مديرو الاستدامة والبيئة", "فرق إعداد التقارير البيئية"],
    teamTitle: "الفريق وراء كربونة",
    teamText: "يجمع فريقنا خبرات في تطوير المنتجات والهندسة والذكاء الاصطناعي والتصميم. تعرّف على ملفات أعضاء الفريق المنشورة.",
    teamLink: "تعرّف على فريق كربونة", faqTitle: "الأسئلة الشائعة",
    faq: [
      { question: "ما هي كربونة؟", answer: "كربونة منصة تكنولوجيا مناخية مصرية لإدارة البصمة الكربونية والذكاء البيئي للصناعة." },
      { question: "ماذا تقدم كربونة؟", answer: "تساعد على تنظيم بيانات النشاط وحساب الانبعاثات وتحليلها وإعداد تقارير الاستدامة." },
      { question: "هل كربونة منصة مصرية؟", answer: "نعم، تركز كربونة على احتياجات الشركات الصناعية وفرق الاستدامة في مصر." },
      { question: "كيف تقيس كربونة الانبعاثات؟", answer: "تُستخدم بيانات النشاط مثل استهلاك الوقود أو الكهرباء مع معاملات الانبعاث المناسبة. تعتمد النتائج على البيانات والمعاملات المستخدمة." },
      { question: "ما هي النطاقات الأول والثاني والثالث؟", answer: "يشمل الأول الانبعاثات المباشرة، والثاني انبعاثات الطاقة المشتراة، والثالث الانبعاثات غير المباشرة الأخرى في سلسلة القيمة." },
      { question: "من يمكنه استخدام كربونة؟", answer: "يمكن للمصانع والشركات الصناعية والمصدّرين ومتخصصي الاستدامة استخدامها لتنظيم المعلومات الكربونية ومراجعتها." },
      { question: "كيف تساعد كربونة الشركات الصناعية؟", answer: "تجمع بيانات النشاط وتحليل الانبعاثات لمساعدة الفرق على تحديد المصادر ومراجعة التغيرات عبر الزمن." },
      { question: "هل توفر كربونة تقارير استدامة؟", answer: "تضم المنصة أدوات لإعداد تقارير تعرض معلومات الانبعاثات، ويعتمد اكتمالها على البيانات المقدمة." },
      { question: "كيف تتواصل الشركات مع كربونة؟", answer: "راسل Carbona.info@gmail.com أو اتصل على +20 11 55328297." },
    ],
    closingTitle: "قِس الانبعاثات. أدر الأثر. خفّض بصمتك.",
    closingText: "استكشف المنصة أو تواصل مع فريق كربونة لمعرفة المزيد.",
  },
};
