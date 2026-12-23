import type { Metadata } from "next";
import { signOut } from "@/actions/auth";
import { PasswordForm } from "@/components/password-form";
import { AppearanceSettings } from "@/components/preferences";
import { button, PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.nav.account };
}

export default async function AccountPage() {
  const me = await requireMember();
  const { t } = await getI18n();
  return (
    <div className="max-w-xl">
      <PageHeader title={me.full_name} note={<>{t.role[me.role]} · <bdi>{me.email}</bdi></>}>
        <form action={signOut}><button className={button("quiet")}>{t.nav.signOut}</button></form>
      </PageHeader>
      <div className="space-y-6">
        <section className="panel p-5"><h2 className="mb-4 font-semibold">{t.account.appearance}</h2><AppearanceSettings /></section>
        <section className="panel p-5"><h2 className="mb-4 font-semibold">{t.auth.change}</h2><PasswordForm /></section>
      </div>
    </div>
  );
}
