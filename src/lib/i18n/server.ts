import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getSettings } from "@/lib/settings";
import { dictionaries, formats, type Locale } from ".";

export const getPreferences = cache(async () => {
  const store = await cookies();
  const locale: Locale = store.get("locale")?.value === "en" ? "en" : "ar";
  const saved = store.get("theme")?.value;
  const theme: "light" | "dark" | "auto" = saved === "light" || saved === "dark" ? saved : "auto";
  return { locale, theme, dir: locale === "ar" ? ("rtl" as const) : ("ltr" as const) };
});

export const getI18n = cache(async () => {
  const { locale } = await getPreferences();
  const settings = await getSettings();
  return { locale, t: dictionaries[locale], f: formats(locale, settings.timezone), settings, today: settings.today };
});
