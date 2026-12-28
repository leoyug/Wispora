import { z } from "zod";
import type { DigestEntry } from "./digest";

// Local scheduling outcome only. Never accepted from a model or a backup.
export const localOnlyDigest = Symbol("no eligible sources");

export type DigestJob = { grant?: number } & (
  | { id: string; status: "pending" | "failed" }
  | { id: string; status: "running"; token: string; expiresAt: number; dispatched?: boolean });

export const generatedCoverSchema = z.string().max(900000).regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/);
const label = z.string().trim().min(1).max(300);
const paragraph = z.string().trim().min(1).max(4000);
export const editorialSchema = z.object({
  picks: z.array(z.object({entryId: z.string().min(1), name: label})).max(5).optional(),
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
  retrospective: Pick<DigestEntry, "id" | "connection">[];
  editorial?: Editorial;
}) {
  const paired = new Set<string>();
  for (const old of digest.retrospective) {
    const link = old.connection;
    if (!link) continue;
    if (paired.has(link.currentId) || !digest.entries.some(e=>e.id===link.currentId)) return false;
    paired.add(link.currentId);
  }
  if (!digest.editorial) return true;
  const remaining = new Set(digest.entries.map(entry => entry.id));
  const past = new Set(digest.retrospective.map(entry => entry.id));
  if (remaining.size !== digest.entries.length || digest.retrospective.some(entry => remaining.has(entry.id))) return false;
  for (const group of digest.editorial.groups) {
    for (const item of group.items) {
      const linked = item.related && digest.retrospective.find(e=>e.id===item.related?.entryId)?.connection;
      if (linked && linked.currentId !== item.entryId) return false;
      if (!remaining.delete(item.entryId) || (item.related && !past.has(item.related.entryId))) return false;
    }
  }
  return remaining.size === 0;
}
