import Link from "next/link";
import { addNote, resolveNote } from "@/actions/notes";
import type { Database } from "@/lib/database.types";
import { kinds } from "@/lib/forms";
import { fill } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
import { Form } from "./form";
import { Field, Select } from "./ui";

type Note = Pick<Database["public"]["Tables"]["notes"]["Row"], "id" | "kind" | "body" | "is_resolved" | "created_at" | "author_id"> & {
  author: { full_name: string } | null; resolver: { full_name: string } | null; task?: { id: string; title: string } | null;
};

export async function NoteForm({ taskId, tasks }: { taskId?: string; tasks?: { id: string; title: string }[] }) {
  const { t } = await getI18n();
  return (
    <Form action={addNote} submit={t.notes.add} success={t.common.saved} reset className="space-y-3">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{t.notes.kind}</legend>
        {kinds.map((k, i) => (
          <label key={k} className="flex min-h-9 cursor-pointer items-center rounded-lg border border-line px-3 text-sm has-checked:border-brand has-checked:bg-brand-soft has-checked:font-semibold has-checked:text-brand has-focus-visible:outline-2 has-focus-visible:outline-brand">
            <input type="radio" name="kind" value={k} defaultChecked={i === 0} className="sr-only" />{t.kind[k]}
          </label>
        ))}
      </fieldset>
      {taskId ? <input type="hidden" name="task_id" value={taskId} /> : (
        <Field label={t.notes.task}>
          <Select name="task_id" defaultValue="">
            <option value="">{t.notes.noTask}</option>
            {tasks?.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
          </Select>
        </Field>
      )}
      <Field label={t.notes.body}><textarea className="field" name="body" rows={3} maxLength={3000} dir="auto" required /></Field>
    </Form>
  );
}

export async function NoteList({ notes, me, staff }: { notes: Note[]; me: string; staff: boolean }) {
  const { t, f } = await getI18n();
  return (
    <ul className="divide-y divide-line">
      {notes.map((n) => {
        const open = n.kind !== "note" && !n.is_resolved;
        return (
          <li key={n.id} className="py-4 first:pt-0 last:pb-0">
            <p className="flex flex-wrap items-center gap-x-2.5 text-sm text-muted">
              <span className={open ? "rounded bg-danger-soft px-1.5 font-semibold text-danger" : "font-semibold text-ink"}>{t.kind[n.kind]}</span>
              <span>{n.author?.full_name}</span>
              <time dateTime={n.created_at}>{f.time(n.created_at)}</time>
              {n.kind !== "note" && n.is_resolved && <span>{n.resolver ? fill(t.notes.resolvedBy, { name: n.resolver.full_name }) : t.notes.resolved}</span>}
            </p>
            <p className="mt-1 whitespace-pre-wrap wrap-anywhere" dir="auto">{n.body}</p>
            {n.task && <Link href={`/tasks/${n.task.id}`} className="text-sm text-brand hover:underline">{n.task.title}</Link>}
            {n.kind !== "note" && (staff || n.author_id === me) && (
              <Form action={resolveNote} submit={n.is_resolved ? t.notes.reopen : t.notes.resolve} kind="quiet" size="sm" className="mt-2">
                <input type="hidden" name="id" value={n.id} />
                <input type="hidden" name="resolved" value={String(!n.is_resolved)} />
              </Form>
            )}
          </li>
        );
      })}
    </ul>
  );
}
