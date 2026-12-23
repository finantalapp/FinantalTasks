import { notFound } from "next/navigation";
import { deleteTask } from "@/actions/tasks";
import { Form } from "@/components/form";
import { TaskForm } from "@/components/task-form";
import { PageHeader } from "@/components/ui";
import { canEditTask, isStaff, requireMember } from "@/lib/auth";
import { isId } from "@/lib/forms";
import { getI18n } from "@/lib/i18n/server";
import { db } from "@/lib/supabase/server";

export default async function EditTaskPage({ params }: PageProps<"/tasks/[id]/edit">) {
  const me = await requireMember();
  const { id } = await params;
  if (!isId(id)) notFound();
  const { t } = await getI18n();
  const { data: task } = await (await db()).from("tasks").select().eq("id", id).maybeSingle();
  if (!task || !canEditTask(me, task)) notFound();
  return (
    <>
      <PageHeader title={t.common.edit} note={task.title} />
      <TaskForm task={task} staff={isStaff(me)} />
      {me.role === "admin" && (
        <div className="mt-6"><Form action={deleteTask} submit={t.common.delete} kind="danger" confirm={t.tasks.deleteConfirm}><input type="hidden" name="id" value={task.id} /></Form></div>
      )}
    </>
  );
}
