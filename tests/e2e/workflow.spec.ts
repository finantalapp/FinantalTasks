import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";

const run = Date.now().toString(36);
const newcomer = { name: `عضو ${run}`, email: `new-${run}@demo.local`, password: "Chosen-pass-42" };
const title = `مهمة اختبار ${run}`;
const support = `أحتاج صلاحية النشر ${run}`;

async function signIn(browser: Browser, email: string, password = "Demo-1234", locale = "ar") {
  const context = await browser.newContext();
  await context.addCookies([{ name: "locale", value: locale, url: "http://localhost:3000" }]);
  const page = await context.newPage();
  await page.goto("/login");
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", password);
  await page.locator("main button").click();
  return page;
}

test.describe.configure({ mode: "serial" });

test("visitors are sent to sign-in and bad credentials are refused", async ({ page }) => {
  for (const path of ["/", "/tasks", "/reports/export?format=pdf"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  await page.fill("[name=email]", "dev1@demo.local");
  await page.fill("[name=password]", "wrong-password");
  await page.locator("main button").click();
  await expect(page.getByText("غير صحيحة")).toBeVisible();
  await expect(page.locator("[name=email]")).toHaveValue("dev1@demo.local");
});

test("administrator adds a member, who must replace the temporary password", async ({ browser }) => {
  const admin = await signIn(browser, "admin@demo.local");
  await expect(admin).toHaveURL("/");
  await admin.goto("/team");
  await admin.getByText("إضافة عضو").click();
  const form = admin.locator("form", { has: admin.locator("[name=email]") });
  await form.locator("[name=full_name]").fill(newcomer.name);
  await form.locator("[name=email]").fill(newcomer.email);
  await form.getByRole("button", { name: "إنشاء الحساب" }).click();
  const temporary = await form.locator("code").innerText();

  const page = await signIn(browser, newcomer.email, temporary);
  await expect(page).toHaveURL(/new-password/);
  await page.goto("/my-tasks");
  await expect(page).toHaveURL(/new-password/);
  await page.fill("[name=password]", newcomer.password);
  await page.fill("[name=confirm]", newcomer.password);
  await page.locator("main form button").first().click();
  await expect(page).toHaveURL("/");
});

test("supervisor assigns a task", async ({ browser }) => {
  const page = await signIn(browser, "supervisor@demo.local");
  await expect(page).toHaveURL("/");
  await page.goto("/tasks/new");
  await page.fill("[name=title]", title);
  await page.selectOption("[name=assignee_id]", { label: newcomer.name });
  await page.selectOption("[name=priority]", "high");
  await page.getByRole("button", { name: "إنشاء المهمة" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.goto(`/tasks?q=${encodeURIComponent(run)}`);
  await expect(page.getByRole("link", { name: title })).toBeVisible();
});

test("developer updates work, attaches a file, approves the report and exports it", async ({ browser }) => {
  const page = await signIn(browser, newcomer.email, newcomer.password);
  await expect(page).toHaveURL("/");
  for (const path of ["/tasks", "/team"]) {
    await page.goto(path);
    await expect(page.getByText("الصفحة غير موجودة")).toBeVisible();
  }

  await page.goto("/notifications");
  await page.getByRole("button", { name: title }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  const slider = page.locator("main input[type=range]");
  await slider.focus();
  await slider.fill("30");
  await slider.blur();
  await expect(page.getByText("تم الحفظ")).toBeVisible();
  await expect(page.locator("main select").first()).toHaveValue("in_progress");

  await page.getByText("طلب دعم", { exact: true }).click();
  await page.locator("textarea[name=body]").fill(support);
  await page.getByRole("button", { name: "إضافة", exact: true }).click();
  await expect(page.locator("#notes li").getByText(support)).toBeVisible();

  await page.locator("input[type=file]").setInputFiles({ name: "ملاحظات.txt", mimeType: "text/plain", buffer: Buffer.from("مرحبا") });
  const link = page.getByRole("link", { name: "ملاحظات.txt" });
  await expect(link).toBeVisible();
  // Checked on the header: headless browsers replace non-Latin names depending on the system locale.
  const file = await page.request.get((await link.getAttribute("href"))!);
  expect(file.headers()["content-disposition"]).toContain(`filename*=UTF-8''${encodeURIComponent("ملاحظات.txt")}`);
  expect(await file.text()).toBe("مرحبا");

  await page.goto("/reports/compose");
  await expect(page.getByText(title).first()).toBeVisible();
  await page.fill("[name=summary]", "ملخص يوم الاختبار");
  await page.getByRole("button", { name: "حفظ كمسودة" }).click();
  await expect(page.getByText("حُفظت المسودة")).toBeVisible();
  await page.reload();
  await expect(page.locator("[name=summary]")).toHaveValue("ملخص يوم الاختبار");
  await page.getByRole("button", { name: "اعتماد التقرير" }).click();
  await page.locator("dialog").getByRole("button", { name: "اعتماد التقرير" }).click();
  await expect(page).toHaveURL(/\/reports\/[0-9a-f-]{36}$/);
  await expect(page.getByText("+30%")).toBeVisible();

  for (const [name, magic] of [["تنزيل PDF", "%PDF"], ["تنزيل Word", "PK"]]) {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name }).click()]);
    expect(readFileSync(await download.path()).subarray(0, magic.length).toString()).toBe(magic);
  }

  const report = page.url();
  await page.goto("/my-tasks");
  await page.locator("main select").first().selectOption("completed");
  await expect(page.getByText("لا توجد مهام مسندة إليك")).toBeVisible();
  await page.goto(report);
  await expect(page.locator("article").getByText("30%", { exact: true })).toBeVisible();

  const colleague = await signIn(browser, "dev1@demo.local");
  await expect(colleague).toHaveURL("/");
  await colleague.goto(report);
  await expect(colleague.getByText("الصفحة غير موجودة")).toBeVisible();
  const id = report.split("/").at(-1);
  expect((await colleague.request.get(`/reports/export?format=pdf&id=${id}`)).status()).toBe(404);
});

test("an available task goes to the first developer who claims it", async ({ browser }) => {
  const offered = `مهمة متاحة ${run}`;
  const boss = await signIn(browser, "supervisor@demo.local");
  await expect(boss).toHaveURL("/");
  await boss.goto("/tasks/new");
  await boss.getByText("متاحة", { exact: true }).click();
  await expect(boss.locator("[name=assignee_id]")).toHaveCount(0);
  await boss.fill("[name=title]", offered);
  await boss.getByRole("button", { name: "إنشاء المهمة" }).click();
  await expect(boss.getByRole("heading", { name: offered })).toBeVisible();

  const [first, second] = await Promise.all([signIn(browser, "dev1@demo.local"), signIn(browser, "dev2@demo.local")]);
  const rows = [];
  for (const page of [first, second]) {
    await expect(page).toHaveURL("/");
    await page.goto("/tasks/available");
    rows.push(page.locator("main li", { hasText: offered }));
    await expect(rows.at(-1)!).toBeVisible();
  }
  await rows[0].getByRole("button", { name: "استلام المهمة" }).click();
  await expect(first).toHaveURL(/\/tasks\/[0-9a-f-]{36}$/);
  await expect(first.locator("main input[type=range]")).toBeVisible();
  await expect(first.getByText("استلم المهمة")).toBeVisible();
  // The second developer still has the old page open.
  await rows[1].getByRole("button", { name: "استلام المهمة" }).click();
  await expect(second.getByText("استلم مبرمج آخر هذه المهمة قبلك.")).toBeVisible();
  await second.reload();
  await expect(rows[1]).toHaveCount(0);
  await first.getByRole("button", { name: "إعادة إلى المهام المتاحة" }).click();
  await expect(first).toHaveURL(/\/tasks\/available$/);
  await second.reload();
  await rows[1].getByRole("button", { name: "استلام المهمة" }).click();
  await expect(second.locator("main input[type=range]")).toBeVisible();
  await boss.goto("/notifications");
  await expect(boss.getByRole("button", { name: new RegExp(`أعاد .*${offered}`) })).toBeVisible();
  await expect(boss.getByRole("button", { name: new RegExp(`استلم ليان القحطاني.*${offered}`) })).toBeVisible();
});

test("a developer starts a task, and gets a proposal approved after changes", async ({ browser }) => {
  const own = `مهمة ذاتية ${run}`, idea = `مقترح ${run}`;
  const dev = await signIn(browser, "dev3@demo.local");
  await expect(dev).toHaveURL("/");
  await dev.goto("/tasks/new");
  await dev.fill("[name=title]", own);
  await dev.getByRole("button", { name: "إنشاء المهمة" }).click();
  await expect(dev.locator("main input[type=range]")).toBeVisible();

  await dev.goto("/tasks/new?type=proposed");
  await dev.fill("[name=title]", idea);
  await dev.getByRole("button", { name: "إرسال للموافقة" }).click();
  await expect(dev.getByRole("heading", { name: idea })).toBeVisible();
  await expect(dev.locator("main input[type=range]")).toHaveCount(0);
  const url = dev.url();

  const boss = await signIn(browser, "supervisor@demo.local");
  await expect(boss).toHaveURL("/");
  await boss.goto("/tasks?origin=self");
  await expect(boss.getByRole("link", { name: own })).toBeVisible();
  await boss.goto("/tasks/approvals");
  await boss.getByRole("link", { name: idea }).click();
  await boss.getByRole("button", { name: "إعادة للتعديل" }).click();
  await expect(boss.getByText("اكتب السبب")).toBeVisible();
  await boss.fill("[name=note]", "حدّد النطاق");
  await boss.getByRole("button", { name: "إعادة للتعديل" }).click();
  await expect(boss.getByRole("heading", { name: "أُعيدت للتعديل" })).toBeVisible();

  await dev.goto("/reports/compose");
  await expect(dev.getByText(own).first()).toBeVisible();
  await expect(dev.getByText(idea)).toHaveCount(0);
  await dev.goto("/tasks/approvals");
  await expect(dev.locator("main li", { hasText: idea }).getByText("حدّد النطاق")).toBeVisible();
  await dev.goto(url);
  await dev.getByRole("link", { name: "تعديل وإعادة الإرسال" }).click();
  await dev.fill("[name=description]", "النطاق: شاشة الدخول");
  await dev.getByRole("button", { name: "حفظ وإعادة الإرسال" }).click();
  await expect(dev.getByRole("heading", { name: "بانتظار الموافقة" })).toBeVisible();

  await boss.goto(url);
  await boss.getByRole("button", { name: "موافقة", exact: true }).click();
  await expect(boss.getByText("وافق على المقترح")).toBeVisible();
  await dev.goto(url);
  await expect(dev.locator("main input[type=range]")).toBeVisible();
  await dev.goto("/reports/compose");
  await expect(dev.getByText(idea).first()).toBeVisible();
});

test("supervisor finds the report and resolves the support request", async ({ browser }) => {
  const page = await signIn(browser, "supervisor@demo.local");
  await expect(page).toHaveURL("/");
  await page.goto("/reports");
  await page.selectOption("[name=author]", { label: newcomer.name });
  await expect(page).toHaveURL(/author=/);
  await page.getByRole("link", { name: newcomer.name }).click();
  await expect(page.getByText("ملخص يوم الاختبار")).toBeVisible();
  await page.goto("/notes?kind=support&state=open");
  const item = page.locator("main li", { hasText: support });
  await item.getByRole("button", { name: "تعليم كمحلول" }).click();
  await expect(item).toHaveCount(0);
});

test("deactivated member loses access at once", async ({ browser }) => {
  const member: Page = await signIn(browser, newcomer.email, newcomer.password);
  await expect(member).toHaveURL("/");
  const admin = await signIn(browser, "admin@demo.local");
  await expect(admin).toHaveURL("/");
  await admin.goto("/team");
  const row = admin.locator("main li", { hasText: newcomer.email });
  await row.locator("summary").click();
  await row.locator("[name=is_active]").uncheck();
  await row.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(row.getByText("معطّل")).toBeVisible();
  await member.goto("/my-tasks");
  await expect(member).toHaveURL(/login/);
  await expect(member.getByText("هذا الحساب غير مفعّل")).toBeVisible();
});

test("language and theme switches apply and persist", async ({ browser }) => {
  const page = await signIn(browser, "dev2@demo.local");
  await expect(page).toHaveURL("/");
  await page.goto("/account");
  await page.locator("main").getByRole("button", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Hello/ })).toBeVisible();
});

test("report task titles stay readable at every width", async ({ browser }) => {
  const page = await signIn(browser, "dev2@demo.local");
  await expect(page).toHaveURL("/");
  await page.goto("/reports/compose");
  const titles = page.locator("article section").first().locator("li p.font-semibold");
  for (const width of [360, 768, 1024, 1100, 1240, 1366]) {
    await page.setViewportSize({ width, height: 760 });
    const widths = await titles.evaluateAll((all) => all.map((p) => p.getBoundingClientRect().width));
    expect(widths.length).toBeGreaterThan(0);
    expect(Math.min(...widths), `${width}px`).toBeGreaterThan(150);
  }
});

test("no page scrolls sideways on a phone", async ({ browser }) => {
  const page = await signIn(browser, "admin@demo.local");
  await expect(page).toHaveURL("/");
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/", "/my-tasks", "/tasks", "/tasks/new", "/tasks/available", "/tasks/approvals?state=all", "/reports", "/notes", "/team", "/notifications", "/account"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
});
