import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signIn } from "@/actions/auth";
import { Form } from "@/components/form";
import { Field } from "@/components/ui";
import { getMember } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.auth.title };
}

export default async function LoginPage() {
  const { t } = await getI18n();
  const member = await getMember();
  if (member?.is_active) redirect("/");
  return (
    <>
      <h2 className="mb-6 text-2xl font-semibold">{t.auth.title}</h2>
      {member && <p role="alert" className="mb-5 rounded-lg bg-danger-soft px-4 py-3 text-danger">{t.errors.inactive}</p>}
      <Form action={signIn} submit={t.auth.submit}>
        <Field label={t.auth.email}><input className="field" name="email" type="email" dir="ltr" autoComplete="username" required /></Field>
        <Field label={t.auth.password}><input className="field" name="password" type="password" dir="ltr" autoComplete="current-password" required /></Field>
      </Form>
      <p className="mt-6 text-sm text-muted">{t.auth.help}</p>
    </>
  );
}
