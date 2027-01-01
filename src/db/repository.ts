import { deleteSearchText, readSearchText, saveSearchText } from "./searchText";
import { startPreviews } from "./previewCache";
import { indexSnapshotText, migrateMedia } from "./mediaMigration";
import { MediaStore } from "./mediaStore";
import { resolveXArticleMetadata } from "@/src/capture/xArticleMetadata";
import Dexie, { type Transaction } from "dexie";
import { createFallbackTitle, formatUrlIdentity, isSprrrintHomepage, normalizeUrl } from "@/src/capture/normalizeUrl";
import type { CaptureContext, PageCapture } from "@/src/capture/types";
import type { AiAnalysisInput, AiTaskSummary, PageAnalysis } from "@/src/ai/types";
import type {
  CollectionMembership,
  CreateSavedItemInput,
  InspirationCollection,
  LibraryItem,
  LibrarySavedView,
  PersistentTask,
  SavedItem,
  SavedView,
  Snapshot,
  Tag,
  UpdateSavedItemInput,
} from "@/src/domain/inspiration";
import { resolveDescription } from "@/src/domain/inspiration";
import { db, type WisporaDatabase } from "./database";

const kindLabels = { website: "网站", article: "文章", follow: "关注源" } as const;

function createId(prefix: string) {
  return `${prefix}-${globalThis.crypto.randomUUID()}`;
}

const savedDate = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "short", day: "numeric" });
function formatSavedAt(timestamp: number) {
  const elapsed = Date.now() - timestamp;
  if (elapsed >= 0 && elapsed < 60_000) return "刚刚";
  return savedDate.format(timestamp);
}

