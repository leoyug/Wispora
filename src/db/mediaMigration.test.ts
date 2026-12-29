import "fake-indexeddb/auto";
import { afterEach, expect, it, vi } from "vitest";
import { WisporaDatabase } from "./database";
import { MediaStore } from "./mediaStore";
import { migrateMedia, migrateMediaBatch } from "./mediaMigration";
import { InspirationRepository } from "./repository";
import { DigestRepository } from "./digestRepository";
import { readLibrary } from "./backup";

const db = new WisporaDatabase(crypto.randomUUID());
const repo = new InspirationRepository(db);
const issues = new DigestRepository(db);
const cover = new Blob(["shared"], { type: "image/png" });
const shot = { width: 800, height: 7200, blob: new Blob(["long"]), preview: new Blob(["small"]) };

afterEach(async () => {
  vi.restoreAllMocks();
  await db.delete({ disableAutoOpen: false });
});

async function legacy(name: string) {
  const { item } = await repo.createSavedItem({ kind: "website", url: "https://example.org/" + name });
  await db.savedItems.update(item.id, { "cover.blob": cover, "cover.isUserSelected": true, pageShot: shot });
  return item.id;
}

it("resumes a mixed library across reopen, migrates issue images, and preserves independent links", async () => {
  const ids = [await legacy("a"), await legacy("b")].sort();
  const issue = await issues.generate("daily");
  // Recreate the inline representation used by v11.
  await db.digests.put(issue);
  await db.fileLinks.clear();
  await db.originals.clear();
  await db.localFiles.clear();
  await migrateMediaBatch(db, 1);
  expect((await db.savedItems.get(ids[0]!))?.pageShot).toBeUndefined();
  expect((await db.savedItems.get(ids[1]!))?.pageShot).toBeDefined();
  db.close();
  await db.open();
  const mixed = await readLibrary(db);
  for (const row of mixed.savedItems) {
    expect(await row.cover.blob?.text()).toBe("shared");
    expect(await row.pageShot?.blob.text()).toBe("long");
    expect(row).not.toHaveProperty("localShot");
  }
  await Promise.all([migrateMedia(db), migrateMedia(db)]);
  await migrateMedia(db);
  expect(await db.originals.count()).toBe(2);
  expect(await db.migrationProgress.get("savedItems")).toMatchObject({ migrated: 2, done: true });
  expect(await db.migrationProgress.get("digests")).toMatchObject({ migrated: 1, done: true });
  expect((await db.digests.get(issue.id))?.entries[0]?.cover.blob).toBeUndefined();
  await repo.deleteSavedItems(ids);
  expect(await db.originals.count()).toBe(1);
  expect(await db.previews.count()).toBe(0);
  expect(await (await issues.get(issue.id))?.entries[0]?.cover.blob?.text()).toBe("shared");
});

it.each(["quota", "corruption"])("keeps old bytes and checkpoint on %s and retries", async failure => {
  const id = await legacy(failure);
  if (failure === "quota") {
    vi.spyOn(db.previews, "add").mockImplementationOnce(() => { throw new DOMException("full", "QuotaExceededError"); });
  } else {
    db.originals.hook("creating", corrupt);
  }
  function corrupt(_key: unknown, row: { blob: Blob }) { row.blob = new Blob(["wrong"]); }
  try {
    await expect(migrateMediaBatch(db)).rejects.toThrow(failure === "quota" ? "full" : "verification");
  } finally {
    db.originals.hook("creating").unsubscribe(corrupt);
  }
  expect(await db.migrationProgress.count()).toBe(0);
  expect(await db.fileLinks.count()).toBe(0);
  expect(await db.originals.count()).toBe(0);
  const row = await db.savedItems.get(id);
  expect(await row?.cover.blob?.text()).toBe("shared");
  expect(await row?.pageShot?.blob.text()).toBe("long");
  await migrateMedia(db);
  expect(await (await repo.getSavedItem(id))?.pageShot?.preview.text()).toBe("small");
});

it("keeps archived media, survives cache eviction, undo and replacement", async () => {
  const id = await legacy("undo");
  await migrateMedia(db);
  await repo.batch([id], { kind: "archive" });
  expect(await db.fileLinks.count()).toBe(2);
  await new MediaStore(db).trimCache(0);
  expect(await (await repo.getSavedItem(id))?.pageShot?.blob.text()).toBe("long");
  const deleted = await repo.deleteSavedItem(id);
  expect(await db.originals.count()).toBe(0);
  await repo.restoreSavedItem(deleted!);
  await repo.updateSavedItem(id, { coverOgImage: "https://example.org/cover.png" });
  expect(await db.originals.count()).toBe(1);
  await repo.savePageShot(id, { ...shot, blob: cover });
  expect(await db.originals.count()).toBe(1);
  expect(await (await repo.getSavedItem(id))?.pageShot?.blob.text()).toBe("shared");
});
