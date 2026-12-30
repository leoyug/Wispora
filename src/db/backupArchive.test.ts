vi.mock("dompurify", () => ({ default: { sanitize: (html: string) => html } }));
import "fake-indexeddb/auto";
import { afterEach, expect, it, vi } from "vitest";
import { BlobReader, ZipReader, BlobWriter, TextReader, ZipWriter } from "@zip.js/zip.js/index-native.js";
import { WisporaDatabase } from "./database";
import { InspirationRepository } from "./repository";
import { createBackup, readLibrary, restoreBackup, PreviewChanged } from "./backup";
import { listFiles, removeOriginals, readOriginal } from "./fileManager";
import { checkLimit, createArchive, openArchive, backupFilename } from "./backupArchive";
import { librarySignature, libraryUsage } from "./libraryUsage";
import { canRestorePreferences, readPreferences, reminderDue, applyPreferences } from "@/src/lib/backupPreferences";

const source = new WisporaDatabase("source");
const target = new WisporaDatabase("target");
afterEach(async () => {
  vi.unstubAllGlobals();
  for (const database of [source, target]) await database.delete({ disableAutoOpen: false });
});

it("round trips binary covers once, with legacy JSON support and a read-only preview", async () => {
  const repo = new InspirationRepository(source);
  const cover = new Blob(["binary"], { type: "image/png" });
  for (const id of ["one", "two"]) {
    const { item } = await repo.createSavedItem({
      kind: "website",
      url: "https://example.org/" + id,
      title: "示例" + id,
    });
    await source.savedItems.update(item.id, { lastOpenedAt: 1234, "cover.blob": cover, "cover.isUserSelected": true });
  }
  const original = await readLibrary(source);
  const file = await createArchive(original, {});
  const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false });
  expect((await reader.getEntries()).filter((e) => e.filename.startsWith("covers/"))).toHaveLength(1);
  await reader.close();
  const { backup } = await openArchive(new File([file], "我的收藏.zip"));
  const plan = await restoreBackup(backup, target, "preview");
  expect(plan.added).toBe(2);
  expect(await target.savedItems.count()).toBe(0);
  expect(await restoreBackup(backup, target, plan)).toEqual(plan);
  const restored = (await readLibrary(target)).savedItems;
  expect(await restored[0]?.cover.blob?.text()).toBe("binary");
  expect((await target.savedItems.toArray())[0]?.lastOpenedAt).toBeUndefined();
  expect(restored[0]?.cover.isUserSelected).toBe(true);
  const old = await openArchive(new Blob([JSON.stringify(await createBackup(source))]));
  expect(await restoreBackup(old.backup, target, "preview")).toMatchObject({ added: 0, skipped: 2 });
  expect((await libraryUsage(0, target)).sizes.covers).toBe(6);
  expect(await librarySignature(original)).not.toBe("empty");
  expect(backupFilename(new Date(2026, 1, 3, 4, 5, 6))).toBe("Wispora-Backup-2026-02-03-040506.zip");
});

it("checks new links, rejects stale previews, and rolls back failed imports", async () => {
  const repo = new InspirationRepository(source);
  const { item } = await repo.createSavedItem({ kind: "website", url: "https://example.org/" });
  const group = await repo.createCollection("设计");
  await repo.addToCollection(group.id, item.id);
  const { backup } = await openArchive(await createArchive(await readLibrary(source), {}));
  const initial = await restoreBackup(backup, target, "preview");
  await new InspirationRepository(target).createSavedItem({ kind: "website", url: item.originalUrl });
  await expect(restoreBackup(backup, target, initial)).rejects.toThrow(PreviewChanged);
  const plan = await restoreBackup(backup, target, "preview");
  expect(plan).toMatchObject({ added: 0, skipped: 1, memberships: 1 });
  await expect(
    restoreBackup(backup, target, plan, async () => {
      throw new Error("storage");
    }),
  ).rejects.toThrow("storage");
  expect(await target.collections.count()).toBe(0);
  await restoreBackup(backup, target, plan);
  expect(await restoreBackup(backup, target, "preview")).toMatchObject({ memberships: 0, collections: 0 });
});

