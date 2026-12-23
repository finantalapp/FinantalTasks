import { isDay } from "@/lib/dates";
import { isId } from "@/lib/forms";

type Value = string | string[] | undefined | null;
/** Keeps only well-formed filters, shared by the archive page and the export route. */
export function reportFilters(get: (name: string) => Value) {
  const read = (name: string, valid: (v: unknown) => boolean) => {
    const v = get(name);
    return typeof v === "string" && valid(v) ? v : "";
  };
  return { author: read("author", isId), from: read("from", isDay), to: read("to", isDay) };
}
