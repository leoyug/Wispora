import { saveSearchText } from "./searchText";
import { encodeBlob, decodeCoverBlob } from "./imageData";
import { MediaStore } from "./mediaStore";
import { collectionIcons } from "@/src/domain/inspiration";
import { generatedCoverSchema, editorialSchema, validDigestSources } from "@/src/domain/digestEdition";
import Dexie from "dexie";
import { z } from "zod";
import DOMPurify from "dompurify";
import { normalizeUrl } from "@/src/capture/normalizeUrl";
import type { CollectionMembership, CoverData, InspirationCollection, PersistentTask, SavedItem, SavedView, Snapshot, Tag } from "@/src/domain/inspiration";
import type { ContentDigest, DigestEntry } from "@/src/domain/digest";
import { db, type WisporaDatabase } from "./database";
import { normalizeCoverColors } from "./coverColors";

const digestEntrySchema = z.object({
  connection: z.object({ currentId: z.string().min(1), term: z.string().min(1), via: z.enum(["tag","title","focus"]) }).optional(),
  duplicateIds: z.array(z.string().min(1)).optional(),
  id: z.string().min(1), kind: z.enum(["website", "article", "follow"]),
  title: z.string(), url: z.string().url().refine((value) => /^https?:$/.test(new URL(value).protocol)),
  siteHost: z.string(), description: z.string(), tags: z.array(z.string()), createdAt: z.number().finite(),
  siteIcon: z.string().optional(), siteIconAutoBackground: z.literal("dark").optional(), siteIconBackgroundOverride: z.enum(["light", "dark"]).optional(),
  cover: z.object({ background: z.string(), foreground: z.string(), label: z.string(), motif: z.enum(["type", "grid", "orb"]), image: z.string().optional(), blob: z.union([z.string(), z.instanceof(Blob)]).optional(), width: z.number().optional(), height: z.number().optional(), isUserSelected: z.boolean().optional(), websiteSource: z.enum(["default", "screenshot"]).optional(), source: z.enum(["default", "og", "screenshot", "upload"]).optional(), ogImage: z.string().optional() }),
});
const digestSchema = z.object({
  archiveCopy: z.object({ title: z.string(), names: z.array(z.string()) }).optional(),
  coverStyle: z.enum(["collage","art"]).optional(),
  editorial: editorialSchema.optional(),
  generatedCover: generatedCoverSchema.optional(),
  id: z.string().min(1), kind: z.enum(["daily", "weekly"]),
  periodStart: z.number().finite(), periodEnd: z.number().finite(), title: z.string(), introduction: z.string(), author: z.literal("Leo"),
  entries: z.array(digestEntrySchema), retrospective: z.array(digestEntrySchema).max(3), createdAt: z.number().finite(), readAt: z.number().finite().optional(),
}).refine((value) => value.periodEnd > value.periodStart).refine(validDigestSources);