it("rejects damaged, incomplete and future archives", async () => {
  await expect(openArchive(new Blob(["PK bad"]))).rejects.toThrow("损坏");
  for (const version of [1, 2, 3]) {
    const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
    await writer.add("manifest.json", new TextReader(JSON.stringify({ format: "wispora-archive", version })));
    await expect(openArchive(await writer.close())).rejects.toThrow(version <= 2 ? "损坏" : "更新");
  }
});

it("keeps private configuration out and honors local preferences", async () => {
  const data: Record<string, unknown> = {
    "wispora.general": { sort: "oldest", private: "secret" },
    "wanderland.ai.apiKey": "secret",
    "wispora.browse": "secret",
  };
  vi.stubGlobal("browser", {
    runtime: { id: "test" },
    storage: {
      local: {
        get: async (keys: string[]) => Object.fromEntries(keys.filter((k) => k in data).map((k) => [k, data[k]])),
        set: async (values: object) => Object.assign(data, values),
      },
    },
  });
  const prefs = await readPreferences();
  expect(JSON.stringify(prefs)).not.toContain("secret");
  expect(await canRestorePreferences(prefs)).toBe(false);
  delete data["wispora.general"];
  expect(await canRestorePreferences(prefs)).toBe(true);
  await applyPreferences(prefs);
  expect(data["wispora.general"]).toMatchObject({ sort: "oldest" });
});

it("uses calendar months, acknowledgement and the last download", () => {
  const started = new Date(2026, 0, 31).getTime();
  const feb = new Date(2026, 1, 28).getTime();
  expect(reminderDue("monthly", { started }, feb - 1)).toBe(false);
  expect(reminderDue("monthly", { started }, feb)).toBe(true);
  expect(reminderDue("off", { started }, feb)).toBe(false);
  expect(reminderDue("weekly", { started, seen: feb }, feb)).toBe(false);
  expect(reminderDue("fortnightly", { started, last: feb }, feb)).toBe(false);
});

it("counts archived items and detects edits, deletions and empty libraries", async () => {
  const repo = new InspirationRepository(source);
  expect(await librarySignature(await readLibrary(source))).toBe("empty");
  const { item } = await repo.createSavedItem({ kind: "website", url: "https://example.org/archive" });
  const before = await librarySignature(await readLibrary(source));
  await source.savedItems.update(item.id, { archivedAt: Date.now() });
  expect(await librarySignature(await readLibrary(source))).not.toBe(before);
  expect(await libraryUsage(item.createdAt, source)).toMatchObject({ count: 1, added: 0 });
  await source.savedItems.delete(item.id);
  expect(await librarySignature(await readLibrary(source))).toBe("empty");
});

it("restores full screenshots and shared membership without archiving regenerable previews", async () => {
  const repo = new InspirationRepository(source);
  const { item } = await repo.createSavedItem({ kind: "website", url: "https://example.org/long" });
  await repo.savePageShot(item.id, {
    width: 1080,
    height: 7600,
    blob: new Blob(["full"], { type: "image/webp" }),
    preview: new Blob(["thumb"], { type: "image/webp" }),
  });
  const first = await repo.createCollection("设计");
  const second = await repo.createCollection("Web");
  await source.collections.update(first.id, { sidebarIcon: "palette" });
  await repo.addToCollection(first.id, item.id);
  await repo.addToCollection(second.id, item.id);
  const { backup } = await openArchive(await createArchive(await readLibrary(source), {}));
  await restoreBackup(backup, target);
  await restoreBackup(backup, target);
  const shot = (await new InspirationRepository(target).getSavedItem(item.id))?.pageShot;
  expect(shot).toMatchObject({ width: 1080, height: 7600 });
  expect(await shot?.blob.text()).toBe("full");
  expect(await shot?.preview.text()).toBe("full");
  expect(await target.previews.count()).toBe(0);
  expect((await target.collections.get(first.id))?.sidebarIcon).toBe("palette");
  expect(await target.collectionMemberships.toArray()).toEqual(await source.collectionMemberships.toArray());
});

