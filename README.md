# Finantal Tasks

منصة داخلية لإدارة مهام فريق تطوير Finantal والتقارير اليومية. مشروع مستقل، لا يشارك أي نظام آخر قاعدة بيانات أو مفاتيح.

**التقنيات:** Next.js 16 · TypeScript · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, Storage) · Vercel

## التشغيل محليًا

المتطلبات: Node.js 22 وDocker.

```bash
npm install
npm run db:start      # يشغّل Supabase محليًا وينفذ المهاجرات ويحمّل البيانات التجريبية
npm run env:local     # ينشئ .env.local للبيئة المحلية
npm run dev           # http://localhost:3000
```

حسابات تجريبية (محلية فقط)، كلمة المرور لها جميعًا `Demo-1234`:

| الدور | البريد |
|---|---|
| مدير النظام | `admin@demo.local` |
| مشرف | `supervisor@demo.local` |
| مبرمج | `dev1@demo.local` · `dev2@demo.local` · `dev3@demo.local` |

البيانات التجريبية في `supabase/demo/seed.sql` وحده. لا يرسلها `supabase db push` إلى المشروع الفعلي، ويرفض الملف العمل إن وجد حسابات حقيقية.

## الأوامر

| الأمر | الغرض |
|---|---|
| `npm run lint` · `npm run typecheck` · `npm test` · `npm run build` | فحوص لا تحتاج قاعدة بيانات |
| `npm run test:db` | اختبارات الصلاحيات عبر واجهات Supabase الفعلية + اختبارات الإشعارات المجدولة |
| `npm run test:e2e` | المسار الكامل في المتصفح (بعد `db:reset` و`build`) |
| `npm run db:reset` | إعادة القاعدة المحلية إلى حالتها الأولى |
| `npm run db:types` | تحديث أنواع TypeScript بعد تغيير المخطط |
| `npm run admin:create -- "الاسم" email` | إنشاء أول مدير نظام |

## الهيكل

```
src/app/(auth)      الدخول وتعيين كلمة المرور
src/app/(app)       صفحات المنصة السبع
src/actions         عمليات الكتابة (Server Actions)
src/components      مكونات الواجهة
src/lib             المصادقة، الترجمة، التواريخ، تصدير PDF وWord
supabase/migrations المخطط، القواعد، التقارير، الإشعارات، سياسات الأمان
supabase/demo       بيانات تجريبية
tests               unit · db · e2e
```

- [الإعداد والنشر](docs/DEPLOYMENT.md)
- [الصلاحيات وقواعد البيانات](docs/SECURITY.md)
