import { Bell, LogOut } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/actions/auth";
import { I18nProvider } from "@/components/i18n";
import { Logo } from "@/components/logo";
import { Nav, RefreshOnReturn } from "@/components/nav";
import { LanguageSwitch } from "@/components/preferences";
import { Avatar } from "@/components/ui";
import { isStaff, requireMember } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { db } from "@/lib/supabase/server";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await requireMember();
  const { t, locale, settings, today } = await getI18n();
  const { count } = await (await db()).from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  const staff = isStaff(me);
  const iconButton = "relative grid size-10 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink";

  return (
    <I18nProvider locale={locale} timeZone={settings.timezone} today={today}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-on-brand">{t.nav.skip}</a>
      <RefreshOnReturn />
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15.500rem_1fr]">
        <aside className="sticky top-0 hidden h-dvh flex-col border-e border-line bg-surface p-4 lg:flex">
          <Link href="/" className="mb-7 px-1 pt-1"><Logo /></Link>
          <Nav staff={staff} />
          <div className="mt-auto flex items-center gap-1 border-t border-line pt-4">
            <Link href="/account" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 hover:bg-sunken">
              <Avatar name={me.full_name} />
              <span className="min-w-0 leading-snug">
                <span className="block truncate font-semibold">{me.full_name}</span>
                <span className="block text-sm text-muted">{t.role[me.role]}</span>
              </span>
            </Link>
            <form action={signOut}><button className={iconButton} aria-label={t.nav.signOut} title={t.nav.signOut}><LogOut className="size-5 rtl:-scale-x-100" /></button></form>
          </div>
        </aside>
        <div className="min-w-0 pb-24 lg:pb-10">
          <div className="flex h-14 items-center justify-between gap-2 border-b border-line bg-surface px-4 lg:justify-end lg:border-0 lg:bg-transparent lg:px-8">
            <Link href="/" className="lg:hidden"><Logo /></Link>
            <div className="flex items-center">
              <LanguageSwitch className="text-muted hover:bg-sunken hover:text-ink" />
              <Link href="/notifications" className={iconButton} aria-label={`${t.nav.notifications}${count ? ` (${count})` : ""}`} title={t.nav.notifications}>
                <Bell className="size-5" strokeWidth={1.8} />
                {!!count && <span className="num absolute end-0.5 top-0.5 min-w-4.5 rounded-full bg-danger px-1 text-center text-xs leading-4.5 font-semibold text-surface">{count > 99 ? "99+" : count}</span>}
              </Link>
              <Link href="/account" className="ms-1 lg:hidden" aria-label={t.nav.account}><Avatar name={me.full_name} /></Link>
            </div>
          </div>
          <main id="main" className="mx-auto max-w-6xl px-4 pt-6 lg:px-8 lg:pt-2">{children}</main>
        </div>
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"><Nav staff={staff} bottom /></div>
      </div>
    </I18nProvider>
  );
}
