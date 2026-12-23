"use client";
import { useI18n } from "@/components/i18n";
import { button } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return (
    <div className="py-20 text-center">
      <p className="mb-5 text-lg">{t.errors.generic}</p>
      <button className={button()} onClick={reset}>{t.errors.retry}</button>
    </div>
  );
}
