"use client";
import { createContext, use, useMemo, type ReactNode } from "react";
import { dictionaries, formats, type Dictionary, type Locale } from "@/lib/i18n";

type Value = { t: Dictionary; f: ReturnType<typeof formats>; locale: Locale; today: string };
const Context = createContext<Value | null>(null);

export function I18nProvider({ locale, timeZone, today, children }: { locale: Locale; timeZone: string; today: string; children: ReactNode }) {
  const value = useMemo(() => ({ t: dictionaries[locale], f: formats(locale, timeZone), locale, today }), [locale, timeZone, today]);
  return <Context value={value}>{children}</Context>;
}

export function useI18n() {
  const value = use(Context);
  if (!value) throw new Error("useI18n needs I18nProvider");
  return value;
}
