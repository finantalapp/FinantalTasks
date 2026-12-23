import type { Metadata } from "next";
import { createMember, resetPassword, updateMember, updateSettings } from "@/actions/team";
import { Form } from "@/components/form";
import { Avatar, button, Field, PageHeader, Select } from "@/components/ui";
import { requireMember, type Member } from "@/lib/auth";
import { roles } from "@/lib/forms";
import { type Dictionary } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
import { must } from "@/lib/queries";
import { db } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.nav.team };
}

export default async function TeamPage() {
  const me = await requireMember("admin", "supervisor");
  const admin = me.role === "admin";
  const { t, f, settings } = await getI18n();
  const members = must(await (await db()).from("profiles").select().order("is_active", { ascending: false }).order("role").order("full_name"));

  return (
    <>
      <PageHeader title={t.nav.team} note={f.count("member", members.length)} />
      {admin && (
        <details className="group mb-6">
          <summary className={`${button()} group-open:mb-4`}>{t.team.add}</summary>
          <Form action={createMember} submit={t.team.create} success={t.team.created} reset className="panel max-w-3xl space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <MemberFields t={t} />
              <Field label={t.team.email}><input className="field" type="email" name="email" dir="ltr" autoComplete="off" required /></Field>
            </div>
          </Form>
        </details>
      )}

      <ul className="panel divide-y divide-line">
        {members.map((m) => {
          const summary = (
            <div className="flex items-center gap-3 px-5 py-3.5">
              <Avatar name={m.full_name} />
              <div className={`min-w-0 flex-1 ${m.is_active ? "" : "text-muted"}`}>
                <p className="font-semibold">{m.full_name}{" "}{m.job_title && <span className="ms-2 text-sm font-normal text-muted">{m.job_title}</span>}</p>
                <p className="truncate text-sm text-muted"><bdi>{m.email}</bdi></p>
              </div>
              <div className="text-end text-sm">
                <p className="font-semibold">{t.role[m.role]}</p>
                {!m.is_active ? <p className="text-danger">{t.team.inactive}</p> : m.must_change_password && <p className="hidden text-muted sm:block">{t.team.mustChange}</p>}
              </div>
              {admin && <span className="ms-2 text-sm font-semibold text-brand">{t.common.edit}</span>}
            </div>
          );
          if (!admin) return <li key={m.id}>{summary}</li>;
          return (
            <li key={m.id}>
              <details>
                <summary className="hover:bg-brand-soft/40">{summary}</summary>
                <div className="space-y-5 border-t border-line bg-ground/60 p-5">
                  <Form action={updateMember} submit={t.common.save} success={t.common.saved}>
                    <input type="hidden" name="id" value={m.id} />
                    <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
                      <MemberFields t={t} member={m} />
                      <label className="flex items-center gap-2 self-end pb-2"><input type="checkbox" name="is_active" defaultChecked={m.is_active} className="size-4.5 accent-(--brand)" />{t.team.active}</label>
                    </div>
                  </Form>
                  {m.id !== me.id && (
                    <Form action={resetPassword} submit={t.team.reset} confirm={t.team.resetConfirm} kind="quiet" size="sm"><input type="hidden" name="id" value={m.id} /></Form>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ul>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-lg font-semibold">{t.team.roles}</h2>
          <dl className="panel space-y-3 p-5">
            {[...roles].reverse().map((r) => <div key={r}><dt className="font-semibold">{t.role[r]}</dt><dd className="text-muted">{t.team.roleHelp[r]}</dd></div>)}
          </dl>
        </section>
        {admin && (
          <section>
            <h2 className="mb-3 text-lg font-semibold">{t.team.settings}</h2>
            <Form action={updateSettings} submit={t.common.save} success={t.common.saved} className="panel space-y-4 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t.team.timezone}>
                  <Select name="timezone" defaultValue={settings.timezone} dir="ltr">
                    {[...new Set([settings.timezone, "UTC", ...Intl.supportedValuesOf("timeZone")])].map((z) => <option key={z}>{z}</option>)}
                  </Select>
                </Field>
                <Field label={t.team.reminder}><input className="field" type="time" name="reminder_time" defaultValue={settings.reminder_time.slice(0, 5)} required /></Field>
              </div>
              <fieldset>
                <legend className="mb-1.5 text-sm font-semibold">{t.team.workDays}</legend>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                    <label key={d} className="flex items-center gap-1.5"><input type="checkbox" name="work_days" value={d} defaultChecked={settings.work_days.includes(d)} className="size-4 accent-(--brand)" />{f.weekday(d)}</label>
                  ))}
                </div>
              </fieldset>
            </Form>
          </section>
        )}
      </div>
    </>
  );
}

function MemberFields({ t, member }: { t: Dictionary; member?: Member }) {
  return (
    <>
      <Field label={t.team.name}><input className="field" name="full_name" defaultValue={member?.full_name} minLength={2} maxLength={80} dir="auto" required /></Field>
      <Field label={t.team.job} optional={t.common.optional}><input className="field" name="job_title" defaultValue={member?.job_title} maxLength={80} dir="auto" /></Field>
      <Field label={t.team.role}>
        <Select name="role" defaultValue={member?.role ?? "developer"}>{roles.map((r) => <option key={r} value={r}>{t.role[r]}</option>)}</Select>
      </Field>
    </>
  );
}
