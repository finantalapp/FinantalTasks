-- DEMO DATA ONLY. Loaded by `supabase db reset` on a local stack, never by `supabase db push`.
-- Every account below uses the password: Demo-1234
do $$
declare
  people constant jsonb := '[
    {"id":"a0000000-0000-4000-8000-000000000001","email":"admin@demo.local","name":"سارة العتيبي","job":"مديرة النظام","role":"admin"},
    {"id":"a0000000-0000-4000-8000-000000000002","email":"supervisor@demo.local","name":"خالد المنصور","job":"مشرف التطوير","role":"supervisor"},
    {"id":"a0000000-0000-4000-8000-000000000003","email":"dev1@demo.local","name":"أحمد الشمري","job":"مطور واجهات","role":"developer"},
    {"id":"a0000000-0000-4000-8000-000000000004","email":"dev2@demo.local","name":"ليان القحطاني","job":"مطورة خلفية","role":"developer"},
    {"id":"a0000000-0000-4000-8000-000000000005","email":"dev3@demo.local","name":"يوسف حداد","job":"مطور تطبيقات","role":"developer"}
  ]';
  p jsonb;
  d date := private.today();
  boss uuid := 'a0000000-0000-4000-8000-000000000002';
  dev uuid;
  day date;
  i int;
begin
  if exists (select 1 from auth.users where email not like '%@demo.local') then
    raise exception 'Refusing to load demo data: this database already has real accounts.';
  end if;

  for p in select * from jsonb_array_elements(people) loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new)
    values ('00000000-0000-0000-0000-000000000000', (p ->> 'id')::uuid, 'authenticated', 'authenticated',
      p ->> 'email', extensions.crypt('Demo-1234', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p ->> 'name'),
      now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), (p ->> 'id')::uuid, p ->> 'id', 'email',
      jsonb_build_object('sub', p ->> 'id', 'email', p ->> 'email', 'email_verified', true), now(), now(), now());
    update public.profiles set role = (p ->> 'role')::public.user_role, job_title = p ->> 'job',
      is_active = true, must_change_password = false, created_at = now() - interval '40 days'
    where id = (p ->> 'id')::uuid;
  end loop;

  insert into public.tasks (title, description, assignee_id, assigner_id, received_on, due_on, priority, status, progress) values
    ('إعادة تصميم شاشة كشف الحساب', 'تبسيط الفلاتر وإظهار الرصيد التراكمي بجوار كل حركة.', 'a0000000-0000-4000-8000-000000000003', boss, d-8, d+3, 'high', 'in_progress', 65),
    ('توحيد مكونات النماذج في الواجهة', 'مكتبة داخلية موحدة للحقول ورسائل الخطأ.', 'a0000000-0000-4000-8000-000000000003', boss, d-12, d-2, 'medium', 'in_progress', 40),
    ('Fix RTL alignment in the invoice table', 'Amounts should stay aligned to the decimal point in both directions.', 'a0000000-0000-4000-8000-000000000003', boss, d-3, d+6, 'low', 'not_started', 0),
    ('واجهة ربط بوابة المدفوعات', 'إنشاء طلب الدفع، استقبال الإشعار، والتحقق من التوقيع.', 'a0000000-0000-4000-8000-000000000004', boss, d-10, d+1, 'urgent', 'paused', 55),
    ('تحسين استعلامات التقارير الشهرية', 'زمن التقرير الشهري يتجاوز 8 ثوانٍ، والمطلوب أقل من ثانيتين.', 'a0000000-0000-4000-8000-000000000004', boss, d-6, d+8, 'high', 'in_progress', 70),
    ('أتمتة النسخ الاحتياطي اليومي', 'مع اختبار استرجاع أسبوعي.', 'a0000000-0000-4000-8000-000000000004', boss, d-15, d-4, 'medium', 'completed', 100),
    ('إشعارات الجوال للفواتير المستحقة', 'تنبيه قبل الاستحقاق بثلاثة أيام وفي يومه.', 'a0000000-0000-4000-8000-000000000005', boss, d-5, d+2, 'high', 'in_progress', 30),
    ('معالجة تعطل التطبيق عند فقدان الاتصال', 'يظهر الخلل عند العودة من الخلفية دون شبكة.', 'a0000000-0000-4000-8000-000000000005', boss, d-9, d-1, 'urgent', 'in_progress', 80),
    ('تسجيل الدخول بالبصمة', 'دعم البصمة والتعرف على الوجه مع رجوع آمن لكلمة المرور.', 'a0000000-0000-4000-8000-000000000005', boss, d-20, d-6, 'medium', 'completed', 100),
    ('اختبارات آلية لمسار الفوترة', '', 'a0000000-0000-4000-8000-000000000003', boss, d-1, d+12, 'medium', 'not_started', 0);

  insert into public.tasks (title, description, origin, assignee_id, assigner_id, received_on, due_on, priority, status, progress, approval, reviewed_by, reviewed_at, review_note) values
    ('تحديث مكتبات الواجهة إلى آخر إصدار', 'مراجعة سجل التغييرات، ثم التحديث على دفعات صغيرة.', 'available', null, boss, d, d+10, 'medium', 'not_started', 0, 'not_required', null, null, ''),
    ('Document the invoices API', 'Endpoints, error codes and one worked example for each.', 'available', null, boss, d, null, 'low', 'not_started', 0, 'not_required', null, null, ''),
    ('إصلاح تأخر تحميل قائمة العملاء', 'لوحظ بعد آخر إصدار عند تجاوز 500 عميل.', 'self', 'a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000003', d-1, d+2, 'high', 'in_progress', 35, 'not_required', null, null, ''),
    ('إضافة تصدير كشف الحساب إلى Excel', 'طلبه أكثر من عميل هذا الشهر. التقدير: ثلاثة أيام.', 'proposed', 'a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000003', d, d+9, 'medium', 'not_started', 0, 'pending', null, null, ''),
    ('استبدال مكتبة الرسوم البيانية', 'المكتبة الحالية بطيئة على الجوال.', 'proposed', 'a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000004', d-1, null, 'low', 'not_started', 0, 'changes_requested', boss, now(), 'اذكر البديل المقترح وأثره على حجم التطبيق.'),
    ('تسجيل أخطاء التطبيق تلقائيًا', 'تجميع الأعطال مع إصدار التطبيق ونوع الجهاز.', 'proposed', 'a0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000005', d-2, d+4, 'high', 'in_progress', 20, 'approved', boss, now() - interval '2 days', '');

  insert into public.notes (task_id, author_id, kind, body)
  select id, 'a0000000-0000-4000-8000-000000000004'::uuid, 'support'::public.note_kind,
    'أحتاج بيانات بيئة الاختبار الخاصة ببوابة المدفوعات لإكمال التحقق من التوقيع.' from public.tasks where title = 'واجهة ربط بوابة المدفوعات'
  union all select id, 'a0000000-0000-4000-8000-000000000004'::uuid, 'blocker',
    'العمل متوقف حتى يرد مزود الخدمة على طلب التفعيل.' from public.tasks where title = 'واجهة ربط بوابة المدفوعات'
  union all select id, 'a0000000-0000-4000-8000-000000000003'::uuid, 'note',
    'اعتمدنا الشكل الجديد للفلاتر مع فريق المالية.' from public.tasks where title = 'إعادة تصميم شاشة كشف الحساب'
  union all select id, 'a0000000-0000-4000-8000-000000000005'::uuid, 'blocker',
    'لم أتمكن من إعادة إنتاج الخلل على iOS، أبحث عن جهاز بإصدار أقدم.' from public.tasks where title = 'معالجة تعطل التطبيق عند فقدان الاتصال';

  -- Two weeks of approved reports, with a few gaps.
  for i in 3..5 loop
    dev := ('a0000000-0000-4000-8000-00000000000' || i)::uuid;
    for day in select g::date from generate_series(d - 14, d - 1, interval '1 day') g loop
      continue when not extract(dow from day)::smallint = any ((select work_days from public.app_settings)::smallint[]);
      continue when (extract(day from day)::int * i) % 7 = 0;
      insert into public.daily_reports (author_id, report_date, status, summary, approved_at, snapshot)
      select dev, day, 'approved', s.summary, day + time '13:20',
        private.build_report(dev, day, s.summary)
      from (select (array['تقدم جيد اليوم، وأتوقع إنهاء الجزء المتبقي هذا الأسبوع.',
        'ركزت على المراجعة وإصلاح ملاحظات الاختبار.', 'أغلقت الحالات المتبقية وجهزت النسخة للمراجعة.'])[1 + (day - date '2000-01-01') % 3] as summary) s;
    end loop;
  end loop;

  perform private.send_scheduled_notifications();
end $$;