function normalizeTagName(name: string) {
  return name.trim().replace(/^#/, "").normalize("NFKC");
}

export interface CreateSavedItemResult {
  created: boolean;
  item: SavedItem;
  joinedCollection?: boolean;
}

export interface ImportSavedItemsResult {
  added: number;
  skipped: number;
  addedItems: Array<{ id: string; url: string }>;
  joinedExistingIds?: string[];
}

export interface DeletedSavedItem {
  item: SavedItem;
  snapshots: Snapshot[];
  tasks: PersistentTask[];
  memberships: CollectionMembership[];
}

export interface DemoSeedItem {
  id: string;
  kind: SavedItem["kind"];
  title: string;
  siteHost: string;
  description: string;
  descriptionSource?: SavedItem["descriptionSource"];
  url: string;
  tags: string[];
  aiStatus: SavedItem["aiStatus"];
  isFavorite: boolean;
  cover: SavedItem["cover"];
  siteIcon?: string;
}

function hasReadableFields(snapshot: Snapshot) {
  return typeof snapshot.cleanHtml === "string"
    && (snapshot.completeness === "failed" || !!snapshot.cleanHtml.trim())
    && Number.isFinite(snapshot.capturedAt)
    && [snapshot.title, snapshot.byline, snapshot.sourceUrl, snapshot.baseUrl].every(
      value => value == null || typeof value === "string",
    );
}

// The worker has no DOM. Compare structural tags in the already sanitized snapshots.
function losesArticleContent(previous: Snapshot, incoming: Snapshot) {
  if (previous.cleanText?.length > incoming.cleanText.length * 2) return true;
  const count = (html: string) => {
    const counts = new Map<string, number>();
    for (const match of html.matchAll(/<(img|pre|table|math|figcaption|video)(?=[\s>])/gi)) {
      const tag = match[1]!.toLowerCase();
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return counts;
  };
  const before = count(previous.cleanHtml);
  const after = count(incoming.cleanHtml);
  for (const [tag, n] of before) if ((after.get(tag) ?? 0) < n) return true;
  return false;
}

export type BatchAction =
  | { kind: "join"; collections: string[]; name: string }
  | { kind: "remove"; collectionId: string }
  | { kind: "tags"; names: string[] }
  | { kind: "star" | "read"; value: boolean }
  | { kind: "archive" | "delete" };

export function comparePosition(a: {position?: number; createdAt: number}, b: {position?: number; createdAt: number}) {
  return (a.position ?? -1) - (b.position ?? -1) || b.createdAt - a.createdAt;
}

export class InspirationRepository {
  private get media() { return new MediaStore(this.database); }
  constructor(private readonly database: WisporaDatabase = db) {}

  async initialize() {
    // A failed batch keeps its old data and checkpoint. Retry on the next wake.
    startPreviews(this.database);
    void indexSnapshotText(this.database).catch(() => console.warn("Wispora: text indexing deferred"));
    void migrateMedia(this.database).catch(() => console.warn("Wispora: local media migration deferred"));
  }

  async listLibraryItems(fullText = false): Promise<LibraryItem[]> {
    const [items, tags, snapshots, tasks] = await Promise.all([
      this.database.savedItems.orderBy("createdAt").reverse().toArray(),
      this.database.tags.toArray(),
      readSearchText(this.database, fullText),
      this.database.tasks.where("type").equals("ai").toArray(),
    ]);
    const tagsById = new Map(tags.map((tag) => [tag.id, tag.name]));
    const aiTasksByItem = new Map(tasks.map((task) => [task.itemId, task]));
    return items.map(({ localCover, ...item }) => {
      const displayUrl = normalizeUrl(item.canonicalUrl);
      return {
        ...item,
        cover: localCover ? { ...item.cover, fileId: localCover.id } : item.cover,
        title: !item.title.trim() || item.title === item.siteHost ? createFallbackTitle(displayUrl) : item.title,
        url: item.originalUrl,
        sourceLabel: formatUrlIdentity(displayUrl),
        tagIds: item.tagIds.filter((id) => tagsById.has(id)),
        tags: item.tagIds.flatMap((id) => tagsById.get(id) ?? []),
        savedAt: formatSavedAt(item.createdAt),
        snapshotText: snapshots.get(item.id) ?? "",
        aiError: aiTasksByItem.get(item.id)?.lastError,
        aiAttempts: aiTasksByItem.get(item.id)?.attempts,
      };
    });
  }

  async saveTranslation(snapshot: Snapshot, translation: Snapshot["translation"]) {
    await this.database.transaction("rw", this.database.snapshots, this.database.savedItems, async () => {
      const current = await this.database.snapshots.get(snapshot.id);
      const item = await this.database.savedItems.get(snapshot.itemId);
      if (item?.kind !== "article" || current?.itemId !== snapshot.itemId ||
          current.title !== snapshot.title || current.cleanHtml !== snapshot.cleanHtml ||
          current.capturedAt !== snapshot.capturedAt || current.cleanText !== snapshot.cleanText ||
          current.completeness !== snapshot.completeness ||
          JSON.stringify(current.translation) !== JSON.stringify(snapshot.translation)) {
        throw new Error("Snapshot changed");
      }
      await this.database.snapshots.update(snapshot.id, { translation });
    });
  }

  async getSnapshot(itemId: string) {
    const snapshot = await this.database.snapshots.where("itemId").equals(itemId).first();
    if (snapshot && !hasReadableFields(snapshot)) {
      throw new Error("无法读取本地快照");
    }
    return snapshot;
  }

  // A swipe sequence should invalidate the live library and search index only once.
  async recordDetailVisits(visits: ReadonlyMap<string, number>) {
    if (!visits.size) return;
    await this.database.savedItems.where("id").anyOf([...visits.keys()]).modify(item => {
      const time = visits.get(item.id)!;
      if (time <= (item.lastOpenedAt ?? 0)) return false;
      item.lastOpenedAt = time;
    });
  }

  async markOpened(itemId: string) {
    await this.database.savedItems.update(itemId, { lastOpenedAt: Date.now() });
  }

  async updateSavedItem(itemId: string, input: UpdateSavedItemInput) {
    const title = input.title?.trim();
    if (title === "") throw new Error("标题不能为空");
    const description = input.description?.trim();
    const now = Date.now();
    return this.database.transaction("rw", [this.database.savedItems, this.database.tags, this.database.tasks, ...this.media.tables], async () => {
      const item = await this.database.savedItems.get(itemId);
      if (!item) throw new Error("收藏项不存在");
      const nextKind = input.kind ?? item.kind;
      const kindChanged = nextKind !== item.kind;
      if (kindChanged) {
        const collision = await this.findSavedItem(nextKind, normalizeUrl(item.canonicalUrl));
        if (collision) throw new Error("该链接已收藏为所选类型，请选择其他类型。");
      }
      const requestedTagIds = input.tags === undefined ? item.tagIds : await this.resolveTagIds(input.tags, now);
      const tagsChanged = item.tagIds.length !== requestedTagIds.length || item.tagIds.some((tagId) => !requestedTagIds.includes(tagId));
      const nextTagIds = kindChanged && !item.tagsEditedAt && !tagsChanged ? [] : requestedTagIds;
      const affectedIds = new Set([...item.tagIds, ...nextTagIds]);
      const cover = { ...item.cover };
      if (kindChanged) {
        cover.label = kindLabels[nextKind];
        cover.motif = nextKind === "follow" ? "orb" : "type";
      }
      if (nextKind === "website" && (input.coverSource === "default" || input.coverSource === "screenshot")) {
        cover.websiteSource = input.coverSource;
      }
      if (input.coverBlob || input.coverOgImage) {
        delete cover.websiteSource;
        cover.source = input.coverSource ?? (input.coverBlob ? "upload" : "og");
        cover.ogImage = input.coverOgImage ?? cover.ogImage ?? (item.kind !== "article" ? cover.image : undefined);
        cover.image = input.coverOgImage;
        cover.blob = input.coverBlob;
        cover.isUserSelected = !!input.coverBlob || cover.source !== "default";
        delete cover.width;
        delete cover.height;
      }
      if (input.coverOgImage && !input.coverBlob && item.localCover) {
        await this.media.replace(itemId, "cover");
        delete item.localCover;
      }
      const updated = {
        ...item,
        kind: nextKind,
        ...(input.pageShot && nextKind === "website" ? { pageShot: input.pageShot } : {}),
        ...(kindChanged ? { isRead: undefined } : {}),
        title: title ?? item.title,
        description: description ?? item.description,
        descriptionSource: description === undefined || input.descriptionEdited === false ? item.descriptionSource : description ? "user" : undefined,
        tagIds: nextTagIds,
        tagsEditedAt: tagsChanged ? now : item.tagsEditedAt,
        cover,
        aiStatus: kindChanged ? "pending" : item.aiStatus,
        siteIconBackgroundOverride: input.siteIconBackground === undefined
          ? item.siteIconBackgroundOverride
          : input.siteIconBackground === "auto" ? undefined : input.siteIconBackground,
        updatedAt: now,
      } satisfies typeof item;
      await this.database.savedItems.put(await this.media.storeItem(updated, item));
      if (kindChanged) {
        const aiTasks = await this.database.tasks.where("itemId").equals(itemId).and((task) => task.type === "ai").toArray();
        if (aiTasks.length) await this.database.tasks.bulkDelete(aiTasks.map((task) => task.id));
        await this.database.tasks.add({
          id: createId("task"),
          itemId,
          type: "ai",
          status: "pending",
          attempts: 0,
          createdAt: now,
          updatedAt: now,
        });
      }
      for (const tagId of affectedIds) {
        const usageCount = await this.database.savedItems.where("tagIds").equals(tagId).count();
        await this.database.tags.update(tagId, { usageCount, updatedAt: now });
      }
      return kindChanged;
    });
  }

  async deleteSavedItem(itemId: string): Promise<DeletedSavedItem | null> {
    return this.database.transaction("rw", [this.database.savedItems, this.database.snapshots, this.database.searchTexts, this.database.tasks, this.database.tags, this.database.collectionMemberships, ...this.media.tables], async () => {
      const item = await this.database.savedItems.get(itemId);
      if (!item) return null;
      const [snapshots, tasks, memberships] = await Promise.all([
        this.database.snapshots.where("itemId").equals(itemId).toArray(),
        this.database.tasks.where("itemId").equals(itemId).toArray(),
        this.database.collectionMemberships.where("itemId").equals(itemId).toArray(),
      ]);
      const portable = await this.media.item(item);
      await this.media.unlink(item);
      await this.database.savedItems.delete(itemId);
      await deleteSearchText(this.database, [itemId]);
      await this.database.snapshots.where("itemId").equals(itemId).delete();
      await this.database.tasks.where("itemId").equals(itemId).delete();
      await this.database.collectionMemberships.where("itemId").equals(itemId).delete();
      for (const tagId of item.tagIds) {
        const usageCount = await this.database.savedItems.where("tagIds").equals(tagId).count();
        await this.database.tags.update(tagId, { usageCount, updatedAt: Date.now() });
      }
      return { item: portable, snapshots, tasks, memberships };
    });
  }

  async deleteSavedItems(itemIds: string[]): Promise<number> {
    const ids = [...new Set(itemIds)];
    if (ids.length === 0) return 0;
    return this.database.transaction("rw", [this.database.savedItems, this.database.snapshots, this.database.searchTexts, this.database.tasks, this.database.tags, this.database.collectionMemberships, ...this.media.tables], async () => {
      const items = (await this.database.savedItems.bulkGet(ids)).filter((item): item is SavedItem => Boolean(item));
      if (items.length === 0) return 0;
      for (const item of items) await this.media.unlink(item);
      const existingIds = items.map((item) => item.id);
      await Promise.all([
        this.database.savedItems.bulkDelete(existingIds),
        deleteSearchText(this.database, existingIds),
        this.database.snapshots.where("itemId").anyOf(existingIds).delete(),
        this.database.tasks.where("itemId").anyOf(existingIds).delete(),
        this.database.collectionMemberships.where("itemId").anyOf(existingIds).delete(),
      ]);
      const now = Date.now();
      for (const tagId of new Set(items.flatMap((item) => item.tagIds))) {
        const usageCount = await this.database.savedItems.where("tagIds").equals(tagId).count();
        await this.database.tags.update(tagId, { usageCount, updatedAt: now });
      }
      return items.length;
    });
  }

  async restoreSavedItem(deleted: DeletedSavedItem) {
    return this.database.transaction("rw", [this.database.savedItems, this.database.snapshots, this.database.searchTexts, this.database.tasks, this.database.tags, this.database.collections, this.database.collectionMemberships, ...this.media.tables], async () => {
      const existing = await this.database.savedItems.get(deleted.item.id);
      if (existing) return true;
      const collision = await this.database.savedItems.where("[kind+canonicalUrl]").equals([deleted.item.kind, deleted.item.canonicalUrl]).first();
      if (collision) return false;
      await this.database.savedItems.add(await this.media.storeItem(deleted.item));
      if (deleted.snapshots.length) {
        await this.database.snapshots.bulkAdd(deleted.snapshots);
        await saveSearchText(this.database, deleted.snapshots);
      }
      if (deleted.tasks.length) await this.database.tasks.bulkAdd(deleted.tasks);
      const liveCollectionIds = new Set((await this.database.collections.bulkGet(deleted.memberships.map((membership) => membership.collectionId))).flatMap((collection) => collection ? [collection.id] : []));
      const memberships = deleted.memberships.filter((membership) => liveCollectionIds.has(membership.collectionId));
      if (memberships.length) await this.database.collectionMemberships.bulkAdd(memberships);
      const now = Date.now();
      for (const tagId of deleted.item.tagIds) {
        const usageCount = await this.database.savedItems.where("tagIds").equals(tagId).count();
        await this.database.tags.update(tagId, { usageCount, updatedAt: now });
      }
      return true;
    });
  }

  // Called inside the caller's write transaction so resolution and creation are atomic.
  private async resolveTagIds(values: readonly string[], now: number) {
    const names = [...new Set(values.map(normalizeTagName).filter(Boolean))];
    if (!names.length) return [];
    const tags = await this.database.tags.where("normalizedName").anyOf(names).toArray();
    const ids = new Map(tags.map(tag => [tag.normalizedName, tag.id]));
    const created: Tag[] = [];
    const resolved: string[] = [];
    for (const name of names) {
      const existing = ids.get(name);
      const id = existing ?? createId("tag");
      if (!existing) created.push({ id, name, normalizedName: name, usageCount: 0, createdAt: now, updatedAt: now });
      resolved.push(id);
    }
    if (created.length) await this.database.tags.bulkAdd(created);
    return resolved;
  }

  async removeItemTag(itemId: string, tagId: string) {
    const db = this.database;
    const write = async (tagIds: string[]) => {
      const now = Date.now();
      await db.savedItems.update(itemId, { tagIds, tagsEditedAt: now, updatedAt: now });
      const usageCount = await db.savedItems.where("tagIds").equals(tagId).count();
      await db.tags.update(tagId, { usageCount, updatedAt: now });
    };
    const position = await db.transaction("rw", db.savedItems, db.tags, async () => {
      const item = await db.savedItems.get(itemId);
      if (!item) throw new Error("收藏项不存在");
      const index = item.tagIds.indexOf(tagId);
      if (index >= 0) await write(item.tagIds.filter(id => id !== tagId));
      return index;
    });
    return {
      changed: position >= 0,
      undo: () => db.transaction("rw", db.savedItems, db.tags, async () => {
        if (position < 0) return;
        const item = await db.savedItems.get(itemId);
        if (!item) throw new Error("收藏项不存在");
        if (item.tagIds.includes(tagId)) return;
        if (!await db.tags.get(tagId)) throw new Error("标签不存在");
        // Insert into the latest list so unrelated edits survive undo.
        item.tagIds.splice(position, 0, tagId);
        await write(item.tagIds);
      }),
    };
  }

  async renameTag(tagId: string, name: string) {
    const normalizedName = normalizeTagName(name);
    if (!normalizedName) throw new Error("标签名称不能为空");
    const tag = await this.database.tags.get(tagId);
    if (!tag) throw new Error("标签不存在");
    const collision = await this.database.tags.where("normalizedName").equals(normalizedName).first();
    if (collision && collision.id !== tagId) {
      await this.mergeTags(tagId, collision.id);
      return "merged" as const;
    }
    await this.database.tags.update(tagId, { name: normalizedName, normalizedName, updatedAt: Date.now() });
    return "renamed" as const;
  }

  async mergeTags(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    await this.database.transaction("rw", this.database.savedItems, this.database.savedViews, this.database.tags, async () => {
      const [source, target] = await Promise.all([this.database.tags.get(sourceId), this.database.tags.get(targetId)]);
      if (!source || !target) throw new Error("标签不存在");
      await this.database.savedItems.where("tagIds").equals(sourceId).modify((item) => {
        item.tagIds = [...new Set(item.tagIds.map((id) => id === sourceId ? targetId : id))];
      });
      await this.database.savedViews.where("tagIds").equals(sourceId).modify((view) => {
        view.tagIds = [...new Set(view.tagIds.map((id) => id === sourceId ? targetId : id))];
      });
      await this.database.tags.update(targetId, {
        usageCount: await this.database.savedItems.where("tagIds").equals(targetId).count(),
        updatedAt: Date.now(),
      });
      await this.database.tags.delete(sourceId);
    });
  }

  async deleteTag(tagId: string) {
    await this.database.transaction("rw", this.database.savedItems, this.database.savedViews, this.database.tags, async () => {
      await this.database.savedItems.where("tagIds").equals(tagId).modify((item) => { item.tagIds = item.tagIds.filter((id) => id !== tagId); });
      await this.database.savedViews.where("tagIds").equals(tagId).modify((view) => { view.tagIds = view.tagIds.filter((id) => id !== tagId); });
      await this.database.tags.delete(tagId);
    });
  }

  async captureContext(url: string): Promise<CaptureContext> {
    const canonical = normalizeUrl(url);
    const kinds = ["website", "article", "follow"] as const;
    const [tags, items] = await Promise.all([
      this.listTags(),
      Promise.all(kinds.map(kind => this.findSavedItem(kind, canonical))),
    ]);
    const names = new Map(tags.map(tag => [tag.id, tag.name]));
    const matches = items.filter((item): item is SavedItem => !!item && !item.archivedAt)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(({ id, kind, description, tagIds }) => ({
        id, kind, description, tags: tagIds.flatMap(key => names.get(key) ?? []),
      }));
    return { tags, matches };
  }

  async updateCapturedItem(id: string, input: CreateSavedItemInput): Promise<CreateSavedItemResult> {
    const db = this.database;
    return db.transaction("rw", [db.savedItems, db.tags, db.tasks, ...this.media.tables], async () => {
      const item = await this.findSavedItem(input.kind, normalizeUrl(input.url));
      if (!item || item.id !== id || item.archivedAt) throw new Error("收藏项不存在");
      if (input.description !== undefined || input.tags !== undefined) {
        await this.updateSavedItem(id, { description: input.description, tags: input.tags });
      }
      return { item, created: false };
    });
  }

  async listTags() {
    return this.database.tags.orderBy("usageCount").reverse().toArray();
  }

  async listLibrarySavedViews(): Promise<LibrarySavedView[]> {
    const [views, tags] = await Promise.all([
      this.database.savedViews.orderBy("sortOrder").toArray(),
      this.database.tags.toArray(),
    ]);
    const tagsById = new Map(tags.map((tag) => [tag.id, tag.name]));
    return views.map((view) => ({ ...view, tags: view.tagIds.flatMap((id) => tagsById.get(id) ?? []) }));
  }

  async createSavedItem(input: CreateSavedItemInput, collectionId?: string, tab?: CollectionMembership["tab"]): Promise<CreateSavedItemResult> {
    const canonicalUrl = normalizeUrl(input.url);
    const joinExisting = async (item: SavedItem): Promise<CreateSavedItemResult> => {
      if (!collectionId || item.archivedAt) return { created: false, item };
      return { created: false, item, joinedCollection: await this.addToCollection(collectionId, item.id, tab) };
    };
    const tables = collectionId
      ? [this.database.savedItems, this.database.tasks, this.database.collections, this.database.collectionMemberships]
      : [this.database.savedItems, this.database.tasks];
    try {
      const result = await this.database.transaction("rw", tables, async () => {
        const existing = await this.findSavedItem(input.kind, canonicalUrl);
        if (existing) return joinExisting(existing);

        const parsed = new URL(canonicalUrl);
        const now = Date.now();
        const description = input.description?.trim() ?? "";
        const item: SavedItem = {
          id: createId(input.kind),
          originalUrl: input.url,
          canonicalUrl,
          siteHost: parsed.hostname.replace(/^www\./, ""),
          title: input.title?.trim() || createFallbackTitle(canonicalUrl),
          description,
          descriptionSource: description ? "user" : undefined,
          cover: {
            background: "var(--color-background-label-emphasis)",
            foreground: "var(--color-action-primary)",
            label: kindLabels[input.kind],
            motif: input.kind === "follow" ? "orb" : "type",
          },
          kind: input.kind,
          tagIds: [],
          isFavorite: false,
          snapshotStatus: "pending",
          aiStatus: "pending",
          createdAt: now,
          updatedAt: now,
        };
        const captureTask: PersistentTask = {
          id: createId("task"),
          itemId: item.id,
          type: "capture",
          status: "pending",
          attempts: 0,
          captureMethod: input.captureMethod,
          createdAt: now,
          updatedAt: now,
        };
        const aiTask: PersistentTask = {
          id: createId("task"),
          itemId: item.id,
          type: "ai",
          status: "pending",
          attempts: 0,
          createdAt: now,
          updatedAt: now,
        };
        await this.database.savedItems.add(item);
        await this.database.tasks.bulkAdd([captureTask, aiTask]);
        if (collectionId) await this.addToCollection(collectionId, item.id, tab);
        return { created: true, item };
      });
      if (collectionId && !result.created) return result;
      if (!input.description?.trim() && !input.tags?.length) return result;
      const readModel = (await this.listLibraryItems()).find((item) => item.id === result.item.id);
      await this.updateSavedItem(result.item.id, {
        title: result.item.title,
        description: input.description?.trim() || result.item.description,
        tags: [...new Set([...(readModel?.tags ?? []), ...(input.tags ?? [])])],
        descriptionEdited: Boolean(input.description?.trim()),
      });
      return { ...result, item: (await this.database.savedItems.get(result.item.id)) ?? result.item };
    } catch (error) {
      if (!(error instanceof Dexie.ConstraintError)) throw error;
      const existing = await this.findSavedItem(input.kind, canonicalUrl);
      if (!existing) throw error;
      return joinExisting(existing);
    }
  }

  async getSavedItem(id: string) {
    return this.database.transaction("r", [this.database.savedItems, ...this.media.tables], async () => {
      const row = await this.database.savedItems.get(id);
      return row && this.media.item(row);
    });
  }

  private async findSavedItem(kind: SavedItem["kind"], canonicalUrl: string) {
    const exact = await this.database.savedItems.where("[kind+canonicalUrl]").equals([kind, canonicalUrl]).first();
    if (exact) return exact;

    const url = new URL(canonicalUrl);
    const path = `${url.origin}${url.pathname}`;
    // Older keys can retain trailing slashes or the Sprrrint homepage limit.
    const prefixes = [`${path}/`];
    if (isSprrrintHomepage(url)) prefixes.push(`${path}?`);
    return this.database.savedItems.where("canonicalUrl").startsWithAnyOf(prefixes)
      .and((item) => item.kind === kind && normalizeUrl(item.canonicalUrl) === canonicalUrl)
      .first();
  }

  async markCaptureStarted(itemId: string, captureMethod: PersistentTask["captureMethod"] = "active-tab") {
    const now = Date.now();
    await this.database.transaction("rw", this.database.savedItems, this.database.tasks, async () => {
      const item = await this.database.savedItems.get(itemId);
      if (!item) throw new Error("收藏项不存在");
      const task = await this.database.tasks.where("itemId").equals(itemId).and((candidate) => candidate.type === "capture").first();
      if (task) {
        await this.database.tasks.update(task.id, {
          status: "running",
          captureMethod,
          attempts: task.attempts + 1,
          lastError: undefined,
          updatedAt: now,
        });
      } else {
        await this.database.tasks.add({
          id: createId("task"), itemId, type: "capture", status: "running", attempts: 1,
          captureMethod, createdAt: now, updatedAt: now,
        });
      }
      await this.database.savedItems.update(itemId, { snapshotStatus: "pending", updatedAt: now });
    });
  }

  async savePageShot(id: string, pageShot: NonNullable<SavedItem["pageShot"]>) {
    return this.database.transaction("rw", [this.database.savedItems, ...this.media.tables], async () => {
      const item = await this.database.savedItems.get(id);
      if (item?.kind !== "website") throw new Error("收藏项不存在。");
      await this.database.savedItems.put(await this.media.storeItem({ ...item, pageShot, updatedAt: Date.now() }, item));
    });
  }

  async refreshArticleCover(id: string, canonicalUrl: string, image: string) {
    return this.database.transaction("rw", [this.database.savedItems, ...this.media.tables], async () => {
      const item = await this.database.savedItems.get(id);
      if (item?.kind !== "article" || item.canonicalUrl !== canonicalUrl || item.cover.isUserSelected ||
        item.cover.source || item.cover.image === image) return false;
      if (item.localCover) await this.media.replace(id, "cover");
      delete item.localCover;
      item.cover = { ...item.cover, image, blob: undefined };
      item.updatedAt = Date.now();
      await this.database.savedItems.put(item);
      return true;
    });
  }

  async completeCapture(itemId: string, capture: PageCapture, captureMethod: PersistentTask["captureMethod"] = "active-tab", preserveFields = false) {
    return this.database.transaction(
      "rw",
      [this.database.savedItems, this.database.snapshots, this.database.searchTexts, this.database.tasks,
        this.database.collectionMemberships, ...this.media.tables],
      async () => {
        const sourceItem = await this.database.savedItems.get(itemId);
        if (!sourceItem) throw new Error("收藏项不存在");
        const candidateCanonical = normalizeUrl(capture.url);
        const existing = await this.findSavedItem(sourceItem.kind, candidateCanonical);
        const duplicate = existing?.id !== itemId && normalizeUrl(sourceItem.canonicalUrl) !== candidateCanonical
          ? existing
          : undefined;
        const canonicalUrl = existing && existing.id !== itemId && !duplicate
          ? sourceItem.canonicalUrl
          : candidateCanonical;
        const targetItem = duplicate ?? sourceItem;
        const { title, description } = targetItem.kind === "article"
          ? resolveXArticleMetadata(new URL(capture.url), capture.articleTitle ?? capture.title, capture.documentTitle, capture.description)
          : capture;
        const now = Date.now();
        const snapshotId = targetItem.snapshotId ?? createId("snapshot");
        const incomingSnapshot: Snapshot = {
          id: snapshotId,
          itemId: targetItem.id,
          capturedAt: now,
          sourceUrl: capture.url,
          baseUrl: capture.baseUrl,
          title,
          byline: capture.byline,
          authors: capture.authors,
          excerpt: capture.excerpt,
          cleanText: capture.cleanText,
          cleanHtml: capture.cleanHtml,
          captureMethod: captureMethod ?? "active-tab",
          completeness: capture.completeness,
          error: capture.completeness === "failed" ? "页面中没有可保存的正文内容" : undefined,
        };
        const previousSnapshot = targetItem.snapshotId
          ? await this.database.snapshots.get(targetItem.snapshotId)
          : undefined;
        const article = targetItem.kind === "article";
        const previous = previousSnapshot && hasReadableFields(previousSnapshot) && previousSnapshot.completeness !== "failed"
          ? previousSnapshot : undefined;
        const degraded = previous && (
          (article && losesArticleContent(previous, incomingSnapshot)) ||
          (previous.cleanHtml.trim() && !incomingSnapshot.cleanHtml.trim()) ||
          (previous.cleanText?.trim() && !incomingSnapshot.cleanText.trim()) ||
          (previous.completeness === "complete" && incomingSnapshot.completeness !== "complete") ||
          incomingSnapshot.completeness === "failed"
        );
        // Refreshing metadata alone must not invalidate the source fingerprint or the reading anchor.
        if (article && previous && !degraded && previous.title === incomingSnapshot.title &&
            previous.cleanHtml === incomingSnapshot.cleanHtml && previous.cleanText === incomingSnapshot.cleanText &&
            previous.completeness === incomingSnapshot.completeness) {
          incomingSnapshot.capturedAt = previous.capturedAt;
          incomingSnapshot.translation = previous.translation;
          if (!incomingSnapshot.authors?.length && !incomingSnapshot.byline) {
            incomingSnapshot.authors = previous.authors;
            incomingSnapshot.byline = previous.byline;
          }
        }
        const snapshot = previous && degraded ? previous : incomingSnapshot;
        const manualTitle = article && previous?.title && targetItem.title !== previous.title;
        const retained = snapshot === previousSnapshot && targetItem.kind === "article";
        const nextDescription = preserveFields || retained ? targetItem : resolveDescription(targetItem, { description, source: "page" });
        const automaticImage = targetItem.kind === "article" && !targetItem.cover.source
          ? capture.articleCover ?? capture.ogImage
          : capture.ogImage;
        const nextCover = retained || targetItem.cover.isUserSelected
          ? targetItem.cover
          : {
              ...targetItem.cover,
              image: automaticImage ?? targetItem.cover.image,
              blob: undefined,
              label: title || targetItem.cover.label,
            };
        if (!retained && capture.ogImage) nextCover.ogImage = capture.ogImage;
        if (!retained && !targetItem.cover.isUserSelected && targetItem.localCover) {
          await this.media.replace(targetItem.id, "cover");
          await this.database.savedItems.update(targetItem.id, { localCover: undefined });
        }
        await this.database.snapshots.put(snapshot);
        await saveSearchText(this.database, [snapshot]);
        await this.database.savedItems.update(targetItem.id, {
          canonicalUrl,
          siteHost: new URL(candidateCanonical).hostname.replace(/^www\./, ""),
          title: preserveFields || manualTitle || (retained && !duplicate) ? targetItem.title : title.trim() || targetItem.title,
          description: nextDescription.description,
          descriptionSource: nextDescription.descriptionSource,
          cover: nextCover,
          siteIcon: capture.favicon ?? targetItem.siteIcon,
          siteIconAutoBackground: capture.favicon && capture.favicon !== targetItem.siteIcon
            ? undefined
            : targetItem.siteIconAutoBackground,
          snapshotId,
          snapshotStatus: snapshot.completeness,
          updatedAt: now,
        });
        const joinedCollectionIds = duplicate ? await this.reassignMemberships(sourceItem.id, targetItem.id) : [];
        if (duplicate) {
          await this.database.snapshots.where("itemId").equals(sourceItem.id).delete();
          await this.database.tasks.where("itemId").equals(sourceItem.id).delete();
          await deleteSearchText(this.database, [sourceItem.id]);
          await this.media.unlink(sourceItem);
          await this.database.savedItems.delete(sourceItem.id);
        }
        const targetTask = await this.database.tasks.where("itemId").equals(targetItem.id).and((task) => task.type === "capture").first();
        if (targetTask) {
          await this.database.tasks.update(targetTask.id, {
            status: snapshot.completeness === "failed" ? "failed" : "complete",
            lastError: snapshot.error,
            updatedAt: now,
          });
        } else {
          await this.database.tasks.add({
            id: createId("task"), itemId: targetItem.id, type: "capture",
            status: snapshot.completeness === "failed" ? "failed" : "complete",
            attempts: 1, captureMethod: "active-tab", createdAt: now, updatedAt: now,
            lastError: snapshot.error,
          });
        }
        return { itemId: targetItem.id, mergedDuplicate: Boolean(duplicate), ...(joinedCollectionIds.length ? { joinedCollectionIds } : {}) };
      },
    );
  }

  async setSiteIconAutoBackground(itemId: string, iconUrl: string, background: "dark" | undefined) {
    await this.database.transaction("rw", this.database.savedItems, async () => {
      const item = await this.database.savedItems.get(itemId);
      if (!item || item.siteIcon !== iconUrl) return;
      await this.database.savedItems.update(itemId, { siteIconAutoBackground: background, updatedAt: Date.now() });
    });
  }

  private async statusAfterCaptureFailure(itemId: string) {
    const item = await this.database.savedItems.get(itemId);
    const snapshot = item?.snapshotId ? await this.database.snapshots.get(item.snapshotId) : undefined;
    return snapshot && hasReadableFields(snapshot) ? snapshot.completeness : "failed";
  }

  async failCapture(itemId: string, reason: string) {
    const now = Date.now();
    await this.database.transaction("rw", this.database.savedItems, this.database.tasks, this.database.snapshots, async () => {
      await this.database.savedItems.update(itemId, { snapshotStatus: await this.statusAfterCaptureFailure(itemId), updatedAt: now });
      const task = await this.database.tasks.where("itemId").equals(itemId).and((candidate) => candidate.type === "capture").first();
      if (task) await this.database.tasks.update(task.id, { status: "failed", lastError: reason, updatedAt: now });
    });
  }

  async recoverInterruptedCaptureTasks() {
    const now = Date.now();
    await this.database.transaction("rw", this.database.savedItems, this.database.tasks, this.database.snapshots, async () => {
      const interrupted = await this.database.tasks.where("status").equals("running").and((task) => task.type === "capture").toArray();
      if (!interrupted.length) return;
      const error = "浏览器后台在采集期间中断，请在来源页面重试。";
      await this.database.tasks.bulkUpdate(interrupted.map((task) => ({
        key: task.id,
        changes: { status: "failed", lastError: error, updatedAt: now },
      })));
      await this.database.savedItems.bulkUpdate(await Promise.all(interrupted.map(async (task) => ({
        key: task.itemId,
        changes: { snapshotStatus: await this.statusAfterCaptureFailure(task.itemId), updatedAt: now },
      }))));
    });
  }

  async listRunnableAiTasks(now = Date.now()) {
    return (await this.database.tasks.where("type").equals("ai").toArray())
      .filter((task) => (
        (task.status === "pending" || task.status === "failed")
        && task.attempts < 3
        && (task.nextAttemptAt ?? 0) <= now
      ))
      .sort((a, b) => a.updatedAt - b.updatedAt);
  }

  async listAiTaskDetails() {
    return this.database.transaction("r", this.database.tasks, this.database.savedItems, async () => {
      const tasks = (await this.database.tasks.where("type").equals("ai").toArray()).sort((a, b) => b.updatedAt - a.updatedAt);
      const items = await this.database.savedItems.bulkGet(tasks.map((task) => task.itemId));
      return tasks.flatMap((task, index) => {
        const item = items[index];
        return item ? [{ ...task, title: item.title, url: item.canonicalUrl, originalUrl: item.originalUrl, kind: item.kind }] : [];
      });
    });
  }

  async getAiAnalysisInput(itemId: string): Promise<AiAnalysisInput | undefined> {
    const [item, snapshot, tags] = await Promise.all([
      this.database.savedItems.get(itemId),
      this.database.snapshots.where("itemId").equals(itemId).first(),
      this.database.tags.toArray(),
    ]);
    if (!item) return undefined;
    return {
      url: item.canonicalUrl,
      originalUrl: item.originalUrl,
      kind: item.kind,
      title: item.title,
      currentDescription: item.description,
      pageExcerpt: snapshot?.excerpt ?? "",
      pageText: snapshot?.cleanText ?? "",
      existingTags: tags.map(tag => tag.name),
    };
  }

  async isAiTaskReady(itemId: string) {
    const captureTask = await this.database.tasks.where("itemId").equals(itemId).and((task) => task.type === "capture").first();
    return captureTask?.captureMethod !== "active-tab" || captureTask.status === "complete" || captureTask.status === "failed";
  }

  async markAiStarted(taskId: string) {
    const now = Date.now();
    return this.database.transaction("rw", this.database.tasks, this.database.savedItems, async () => {
      const task = await this.database.tasks.get(taskId);
      if (!task || task.type !== "ai") return false;
      await this.database.tasks.update(task.id, {
        status: "running",
        attempts: task.attempts + 1,
        lastError: undefined,
        nextAttemptAt: undefined,
        updatedAt: now,
      });
      await this.database.savedItems.update(task.itemId, { aiStatus: "pending", updatedAt: now });
      return true;
    });
  }

  async completeAiTask(taskId: string, analysis: PageAnalysis) {
    await this.database.transaction("rw", this.database.tasks, this.database.savedItems, this.database.tags, async () => {
      const task = await this.database.tasks.get(taskId);
      if (!task || task.type !== "ai") throw new Error("AI 任务不存在");
      const item = await this.database.savedItems.get(task.itemId);
      if (!item) {
        await this.database.tasks.delete(task.id);
        return;
      }

      const now = Date.now();
      const nextDescription = resolveDescription(item, { description: analysis.description, source: "ai" });
      let nextTagIds = item.tagIds;
      if (!item.tagsEditedAt && analysis.tags.length) {
        const generated = await this.resolveTagIds(analysis.tags, now);
        nextTagIds = [...new Set([...item.tagIds, ...generated])];
      }

      await this.database.savedItems.update(item.id, {
        description: nextDescription.description,
        descriptionSource: nextDescription.descriptionSource,
        tagIds: nextTagIds,
        aiStatus: "complete",
        updatedAt: now,
      });
      await this.database.tasks.update(task.id, {
        status: "complete",
        lastError: undefined,
        nextAttemptAt: undefined,
        updatedAt: now,
      });
      for (const tagId of new Set([...item.tagIds, ...nextTagIds])) {
        const usageCount = await this.database.savedItems.where("tagIds").equals(tagId).count();
        await this.database.tags.update(tagId, { usageCount, updatedAt: now });
      }
    });
  }

  async failAiTask(taskId: string, reason: string, retryable: boolean) {
    const now = Date.now();
    await this.database.transaction("rw", this.database.tasks, this.database.savedItems, async () => {
      const task = await this.database.tasks.get(taskId);
      if (!task || task.type !== "ai") return;
      const attempts = Math.max(1, task.attempts);
      await this.database.tasks.update(task.id, {
        status: "failed",
        lastError: reason,
        nextAttemptAt: retryable && attempts < 3 ? now + Math.min(60_000 * 2 ** (attempts - 1), 15 * 60_000) : undefined,
        updatedAt: now,
      });
      await this.database.savedItems.update(task.itemId, { aiStatus: "failed", updatedAt: now });
    });
  }

  async retryAiTask(itemId: string) {
    const now = Date.now();
    await this.database.transaction("rw", this.database.tasks, this.database.savedItems, async () => {
      const item = await this.database.savedItems.get(itemId);
      if (!item) throw new Error("收藏项不存在");
      const task = await this.database.tasks.where("itemId").equals(itemId).and((candidate) => candidate.type === "ai").first();
      if (task?.status === "running") return;
      if (task) {
        await this.database.tasks.update(task.id, { status: "pending", attempts: 0, lastError: undefined, nextAttemptAt: undefined, updatedAt: now });
      } else {
        await this.database.tasks.add({ id: createId("task"), itemId, type: "ai", status: "pending", attempts: 0, createdAt: now, updatedAt: now });
      }
      await this.database.savedItems.update(itemId, { aiStatus: "pending", updatedAt: now });
    });
  }

  async recoverInterruptedAiTasks() {
    const running = await this.database.tasks.where("type").equals("ai").and((task) => task.status === "running").toArray();
    for (const task of running) await this.failAiTask(task.id, "浏览器后台在 AI 处理期间中断，可重试。", true);
  }

  async getAiTaskSummary(): Promise<AiTaskSummary> {
    const tasks = await this.database.tasks.where("type").equals("ai").toArray();
    return tasks.reduce<AiTaskSummary>((summary, task) => {
      summary[task.status] += 1;
      return summary;
    }, { pending: 0, running: 0, failed: 0, complete: 0 });
  }

  async importBookmarks(records: (CreateSavedItemInput & { favorite?: boolean })[]): Promise<ImportSavedItemsResult> {
    const { savedItems, tags, tasks } = this.database;
    return this.database.transaction("rw", [savedItems, tags, tasks, ...this.media.tables], async () => {
      const addedItems: ImportSavedItemsResult["addedItems"] = [];
      for (const { url, kind, title, description, tags: names, favorite } of records) {
        // Apply metadata only after confirming this record is new.
        const { created, item } = await this.createSavedItem({ kind, url, title, captureMethod: "import" });
        if (!created) continue;
        if (description || names?.length) await this.updateSavedItem(item.id, { description, tags: names });
        if (favorite) await savedItems.update(item.id, { isFavorite: true });
        addedItems.push({ id: item.id, url });
      }
      return { addedItems, added: addedItems.length, skipped: records.length - addedItems.length };
    });
  }

  async importUrls(kind: SavedItem["kind"], urls: string[], collectionId?: string): Promise<ImportSavedItemsResult> {
    let added = 0;
    let skipped = 0;
    const addedItems: ImportSavedItemsResult["addedItems"] = [];
    const joinedExistingIds: string[] = [];
    for (const url of urls) {
      const result = await this.createSavedItem({ kind, url, captureMethod: "import" }, collectionId);
      if (result.created) {
        added += 1;
        addedItems.push({ id: result.item.id, url: result.item.originalUrl });
      }
      else if (result.joinedCollection) joinedExistingIds.push(result.item.id);
      else skipped += 1;
    }
    return { added, skipped, addedItems, ...(joinedExistingIds.length ? { joinedExistingIds } : {}) };
  }

  async importWebsiteUrls(urls: string[]): Promise<ImportSavedItemsResult> {
    return this.importUrls("website", urls);
  }

  async toggleFavorite(id: string) {
    await this.database.savedItems.where("id").equals(id).modify((item) => {
      item.isFavorite = !item.isFavorite;
      item.updatedAt = Date.now();
    });
  }

  async toggleArticleRead(id: string) {
    await this.database.savedItems.where("id").equals(id).and((item) => item.kind === "article").modify((item) => {
      item.isRead = item.isRead !== true;
      item.updatedAt = Date.now();
    });
  }

  async setArchived(id: string, archived: boolean) {
    await this.database.savedItems.update(id, {
      archivedAt: archived ? Date.now() : undefined,
      updatedAt: Date.now(),
    });
  }

  async createSavedView(input: { name: string; scope: SavedView["scope"]; tags: string[] }) {
    const normalizedTags = input.tags.map(normalizeTagName);
    return this.database.transaction("rw", this.database.tags, this.database.savedViews, async () => {
      const [tags, last, views] = await Promise.all([
        normalizedTags.length ? this.database.tags.where("normalizedName").anyOf(normalizedTags).toArray() : Promise.resolve([]),
        this.database.savedViews.orderBy("sortOrder").last(),
        this.database.savedViews.toArray(),
      ]);
      const requestedName = input.name.trim() || "新快捷视图";
      let name = requestedName;
      if (requestedName === "新快捷视图") {
        const names = new Set(views.map((view) => view.name));
        let sequence = 1;
        while (names.has(`${requestedName} ${sequence}`)) sequence += 1;
        name = `${requestedName} ${sequence}`;
      }
      const now = Date.now();
      const view: SavedView = {
        id: createId("saved-view"),
        name,
        isSystem: false,
        scope: input.scope,
        tagIds: tags.map((tag) => tag.id),
        sortOrder: (last?.sortOrder ?? 0) + 1,
        createdAt: now,
        updatedAt: now,
      };
      await this.database.savedViews.add(view);
      return view;
    });
  }

  async renameSavedView(id: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    await this.database.savedViews.where("id").equals(id).and((view) => !view.isSystem).modify({ name: trimmed, updatedAt: Date.now() });
  }

  async deleteSavedView(id: string) {
    await this.database.savedViews.where("id").equals(id).and((view) => !view.isSystem).delete();
  }

  async moveSavedView(sourceId: string, targetId: string) {
    await this.database.transaction("rw", this.database.savedViews, async (transaction) => {
      const views = await this.database.savedViews.orderBy("sortOrder").toArray();
      const systemViews = views.filter((view) => view.isSystem);
      const customViews = views.filter((view) => !view.isSystem);
      const sourceIndex = customViews.findIndex((view) => view.id === sourceId);
      if (sourceIndex < 0) return;
      const [moved] = customViews.splice(sourceIndex, 1);
      if (!moved) return;
      const targetIndex = targetId === systemViews[0]?.id ? 0 : customViews.findIndex((view) => view.id === targetId);
      customViews.splice(targetIndex < 0 ? customViews.length : targetIndex, 0, moved);
      await this.persistViewOrder(transaction, [...systemViews, ...customViews]);
    });
  }

  private async persistViewOrder(transaction: Transaction, views: SavedView[]) {
    const table = transaction.table<SavedView, string>("savedViews");
    const now = Date.now();
    await Promise.all(views.map((view, sortOrder) => table.update(view.id, { sortOrder, updatedAt: now })));
  }

  async setCollectionIcon(id: string, sidebarIcon: InspirationCollection["sidebarIcon"]) {
    const updated = await this.database.collections.update(id, { sidebarIcon });
    if (!updated) throw new Error("灵感集不存在");
  }

  async setPinned(id: string, pinned: boolean) {
    const { collections } = this.database;
    await this.database.transaction("rw", collections, async () => {
      const rows = await collections.toArray();
      const pinPosition = pinned ? rows.reduce((max, row) => Math.max(max, row.pinPosition ?? -1), -1) + 1 : undefined;
      await collections.update(id, { pinPosition });
    });
  }

  async saveOrder(scope: "overview" | "pins" | { collectionId: string }, ids: string[]) {
    const { collections, collectionMemberships } = this.database;
    await this.database.transaction("rw", collections, collectionMemberships, async () => {
      if (typeof scope === "object") {
        const rows = await collectionMemberships.where("collectionId").equals(scope.collectionId).toArray();
        const byItem = new Map(rows.map(row => [row.itemId, row]));
        // Preserve hidden (archived) slots while reordering visible members.
        const visible = new Set(ids);
        const ordered = rows.sort(comparePosition);
        let index = 0;
        const next = ordered.map((row, position) => {
          const target = visible.has(row.itemId) ? byItem.get(ids[index++]!) : row;
          if (!target) throw new Error("收藏项不存在");
          return { ...target, position };
        });
        if (index !== ids.length) throw new Error("收藏项不存在");
        await collectionMemberships.bulkPut(next);
        await collections.update(scope.collectionId, { manualItems: true });
      } else {
        const rows = await collections.bulkGet(ids);
        await collections.bulkPut(rows.map((row, position) => {
          if (!row || (scope === "pins" && row.pinPosition === undefined)) throw new Error("灵感集不存在");
          return scope === "pins" ? { ...row, pinPosition: position } : { ...row, position };
        }));
      }
    });
  }

  async setManualItems(id: string, manualItems: boolean) {
    await this.database.collections.update(id, { manualItems });
  }

  async batch(ids: string[], action: BatchAction) {
    const db = this.database;
    const stores = [db.savedItems, db.snapshots, db.searchTexts, db.tasks, db.tags, db.collections, db.collectionMemberships, ...this.media.tables];
    const undo: Array<() => Promise<unknown>> = [];
    return db.transaction("rw", stores, async () => {
      const items = await db.savedItems.bulkGet([...new Set(ids)]);
      if (!items.length || items.some(item => !item)) throw new Error("收藏项不存在");
      let skipped = 0;
      const now = Date.now();
      const targets = new Set(action.kind === "join" ? action.collections : []);
      if (action.kind === "join" && action.name.trim()) targets.add((await this.createCollection(action.name)).id);
      const tags = action.kind === "tags" ? await this.resolveTagIds(action.names, now) : [];
      const recount = async () => {
        for (const id of tags) await db.tags.update(id, { usageCount: await db.savedItems.where("tagIds").equals(id).count(), updatedAt: Date.now() });
      };
      for (const item of items) {
        if (!item) continue;
        const id = item.id;
        if (action.kind === "join") {
          for (const collectionId of targets) {
            if (!await this.addToCollection(collectionId, id)) { skipped++; continue; }
            const row = await db.collectionMemberships.where("[collectionId+itemId]").equals([collectionId, id]).first();
            if (row) undo.push(() => db.collectionMemberships.delete(row.id));
          }
        } else if (action.kind === "remove") {
          const row = await db.collectionMemberships.where("[collectionId+itemId]").equals([action.collectionId, id]).first();
          if (!row) continue;
          await db.collectionMemberships.delete(row.id);
          undo.push(async () => {
            if (!await db.collections.get(row.collectionId) || !await db.savedItems.get(id)) return;
            const exists = await db.collectionMemberships.where("[collectionId+itemId]").equals([row.collectionId, id]).count();
            if (!exists) await db.collectionMemberships.add(row);
          });
        } else if (action.kind === "delete") {
          const deleted = await this.deleteSavedItem(id);
          if (deleted) undo.push(async () => {
            if (!await this.restoreSavedItem(deleted)) throw new Error("该链接已收藏为所选类型，请选择其他类型。");
          });
        } else if (action.kind === "tags") {
          const added = tags.filter(tag => !item.tagIds.includes(tag));
          if (!added.length) continue;
          await db.savedItems.update(id, { tagIds: item.tagIds.concat(added), tagsEditedAt: now, updatedAt: now });
          undo.push(() => db.savedItems.where("id").equals(id).modify(row => {
            row.tagIds = row.tagIds.filter(tag => !added.includes(tag));
            if (row.tagsEditedAt === now) row.tagsEditedAt = item.tagsEditedAt;
            row.updatedAt = Date.now();
          }));
        } else {
          if (action.kind === "read" && item.kind !== "article") continue;
          const field = action.kind === "read" ? "isRead" : action.kind === "star" ? "isFavorite" : "archivedAt";
          const before = item[field];
          const after = "value" in action ? action.value : now;
          if (Boolean(before) === Boolean(after)) continue;
          await db.savedItems.update(id, { [field]: after, updatedAt: now } as Partial<SavedItem>);
          undo.push(() => db.savedItems.where("id").equals(id).and(row => row[field] === after).modify(row => { Object.assign(row, { [field]: before, updatedAt: Date.now() }); }));
        }
      }
      await recount();
      return { changed: undo.length, skipped, undo: () => db.transaction("rw", stores, async () => {
        for (const reverse of undo) await reverse();
        await recount();
      }) };
    });
  }

  async listCollections() {
    return this.database.collections.orderBy("createdAt").toArray();
  }

  async listMemberships() {
    return this.database.collectionMemberships.toArray();
  }

  async createPinnedCollection(name: string) {
    const { collections } = this.database;
    return this.database.transaction("rw", collections, async () => {
      const created = await this.createCollection(name);
      const pins = (await collections.toArray()).filter(row => row.pinPosition !== undefined);
      await collections.bulkPut([
        { ...created, pinPosition: 0 },
        ...pins.map(row => ({ ...row, pinPosition: row.pinPosition! + 1 })),
      ]);
      return created.id;
    });
  }

  async createCollection(name: string) {
    const trimmed = name.trim();
    if (!trimmed) throw new Error("灵感集名称不能为空");
    const collections = await this.database.collections.toArray();
    let resolved = trimmed.slice(0, 80);
    if (trimmed === "新灵感集") {
      const names = new Set(collections.map((collection) => collection.name));
      let sequence = 1;
      while (names.has(`新灵感集 ${sequence}`)) sequence += 1;
      resolved = `新灵感集 ${sequence}`;
    }
    const now = Date.now();
    const collection: InspirationCollection = { id: createId("collection"), name: resolved, createdAt: now, updatedAt: now };
    await this.database.collections.add(collection);
    return collection;
  }

  async renameCollection(id: string, name: string) {
    const trimmed = name.trim().slice(0, 80);
    if (!trimmed) throw new Error("灵感集名称不能为空");
    const updated = await this.database.collections.update(id, { name: trimmed, updatedAt: Date.now() });
    if (!updated) throw new Error("灵感集不存在");
  }

  async deleteCollection(id: string) {
    await this.database.transaction("rw", this.database.collections, this.database.collectionMemberships, async () => {
      await this.database.collectionMemberships.where("collectionId").equals(id).delete();
      await this.database.collections.delete(id);
    });
  }

  async addToCollection(collectionId: string, itemId: string, tab?: CollectionMembership["tab"]) {
    return this.database.transaction("rw", this.database.collections, this.database.savedItems, this.database.collectionMemberships, async () => {
      const [collection, item, existing] = await Promise.all([
        this.database.collections.get(collectionId),
        this.database.savedItems.get(itemId),
        this.database.collectionMemberships.where("[collectionId+itemId]").equals([collectionId, itemId]).first(),
      ]);
      if (!collection) throw new Error("灵感集不存在");
      if (!item) throw new Error("收藏项不存在");
      if (existing) {
        if(tab) await this.database.collectionMemberships.update(existing.id,{tab});
        return false;
      }
      await this.database.collectionMemberships.add({ tab, id: createId("membership"), collectionId, itemId, createdAt: Date.now() });
      return true;
    });
  }

  async removeFromCollection(collectionId: string, itemId: string) {
    await this.database.collectionMemberships.where("[collectionId+itemId]").equals([collectionId, itemId]).delete();
  }

  async updateItemCollections(itemId: string, { addIds, removeIds, newName }: { addIds: string[]; removeIds: string[]; newName: string }) {
    const name = newName.trim();
    if (!addIds.length && !removeIds.length && !name) return;
    await this.database.transaction("rw", this.database.collections, this.database.savedItems, this.database.collectionMemberships, async () => {
      const item = await this.database.savedItems.get(itemId);
      if (!item) throw new Error("收藏项不存在");
      const requested = new Set(addIds);
      const collections = await this.database.collections.bulkGet([...requested]);
      if (collections.some((collection) => !collection)) throw new Error("灵感集不存在");
      if (name) requested.add((await this.createCollection(name)).id);
      const current = await this.database.collectionMemberships.where("itemId").equals(itemId).toArray();
      const currentIds = new Set(current.map((membership) => membership.collectionId));
      const removed = current.filter((membership) => removeIds.includes(membership.collectionId));
      if (removed.length) await this.database.collectionMemberships.bulkDelete(removed.map((membership) => membership.id));
      const now = Date.now();
      const added = [...requested].filter((id) => !currentIds.has(id)).map((collectionId) => ({ id: createId("membership"), collectionId, itemId, createdAt: now }));
      if (added.length) await this.database.collectionMemberships.bulkAdd(added);
    });
  }

  async migrateSavedViewToCollection(viewId: string, itemIds: string[]) {
    const requested = [...new Set(itemIds)];
    return this.database.transaction("rw", this.database.savedViews, this.database.savedItems, this.database.collections, this.database.collectionMemberships, async () => {
      const view = await this.database.savedViews.get(viewId);
      if (!view || view.isSystem) throw new Error("快捷视图不存在");
      const items = (await this.database.savedItems.bulkGet(requested)).filter((item): item is SavedItem => Boolean(item));
      const now = Date.now();
      const collection: InspirationCollection = { id: createId("collection"), name: view.name.trim().slice(0, 80) || "新灵感集", createdAt: now, updatedAt: now };
      await this.database.collections.add(collection);
      if (items.length) {
        await this.database.collectionMemberships.bulkAdd(items.map((item) => ({ id: createId("membership"), collectionId: collection.id, itemId: item.id, createdAt: now })));
      }
      await this.database.savedViews.delete(view.id);
      return collection;
    });
  }

  private async reassignMemberships(fromItemId: string, toItemId: string) {
    const memberships = await this.database.collectionMemberships.where("itemId").equals(fromItemId).toArray();
    const joined: string[] = [];
    for (const membership of memberships) {
      const existing = await this.database.collectionMemberships.where("[collectionId+itemId]").equals([membership.collectionId, toItemId]).first();
      if (existing) await this.database.collectionMemberships.delete(membership.id);
      else {
        await this.database.collectionMemberships.update(membership.id, { itemId: toItemId });
        joined.push(membership.collectionId);
      }
    }
    return joined;
  }

  async seedDemoData(items: DemoSeedItem[]) {
    if (await this.database.savedItems.count()) return;
    const now = Date.now();
    await this.database.transaction("rw", this.database.savedItems, this.database.tags, async () => {
      const tagNames = [...new Set(items.flatMap((item) => item.tags))];
      const tags: Tag[] = tagNames.map((name, index) => ({
        id: `demo-tag-${index}`,
        name,
        normalizedName: normalizeTagName(name),
        usageCount: items.filter((item) => item.tags.includes(name)).length,
        createdAt: now,
        updatedAt: now,
      }));
      const tagIds = new Map(tags.map((tag) => [tag.name, tag.id]));
      await this.database.tags.bulkPut(tags);
      await this.database.savedItems.bulkPut(items.map((item, index) => ({
        id: item.id,
        originalUrl: item.url,
        canonicalUrl: normalizeUrl(item.url),
        siteHost: item.siteHost,
        title: item.title,
        description: item.description,
        descriptionSource: item.descriptionSource,
        cover: item.cover,
        kind: item.kind,
        tagIds: item.tags.flatMap((name) => tagIds.get(name) ?? []),
        isFavorite: item.isFavorite,
        snapshotStatus: item.aiStatus === "complete" ? "complete" : "pending",
        aiStatus: item.aiStatus,
        createdAt: now - index * 60_000,
        updatedAt: now - index * 60_000,
        siteIcon: item.siteIcon,
      })));
    });
  }
}

export const inspirationRepository = new InspirationRepository();
