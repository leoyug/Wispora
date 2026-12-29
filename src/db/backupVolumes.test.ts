import "fake-indexeddb/auto";
import { libraryUsage, scopeEstimate } from "./libraryUsage";
import { it, expect, vi, afterEach } from "vitest";
import { WisporaDatabase } from "./database";
import { InspirationRepository } from "./repository";
import { readLibrary, restoreBackup } from "./backup";
import { createArchive, openArchive } from "./backupArchive";
import { applyScope, fullScope } from "./backupService";
import { splitArchive, joinArchive, backupFile, protectedBackup, volumeSize } from "./backupVolumes";
vi.mock("dompurify", () => ({ default: { sanitize: (html: string) => html } }));
const source = new WisporaDatabase("volumes-source"),
  target = new WisporaDatabase("volumes-target");
afterEach(async () => {
  for (const db of [source, target]) await db.delete({ disableAutoOpen: false });
});
it.each(["", "test password"])("checks the whole set before merging %s", async (password) => {
  const repo = new InspirationRepository(source);
  const collection = await repo.createCollection("Work");
  const tab = { batch: "a", order: 3, group: { key: "a-1", title: "Work", color: "red" } };
  const input = { url: "https://test.example", kind: "website" as const, title: "Saved" };
  const { item } = await repo.createSavedItem(input);
  await repo.createSavedItem({ ...input, title: "Ignore" }, collection.id, tab);
  await repo.createSavedItem(input, collection.id, tab);
  expect(await source.collectionMemberships.count()).toBe(1);
  expect((await source.savedItems.get(item.id))?.title).toBe("Saved");
  const archive = await createArchive(await readLibrary(source), {});
  const parts = await splitArchive(archive, password, 500);
  expect(parts.length).toBeGreaterThan(1);
  await expect(joinArchive(parts.slice(1), password)).rejects.toThrow(/分卷/);
  await expect(joinArchive([parts[1]!, ...parts.slice(1)], password)).rejects.toThrow(/分卷/);
  await expect(joinArchive([new Blob([parts[0]!, "x"]), ...parts.slice(1)], password)).rejects.toThrow(/损坏/);
  if (password) await expect(joinArchive(parts, "wrong")).rejects.toThrow(/密码/);
  expect(await target.savedItems.count()).toBe(0);
  const { file } = await joinArchive(parts.reverse(), password);
  const { backup } = await openArchive(file, true);
  const plan = await restoreBackup(backup, target, "preview");
  expect(plan.added).toBe(1);
  expect(await target.savedItems.count()).toBe(0);
  expect(await restoreBackup(backup, target, plan)).toEqual(plan);
  expect((await target.collectionMemberships.toArray())[0]?.tab).toEqual(tab);
  expect((await restoreBackup(backup, target)).added).toBe(0);
});
it("excludes originals and collections without changing the target collection", async () => {
  const sourceRepo = new InspirationRepository(source);
  const folder = await sourceRepo.createCollection("Exclude");
  const { item } = await sourceRepo.createSavedItem({ kind: "website", url: "https://test.example" }, folder.id);
  await source.savedItems.update(item.id, {
    "cover.blob": new Blob(["original"]),
    siteIcon: "data:image/png;base64,AAAA",
  });
  const local = await new InspirationRepository(target).createCollection("Keep");
  const library = applyScope(await readLibrary(source), {
    ...fullScope,
    images: false,
    text: false,
    collections: false,
  });
  const { backup } = await openArchive(await createArchive(library, {}));
  expect(backup.savedItems[0]?.cover.blob).toBeUndefined();
  expect(backup.savedItems[0]?.siteIcon).toBeUndefined();
  expect((await restoreBackup(backup, target)).added).toBe(1);
  expect(await target.collections.toArray()).toEqual([local]);
});

it.runIf(import.meta.env.WISPORA_LARGE_TEST === "1")(
  "restores a split archive over the old 512 MiB limit",
  async () => {
    const repo = new InspirationRepository(source);
    for (const n of [1, 2, 3]) await repo.createSavedItem({ url: "https://test.example/" + n, kind: "website" });
    const library = await readLibrary(source);
    library.savedItems.forEach((item, i) => {
      item.cover.blob = new Blob([new Uint8Array(172 * 1024 ** 2), String(i)], { type: "image/png" });
    });
    const parts = await splitArchive(await createArchive(library, {}, true));
    expect(parts).toHaveLength(9);
    const { file } = await joinArchive(parts.reverse());
    const { backup } = await openArchive(file, true);
    const plan = await restoreBackup(backup, target, "preview");
    expect(plan.added).toBe(3);
    expect(await restoreBackup(backup, target, plan)).toEqual(plan);
    expect(await target.localFiles.count()).toBe(3);
  },
  120000,
);

it("defaults to one file, including multi-record protected backups", async () => {
  const blob = new Blob([new Uint8Array(volumeSize), "end"]);
  expect(await backupFile(blob, "")).toBe(blob);
  const files = [await backupFile(blob, "example")];
  expect(files).toHaveLength(1);
  expect(await protectedBackup(files[0]!)).toBe(true);
  const { file } = await joinArchive(files, "example");
  expect(file.size).toBe(blob.size);
  expect(await file.slice(-3).text()).toBe("end");
  await expect(joinArchive([files[0]!.slice(0, -1)], "example")).rejects.toThrow();
  await expect(joinArchive(files, "incorrect")).rejects.toThrow();
}, 30000);
it("estimates selected store and image contributions separately", async () => {
  const repo = new InspirationRepository(source);
  const folder = await repo.createCollection("Work");
  const { item } = await repo.createSavedItem({ kind: "website", url: "https://example.org" }, folder.id);
  await source.savedItems.update(item.id, { "cover.blob": new Blob(["sample"]) });
  const usage = await libraryUsage(0, source);
  expect(scopeEstimate(usage, fullScope)).toBe(usage.estimate);
  expect(scopeEstimate(usage, { ...fullScope, images: false })).toBe(usage.estimate - 6);
  expect(scopeEstimate(usage, { ...fullScope, collections: false })).toBeLessThan(usage.estimate);
});

it("preserves explicit exclusions and leaves older backups unspecified", async () => {
  const scope = { ...fullScope, images: false, preferences: false };
  const library = applyScope(await readLibrary(source), scope);
  expect((await openArchive(await createArchive(library, {}, true, scope))).scope).toEqual(scope);
  expect((await openArchive(await createArchive(library, {}))).scope).toBeUndefined();
});
