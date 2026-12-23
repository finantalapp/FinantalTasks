import { setPreference } from "@/actions/preferences";
import { getI18n, getPreferences } from "@/lib/i18n/server";

export async function LanguageSwitch({ className = "" }: { className?: string }) {
  const { locale } = await getPreferences();
  const other = locale === "ar" ? "en" : "ar";
  return (
    <form action={setPreference}>
      <button name="locale" value={other} lang={other} className={`min-h-9 rounded-lg px-2.5 text-sm font-semibold ${className}`}>
        {other === "en" ? "English" : "العربية"}
      </button>
    </form>
  );
}

export async function AppearanceSettings() {
  const { t } = await getI18n();
  const { locale, theme } = await getPreferences();
  const group = (name: string, label: string, value: string, items: [string, string][]) => (
    <form action={setPreference} className="flex flex-wrap items-center justify-between gap-3">
      <span className="font-semibold">{label}</span>
      <div className="flex rounded-lg bg-sunken p-1">
        {items.map(([v, text]) => (
          <button key={v} name={name} value={v} aria-pressed={v === value} className="min-h-9 rounded-md px-3.5 text-sm aria-pressed:bg-surface aria-pressed:font-semibold">
            {text}
          </button>
        ))}
      </div>
    </form>
  );
  return (
    <div className="space-y-4">
      {group("locale", t.account.language, locale, [["ar", "العربية"], ["en", "English"]])}
      {group("theme", t.account.theme, theme, [["light", t.account.light], ["dark", t.account.dark], ["auto", t.account.auto]])}
    </div>
  );
}