it("preserves pinned order, snapshots and independent editions across ZIP restores", async () => {
  const { DigestRepository } = await import("./digestRepository");
  const repo = new InspirationRepository(source);
  const url = "https://example.org/book";
  const { item } = await repo.createSavedItem({ kind: "article", url, title: "页", tags: ["设计"] });
  await repo.completeCapture(item.id, {
    url,
    canonicalUrl: url,
    title: "页",
    cleanHtml: "<p>正文</p>",
    cleanText: "正文",
    description: "内容",
    completeness: "complete",
  });
  const group = await repo.createCollection("中文");
  await repo.addToCollection(group.id, item.id);
  await source.collections.update(group.id, { pinPosition: 2, position: 1, manualItems: true });
  await source.collectionMemberships.toCollection().modify({ position: 7 });
  const { id } = await new DigestRepository(source).generate("daily");
  const archiveCopy = { title: "纸上的字也会动", names: ["Paper", "Type"] };
  await source.digests.update(id, { archiveCopy });
  const { backup } = await openArchive(await createArchive(await readLibrary(source), {}));
  await restoreBackup(backup, target);
  expect(await target.collections.get(group.id)).toMatchObject({ pinPosition: 2, position: 1, manualItems: true });
  expect(await target.collectionMemberships.toArray()).toMatchObject([{ position: 7 }]);
  expect((await target.snapshots.toArray())[0]?.cleanText).toBe("正文");
  await target.digests.delete(id);
  expect(await restoreBackup(backup, target, "preview")).toMatchObject({ added: 0, digests: 1, memberships: 0 });
  await restoreBackup(backup, target);
  expect((await target.digests.get(id))?.entries[0]?.title).toBe("页");
  expect((await target.digests.get(id))?.archiveCopy).toEqual(archiveCopy);
});

it("rejects a corrupted attachment before preview", async () => {
  const { item } = await new InspirationRepository(source).createSavedItem({
    kind: "website",
    url: "https://example.org/test",
  });
  await source.savedItems.update(item.id, { "cover.blob": new Blob(["unique-test-bytes"]) });
  const file = await createArchive(await readLibrary(source), {});
  const bytes = new Uint8Array(await file.arrayBuffer());
  const index = Buffer.from(bytes).indexOf("unique-test-bytes");
  expect(index).toBeGreaterThan(0);
  bytes[index] = 0;
  await expect(openArchive(new Blob([bytes]))).rejects.toThrow("损坏");
});

it("counts older items newly restored to this library without exporting local merge times", async () => {
  const { item } = await new InspirationRepository(source).createSavedItem({
    kind: "website",
    url: "https://example.org/older",
    title: "旧收藏",
  });
  await source.savedItems.update(item.id, { createdAt: 100 });
  const { backup } = await openArchive(await createArchive(await readLibrary(source), {}));
  await restoreBackup(backup, target);
  expect(await libraryUsage(200, target)).toMatchObject({ added: 1 });
  const restored = await target.savedItems.get(item.id);
  expect(restored?.createdAt).toBe(100);
  expect((await readLibrary(target)).savedItems[0]).not.toHaveProperty("restoredAt");
  await restoreBackup(backup, target);
  expect(await libraryUsage(restored!.restoredAt, target)).toMatchObject({ added: 0 });
});

