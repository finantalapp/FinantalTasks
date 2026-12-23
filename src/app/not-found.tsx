import Link from "next/link";
import { button } from "@/components/ui";
import { getI18n } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <div className="py-20 text-center">
      <p className="mb-5 text-lg">{t.errors.notFound}</p>
      <Link className={button()} href="/">{t.errors.home}</Link>
    </div>
  );
}
