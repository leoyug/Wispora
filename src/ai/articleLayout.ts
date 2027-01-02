import { paragraphs, validParagraph } from "./paragraphs";
import { parseDocument } from "htmlparser2";
import type { Snapshot } from "@/src/domain/inspiration";
import { languages, splitArticle } from "./translation";

const repetition = /(.{1,16})\1{7,}/u;
const skip = new Set(["pre", "code", "kbd", "samp", "var", "math", "svg", "script", "style", "template", "textarea", "noscript", "iframe", "video", "audio", "canvas"]);
type Slot = { start: number; end: number; pieces: (string | number)[] };

// Source offsets are shared by the MV3 worker and reader. Never round-trip tags,
// URLs or model-generated markup through a translation service.
export function planArticle(snapshot: Pick<Snapshot, "title" | "cleanHtml">, limit: number) {
  const html = snapshot.cleanHtml;
  const strings: string[] = [];
  const slots: Slot[] = [];
  function pieces(value: string) {
    const result: (string | number)[] = [];
    for (const part of value.split(/(https?:\/\/[^\s]+|\b\d+(?:[.,:/-]\d+)*%?|\n+)/gu)) {
      if (!/\p{L}/u.test(part) || /^https?:\/\//.test(part)) {
        result.push(part);
        continue;
      }
      let cursor = 0;
      for (const text of splitArticle(part, limit)) {
        const pos = part.indexOf(text, cursor);
        result.push(part.slice(cursor, pos), strings.length);
        strings.push(text);
        cursor = pos + text.length;
      }
      result.push(part.slice(cursor));
    }
    return result;
  }
  const title = pieces(snapshot.title);
  const tree = parseDocument(html, { withStartIndices: true, withEndIndices: true });
  const stack = [...tree.children].reverse();
  while (stack.length) {
    const node = stack.pop()!;
    if ("attribs" in node && (skip.has(node.name) || node.attribs.translate?.toLowerCase() === "no" ||
        node.attribs.class?.split(/\s+/).includes("notranslate"))) continue;
    if ("children" in node) {
      for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i]!);
    }
    if (node.type !== "text" || node.startIndex == null || node.endIndex == null) continue;
    const count = strings.length;
    const parts = pieces(node.data);
    if (strings.length > count) slots.push({ start: node.startIndex, end: node.endIndex + 1, pieces: parts });
  }
  const batches: string[][] = [];
  let size = 0;
  for (const text of strings) {
    const cost = JSON.stringify(text).length + 1;
    if (!batches.length || size + cost > limit || batches.at(-1)!.length >= 24) {
      batches.push([]);
      size = 0;
    }
    batches.at(-1)!.push(text);
    size += cost;
  }
  return { batches, title, slots };
}

export function readBatch(raw: string, count: number): string[] {
  const values = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ""));
  if (!Array.isArray(values) || values.length !== count || values.some(x => typeof x !== "string" || !x.trim()))
    throw new Error("Translation does not match article");
  return values.map(s => s.trim());
}

export function completedTranslation(snapshot: Snapshot) {
  const current = snapshot.translation;
  const cache = current?.parts.length === current?.total ? current : current?.previous;
  return cache?.layoutLimit && (cache.version === undefined || Object.hasOwn(languages, cache.language)) && cache.total === cache.parts.length &&
    (cache.version === undefined || cache.version === 2) && cache.source === current?.source ? cache : undefined;
}

export function translatedArticle(snapshot: Snapshot, allowPartial = false) {
  const current = snapshot.translation;
  const cache = completedTranslation(snapshot) ?? (allowPartial && current?.version === 2 &&
    Object.hasOwn(languages, current.language) && (current.parts.length || Object.keys(current.pending ?? {}).length)
    ? current : undefined);
  if (!cache?.layoutLimit) return;
  if (cache.version === 2) {
    if (!Number.isInteger(cache.layoutLimit) || cache.layoutLimit < 128 || cache.layoutLimit > 1200) return;
    const plan = paragraphs(snapshot,cache.layoutLimit);
    if (plan.batches.length !== cache.total) return;
    try {
      const values = plan.batches.flatMap((batch,i) => {
        const part = cache.parts[i] ?? cache.pending?.[i];
        if (part === undefined) return batch;
        return readBatch(part, batch.length).map((s, j) => {
          if (!validParagraph(batch[j]!, s) && s !== batch[j]!.trim()) throw new Error("Invalid translation");
          return s;
        });
      });
      return {...plan.render(values),retained:cache.retained ?? 0};
    } catch { return; }
  }
  const plan = planArticle(snapshot, cache.layoutLimit);
  if (plan.batches.length !== cache.total) return;
  let retained = 0;
  const values: string[] = [];
  for (const [i, batch] of plan.batches.entries()) {
    let translated: string[];
    try {
      translated = readBatch(cache.parts[i]!, batch.length);
    } catch {
      // A broken local record must never make the original unreadable.
      return;
    }
    batch.forEach((original, index) => {
      const value = translated[index]!;
      if (value.length > original.length * 5 + 48 || (repetition.test(value) && !repetition.test(original))) {
        retained++;
        values.push(original);
      } else values.push(value);
    });
  }
  const join = (pieces: Slot["pieces"]) => pieces.map(p => typeof p === "number" ? values[p] : p).join("");
  let cursor = 0;
  const result = [];
  for (const slot of plan.slots) {
    result.push(snapshot.cleanHtml.slice(cursor, slot.start),
      join(slot.pieces).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;"));
    cursor = slot.end;
  }
  result.push(snapshot.cleanHtml.slice(cursor));
  return { title: join(plan.title), html: result.join(""), retained };
}
