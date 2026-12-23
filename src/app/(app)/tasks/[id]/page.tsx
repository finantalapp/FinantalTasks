import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { deleteAttachment } from "@/actions/tasks";
import { Form } from "@/components/form";
import { NoteForm, NoteList } from "@/components/notes";
import { Due, Priority } from "@/components/task-bits";
import { TaskControl } from "@/components/task-control";
import { Upload } from "@/components/upload";
import { button, PageHeader } from "@/components/ui";
import { isStaff, requireMember } from "@/lib/auth";
import { isId } from "@/lib/forms";
import { fill, type Dictionary } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
import { must, noteColumns } from "@/lib/queries";
import { db } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.reports.tasks };
}

export default async function TaskPage({ params }: PageProps<"/tasks/[id]">) {
  const me = await requireMember();
  const { id } = await params;
  if (!isId(id)) notFound();
  const { t, f, today } = await getI18n();
  const supabase = await db();
  const { data: task } = await supabase.from("tasks")
    .select("*, assignee:profiles!tasks_assignee_id_fkey(full_name), assigner:profiles!tasks_assigner_id_fkey(full_name)").eq("id", id).maybeSingle();
  if (!task) notFound();
  const [notes, files, events] = await Promise.all([
    supabase.from("notes").select(noteColumns).eq("task_id", id).order("created_at", { ascending: false }).limit(200).then(must),
    supabase.from("attachments").select("id, name, path, size_bytes, uploader_id").eq("task_id", id).order("created_at").then(must),
    supabase.from("task_events").select("id, field, old_value, new_value, created_at, actor:profiles(full_name)").eq("task_id", id).order("id", { ascending: false }).limit(100).then(must),
  ]);
  const { data: links } = files.length
    ? await supabase.storage.from("task-files").createSignedUrls(files.map((x) => x.path), 3600)
    : { data: [] };
  const staff = isStaff(me);

  const facts: [string, ReactNode][] = [
    [t.tasks.assignee, task.assignee?.full_name], [t.tasks.assigner, task.assigner?.full_name],
    [t.tasks.received, f.day(task.received_on)], [t.tasks.due, task.due_on ? f.day(task.due_on) : t.tasks.noDue],
    [t.tasks.priority, <Priority key="p" value={task.priority} t={t} />],
  ];

  return (
    <>
      <PageHeader title={task.title} note={<><span dir="ltr" className="num">#{task.number}</span> · <Due task={task} today={today} t={t} f={f} /></>}>
        {staff && <Link href={`/tasks/${id}/edit`} className={button("quiet")}>{t.common.edit}</Link>}
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-6">
          <section className="panel px-5 pt-5 pb-3">
            <TaskControl task={task} today={today} />
          </section>
          {task.description && <section className="panel p-5"><h2 className="mb-2 font-semibold">{t.tasks.description}</h2><p dir="auto" className="whitespace-pre-wrap wrap-anywhere">{task.description}</p></section>}
          <section id="notes" className="panel scroll-mt-6 p-5">
            <h2 className="mb-4 font-semibold">{t.tasks.notes}</h2>
            <NoteForm taskId={id} />
            <div className="mt-5 border-t border-line pt-5">
              {notes.length ? <NoteList notes={notes.map((n) => ({ ...n, task: null }))} me={me.id} staff={staff} /> : <p className="text-muted">{t.notes.emptyTask}</p>}
            </div>
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          <dl className="panel grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 p-5">
            {facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="text-end">{v}</dd></div>)}
          </dl>
          <section className="panel p-5">
            <h2 className="mb-3 font-semibold">{t.tasks.files}</h2>
            {files.length > 0 && (
              <ul className="mb-4 space-y-3">
                {files.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-3">
                    <a href={`${links?.find((l) => l.path === x.path)?.signedUrl}&download=${encodeURIComponent(x.name)}`} className="min-w-0 truncate text-brand hover:underline" dir="auto" title={x.name}>{x.name}</a>
                    {(staff || x.uploader_id === me.id) && (
                      <Form action={deleteAttachment} submit={t.common.delete} kind="plain" size="sm" className=""><input type="hidden" name="id" value={x.id} /></Form>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <Upload taskId={id} />
          </section>
          <section className="panel p-5">
            <h2 className="mb-3 font-semibold">{t.tasks.history}</h2>
            <ol className="max-h-96 space-y-3 overflow-y-auto border-s border-line ps-4 text-sm">
              {events.map((e) => (
                <li key={e.id}>
                  <span className="font-semibold">{e.actor?.full_name ?? t.common.system}</span> {eventText(e, t, f)}
                  <time className="block text-muted" dateTime={e.created_at}>{f.time(e.created_at)}</time>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </>
  );
}

function eventText(e: { field: string; old_value: string | null; new_value: string | null }, t: Dictionary, f: { day: (d: string | null) => string }) {
  const show = (v: string | null) => {
    if (e.field === "status") return t.status[v as keyof Dictionary["status"]];
    if (e.field === "priority") return t.priority[v as keyof Dictionary["priority"]];
    if (e.field === "due_on") return v ? f.day(v) : t.tasks.noDue;
    return e.field === "received_on" ? f.day(v) : v;
  };
  return fill(t.tasks.event[e.field as keyof Dictionary["tasks"]["event"]] ?? e.field, { old: show(e.old_value), new: show(e.new_value) });
}
