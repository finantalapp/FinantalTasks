"use client";
import { Paperclip } from "lucide-react";
import { useRef, useState } from "react";
import { addAttachment } from "@/actions/tasks";
import type { ErrorKey } from "@/lib/i18n";
import { browserDb } from "@/lib/supabase/browser";
import { useI18n } from "./i18n";
import { button } from "./ui";

/** Sends the file straight to private storage, avoiding the server's request size limit. */
export function Upload({ taskId }: { taskId: string }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "busy" | ErrorKey>("idle");

  async function send(file: File) {
    if (file.size > 20 * 1024 * 1024) return setState("file_size");
    setState("busy");
    const extension = file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toLowerCase();
    const path = `${taskId}/${crypto.randomUUID()}${extension ? `.${extension}` : ""}`;
    const storage = browserDb().storage.from("task-files");
    try {
      const { error } = await storage.upload(path, file, { contentType: file.type || "application/octet-stream" });
      if (error) return setState("upload");
      const result = await addAttachment({ task_id: taskId, name: file.name, path, size_bytes: file.size, mime_type: file.type });
      if (result?.ok) return setState("idle");
      await storage.remove([path]);
      setState(result?.error ?? "upload");
    } catch {
      setState("upload");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <input ref={input} type="file" hidden onChange={(e) => { const file = e.target.files?.[0]; if (file) void send(file); e.target.value = ""; }} />
      <button type="button" className={button("quiet", "sm")} disabled={state === "busy"} onClick={() => input.current?.click()}>
        <Paperclip aria-hidden className="size-4" />{state === "busy" ? t.tasks.uploading : t.tasks.addFile}
      </button>
      <p role="status" className={`text-sm ${state !== "idle" && state !== "busy" ? "text-danger" : "text-muted"}`}>
        {state !== "idle" && state !== "busy" ? t.errors[state] : t.tasks.filesHint}
      </p>
    </div>
  );
}
