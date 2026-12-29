import Dexie, { type EntityTable } from "dexie";
import type { CollectionMembership, InspirationCollection, PersistentTask, SavedItem, SavedView, Snapshot, Tag } from "@/src/domain/inspiration";

import type { ContentDigest } from "@/src/domain/digest";
import type { LocalFile, FileLink, Preview } from "./localFiles";
import type { StoredItem, StoredDigest } from "./mediaStore";
import { normalizeCoverColors } from "./coverColors";

// Keep the original storage identity so a brand update opens the existing library.
export const DATABASE_NAME = "wanderland";

export class WisporaDatabase extends Dexie {
  migrationProgress!: EntityTable<{ id: string; after?: string; done: boolean; migrated: number }, "id">;
  localFiles!: EntityTable<LocalFile, "id">;
  originals!: EntityTable<{ id: string; blob: Blob }, "id">;
  fileLinks!: EntityTable<FileLink, "id">;
  cacheState!: EntityTable<{ id: string; bytes?: number; generation: number }, "id">;
  previewJobs!: EntityTable<{ id: string; height: number; next: number }, "id">;
  searchTexts!: EntityTable<{ id: string; cleanText: string }, "id">;
  previews!: EntityTable<Preview, "id">;
  digestJobs!: import("dexie").Table<import("@/src/domain/digestEdition").DigestJob, string>;
  digests!: EntityTable<StoredDigest, "id">;
  savedItems!: EntityTable<StoredItem, "id">;
  snapshots!: EntityTable<Snapshot, "id">;
  tags!: EntityTable<Tag, "id">;
  savedViews!: EntityTable<SavedView, "id">;
  tasks!: EntityTable<PersistentTask, "id">;
  collections!: EntityTable<InspirationCollection, "id">;
  collectionMemberships!: EntityTable<CollectionMembership, "id">;

