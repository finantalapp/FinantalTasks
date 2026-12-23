import { I18nProvider } from "@/components/i18n";
import { LanguageSwitch } from "@/components/preferences";
import { Logo } from "@/components/logo";
import { getI18n } from "@/lib/i18n/server";

const lines = [{ p: 100, now: 82, c: "#3fc3a4" }, { p: 68, now: 55, c: "#7db8f0" }, { p: 34, now: 41, c: "#e8a25e" }];

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const { t, locale, settings, today } = await getI18n();
  return (
    <I18nProvider locale={locale} timeZone={settings.timezone} today={today}>
      <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
        <section className="flex flex-col justify-between gap-8 bg-[#0b4646] px-6 py-6 text-white sm:px-10 lg:p-14">
          <div className="flex items-center justify-between">
            <Logo />
            <LanguageSwitch className="border border-white/25 hover:bg-white/10" />
          </div>
          <div className="max-w-xl">
            <h1 className="text-3xl font-semibold sm:text-4xl lg:text-5xl lg:leading-[1.35]">{t.app.tagline}</h1>
            <p className="mt-3 text-white/75 lg:text-lg">{t.app.taglineSub}</p>
          </div>
          <div aria-hidden className="intro hidden max-w-xl space-y-5 lg:block">
            {lines.map((l) => (
              <div key={l.p} className="pace">
                <div className="pace-rail"><div className="pace-fill" style={{ width: `${l.p}%`, background: l.c }} /></div>
                <span className="pace-now" style={{ insetInlineStart: `${l.now}%` }} />
              </div>
            ))}
          </div>
        </section>
        <main className="grid place-items-start px-6 py-10 sm:px-10 lg:place-items-center">
          <div className="w-full max-w-sm">{children}</div>
        </main>
      </div>
    </I18nProvider>
  );
}
