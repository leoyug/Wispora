import { saveSearchText } from "./searchText";
import type { WisporaDatabase } from "./database";
import { MediaStore } from "./mediaStore";

// Keep the key checkpoint, verified references and removal of inline bytes atomic.
// Concurrent dashboard and service worker runs serialize on migrationProgress.
export async function migrateMediaBatch(db: WisporaDatabase, limit = 16) {
  const media = new MediaStore(db);
  const { savedItems, digests, migrationProgress } = db;
  return db.transaction("rw", [migrationProgress, savedItems, digests, ...media.tables], async () => {
    for (const id of ["savedItems", "digests"] as const) {
      const progress = await migrationProgress.get(id) ?? { id, migrated: 0, done: false };
      if (progress.done) continue;
      const table = db.table(id);
      const range = progress.after === undefined ? table.orderBy(":id") : table.where(":id").above(progress.after);
      const keys = await range.limit(limit).primaryKeys() as string[];
      for (const key of keys) {
        progress.after = key;
        if (id === "savedItems") {
          const item = await savedItems.get(key);
          if (!item || (!item.cover.blob && !item.pageShot)) continue;
          const stored = await media.storeItem(item);
          if (stored.localCover) await media.verify(stored.localCover);
          if (stored.localShot) await media.verify(stored.localShot);
          await savedItems.put(stored);
        } else {
          const issue = await digests.get(key);
          if (!issue || (!issue.generatedCover && ![...issue.entries, ...issue.retrospective].some(e => e.cover.blob))) continue;
          const stored = await media.storeDigest(await media.digest(issue), issue);
          await digests.put(stored);
        }
        progress.migrated++;
        // Bound the time spent holding the write lock to one media-bearing record.
        break;
      }
      progress.done = !keys.length || (keys.length < limit && progress.after === keys.at(-1));
      await migrationProgress.put(progress);
      return false;
    }
    return true;
  });
}

export async function migrateMedia(db: WisporaDatabase) {
  while (!await migrateMediaBatch(db)) {
    await new Promise(resolve => setTimeout(resolve, 0));
  }
}

// The text index can be rebuilt from snapshots. Keep searching inline text until complete.
export async function indexSnapshotText(db: WisporaDatabase) {
  const { migrationProgress, snapshots, searchTexts } = db;
  const id = "searchTexts";
  for (;;) {
    const done = await db.transaction("rw", migrationProgress, snapshots, searchTexts, async () => {
      const state = await migrationProgress.get(id);
      if (state?.done) return true;
      const range = state?.after ? snapshots.where(":id").above(state.after) : snapshots.orderBy(":id");
      const rows = await range.limit(32).toArray();
      await saveSearchText(db, rows);
      await migrationProgress.put({ id, after: rows.at(-1)?.id, migrated: (state?.migrated ?? 0) + rows.length, done: rows.length < 32 });
      return rows.length < 32;
    });
    if (done) break;
    await new Promise(resolve => setTimeout(resolve, 0));
  }
}
