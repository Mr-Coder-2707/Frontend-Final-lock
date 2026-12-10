export type SubscriptionPlanId = "free" | "pro" | "business" | "enterprise";
export type BillingInterval = "monthly" | "yearly";

export type SubscriptionPlan = {
  id: SubscriptionPlanId;
  name: { en: string; ar: string };
  monthlyPriceEgp: number | null;
  yearlyPriceEgp: number | null;
  description: { en: string; ar: string };
  features: { en: string[]; ar: string[] };
  availableFeatures: { en: string[]; ar: string[] };
  plannedFeatures: { en: string[]; ar: string[] };
  recommended?: boolean;
  enterprise?: boolean;
};

export const SUBSCRIPTION_PLANS: readonly SubscriptionPlan[] = [
  {
    id: "free",
    name: { en: "Free", ar: "مجاني" },
    monthlyPriceEgp: 0,
    yearlyPriceEgp: 0,
    description: {
      en: "Full access to the current CARBONA platform.",
      ar: "وصول كامل إلى جميع وظائف منصة كربونة الحالية.",
    },
    features: {
      en: ["All existing platform functionality", "No payment required", "Company workspace"],
      ar: ["جميع وظائف المنصة الحالية", "بدون دفعة مالية", "مساحة عمل للشركة"],
    },
    availableFeatures: {
      en: ["Dashboard", "Emissions records", "Production monitoring", "Reports", "AI assistant"],
      ar: ["لوحة التحكم", "سجلات الانبعاثات", "مراقبة الإنتاج", "التقارير", "المساعد الذكي"],
    },
    plannedFeatures: { en: [], ar: [] },
  },
  {
    id: "pro",
    name: { en: "Pro", ar: "احترافي" },
    monthlyPriceEgp: 199,
    yearlyPriceEgp: 1990,
    description: {
      en: "For growing teams that want premium service options.",
      ar: "للفرق المتنامية التي تريد خيارات خدمة متقدمة.",
    },
    features: {
      en: ["Everything in Free", "Priority customer support", "Advanced planning workspace"],
      ar: ["كل مزايا المجاني", "دعم عملاء ذو أولوية", "مساحة تخطيط متقدمة"],
    },
    availableFeatures: {
      en: ["Everything currently available in Free"],
      ar: ["كل ما هو متاح حاليًا في الخطة المجانية"],
    },
    plannedFeatures: {
      en: ["Premium reporting enhancements", "Expanded team controls"],
      ar: ["تحسينات متقدمة للتقارير", "تحكم موسع للفريق"],
    },
    recommended: true,
  },
  {
    id: "business",
    name: { en: "Business", ar: "الأعمال" },
    monthlyPriceEgp: 499,
    yearlyPriceEgp: 4990,
    description: {
      en: "For organizations that need expanded capabilities.",
      ar: "للمؤسسات التي تحتاج إلى إمكانات موسعة.",
    },
    features: {
      en: ["Everything in Pro", "Organization-wide settings", "Enhanced support options"],
      ar: ["كل مزايا الاحترافي", "إعدادات على مستوى المؤسسة", "خيارات دعم محسّنة"],
    },
    availableFeatures: {
      en: ["Everything currently available in Free"],
      ar: ["كل ما هو متاح حاليًا في الخطة المجانية"],
    },
    plannedFeatures: {
      en: ["Advanced integrations", "Organization policy controls"],
      ar: ["تكاملات متقدمة", "ضوابط سياسات المؤسسة"],
    },
  },
  {
    id: "enterprise",
    name: { en: "Enterprise", ar: "المؤسسات" },
    monthlyPriceEgp: null,
    yearlyPriceEgp: null,
    description: {
      en: "Tailored access and support for larger organizations.",
      ar: "وصول ودعم مصمم للمؤسسات الكبيرة.",
    },
    features: {
      en: ["Custom arrangement", "Dedicated sales contact", "Implementation discussion"],
      ar: ["ترتيب مخصص", "جهة مبيعات مخصصة", "مناقشة التنفيذ"],
    },
    availableFeatures: {
      en: ["Contact sales for a tailored plan"],
      ar: ["تواصل مع المبيعات للحصول على خطة مخصصة"],
    },
    plannedFeatures: {
      en: ["SSO", "Custom integrations", "Dedicated support"],
      ar: ["تسجيل دخول موحد", "تكاملات مخصصة", "دعم مخصص"],
    },
    enterprise: true,
  },
];

export function getSubscriptionPlan(id: SubscriptionPlanId): SubscriptionPlan {
  return SUBSCRIPTION_PLANS.find((plan) => plan.id === id) ?? SUBSCRIPTION_PLANS[0];
}
