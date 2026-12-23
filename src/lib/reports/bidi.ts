import bidiFactory from "bidi-js";

const bidi = bidiFactory();
/** Direction of a text by its first strong character, so Arabic reads correctly inside an English report. */
export const isRtl = (text: string, fallback: boolean) => {
  const strong = text.match(/\p{L}/u)?.[0];
  return strong ? /\p{Script=Arabic}/u.test(strong) : fallback;
};

export type Run = { text: string; rtl: boolean };

/**
 * Splits one line into runs in left-to-right visual order. Each run keeps its logical
 * character order: the PDF font shaper reverses and joins Arabic runs itself.
 */
export function visualRuns(line: string, rtl: boolean): Run[] {
  if (!line) return [];
  const { levels } = bidi.getEmbeddingLevels(line, rtl ? "rtl" : "ltr");
  const runs: { text: string; level: number }[] = [];
  for (let i = 0; i < line.length; i++) {
    const last = runs.at(-1);
    if (last && last.level === levels[i]) last.text += line[i];
    else runs.push({ text: line[i], level: levels[i] });
  }
  // Unicode rule L2, applied to whole runs.
  for (let level = Math.max(...runs.map((r) => r.level)); level > 0; level--) {
    for (let i = 0; i < runs.length; i++) {
      if (runs[i].level < level) continue;
      let j = i;
      while (j + 1 < runs.length && runs[j + 1].level >= level) j++;
      runs.splice(i, j - i + 1, ...runs.slice(i, j + 1).reverse());
      i = j;
    }
  }
  return runs
    .map((r) => ({ text: (r.level % 2 ? mirror(r.text) : r.text).replace(/[\u200e\u200f]/g, ""), rtl: r.level % 2 === 1 }))
    .filter((r) => r.text);
}

const mirror = (text: string) => Array.from(text, (c) => bidi.getMirroredCharacter(c) ?? c).join("");
