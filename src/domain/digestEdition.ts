import { z } from "zod";
import type { DigestEntry } from "./digest";

export type DigestJob =
  | { id: string; status: "pending" | "failed" }
  | { id: string; status: "running"; token: string; expiresAt: number };

const label = z.string().trim().min(1).max(300);
const paragraph = z.string().trim().min(1).max(4000);
export const editorialSchema = z.object({
  language: z.enum(["zh", "en"]),
  length: z.enum(["brief", "standard", "rich"]),
  closing: paragraph.optional(),
  groups: z.array(z.object({
    title: label,
    introduction: paragraph.optional(),
    items: z.array(z.object({
      entryId: z.string().min(1),
      level: z.enum(["feature", "recommendation", "brief", "title"]),
      comment: paragraph.optional(),
      related: z.object({ entryId: z.string().min(1), reason: paragraph }).optional(),
    })).min(1),
  })).min(1),
});

export type Editorial = z.infer<typeof editorialSchema>;

export function validDigestSources(digest: {
  entries: Pick<DigestEntry, "id">[];
  retrospective: Pick<DigestEntry, "id">[];
  editorial?: Editorial;
}) {
  if (!digest.editorial) return true;
  const remaining = new Set(digest.entries.map(entry => entry.id));
  const past = new Set(digest.retrospective.map(entry => entry.id));
  if (remaining.size !== digest.entries.length || digest.retrospective.some(entry => remaining.has(entry.id))) return false;
  for (const group of digest.editorial.groups) {
    for (const item of group.items) {
      if (!remaining.delete(item.entryId) || (item.related && !past.has(item.related.entryId))) return false;
    }
  }
  return remaining.size === 0;
}