const backupSchema = z.object({
  format: z.enum(["wispora-backup", "wanderland-backup"]),
  version: z.literal(1),
  exportedAt: z.number().int().min(0).max(8640000000000000),
  digests: z.array(digestSchema).optional(),
  savedItems: z.array(z.object({
    id: z.string().min(1), kind: z.enum(["website", "article", "follow"]),
    pageShot: z.object({
      blob: z.union([z.string(), z.instanceof(Blob)]), preview: z.union([z.string(), z.instanceof(Blob)]),
      width: z.number().int().positive(), height: z.number().int().positive(),
    }).optional(),
    canonicalUrl: z.string().url(), originalUrl: z.string().url(),
    title: z.string(), siteHost: z.string(), description: z.string(),
    tagIds: z.array(z.string()), cover: z.object({ background: z.string(), foreground: z.string(), label: z.string(), motif: z.enum(["type", "grid", "orb"]), blob: z.union([z.string(), z.instanceof(Blob)]).optional() }).passthrough(),
    isFavorite: z.boolean(), isRead: z.boolean().optional(), snapshotStatus: z.enum(["pending", "complete", "partial", "failed"]),
    aiStatus: z.enum(["pending", "complete", "failed"]), createdAt: z.number(), updatedAt: z.number(),
    snapshotId: z.string().optional(),
    siteIconAutoBackground: z.literal("dark").optional(),
    siteIconBackgroundOverride: z.enum(["light", "dark"]).optional(),
  }).passthrough()),
  snapshots: z.array(z.object({
    id: z.string().min(1), itemId: z.string().min(1), cleanHtml: z.string(), cleanText: z.string(),
    sourceUrl: z.string().url().refine((value) => /^https?:\/\//i.test(value)).optional(),
    baseUrl: z.string().url().refine((value) => /^https?:\/\//i.test(value)).optional(),
  }).passthrough()),
  tags: z.array(z.object({ id: z.string().min(1), name: z.string(), normalizedName: z.string().min(1), usageCount: z.number(), createdAt: z.number(), updatedAt: z.number() })),
  savedViews: z.array(z.object({ id: z.string().min(1), name: z.string(), scope: z.enum(["all", "unprocessed", "favorites", "website", "article", "follow"]), tagIds: z.array(z.string()), isSystem: z.boolean(), sortOrder: z.number(), createdAt: z.number(), updatedAt: z.number() }).passthrough()),
  tasks: z.array(z.object({ id: z.string().min(1), itemId: z.string().min(1), type: z.enum(["capture", "ai"]), status: z.enum(["pending", "running", "failed", "complete"]), attempts: z.number(), createdAt: z.number(), updatedAt: z.number() }).passthrough()),
  collections: z.array(z.object({ position: z.number().optional(), pinPosition: z.number().optional(), sidebarIcon: z.enum(collectionIcons).optional().catch(undefined), manualItems: z.boolean().optional(), id: z.string().min(1), name: z.string().min(1), createdAt: z.number(), updatedAt: z.number() }).passthrough()).optional(),
  collectionMemberships: z.array(z.object({ tab:z.object({
    batch:z.string(),order:z.number().int().nonnegative(),
    group:z.object({key:z.string(),title:z.string(),color:z.string()}).optional()
  }).optional(), position: z.number().optional(), id: z.string().min(1), collectionId: z.string().min(1), itemId: z.string().min(1), createdAt: z.number() }).passthrough()).optional(),
});

export type Backup = z.infer<typeof backupSchema>;

async function encodeCover<T extends { cover: CoverData }>(item: T) {
  const blob = item.cover.blob;
  return { ...item, cover: { ...item.cover, blob: blob ? await encodeBlob(blob) : undefined } };
}

function decodeCover(item: Backup["savedItems"][number]): SavedItem {
  const { lastOpenedAt: _history, localCover: _cover, localShot: _shot, pageShot, ...rest } = item;
  const fields = pageShot ? { ...rest, pageShot: { ...pageShot, blob: decodeCoverBlob(pageShot.blob), preview: decodeCoverBlob(pageShot.preview) } } : rest;
  const { blob, fileId: _file, ...cover } = normalizeCoverColors(item.cover);
  if (!blob) return { ...fields, cover } as SavedItem;
  return { ...fields, cover: { ...cover, blob: decodeCoverBlob(blob) } } as SavedItem;
}

function decodeDigestEntry(entry: z.infer<typeof digestEntrySchema>): DigestEntry {
  const { blob, ...cover } = normalizeCoverColors(entry.cover);
  return { ...entry, cover: { ...cover, ...(blob ? { blob: decodeCoverBlob(blob) } : {}) } };
}

function decodeDigest(digest: z.infer<typeof digestSchema>): ContentDigest {
  return { ...digest, entries: digest.entries.map(decodeDigestEntry), retrospective: digest.retrospective.map(decodeDigestEntry) };
}

async function resolveBatches<T,R>(rows:T[],resolve:(row:T)=>Promise<R>){
  const result:R[]=[];
  for(let i=0;i<rows.length;i+=32) result.push(...await Promise.all(rows.slice(i,i+32).map(resolve)));
  return result;
}

export async function readLibrary(database: WisporaDatabase = db, includePreview = true, scope = {images:true,text:true,digests:true,collections:true}) {
  const media = new MediaStore(database, new Map());
  // Read every store in one readonly transaction to produce a consistent snapshot.
  const [savedItems, snapshots, tags, savedViews, tasks, digests, collections, collectionMemberships] = await database.transaction("r", [database.savedItems, database.snapshots, database.searchTexts, database.tags, database.savedViews, database.tasks, database.digests, database.collections, database.collectionMemberships, ...media.tables], async () => Promise.all([
    database.savedItems.toArray().then(rows => resolveBatches(rows,row => media.item(scope.images ? row : {...row,localCover:undefined,localShot:undefined}, includePreview))),
    scope.text ? database.snapshots.toArray() : [],
    database.tags.toArray(), database.savedViews.toArray(), database.tasks.toArray(),
    scope.digests ? database.digests.toArray().then(rows => resolveBatches(rows,row => media.digest(scope.images ? row : {...row,localImages:undefined}))) : [],
    scope.collections ? database.collections.toArray() : [],
    scope.collections ? database.collectionMemberships.toArray() : [],
  ]));
  return {
    format: "wispora-backup" as const,
    version: 1 as const,
    exportedAt: Date.now(),
    savedItems: savedItems.map(({ lastOpenedAt: _history, restoredAt: _restored, ...row }) => row), digests,
    // Older v1 readers require this empty field.
    snapshots: snapshots.map(({ translation: _cache, ...snapshot }) => snapshot), tags: tags.map(tag => ({ ...tag, aliases: [] })), savedViews, tasks: tasks.map(({ lastError: _lastError, ...task }) => task),
    collections, collectionMemberships,
  };
}

// Legacy JSON encoder retained for compatibility fixtures.
export async function createBackup(database: WisporaDatabase = db) {
  const { savedItems, digests, ...rest } = await readLibrary(database);
  return {
    ...rest,
    savedItems: await Promise.all(savedItems.map(async item => {
      const encoded = await encodeCover(item);
      const shot = item.pageShot;
      return shot ? { ...encoded, pageShot: { ...shot, blob: await encodeBlob(shot.blob), preview: await encodeBlob(shot.preview) } } : encoded;
    })),
    digests: await Promise.all(digests.map(async (digest) => ({ ...digest, entries: await Promise.all(digest.entries.map(encodeCover)), retrospective: await Promise.all(digest.retrospective.map(encodeCover)) }))),
  };
}

export function parseBackup(value: unknown): Backup {
  const result = backupSchema.safeParse(value);
  if (!result.success) throw new Error("备份格式无效或版本不受支持。请选择 Wispora 导出的 JSON 文件。");
  const backup = result.data;
  const unique = (values: string[]) => values.length === new Set(values).size;
  if (!unique((backup.digests ?? []).map((digest) => digest.id))) throw new Error("备份中包含重复简报，未进行恢复。");
  const collections = backup.collections ?? [];
  const memberships = backup.collectionMemberships ?? [];
  if (!unique(backup.savedItems.map((item) => item.id)) || !unique(backup.savedItems.map((item) => `${item.kind}\0${item.canonicalUrl}`)) || !unique(backup.tags.map((tag) => tag.id)) || !unique(backup.tags.map((tag) => tag.normalizedName)) || !unique(backup.snapshots.map((snapshot) => snapshot.id)) || !unique(backup.savedViews.map((view) => view.id)) || !unique(backup.tasks.map((task) => task.id)) || !unique(collections.map((collection) => collection.id)) || !unique(memberships.map((membership) => membership.id)) || !unique(memberships.map((membership) => `${membership.collectionId}\0${membership.itemId}`))) throw new Error("备份中包含重复记录，未进行恢复。");
  const itemIds = new Set(backup.savedItems.map((item) => item.id));
  const tagIds = new Set(backup.tags.map((tag) => tag.id));
  const snapshotIds = new Set(backup.snapshots.map((snapshot) => snapshot.id));
  const collectionIds = new Set(collections.map((collection) => collection.id));
  if (backup.savedItems.some((item) => item.tagIds.some((id) => !tagIds.has(id)) || (item.snapshotId && !snapshotIds.has(item.snapshotId)) || !/^https?:$/.test(new URL(item.canonicalUrl).protocol) || !/^https?:$/.test(new URL(item.originalUrl).protocol)) || backup.snapshots.some((snapshot) => !itemIds.has(snapshot.itemId)) || backup.tasks.some((task) => !itemIds.has(task.itemId)) || backup.savedViews.some((view) => view.tagIds.some((id) => !tagIds.has(id))) || memberships.some((membership) => !collectionIds.has(membership.collectionId) || !itemIds.has(membership.itemId))) throw new Error("备份中的网址或关联数据无效，未进行恢复。");
  const owners = new Map(backup.snapshots.map(row => [row.id, row.itemId]));
  if (backup.savedItems.some(row => row.snapshotId && owners.get(row.snapshotId) !== row.id))
    throw new Error("备份中的网址或关联数据无效，未进行恢复。");
  for (const item of backup.savedItems) decodeCover(item);
  for (const digest of backup.digests ?? []) decodeDigest(digest);
  return backup;
}

export type MergePlan = {
  added: number; skipped: number; views: number; collections: number;
  memberships: number; tags: number; digests: number;
};
export class PreviewChanged extends Error {}

export async function restoreBackup(backup: Backup, database: WisporaDatabase = db, mode?: "preview" | MergePlan, beforeCommit?: () => Promise<void>) {
  const media = new MediaStore(database);
  // Revalidate at the write boundary, even when called without the import dialog.
  const valid = parseBackup(backup);
  const items = valid.savedItems.map(decodeCover);
  return database.transaction(mode === "preview" ? "r" : "rw", [database.savedItems, database.snapshots, database.searchTexts, database.tags, database.savedViews, database.tasks, database.digests, database.collections, database.collectionMemberships, ...media.tables], async () => {
    const [existingItems, existingTags, existingViews, existingTasks, existingSnapshots, existingCollections, existingMemberships] = await Promise.all([
      database.savedItems.toArray(), database.tags.toArray(), database.savedViews.toArray(), database.tasks.toCollection().primaryKeys(), database.snapshots.toCollection().primaryKeys(), database.collections.toArray(), database.collectionMemberships.toArray(),
    ]);
    const usedIds = new Set([...existingTasks, ...existingSnapshots, ...[...existingItems, ...existingTags, ...existingViews, ...existingCollections, ...existingMemberships].map(record => record.id)]);
    const nextId = (id: string) => { let result = id; while (usedIds.has(result)) result = `${id}-${crypto.randomUUID()}`; usedIds.add(result); return result; };
    const tagMap = new Map<string, string>();
    const identityFor = (name: string) => name.trim().replace(/^#/, "").normalize("NFKC");
    const tagsByName = new Map(existingTags.map((tag) => [identityFor(tag.name), tag.id]));
    const tagsToAdd: Tag[] = [];
    for (const tag of valid.tags) {
      const normalizedName = identityFor(tag.name);
      const existing = tagsByName.get(normalizedName);
      const id = existing ?? nextId(tag.id);
      tagMap.set(tag.id, id);
      if (!existing) { tagsToAdd.push({ ...tag, id, normalizedName, usageCount: 0 }); tagsByName.set(normalizedName, id); }
    }
    const itemKey = (item: SavedItem) => `${item.kind}\0${normalizeUrl(item.canonicalUrl)}`;
    const existingByKey = new Map(existingItems.map((item) => [itemKey(item), item.id]));
    const itemMap = new Map<string, string>();
    const addedBackupIds = new Set<string>();
    const snapshotMap = new Map(valid.snapshots.map((snapshot) => [snapshot.id, nextId(snapshot.id)]));
    const itemsToAdd: SavedItem[] = [];
    for (const item of items) {
      const key = itemKey(item);
      const existingId = existingByKey.get(key);
      if (existingId) {
        itemMap.set(item.id, existingId);
        continue;
      }
      const id = nextId(item.id);
      itemMap.set(item.id, id);
      addedBackupIds.add(item.id);
      itemsToAdd.push({ ...item, id, tagIds: item.tagIds.map((tagId) => tagMap.get(tagId)!), snapshotId: item.snapshotId ? snapshotMap.get(item.snapshotId) : undefined });
      existingByKey.set(key, id);
    }
    const snapshotsToAdd: Snapshot[] = valid.snapshots.filter((snapshot) => addedBackupIds.has(snapshot.itemId)).map((snapshot) => ({ ...snapshot, id: snapshotMap.get(snapshot.id)!, itemId: itemMap.get(snapshot.itemId)!, cleanHtml: DOMPurify.sanitize(snapshot.cleanHtml) }) as Snapshot);
    const tasksToAdd: PersistentTask[] = valid.tasks.filter((task) => addedBackupIds.has(task.itemId)).map((task) => ({ ...task, lastError: undefined, id: nextId(task.id), itemId: itemMap.get(task.itemId)!, status: task.status === "running" ? "pending" : task.status }) as PersistentTask);
    const viewKeys = new Set(existingViews.map((view) => `${view.name}\0${view.scope}\0${[...view.tagIds].sort().join(",")}`));
    const viewNames = new Set(existingViews.map((view) => view.name));
    const viewsToAdd: SavedView[] = [];
    for (const view of valid.savedViews) {
      if (view.isSystem) continue;
      const mappedTagIds = view.tagIds.map((tagId) => tagMap.get(tagId)!);
      let name = view.name;
      if (name === "新快捷视图") {
        if (existingViews.some(row => row.id === view.id)) continue;
        let sequence = 1;
        while (viewNames.has(`${name} ${sequence}`)) sequence += 1;
        name = `${name} ${sequence}`;
      }
      const key = `${name}\0${view.scope}\0${[...mappedTagIds].sort().join(",")}`;
      if (viewKeys.has(key)) continue;
      viewsToAdd.push({ ...view, name, id: nextId(view.id), tagIds: mappedTagIds });
      viewKeys.add(key);
      viewNames.add(name);
    }
    const collectionsById = new Map(existingCollections.map((collection) => [collection.id, collection.id]));
    const collectionMap = new Map<string, string>();
    const collectionsToAdd: InspirationCollection[] = [];
    for (const collection of valid.collections ?? []) {
      const existingId = collectionsById.get(collection.id);
      if (existingId) {
        collectionMap.set(collection.id, existingId);
        continue;
      }
      const id = nextId(collection.id);
      collectionMap.set(collection.id, id);
      collectionsToAdd.push({ position: collection.position, pinPosition: collection.pinPosition, sidebarIcon: collection.sidebarIcon, manualItems: collection.manualItems, id, name: collection.name, createdAt: collection.createdAt, updatedAt: collection.updatedAt });
      collectionsById.set(id, id);
    }
    const membershipKeys = new Set(existingMemberships.map((membership) => `${membership.collectionId}\0${membership.itemId}`));
    const membershipsToAdd: CollectionMembership[] = [];
    for (const membership of valid.collectionMemberships ?? []) {
      const collectionId = collectionMap.get(membership.collectionId);
      const itemId = itemMap.get(membership.itemId);
      if (!collectionId || !itemId) continue;
      const key = `${collectionId}\0${itemId}`;
      if (membershipKeys.has(key)) continue;
      membershipsToAdd.push({ tab: membership.tab, position: membership.position, id: nextId(membership.id), collectionId, itemId, createdAt: membership.createdAt });
      membershipKeys.add(key);
    }
    const existingDigestIds = new Set(await database.digests.toCollection().primaryKeys());
    const editions = (valid.digests ?? []).filter(row => !existingDigestIds.has(row.id));
    const newIds = new Set(itemsToAdd.map(row => row.id));
    const plan: MergePlan = {
      added: itemsToAdd.length, skipped: items.length - itemsToAdd.length,
      views: viewsToAdd.length, collections: collectionsToAdd.length,
      memberships: membershipsToAdd.filter(row => !newIds.has(row.itemId)).length,
      tags: tagsToAdd.length, digests: editions.length,
    };
    if (mode === "preview") return plan;
    if (mode && (Object.keys(plan) as (keyof MergePlan)[]).some(key => mode[key] !== plan[key]))
      throw new PreviewChanged();
    await database.tags.bulkAdd(tagsToAdd);
    const restoredAt = Date.now();
    for (const item of itemsToAdd) item.restoredAt = restoredAt;
    for (const item of itemsToAdd) await database.savedItems.add(await media.storeItem(item));
    for (let start = 0; start < snapshotsToAdd.length; start += 32) {
      const batch = snapshotsToAdd.slice(start, start + 32);
      await database.snapshots.bulkAdd(batch);
      await saveSearchText(database, batch);
    }
    await database.tasks.bulkAdd(tasksToAdd);
    await database.savedViews.bulkAdd(viewsToAdd);
    await database.collections.bulkAdd(collectionsToAdd);
    await database.collectionMemberships.bulkAdd(membershipsToAdd);
    for (const edition of editions) await database.digests.add(await media.storeDigest(decodeDigest(edition)));
    const counts = new Map<string, number>();
    for (const item of [...existingItems, ...itemsToAdd]) for (const tagId of item.tagIds) counts.set(tagId, (counts.get(tagId) ?? 0) + 1);
    for (const tagId of new Set([...existingTags, ...tagsToAdd].map((tag) => tag.id))) await database.tags.update(tagId, { usageCount: counts.get(tagId) ?? 0 });
    if (beforeCommit) await Dexie.waitFor(beforeCommit());
    return plan;
  });
}
