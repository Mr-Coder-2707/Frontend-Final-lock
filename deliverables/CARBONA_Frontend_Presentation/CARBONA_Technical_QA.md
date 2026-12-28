# أسئلة تقنية متوقعة وإجابات قصيرة

1. **ما إطار الواجهة المستخدم؟**  
   النسخ المثبتة في `node_modules`: Next.js 16.5.0 وReact 19.3.1 وTypeScript 5.9.3. أما `package.json` فيحدد نطاقات `^16.1.1`, `^19.0.0`, و`^5`. Next App Router ينظم صفحات اللغة ومسارات API؛ داخل مساحة العمل يوجد سجل مسارات عميل في `src/components/app-root.tsx` و`src/lib/router.tsx`.

2. **لماذا Next.js مناسب هنا؟**  
   يجمع واجهات React مع file-based routing وواجهات API في نفس التطبيق، ويدعم عرض صفحة الموقع العامة على الخادم. كما يتيح تحميل أجزاء مساحة العمل عند الحاجة (`src/components/app-root.tsx`). هذا وصف لاختيار المشروع؛ لا يوجد مستند يثبت مقارنة رسمية مع أطر أخرى.

3. **ما TypeScript وما فائدته؟**  
   امتداد لـJavaScript يضيف أنواعًا وقت التطوير. تظهر عقوده في أنواع API مثل `src/lib/api/types.ts`، ما يساعد على اكتشاف عدم توافق شكل البيانات قبل التشغيل. لا يمنع وحده أخطاء البيانات القادمة وقت التشغيل.

4. **كيف يعمل التوجيه؟**  
   المسارات العليا مبنية بملفات `src/app/[locale]/`. `RouterSync` يزامن locale وpath مع Next navigation، و`AppRoot` يعرض صفحات مساحة العمل بشكل ديناميكي. الروابط القديمة بصيغة `#/dashboard` يجري تحويلها إلى مسارات (`src/lib/router.tsx`).

5. **كيف تتصل الواجهة بالخلفية؟**  
   طبقة `fetch` مركزية في `src/lib/api/client.ts`، مع wrappers في `src/lib/api/`. الطلبات تستخدم `/api/*` من نفس الأصل افتراضيًا أو عنوانًا خارجيًا عند ضبط `NEXT_PUBLIC_API_BASE_URL`. توجد كذلك handlers تحت `src/app/api/`؛ الخدمة الخارجية الفعلية غير مؤكدة.

6. **كيف تُدار طلبات API؟**  
   TanStack Query يدير جلب البيانات والتخزين المؤقت وإعادة المحاولة (`src/components/providers.tsx`). العميل المركزي يعالج JSON وFormData وBlob، مهلة 30 ثانية افتراضيًا، الإلغاء، أخطاء HTTP و401 (`src/lib/api/client.ts`).

7. **كيف يتم التحقق من المدخلات؟**  
   واجهات التسجيل تستخدم تحققًا يدويًا بحالة React ورسائل حقول (`src/components/auth/auth-pages.tsx`). على الخادم، بعض المسارات تتحقق بـZod مثل تسجيل الدخول ومحادثة AI. لا ينبغي وصف ذلك بأنه تحقق موحد لكل النماذج من مكتبة form واحدة.

8. **كيف استجيبتم للشاشات المختلفة؟**  
   باستخدام نقاط Tailwind مثل `sm`, `md`, `lg`, `xl`، مع layouts مرنة/شبكية، واختيارات إظهار وإخفاء للـsidebar. أمثلة: `src/components/app/app-shell.tsx` و`ai-assistant-page.tsx`. لم يُجر تدقيق بصري شامل على كل المقاسات.

9. **كيف يعمل العربي وRTL؟**  
   ملفات ترجمة `src/lib/i18n/ar.ts` و`en.ts`، ومسار locale يضبط `lang` و`dir` في `src/app/[locale]/layout.tsx`. CSS يضبط عناصر اتجاهية مثل الأيقونات والرسوم في `src/app/globals.css`.

10. **كيف أُعيد استخدام المكونات؟**  
    الصفحات في `src/components/`، والعناصر المشتركة في `shared/` و`ui/`. أغلفة محلية لـRadix توفر عناصر مثل Dialog وSelect وButton. التنويعات تدعمها class-variance-authority وtailwind-merge.

11. **كيف تتم المصادقة؟**  
    المتصفح يستدعي مسارات `/api/auth/*` مع credentials؛ الخادم يستخدم Supabase Auth ويصدر session cookie (`src/lib/api/auth.ts`, `src/app/api/auth/login/route.ts`). حماية المسار في الواجهة لا تغني عن فحص الصلاحيات في الخادم. تفعيل الخدمة يعتمد على متغيرات البيئة.

12. **كيف تعرضون الرسوم؟**  
    Recharts مستخدمة في `src/components/app/dashboard-page.tsx` و`production-page.tsx`. في Showcase مصدرها بيانات أمثلة؛ في الوضع التشغيلي تعتمد على endpoints. لا تعرض الرسوم وحدها إثباتًا على أن بيانات حقيقية متصلة.

13. **كيف تظهر حالات التحميل والأخطاء؟**  
    TanStack Query يكشف pending/error؛ الشاشات تعرض Skeleton ورسالة/زر إعادة محاولة. `ApiError` يصنف أخطاء الشبكة والخادم، و401 يمسح سياق العرض ويرسل حدث انتهاء الجلسة (`src/lib/api/client.ts`).

14. **كيف يُبنى التطبيق وينشر؟**  
    `next dev` للتطوير، و`next build` للبناء مع توليد Prisma (`package.json`). `DEPLOYMENT.md` يصف إعداد Vercel. handlers وقت الطلب تعني أن إعداد static export غير مناسب. لم يتم التحقق من نشر فعلي.

15. **ما أهم تحدٍ تقني؟**  
    إجابة آمنة ومسنودة بالكود: تنسيق تجربة موحدة باللغتين مع الحفاظ على اتجاه RTL، وربط شاشات workspace بطبقة بيانات لها حالتا تشغيل: showcase/live. يدعم ذلك `locales.ts`, `globals.css`, `api/client.ts`, و`showcase.ts`. لو كان لديك تحدٍ شخصي مختلف، احكِه بدل نسب هذا التحدي لنفسك دون تأكد.

## أسئلة متابعة محتملة

- **هل بيانات العرض حقيقية؟** لا، `src/lib/showcase.ts` يوفر بيانات ثابتة توضيحية، و`src/lib/api/client.ts` يرفض الكتابة في Showcase.
- **هل المساعد يعمل لحظيًا؟** الواجهة ومسار `/api/ai/chat` موجودان، لكن العميل يقرأ `NEXT_PUBLIC_AI_API_BASE_URL`، وإعداد الاتصال الفعلي لم يتم التحقق منه. لا تدّع تشغيلًا مؤكدًا.
- **هل بنيتم Backend؟** توجد handlers داخل Next.js وخدمة FastAPI منفصلة في المستودع؛ لا تستنتج ملكية المساهمة أو اتصال FastAPI بمجرد وجودها.
