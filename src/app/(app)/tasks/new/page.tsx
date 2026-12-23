import { TaskForm } from "@/components/task-form";
import { PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";

export default async function NewTaskPage() {
  await requireMember("admin", "supervisor");
  const { t } = await getI18n();
  return (<><PageHeader title={t.tasks.new} /><TaskForm /></>);
}
