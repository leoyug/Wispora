import type { AiSettings } from "./types";
import type { Snapshot } from "@/src/domain/inspiration";

export const languages = { "zh-CN": "简体中文", "zh-TW": "繁體中文", "en-US": "English", ja: "日本語", ko: "한국어", fr: "Français", de: "Deutsch", es: "Español" };
export type Language = keyof typeof languages;
export type TranslationRequest = {
  type: "ai:translate";
  jobId?: string;
  restart?: boolean;
  visibleBlock?: number;
  itemId: string;
  source: string;
  service: string;
  language: Language;
};

async function fingerprint(text: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}

export function sourceKey(snapshot: Snapshot) {
  return fingerprint(JSON.stringify([snapshot.id, snapshot.capturedAt, snapshot.title, snapshot.cleanHtml, snapshot.cleanText, snapshot.completeness]));
}

export function serviceKey(settings: AiSettings) {
  return fingerprint(JSON.stringify([settings.provider, settings.endpoint, settings.model]));
}

// Prefer paragraph and sentence boundaries, never cut a surrogate pair.
export function splitArticle(text: string, limit = 1200) {
  if (!Number.isSafeInteger(limit) || limit < 2) throw new RangeError("Invalid chunk size");
  const parts: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + limit, text.length);
    if (end < text.length) {
      const tail = text.slice(start + Math.floor(limit / 2), end);
      const sentence = tail.search(/[。！？.!?][^。！？.!?]*$/u);
      const boundary = tail.includes("\n") ? tail.lastIndexOf("\n") : sentence >= 0 ? sentence : tail.lastIndexOf(" ");
      if (boundary >= 0) end += boundary + 1 - tail.length;
      if (/[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end--;
    }
    const part = text.slice(start, end).trim();
    if (part) parts.push(part);
    start = end;
  }
  return parts;
}
