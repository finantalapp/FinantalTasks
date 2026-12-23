import { redirect } from "next/navigation";
import { signOut } from "@/actions/auth";
import { PasswordForm } from "@/components/password-form";
import { button } from "@/components/ui";
import { getMember } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";

export default async function NewPasswordPage() {
  const { t } = await getI18n();
  const member = await getMember();
  if (!member?.is_active) redirect("/login");
  if (!member.must_change_password) redirect("/account");
  return (
    <>
      <h2 className="text-2xl font-semibold">{t.auth.newTitle}</h2>
      <p className="mt-1 mb-6 text-muted">{t.auth.newHelp}</p>
      <PasswordForm />
      <form action={signOut} className="mt-6"><button className={button("plain")}>{t.nav.signOut}</button></form>
    </>
  );
}