  constructor(name = DATABASE_NAME) {
    super(name);

    this.version(1).stores({
      savedItems: "id,&[kind+canonicalUrl],canonicalUrl,kind,isFavorite,aiStatus,createdAt,updatedAt",
      savedViews: "id,isSystem,sortOrder,updatedAt",
    });

    this.version(2).stores({
      savedItems: "id,&[kind+canonicalUrl],canonicalUrl,kind,isFavorite,aiStatus,snapshotStatus,createdAt,updatedAt,*tagIds",
      snapshots: "id,&itemId,capturedAt,completeness",
      tags: "id,&normalizedName,usageCount,updatedAt",
      savedViews: "id,isSystem,sortOrder,updatedAt,*tagIds",
      tasks: "id,itemId,type,status,updatedAt,[status+updatedAt]",
    }).upgrade(async (transaction) => {
      const now = Date.now();
      await transaction.table("savedItems").toCollection().modify((item) => {
        item.tagIds ??= [];
        item.createdAt ??= now;
        item.updatedAt ??= item.createdAt;
        item.snapshotStatus ??= "pending";
      });
      await transaction.table("savedViews").toCollection().modify((view) => {
        view.isSystem ??= false;
        view.tagIds ??= [];
        view.sortOrder ??= 0;
        view.createdAt ??= now;
        view.updatedAt ??= view.createdAt;
      });
    });

    this.version(3).stores({
      savedItems: "id,&[kind+canonicalUrl],canonicalUrl,kind,isFavorite,aiStatus,snapshotStatus,createdAt,updatedAt,*tagIds",
      snapshots: "id,&itemId,capturedAt,completeness",
      tags: "id,&normalizedName,usageCount,updatedAt",
      savedViews: "id,isSystem,sortOrder,updatedAt,*tagIds",
      tasks: "id,itemId,type,status,updatedAt,[status+updatedAt]",
    }).upgrade(async (transaction) => {
      const now = Date.now();
      const savedItems = await transaction.table<SavedItem, string>("savedItems").toArray();
      const tasks = transaction.table<PersistentTask, string>("tasks");
      const existingAiItemIds = new Set(
        (await tasks.where("type").equals("ai").toArray()).map((task) => task.itemId),
      );
      const missingTasks = savedItems
        .filter((item) => item.aiStatus !== "complete" && !existingAiItemIds.has(item.id))
        .map((item) => ({
          id: `task-ai-migration-${item.id}`,
          itemId: item.id,
          type: "ai" as const,
          status: "pending" as const,
          attempts: 0,
          createdAt: now,
          updatedAt: now,
        }));
      if (missingTasks.length) await tasks.bulkAdd(missingTasks);
    });

    this.version(4).stores({
      savedItems: "id,&[kind+canonicalUrl],canonicalUrl,kind,isFavorite,archivedAt,aiStatus,snapshotStatus,createdAt,updatedAt,*tagIds",
      snapshots: "id,&itemId,capturedAt,completeness",
      tags: "id,&normalizedName,usageCount,updatedAt",
      savedViews: "id,isSystem,sortOrder,updatedAt,*tagIds",
      tasks: "id,itemId,type,status,updatedAt,[status+updatedAt]",
    });

    this.version(5).stores({
      savedItems: "id,&[kind+canonicalUrl],canonicalUrl,kind,isFavorite,archivedAt,aiStatus,snapshotStatus,createdAt,updatedAt,*tagIds",
      snapshots: "id,&itemId,capturedAt,completeness",
      tags: "id,&normalizedName,usageCount,updatedAt",
      savedViews: "id,isSystem,sortOrder,updatedAt,*tagIds",
      tasks: "id,itemId,type,status,updatedAt,[status+updatedAt]",
    }).upgrade(async (transaction) => {
      await transaction.table<Tag, string>("tags").toCollection().modify((tag) => {
        tag.normalizedName = tag.name.trim().replace(/^#/, "").normalize("NFKC");
      });
    });

    this.version(6).stores({
      savedItems: "id,&[kind+canonicalUrl],canonicalUrl,kind,isFavorite,archivedAt,aiStatus,snapshotStatus,createdAt,updatedAt,*tagIds",
      snapshots: "id,&itemId,capturedAt,completeness",
      tags: "id,&normalizedName,usageCount,updatedAt",
      savedViews: "id,isSystem,sortOrder,updatedAt,*tagIds",
      tasks: "id,itemId,type,status,updatedAt,[status+updatedAt]",
    }).upgrade(async (transaction) => {
      const table = transaction.table<SavedView, string>("savedViews");
      const views = await table.toArray();
      const defaults = views.filter((view) => view.name === "新快捷视图").sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
      const names = new Set(views.filter((view) => view.name !== "新快捷视图").map((view) => view.name));
      let sequence = 1;
      for (const view of defaults) {
        while (names.has(`新快捷视图 ${sequence}`)) sequence += 1;
        const name = `新快捷视图 ${sequence++}`;
        await table.update(view.id, { name });
        names.add(name);
      }
    });
    this.version(7).stores({
      digests: "id,kind,periodStart,periodEnd,createdAt,readAt",
    });

    this.version(8).stores({
      collections: "id,createdAt,updatedAt",
      collectionMemberships: "id,&[collectionId+itemId],collectionId,itemId,createdAt",
    }).upgrade(async (transaction) => {
      await transaction.table("savedViews").where("id").equals("read-later").delete();
    });

    this.version(9).upgrade(async (transaction) => {
      await transaction.table<SavedItem, string>("savedItems").toCollection().modify((item) => {
        item.cover = normalizeCoverColors(item.cover);
      });
      await transaction.table<ContentDigest, string>("digests").toCollection().modify((digest) => {
        for (const entry of [...digest.entries, ...digest.retrospective]) {
          entry.cover = normalizeCoverColors(entry.cover);
        }
      });
    });

    this.version(10).upgrade(async (transaction) => {
      await transaction.table("tags").toCollection().modify({ aliases: undefined });
    });
    this.version(11).stores({ digestJobs: "id,status,expiresAt" });
    this.version(12).stores({
      localFiles: "id,size,createdAt,lastAccess",
      originals: "id",
      fileLinks: "id,fileId,owner,role",
      previews: "id,fileId,lastAccess",
    });
    this.version(13).stores({ migrationProgress: "id" });
    this.version(14).stores({
      cacheState: "id",
      previewJobs: "id",
      searchTexts: "id",
      previews: "id,fileId,lastAccess,[lastAccess+size+id]",
    }).upgrade(async tx => {
      await tx.table("previews").toCollection().modify(row => { row.size = row.blob.size; });
    });
    this.previews.hook("creating", (_, row) => { row.size = row.blob.size; });
  }
}

export const db = new WisporaDatabase();
