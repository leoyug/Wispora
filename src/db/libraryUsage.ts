import { liveQuery } from "dexie";
import { LocalFiles } from "./localFiles";
import { db } from "./database";
import type { readLibrary } from "./backup";

const empty = () => ({ covers: 0, shots: 0, issueImages: 0, snapshots: 0, digests: 0, cache: 0, other: 0 });
const encoder = new TextEncoder();
const portable = new Set([
  "savedItems",
  "snapshots",
  "digests",
  "tags",
  "tasks",
  "collections",
  "collectionMemberships",
  "savedViews",
]);

// One contribution per store. A cache touch must never rescan snapshot bodies.
async function contribution(name: string, since: number, database: typeof db, force = false) {
  const sizes = empty();
  let count = 0,
    added = 0,
    estimate = 0,
    originals = 0,
    large = 0;
  if (name === "previews" && !force) {
    sizes.cache = (await new LocalFiles(database).cacheUsage()).bytes;
  } else if (name === "previews") {
    await database.previews.orderBy("[lastAccess+size+id]").eachKey((key) => {
      sizes.cache += (key as [number, number, string])[1];
    });
  } else {
    const roles = new Map<string, Set<string>>();
    if (name === "localFiles")
      await database.fileLinks.each((link) => {
        const group = roles.get(link.fileId) ?? new Set<string>();
        group.add(link.role);
        roles.set(link.fileId, group);
      });
    await database.table(name).each((row) => {
      if (name === "localFiles") {
        const refs = roles.get(row.id);
        sizes[refs?.has("pageShot") ? "shots" : refs?.has("cover") ? "covers" : "issueImages"] += row.size;
        originals += row.size;
        if (row.size >= 10 * 1024 ** 2) large++;
        estimate += row.size + 256;
      }
      if (name === "savedItems") {
        count++;
        if ((row.restoredAt ?? row.createdAt) > since) added++;
      }
      const category = name === "snapshots" || name === "digests" ? name : "other";
      const json = JSON.stringify(row, function (key, value) {
        if (
          typeof value === "string" &&
          (name === "savedItems" || name === "digests") &&
          (key === "siteIcon" || key === "generatedCover" || (key === "image" && value.startsWith("data:")))
        ) {
          const size = encoder.encode(value).byteLength;
          sizes[name === "digests" ? "issueImages" : "covers"] += size;
          estimate += size;
          return undefined;
        }
        if (!(value instanceof Blob)) return value;
        sizes[
          key === "preview" ? "cache" : name === "digests" ? "issueImages" : this === row.pageShot ? "shots" : "covers"
        ] += value.size;
        if (key !== "preview") estimate += value.size;
        return undefined;
      });
      const length = encoder.encode(json).byteLength;
      sizes[category] += length;
      if (portable.has(name)) estimate += length + 1;
    });
  }
  return { name, sizes, count, added, estimate, originals, large };
}
type Part = Awaited<ReturnType<typeof contribution>>;
function combine(parts: Part[]) {
  const sizes = empty();
  let count = 0,
    added = 0,
    estimate = 0,
    originals = 0,
    large = 0;
  for (const p of parts) {
    for (const key of Object.keys(sizes) as (keyof typeof sizes)[]) sizes[key] += p.sizes[key];
    count += p.count;
    added += p.added;
    estimate += p.estimate;
    originals += p.originals;
    large += p.large;
  }
  const byStore = Object.fromEntries(parts.map((p) => [p.name, p.estimate]));
  return {
    byStore,
    sizes,
    count,
    added,
    estimate,
    originals,
    large,
    total: Object.values(sizes).reduce((a, b) => a + b, 0),
  };
}
const stores = (database: typeof db) => database.tables.map((t) => t.name).filter((n) => n !== "originals");
export async function libraryUsage(since = 0, database = db) {
  return database.transaction("r", database.tables, async () =>
    combine(await Promise.all(stores(database).map((n) => contribution(n, since, database, true)))),
  );
}
export function watchUsage(
  since: number,
  update: (value: ReturnType<typeof combine>) => void,
  fail: () => void,
  force = false,
) {
  const names = stores(db);
  const parts = new Map<string, Part>();
  const subscriptions = names.map((name) =>
    liveQuery(() => contribution(name, since, db, force)).subscribe({
      next(part) {
        parts.set(name, part);
        if (parts.size === names.length) update(combine([...parts.values()]));
      },
      error: fail,
    }),
  );
  return () => subscriptions.forEach((s) => s.unsubscribe());
}

// Compare the same ordered keys and edit metadata as the exported snapshot.
// Reading an edition or retrying a background task alone should not trigger a reminder.
type SignatureInput = Pick<
  Awaited<ReturnType<typeof readLibrary>>,
  "savedItems" | "collections" | "collectionMemberships" | "tags" | "savedViews" | "snapshots" | "digests"
>;

export async function currentSignature(database = db) {
  const { savedItems, collections, collectionMemberships, tags, savedViews, snapshots, digests } = database;
  const data = await database.transaction(
    "r",
    [savedItems, collections, collectionMemberships, tags, savedViews, snapshots, digests],
    async () => ({
      savedItems: await savedItems.toArray(),
      collections: await collections.toArray(),
      collectionMemberships: await collectionMemberships.toArray(),
      tags: (await tags.toArray()).map((tag) => ({ ...tag, aliases: [] })),
      savedViews: await savedViews.toArray(),
      snapshots: await snapshots.toArray(),
      digests: await digests.toArray(),
    }),
  );
  return librarySignature(data);
}

export async function librarySignature(library: SignatureInput) {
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

// Original files shared by the library and digests are counted once, under images.
export function backupSizes(usage: ReturnType<typeof combine>, scope: import("./backupService").Scope, preferences = 0) {
  const { byStore, sizes } = usage;
  const collections = (byStore.collections ?? 0) + (byStore.collectionMemberships ?? 0);
  const text = byStore.snapshots ?? 0;
  const digests = sizes.digests;
  const originals = sizes.covers + sizes.shots;
  const base = Math.max(0, usage.estimate - collections - text - digests - originals - sizes.issueImages);
  return { base, collections, text, digests, images: originals + (scope.digests ? sizes.issueImages : 0), preferences };
}

export function scopeEstimate(usage: ReturnType<typeof combine>, scope: import("./backupService").Scope, preferences = 0) {
  const sizes = backupSizes(usage, scope, preferences);
  return (Object.keys(scope) as (keyof typeof scope)[]).reduce((sum, key) => sum + (scope[key] ? sizes[key] : 0), sizes.base);
}
