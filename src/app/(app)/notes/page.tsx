import type { Metadata } from "next";
import Link from "next/link";
import { Filters } from "@/components/filters";
import { NoteForm, NoteList } from "@/components/notes";
import { pageHref, Pager } from "@/components/task-list";
import { button, Empty, Field, PageHeader, Select } from "@/components/ui";
import { isStaff, requireMember } from "@/lib/auth";
import { kinds, one, pageOf, pick, type Search } from "@/lib/forms";
import { getI18n } from "@/lib/i18n/server";
import { must, noteColumns } from "@/lib/queries";
import { db } from "@/lib/supabase/server";

const size = 30;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.nav.notes };
}

export default async function NotesPage({ searchParams }: { searchParams: Search }) {
  const me = await requireMember();
  const { t } = await getI18n();
  const params = await searchParams;
  const kind = pick(kinds, one(params.kind));
  const state = pick(["open", "resolved"] as const, one(params.state));
  const page = pageOf(params.page);
  const supabase = await db();

  let query = supabase.from("notes").select(noteColumns, { count: "exact" });
  const staff = isStaff(me);
  let related = supabase.from("tasks").select("id, title").neq("status", "completed").neq("approval", "rejected");
  if (!staff) related = related.eq("assignee_id", me.id);
  if (kind) query = query.eq("kind", kind);
  if (state) query = query.neq("kind", "note").eq("is_resolved", state === "resolved");
  const [{ data, count, error }, tasks] = await Promise.all([
    query.order("created_at", { ascending: false }).range((page - 1) * size, page * size - 1),
    related.order("number", { ascending: false }).limit(200).then(must),
  ]);
  if (error && error.code !== "PGRST103") throw new Error(error.message);

  return (
    <>
      <PageHeader title={t.nav.notes} />
      <div className="grid items-start gap-6 lg:grid-cols-[21rem_minmax(0,1fr)]">
        <section className="panel p-5 lg:sticky lg:top-6">
          <h2 className="mb-3 font-semibold">{t.notes.new}</h2>
          <NoteForm tasks={tasks} />
        </section>
        <section className="min-w-0">
          <Filters action="/notes" key={JSON.stringify(params)}>
            <Field label={t.notes.kind}>
              <Select name="kind" defaultValue={kind ?? ""}>
                <option value="">{t.common.all}</option>
                {kinds.map((k) => <option key={k} value={k}>{t.kind[k]}</option>)}
              </Select>
            </Field>
            <Field label={t.notes.state}>
              <Select name="state" defaultValue={state ?? ""}>
                <option value="">{t.common.all}</option>
                <option value="open">{t.notes.open}</option>
                <option value="resolved">{t.notes.resolved}</option>
              </Select>
            </Field>
            {(kind || state) && <Link href="/notes" className={button("plain")}>{t.common.clear}</Link>}
          </Filters>
          {data?.length ? <div className="panel p-5"><NoteList notes={data} me={me.id} staff={staff} /></div> : <Empty>{t.notes.empty}</Empty>}
          <Pager page={page} total={count ?? 0} size={size} t={t} href={pageHref("/notes", { kind: kind ?? "", state: state ?? "" })} />
        </section>
      </div>
    </>
  );
}
