"use client";
import { startTransition, useActionState, useRef, useState, type ReactNode } from "react";
import type { Result } from "@/lib/result";
import { useI18n } from "./i18n";
import { button } from "./ui";

type Props = {
  action: (previous: Result, form: FormData) => Promise<Result>;
  children?: ReactNode;
  submit: ReactNode;
  kind?: Parameters<typeof button>[0];
  size?: Parameters<typeof button>[1];
  /** Asks in a dialog before sending. */
  confirm?: string;
  success?: string;
  reset?: boolean;
  /** Further submit buttons, each sent as intent=<name>. */
  secondary?: { label: string; intent: string; kind?: Parameters<typeof button>[0] }[];
  intent?: string;
  className?: string;
};

export function Form({ action, children, submit, kind, size, confirm, success, reset, secondary = [], intent, className = "space-y-4" }: Props) {
  const { t } = useI18n();
  const [result, dispatch, pending] = useActionState(async (previous: Result, data: FormData) => {
    const next = await action(previous, data);
    if (next?.ok && reset) form.current?.reset();
    return next;
  }, null);
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [waiting, setWaiting] = useState<FormData | null>(null);
  const send = (data: FormData) => startTransition(() => dispatch(data));

  return (
    <>
    <form
      ref={form}
      className={className}
      // Sent by hand so that React keeps what was typed when the server reports an error.
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const data = new FormData(e.currentTarget, submitter);
        if (confirm && !secondary.some((s) => s.intent === submitter?.value)) {
          setWaiting(data);
          dialog.current?.showModal();
        } else send(data);
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button name={intent ? "intent" : undefined} value={intent ?? "send"} disabled={pending} className={button(kind, size)}>
          {submit}
        </button>
        {secondary.map((s) => (
          <button key={s.intent} name="intent" value={s.intent} disabled={pending} className={button(s.kind ?? "quiet", size)}>
            {s.label}
          </button>
        ))}
        <p role="status" className={`text-sm empty:hidden ${result?.ok === false ? "text-danger" : "text-muted"}`}>
          {pending ? t.common.saving : result?.ok === false ? t.errors[result.error] : result?.ok && !result.password ? success : null}
        </p>
      </div>
      {result?.ok && result.password && <TemporaryPassword value={result.password} note={success} />}
    </form>
      {confirm && (
        <dialog ref={dialog} className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-5 text-ink">
          <p>{confirm}</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className={button("quiet")} onClick={() => dialog.current?.close()}>{t.common.cancel}</button>
            <button
              type="button"
              className={button(kind === "danger" ? "danger" : "primary")}
              onClick={() => { dialog.current?.close(); if (waiting) send(waiting); }}
            >
              {submit}
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}

function TemporaryPassword({ value, note }: { value: string; note?: string }) {
  const { t } = useI18n();
  return (
    <div className="rounded-lg bg-brand-soft p-4">
      {note && <p className="mb-2 text-sm">{note}</p>}
      <p className="text-sm text-muted">{t.team.temp}</p>
      <div className="flex flex-wrap items-center gap-3">
        <code dir="ltr" className="text-lg font-semibold select-all">{value}</code>
        <CopyButton text={value} />
      </div>
    </div>
  );
}

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={button("quiet", label ? "md" : "sm")}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
    >
      <span aria-live="polite">{done ? t.common.copied : (label ?? t.common.copy)}</span>
    </button>
  );
}
