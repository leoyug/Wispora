import { z } from "zod";
import type { SavedItem } from "@/src/domain/inspiration";
import type { AiAnalysisInput } from "./types";

export const preferenceSchema = z.object({
  description: z.boolean().default(true),
  tags: z.boolean().default(true),
  length: z.enum(["short", "medium", "long"]).default("medium"),
  language: z.enum(["auto", "zh-CN", "en-US", "original"]).default("auto"),
  reuse: z.boolean().default(true),
  body: z.boolean().default(true),
  excluded: z.string().max(4000).default(""),
  instructions: z.string().max(1000).default(""),
  kinds: z.array(z.enum(["website", "article", "follow"])).default(["website", "article", "follow"]),
});
export type Preferences = z.infer<typeof preferenceSchema>;
export const defaultPreferences = preferenceSchema.parse({});

export function organizationScope(prefs: Preferences, item: Pick<SavedItem, "description" | "descriptionSource" | "tagsEditedAt">) {
  return {
    description: prefs.description && (!item.description.trim() || item.descriptionSource === "ai"),
    tags: prefs.tags && !item.tagsEditedAt,
  };
}

function hostname(value: string) {
  return new URL(value).hostname.toLowerCase().replace(/\.$/, "");
}
export function excludedHosts(value: string) {
  return value.split(/[\s,，;；]+/).filter(Boolean).map((token) => {
    try {
      const raw = token.replace(/^\*\./, "");
      const url = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
      if (!url.hostname || url.username || url.password || /[*@\\]/.test(raw)) throw new Error();
      return hostname(url.href);
    } catch { throw new Error("请检查排除网站的域名。"); }
  });
}
export function validatePreferences(p: Preferences) {
  excludedHosts(p.excluded);
  if (!p.kinds.length) throw new Error("请至少选择一种内容类型。");
  if (!p.description && !p.tags) throw new Error("请至少开启描述或标签生成。");
}
export function permits(p: Preferences, input: Pick<AiAnalysisInput, "url" | "kind" | "originalUrl">) {
  if ((!p.description && !p.tags) || !p.kinds.includes(input.kind)) return false;
  return permitsWebsite(p.excluded, input);
}
export function permitsWebsite(excluded: string, input: Pick<AiAnalysisInput, "url" | "originalUrl">) {
  const blocked = excludedHosts(excluded);
  return [input.url, input.originalUrl].every((url) => {
    if (!url) return true;
    let host: string;
    try { host = hostname(url); } catch { return false; }
    return !blocked.some((domain) => host === domain || host.endsWith("." + domain));
  });
}
export const sample: AiAnalysisInput = {
  url: "https://example.com/design", kind: "website", title: "Studio Kit",
  currentDescription: "A library of accessible interface components for designers and developers.",
  pageExcerpt: "Reusable components and design tokens.",
  pageText: "Explore button states, keyboard navigation, typography and responsive grid examples. Each component includes React code and design guidance.",
  existingTags: ["UI", "React"],
};
