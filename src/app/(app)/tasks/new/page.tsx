import { TaskForm } from "@/components/task-form";
import { PageHeader } from "@/components/ui";
import { isStaff, requireMember } from "@/lib/auth";
import { one, type Search } from "@/lib/forms";
import { getI18n } from "@/lib/i18n/server";

export default async function NewTaskPage({ searchParams }: { searchParams: Search }) {
  const me = await requireMember();
  const { t } = await getI18n();
  return (<><PageHeader title={t.tasks.new} /><TaskForm staff={isStaff(me)} type={one((await searchParams).type)} /></>);
}
