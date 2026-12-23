"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { updateTask } from "@/actions/tasks";
import { pace } from "@/lib/dates";
import { statuses } from "@/lib/forms";
import { useI18n } from "./i18n";
import { paceText, statusColor, type TaskStatus } from "./task-bits";

type Task = { id: string; title: string; status: TaskStatus; progress: number; received_on: string; due_on: string | null };

/** The pace bar as a control: drag to set progress; it saves itself shortly after you let go. */
export function TaskControl({ task, today }: { task: Task; today: string }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<number | null>(null);
  const [saved, setSaved] = useState({ status: task.status, progress: task.progress });
  const [message, setMessage] = useState<"" | "saved" | "failed">("");
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Take on changes made elsewhere once the page data refreshes.
  const [seen, setSeen] = useState(task);
  if (seen.status !== task.status || seen.progress !== task.progress) {
    setSeen(task);
    setSaved({ status: task.status, progress: task.progress });
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  const send = (change: { status?: TaskStatus; progress?: number }) =>
    start(async () => {
      const result = await updateTask(task.id, change).catch(() => null);
      if (result?.ok) setSaved(result.task);
      setMessage(result?.ok ? "saved" : "failed");
      setDraft(null);
    });
  const commit = (value: number, delay: number) => {
    clearTimeout(timer.current);
    if (value === saved.progress) return setDraft(null);
    timer.current = setTimeout(() => send({ progress: value }), delay);
  };

  const progress = draft ?? saved.progress;
  const now = pace({ ...task, ...saved, progress }, today);
  const color = statusColor[saved.status];
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 sm:grid-cols-[1fr_3rem_9.5rem]">
      <div className="pace" style={{ "--thumb": color } as React.CSSProperties}>
        <div className="pace-rail">
          <div className="pace-fill" style={{ width: `${progress}%`, background: color }} />
        </div>
        {now && <span className="pace-now" title={t.tasks.todayMark} style={{ insetInlineStart: `${now.elapsed}%` }} />}
        <input
          type="range" min={0} max={100} step={5} value={progress}
          aria-label={`${t.tasks.progress}: ${task.title}`} aria-valuetext={`${progress}%`}
          onChange={(e) => { clearTimeout(timer.current); setMessage(""); setDraft(Number(e.target.value)); }}
          onPointerUp={(e) => commit(Number(e.currentTarget.value), 500)}
          onKeyUp={(e) => commit(Number(e.currentTarget.value), 900)}
          onBlur={(e) => draft !== null && commit(Number(e.currentTarget.value), 0)}
        />
      </div>
      <output className="num text-end font-semibold">{progress}%</output>
      <select
        className="field col-span-2 py-1.5 sm:col-span-1" value={saved.status} disabled={pending}
        aria-label={`${t.tasks.status}: ${task.title}`}
        onChange={(e) => { clearTimeout(timer.current); send({ status: e.target.value as TaskStatus }); }}
      >
        {statuses.map((s) => <option key={s} value={s}>{t.status[s]}</option>)}
      </select>
      <p className="col-span-full flex min-h-5 flex-wrap gap-x-4 text-sm leading-5 text-muted">
        {now && <span className={now.behind ? "text-danger" : ""}>{paceText(now, t)}</span>}
        {saved.status === "paused" && <Link className="text-brand underline underline-offset-4" href={`/tasks/${task.id}#notes`}>{t.tasks.explainPause}</Link>}
        <span role="status" className={message === "failed" ? "text-danger" : ""}>
          {pending ? t.common.saving : message === "saved" ? t.common.saved : message === "failed" ? t.tasks.saveFailed : ""}
        </span>
      </p>
    </div>
  );
}
