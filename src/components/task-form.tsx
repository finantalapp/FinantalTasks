import { saveTask } from "@/actions/tasks";
import type { Database } from "@/lib/database.types";
import { priorities } from "@/lib/forms";
import { getI18n } from "@/lib/i18n/server";
import { activeMembers } from "@/lib/queries";
import { Form } from "./form";
import { Field, Select } from "./ui";

export async function TaskForm({ task }: { task?: Database["public"]["Tables"]["tasks"]["Row"] }) {
  const { t, today } = await getI18n();
  const members = await activeMembers();
  return (
    <Form action={saveTask} submit={task ? t.common.save : t.tasks.create} className="panel max-w-3xl space-y-5 p-5 sm:p-6">
      {task && <input type="hidden" name="id" value={task.id} />}
      <Field label={t.tasks.title}><input className="field" name="title" defaultValue={task?.title} minLength={3} maxLength={160} dir="auto" required autoFocus={!task} /></Field>
      <Field label={t.tasks.description} optional={t.common.optional}><textarea className="field" name="description" defaultValue={task?.description} rows={5} maxLength={5000} dir="auto" /></Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.tasks.assignee}>
          <Select name="assignee_id" defaultValue={task?.assignee_id ?? ""} required>
            <option value="" disabled />
            {/* Developers first: they receive nearly every task. */}
            {[...members].sort((a, b) => Number(b.role === "developer") - Number(a.role === "developer")).map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </Select>
        </Field>
        <Field label={t.tasks.priority}>
          <Select name="priority" defaultValue={task?.priority ?? "medium"}>
            {priorities.map((p) => <option key={p} value={p}>{t.priority[p]}</option>)}
          </Select>
        </Field>
        <Field label={t.tasks.received}><input className="field" type="date" name="received_on" defaultValue={task?.received_on ?? today} required /></Field>
        <Field label={t.tasks.due} optional={t.common.optional}><input className="field" type="date" name="due_on" defaultValue={task?.due_on ?? ""} /></Field>
      </div>
    </Form>
  );
}
