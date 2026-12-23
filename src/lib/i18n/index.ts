import { ar, type Dictionary } from "./ar";
import { en } from "./en";

export type { Dictionary };
export type Locale = "ar" | "en";
export type ErrorKey = keyof Dictionary["errors"];
export const dictionaries: Record<Locale, Dictionary> = { ar, en };

export const fill = (text: string, vars: Record<string, string | number | null | undefined>) =>
  text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? "—"));

/** Date and number formatting. Western digits in both languages, matching the finance team's documents. */
export function formats(locale: Locale, timeZone: string) {
  const tag = locale === "ar" ? "ar-u-nu-latn-ca-gregory" : "en-GB";
  const make = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(tag, o);
  const day = make({ day: "numeric", month: "short", timeZone: "UTC" });
  const longDay = make({ weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const time = make({ day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone });
  const plural = new Intl.PluralRules(locale);
  return {
    count: (unit: keyof Dictionary["unit"], n: number) => fill(dictionaries[locale].unit[unit][n === 0 ? "zero" : plural.select(n)], { n }),
    day: (d: string | null | undefined) => (d ? day.format(new Date(`${d}T00:00:00Z`)) : "—"),
    longDay: (d: string) => longDay.format(new Date(`${d}T00:00:00Z`)),
    time: (at: string) => time.format(new Date(at)),
    weekday: (n: number) => make({ weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2023, 0, 1 + n))),
  };
}