it("restores a full-page image and OG image, keeping legacy inline previews", async () => {
  const repo = new InspirationRepository(source);
  const { item } = await repo.createSavedItem({ kind: "website", url: "https://example.com/design" });
  const image = "https://example.com/cover.jpg";
  await repo.updateSavedItem(item.id, { coverOgImage: image });
  await repo.savePageShot(item.id, {
    blob: new Blob(["long"], { type: "image/webp" }),
    preview: new Blob(["preview"], { type: "image/webp" }),
    width: 960,
    height: 4200,
  });
  await repo.updateSavedItem(item.id, { coverSource: "screenshot" });
  const archive = await createArchive(await readLibrary(source), {});
  const legacy = new Blob([JSON.stringify(await createBackup(source))]);
  for (const file of [archive, legacy]) {
    const { backup } = await openArchive(file);
    await restoreBackup(backup, target);
    const [saved] = (await readLibrary(target)).savedItems;
    expect(saved?.cover.image).toBe(image);
    expect(saved?.cover.websiteSource).toBe("screenshot");
    expect(saved?.pageShot).toMatchObject({ width: 960, height: 4200 });
    expect(await saved?.pageShot?.blob.text()).toBe("long");
    expect(await saved?.pageShot?.preview.text()).toBe(file === legacy ? "preview" : "long");
    await new InspirationRepository(target).deleteSavedItems([saved!.id]);
  }
});

it("stores generated and shared issue covers once and rolls back file links on failed restore", async () => {
  const { DigestRepository } = await import("./digestRepository");
  const { migrateMedia } = await import("./mediaMigration");
  const repo = new InspirationRepository(source);
  const { item } = await repo.createSavedItem({ kind: "website", url: "https://example.org/generated" });
  const generatedCover = "data:image/jpeg;base64,/9j/2Q==";
  const coverBlob = new Blob([new Uint8Array([255, 216, 255, 217])], { type: "image/jpeg" });
  await repo.updateSavedItem(item.id, { coverBlob });
  const { id } = await new DigestRepository(source).generate("daily");
  await source.digests.update(id, { generatedCover });
  await migrateMedia(source);
  expect((await source.digests.get(id))?.generatedCover).toBeUndefined();
  expect(await source.originals.count()).toBe(1);
  const file = await createArchive(await readLibrary(source), {});
  const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false });
  try {
    expect((await reader.getEntries()).filter((e) => e.filename.startsWith("covers/"))).toHaveLength(1);
  } finally {
    await reader.close();
  }
  const { backup } = await openArchive(file);
  await expect(
    restoreBackup(backup, target, undefined, async () => {
      throw new Error("abort");
    }),
  ).rejects.toThrow("abort");
  expect(await target.fileLinks.count()).toBe(0);
  expect(await target.originals.count()).toBe(0);
  await restoreBackup(backup, target);
  expect(await target.fileLinks.count()).toBe(3);
  expect(await target.originals.count()).toBe(1);
  expect((await new DigestRepository(target).get(id))?.generatedCover).toBe(generatedCover);
  const restoredFiles = await listFiles(target);
  const links = restoredFiles[0]!.links;
  expect(links.filter(link => link.role === "digestCover").map(link => link.digestId)).toEqual([id, id]);
  expect(links.find(link => link.role === "cover")?.itemId).toBe(item.id);
  await removeOriginals(restoredFiles, target);
  expect(await target.fileLinks.count()).toBe(0);
  expect(await target.originals.count()).toBe(0);
  const retained = await new DigestRepository(target).get(id);
  expect(retained?.generatedCover).toBeUndefined();
  expect(retained?.entries).toHaveLength(1);
  expect(retained?.entries[0]?.cover.blob).toBeUndefined();
});

