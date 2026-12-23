# الإعداد والنشر

## 1. Supabase

1. أنشئ مشروعًا **جديدًا** مخصصًا لهذه المنصة، وPostgreSQL 17، في منطقة قريبة من الفريق.
2. اربط المشروع وأرسل المخطط:

   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push --remote --dry-run   # معاينة
   npx supabase db push --remote
   ```

   من دون `--remote` يعمل الأمر على القاعدة المحلية. لا تستخدم `--include-seed` مع المشروع الفعلي، ولا `config push`: ملف `config.jsonc` يحوي إعدادات محلية مثل `site_url`. تنشئ المهاجرات الجداول والسياسات ومساحة الملفات الخاصة ومهمة `pg_cron` كل 15 دقيقة.
3. **Authentication → Sign In / Providers**: أوقف *Allow new users to sign up*، وأبقِ Email مفعّلًا. اجعل الحد الأدنى لكلمة المرور 10 أحرف مع اشتراط الحروف والأرقام.

   إعدادات `supabase/config.jsonc` تخص البيئة المحلية، لذلك تُضبط هذه الخطوة يدويًا. لو نُسيت، تبقى الحسابات المسجلة ذاتيًا مقفلة ولا ترى أي بيانات.
4. من **Project Settings → API Keys** انسخ رابط المشروع وPublishable key وSecret key.

## 2. أول مدير نظام

ضع القيم في `.env.local` ثم:

```bash
npm run admin:create -- "الاسم الكامل" name@company.com
```

يطبع الأمر كلمة مرور مؤقتة مرة واحدة. بقية الأعضاء يُضافون من صفحة «إدارة الفريق». لا تحتاج المنصة إلى خادم بريد: كلمات المرور المؤقتة يسلّمها المدير، ويُلزم العضو بتغييرها عند أول دخول.

## 3. GitHub

بعد إنشاء مستودع خاص:

```bash
git remote add origin git@github.com:<owner>/finantal-tasks.git
git push -u origin main
```

يشغّل `ci.yml` الفحوص كلها بقاعدة مؤقتة، ولا يحتاج أي أسرار.

## 4. Vercel

1. استورد المستودع. الإعدادات في `vercel.json`، ولا حاجة لتعديلها.
2. أضف المتغيرات الثلاثة من `.env.example`. اجعل `SUPABASE_SECRET_KEY` من نوع Sensitive، وللخادم فقط.
3. في **Settings → Functions** اختر أقرب منطقة إلى منطقة Supabase؛ هذا أكبر عامل في سرعة الصفحات.
4. لا تربط معاينات Preview بالقاعدة الفعلية. استخدم مشروع Supabase ثانيًا للتجربة.

## 5. بعد النشر

- ادخل بحساب المدير وراجع المنطقة الزمنية وأيام العمل ووقت التذكير في «إدارة الفريق» (الافتراضي: الرياض، الأحد–الخميس، 16:00).
- تأكد من منع التسجيل: يجب أن يرد هذا الطلب بالرمز `signup_disabled`.

  ```bash
  curl -s -X POST "https://<project-ref>.supabase.co/auth/v1/signup" -H "apikey: <publishable-key>" -H "Content-Type: application/json" -d '{"email":"probe@example.com","password":"Probe-12345"}'
  ```

- راجع خطة النسخ الاحتياطي في Supabase قبل الاعتماد على الأرشيف. النسخ الاحتياطية للقاعدة لا تشمل ملفات Storage.
