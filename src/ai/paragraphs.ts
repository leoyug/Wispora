import { parseDocument } from "htmlparser2";
import type { Snapshot } from "@/src/domain/inspiration";
import { splitArticle } from "./translation";

type Node = ReturnType<typeof parseDocument>["children"][number];
type Piece = { text: string } | { raw: string };
export const readingBlocks = "p,h1,h2,h3,h4,h5,h6,pre,li,figure,table,blockquote,figcaption";
const tracked = new Set(readingBlocks.split(","));
const block =
  /^(?:article|aside|blockquote|div|dl|dt|dd|figure|figcaption|footer|header|h[1-6]|hr|li|main|nav|ol|p|section|table|tbody|td|th|thead|tfoot|tr|ul|details|summary|br)$/;
const protectedTag =
  /^(?:pre|code|kbd|samp|var|math|svg|script|style|template|textarea|noscript|iframe|video|audio|canvas|picture|img)$/;
const marker = /\[\[\d+\]\]/g;
const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export function validParagraph(input: string, output: string) {
  const tokens = (s: string) => (s.match(marker) ?? []).join();
  return (
    !!output.trim() &&
    output.length <= input.length * 5 + 48 &&
    tokens(input) === tokens(output) &&
    !/\p{N}/u.test(output.replace(marker, "")) &&
    /\p{L}/u.test(output.replace(marker, "")) &&
    (!/(.{1,32})\1{5,}/u.test(output) || /(.{1,32})\1{5,}/u.test(input))
  );
}

export function paragraphs(snapshot: Pick<Snapshot, "title" | "cleanHtml">, limit: number) {
  const html = snapshot.cleanHtml;
  const batches: string[][] = [];
  const headings: string[] = [];
  const blockBatches: number[] = [];
  const slots: { start: number; end: number; render: () => string }[] = [];
  const values: string[] = [];
  let size = 0,
    count = 0,
    heading = "";
  function compose(pieces: Piece[], title = false) {
    const renders: (() => string)[] = [];
    let text = "";
    let raw: string[] = [];
    function flush() {
      if (!text) return;
      const local = raw,
        original = text;
      const restore = (s: string) =>
        (title ? s : escape(s)).replace(marker, (m) => local[Number(m.slice(2, -2))]!);
      if (/\p{L}/u.test(text)) {
        const cost = JSON.stringify(text).length + 1;
        if (!batches.length || size + cost > limit || batches.at(-1)!.length >= 24) {
          batches.push([]);
          headings.push(heading);
          size = 0;
        }
        batches.at(-1)!.push(text);
        size += cost;
        const index = count++;
        renders.push(() => restore(values[index] ?? original));
      } else renders.push(() => restore(original));
      text = "";
      raw = [];
    }
    for (const piece of pieces) {
      if ("raw" in piece) {
        if (text.length + 8 > limit) flush();
        text += "[[" + raw.length + "]]";
        raw.push(piece.raw);
        continue;
      }
      for (const part of piece.text.split(
        /(https?:\/\/[^\s]+|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|\\\(.*?\\\)|\[\[\d+\]\]|\p{N}+(?:[.,:/-]\p{N}+)*%?)/gu,
      )) {
        if (!part) continue;
        if (/^(?:https?:\/\/|\$|\\\(|\[\[\d+\]\]|\p{N})/u.test(part)) {
          if (text.length + 8 > limit) flush();
          text += "[[" + raw.length + "]]";
          raw.push(title ? part : escape(part));
        } else if (text.length + part.length <= limit) text += part;
        else {
          flush();
          let cursor = 0;
          for (const chunk of splitArticle(part, limit)) {
            const pos = part.indexOf(chunk, cursor);
            const space = part.slice(cursor, pos);
            renders.push(() => space);
            text = chunk;
            flush();
            cursor = pos + chunk.length;
          }
          const suffix = part.slice(cursor);
          renders.push(() => suffix);
        }
      }
    }
    flush();
    return () => renders.map((fn) => fn()).join("");
  }
  const title = compose([{ text: snapshot.title }], true);
  heading = batches[0]?.[0] ?? "";
  function visit(nodes: Node[], isHeading = false) {
    let run: Piece[] = [],
      start = -1,
      end = -1;
    function finish() {
      if (start < 0) return;
      const before = count;
      const render = compose(run);
      if (count > before) {
        slots.push({ start, end, render });
        if (isHeading) heading = batches.at(-1)!.at(-1)!;
      }
      run = [];
      start = -1;
    }
    function walk(node: Node) {
      if (node.startIndex == null || node.endIndex == null) {
        finish();
        return;
      }
      const a = node.startIndex,
        b = node.endIndex + 1;
      const local =
        "attribs" in node &&
        (protectedTag.test(node.name) ||
          node.attribs.translate?.toLowerCase() === "no" ||
          /\b(?:notranslate|katex|MathJax|math)\b/.test(node.attribs.class ?? ""));
      if ("attribs" in node && (block.test(node.name) || node.name === "pre")) {
        finish();
        const index = tracked.has(node.name) ? blockBatches.push(-1) - 1 : -1;
        const before = count;
        const startBatch = batches.length;
        const filled = batches.at(-1)?.length;
        if (!local) visit(node.children, /^h[1-6]$/.test(node.name));
        if (index >= 0 && count > before)
          blockBatches[index] = startBatch && batches[startBatch - 1]!.length !== filled ? startBatch - 1 : startBatch;
        return;
      }
      if (start < 0) start = a;
      if (node.type === "text") run.push({ text: node.data });
      else if (!local && "children" in node && node.children.length) {
        run.push({ raw: html.slice(a, node.children[0]!.startIndex!) });
        end = node.children[0]!.startIndex!;
        node.children.forEach(walk);
        const tail = node.children.at(-1)!.endIndex! + 1;
        if (start < 0 && tail < b) start = tail;
        if (tail < b) run.push({ raw: html.slice(tail, b) });
      } else run.push({ raw: html.slice(a, b) });
      end = b;
    }
    nodes.forEach(walk);
    finish();
  }
  visit(parseDocument(html, { withStartIndices: true, withEndIndices: true }).children);
  return {
    batches,
    headings,
    blockBatches,
    render(translations: string[]) {
      values.splice(0, values.length, ...translations);
      let cursor = 0,
        result = "";
      for (const slot of slots) {
        result += html.slice(cursor, slot.start) + slot.render();
        cursor = slot.end;
      }
      return { title: title(), html: result + html.slice(cursor) };
    },
  };
}