it("accepts v1 ZIP screenshot previews and ignores imported database pointers", async () => {
  const { fileId } = await import("./localFiles");
  const { item } = await new InspirationRepository(source).createSavedItem({
    kind: "website",
    url: "https://example.org/v1",
  });
  const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
  async function attachment(text: string) {
    const blob = new Blob([text]);
    const path = "covers/" + (await fileId(blob));
    await writer.add(path, new BlobReader(blob));
    return { path, type: "image/png" };
  }
  const pageShot = { blob: await attachment("full"), preview: await attachment("thumb"), width: 500, height: 3000 };
  const counts = {
    savedItems: 1,
    digests: 0,
    snapshots: 0,
    tasks: 0,
    tags: 0,
    savedViews: 0,
    collections: 0,
    collectionMemberships: 0,
  };
  await writer.add(
    "manifest.json",
    new TextReader(JSON.stringify({ format: "wispora-archive", version: 1, counts, exportedAt: 1, preferences: {} })),
  );
  await writer.add(
    "savedItems/0.jsonl",
    new TextReader(JSON.stringify({ ...item, pageShot, localCover: { id: "untrusted" } })),
  );
  const { backup } = await openArchive(await writer.close());
  await restoreBackup(backup, target);
  const row = await new InspirationRepository(target).getSavedItem(item.id);
  expect(await row?.pageShot?.preview.text()).toBe("thumb");
  expect(await row?.pageShot?.blob.text()).toBe("full");
  expect(row?.cover.blob).toBeUndefined();
});

it.each([true, false])("accepts the inclusive size boundary and rejects one byte more (legacy %s)", async (legacy) => {
  const limit = (legacy ? 100 : 512) * 1024 ** 2;
  expect(() => checkLimit(limit - 1, 1, legacy)).not.toThrow();
  expect(() => checkLimit(limit, 1, legacy)).not.toThrow();
  expect(() => checkLimit(limit + 1, 1, legacy)).toThrow(/超出/);
  const file = new Blob([legacy ? "{}" : "PK"]);
  Object.defineProperty(file, "size", { value: limit + 1 });
  await expect(openArchive(file)).rejects.toThrow(/超出/);
});

it("rechecks references and frees each shared original once without removing items", async () => {
  const repo = new InspirationRepository(source);
  const blob = new Blob(["original"], { type: "image/png" });
  const shot = { blob, preview: new Blob(["thumb"]), width: 1, height: 1 };
  async function add(id: string) {
    const { item } = await repo.createSavedItem({ kind: "website", url: "https://example.org/" + id, title: id });
    await repo.savePageShot(item.id, shot);
    return item;
  }
  const item = await add("first");
  const stale = await listFiles(source);
  await add("second");
  await expect(removeOriginals(stale, source)).rejects.toThrow("References changed");
  const files = await listFiles(source);
  expect(files).toHaveLength(1);
  expect(files[0]!.links).toHaveLength(2);
  expect(await (await readOriginal(files[0]!, source)).text()).toBe("original");
  expect((await libraryUsage(0, source)).sizes).toMatchObject({ shots: 8, cache: 5 });
  await removeOriginals(files, source);
  expect(await source.savedItems.count()).toBe(2);
  expect(await source.savedItems.get(item.id)).toMatchObject({ title: item.title, originalUrl: item.originalUrl });
  expect((await source.savedItems.get(item.id))?.localShot).toBeUndefined();
  expect(await source.originals.count()).toBe(0);
  expect(await source.previews.count()).toBe(0);
});

it("rejects incomplete local tag records before exporting an unrestorable archive", async () => {
  await new InspirationRepository(source).createSavedItem({
    kind: "website", url: "https://example.org/", tags: ["QA"],
  });
  const library = await readLibrary(source);
  expect(library.tags).toHaveLength(1);
  Reflect.deleteProperty(library.tags[0]!, "usageCount");
  await expect(createArchive(library, {})).rejects.toThrow("本地数据不完整");
});

it("allows an extended archive up to 4 GiB and rejects oversized input before parsing", async () => {
  const limit = 4 * 1024 ** 3;
  expect(() => checkLimit(limit, 1, false, true)).not.toThrow();
  expect(() => checkLimit(limit + 1, 1, false, true)).toThrow(/超出/);
  const file = new Blob(["PK"]);
  Object.defineProperty(file, "size", { value: limit + 1 });
  await expect(openArchive(file, true)).rejects.toThrow(/超出/);
});
