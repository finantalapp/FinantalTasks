import { saveTask } from "@/actions/tasks";
import type { Database } from "@/lib/database.types";
import { developerOrigins, pick, priorities, staffOrigins } from "@/lib/forms";
import { getI18n } from "@/lib/i18n/server";
import { activeMembers } from "@/lib/queries";
import { Form } from "./form";
import { OriginPicker } from "./task-origin";
import { Field, Select } from "./ui";

export async function TaskForm({ task, staff, type }: { task?: Database["public"]["Tables"]["tasks"]["Row"]; staff: boolean; type?: string }) {
  const { t, today } = await getI18n();
  const options = staff ? staffOrigins : developerOrigins;
  const members = staff ? await activeMembers() : [];
  const waiting = task && !["not_required", "approved"].includes(task.approval);

  const assignee = (
    <Field label={t.tasks.assignee}>
      <Select name="assignee_id" defaultValue={task?.assignee_id ?? ""} required={task?.origin !== "available"}>
        {task?.origin === "available" ? <option value="">{t.tasks.unclaimed}</option> : <option value="" disabled />}
        {/* Developers first: they receive nearly every task. */}
        {[...members].sort((a, b) => Number(b.role === "developer") - Number(a.role === "developer")).map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
      </Select>
    </Field>
  );
  const received = <Field label={t.tasks.received}><input className="field" type="date" name="received_on" defaultValue={task?.received_on ?? today} required /></Field>;
  const fields = (
    <>
      <Field label={t.tasks.title}><input className="field" name="title" defaultValue={task?.title} minLength={3} maxLength={160} dir="auto" required autoFocus={!task} /></Field>
      <Field label={t.tasks.description} optional={t.common.optional}><textarea className="field" name="description" defaultValue={task?.description} rows={5} maxLength={5000} dir="auto" /></Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.tasks.priority}>
          <Select name="priority" defaultValue={task?.priority ?? "medium"}>
            {priorities.map((p) => <option key={p} value={p}>{t.priority[p]}</option>)}
          </Select>
        </Field>
        <Field label={t.tasks.due} optional={t.common.optional}><input className="field" type="date" name="due_on" defaultValue={task?.due_on ?? ""} /></Field>
      </div>
    </>
  );

  if (task)
    return (
      <Form action={saveTask} submit={!staff && waiting ? t.tasks.resubmit : t.common.save} className="panel max-w-3xl space-y-5 p-5 sm:p-6">
        <input type="hidden" name="id" value={task.id} />
        <input type="hidden" name="assignee_was" value={task.assignee_id ?? ""} />
        <input type="hidden" name="received_was" value={task.received_on} />
        {fields}
        {!waiting && (
          <div className="grid gap-5 sm:grid-cols-2">
            {staff && assignee}
            {task.assignee_id && received}
          </div>
        )}
      </Form>
    );
  return (
    <Form
      action={saveTask}
      // The button names what will happen: a proposal is sent, anything else is created.
      submit={<><span className="group-has-[[value=proposed]:checked]/new:hidden">{t.tasks.create}</span><span className="hidden group-has-[[value=proposed]:checked]/new:inline">{t.tasks.propose}</span></>}
      className="group/new panel max-w-3xl space-y-5 p-5 sm:p-6"
    >
      <OriginPicker options={options} initial={pick(options, type) ?? options[0]} assignee={assignee} received={received}>{fields}</OriginPicker>
    </Form>
  );
}
