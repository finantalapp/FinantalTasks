import { changePassword } from "@/actions/auth";
import { getI18n } from "@/lib/i18n/server";
import { Form } from "./form";
import { Field } from "./ui";

export async function PasswordForm() {
  const { t } = await getI18n();
  return (
    <Form action={changePassword} submit={t.auth.change} success={t.auth.changed} reset>
      <Field label={t.auth.newPassword} hint={t.auth.rule}>
        <input className="field" name="password" type="password" dir="ltr" autoComplete="new-password" minLength={10} maxLength={72} required />
      </Field>
      <Field label={t.auth.confirm}>
        <input className="field" name="confirm" type="password" dir="ltr" autoComplete="new-password" required />
      </Field>
    </Form>
  );
}
