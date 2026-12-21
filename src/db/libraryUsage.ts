import { db } from "./database";
import type { readLibrary } from "./backup";

export async function libraryUsage(since = 0, database = db) {
  const sizes = { covers: 0, snapshots: 0, digests: 0, other: 0 };
  let count = 0;
  let added = 0;
  const encoder = new TextEncoder();
  await database.transaction("r", database.tables, async () => {
    for (const table of database.tables) {
      await table.each((row) => {
        if (table.name === "savedItems") {
          count++;
          if ((row.restoredAt ?? row.createdAt) > since) added++;
        }
        const category = table.name === "snapshots" || table.name === "digests" ? table.name : "other";
        const json = JSON.stringify(row, (_, value) => {
          if (!(value instanceof Blob)) return value;
          sizes[category === "digests" ? "digests" : "covers"] += value.size;
          return undefined;
        });
        sizes[category] += encoder.encode(json).byteLength;
      });
    }
  });
  return { sizes, count, added, total: Object.values(sizes).reduce((a, b) => a + b, 0) };
}

// Compare the same ordered keys and edit metadata as the exported snapshot.
// Reading an edition or retrying a background task alone should not trigger a reminder.
export async function librarySignature(library: Awaited<ReturnType<typeof readLibrary>>) {
  const rows = [
    library.savedItems.map((i) => [i.id, i.updatedAt, i.isRead, i.isFavorite, i.archivedAt, i.tagIds, i.snapshotId]),
    library.collections,
    library.collectionMemberships,
    library.tags,
    library.savedViews,
    library.snapshots.map((s) => [s.id, s.capturedAt]),
    library.digests.map((d) => d.id),
  ];
  if (rows.every((group) => !group.length)) return "empty";
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(rows)));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
