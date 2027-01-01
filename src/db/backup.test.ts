import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WisporaDatabase } from "./database";
import { InspirationRepository } from "./repository";
import { createBackup, parseBackup, restoreBackup } from "./backup";

vi.mock("dompurify", () => ({ default: { sanitize: (html: string) => html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "") } }));

const names: string[] = [];
function makeDatabase() {
  const name = `wanderland-backup-test-${crypto.randomUUID()}`;
  names.push(name);
  return new WisporaDatabase(name);
}

afterEach(async () => { await Promise.all(names.splice(0).map((name) => Dexie.delete(name))); });

describe("local backup", () => {
  it.each(["wispora-backup", "wanderland-backup"] as const)("restores %s files into the same library", async (format) => {
    const source = makeDatabase();
    const repository = new InspirationRepository(source);
    const { item } = await repository.createSavedItem({ kind: "article", url: "https://example.com/brand", title: "Keep my collection" });
    await repository.toggleArticleRead(item.id);
    const exported = await createBackup(source);
    expect(exported.format).toBe("wispora-backup");
    const target = makeDatabase();
    try {
      const outcome = await restoreBackup(parseBackup({ ...exported, format }), target);
      expect(outcome.added).toBe(1);
      expect((await target.savedItems.toArray())[0]).toMatchObject({ title: "Keep my collection", isRead: true });
    } finally {
      source.close(); target.close();
    }
  });

  it("round-trips items, cover blobs, snapshots and tags without overwriting existing items", async () => {
    const source = makeDatabase();
    const repository = new InspirationRepository(source);
    await repository.initialize();
    const created = await repository.createSavedItem({ kind: "website", url: "https://example.com/page", tags: ["设计"] });
    await source.savedItems.update(created.item.id, { cover: { ...created.item.cover, source: "screenshot", ogImage: "https://example.com/og.jpg", blob: new Blob(["image-bytes"], { type: "image/png" }), isUserSelected: true } });
    await repository.completeCapture(created.item.id, {
      url: "https://example.com/page", canonicalUrl: "https://example.com/page", title: "Original",
      authors: [{name:"Ada",url:"https://example.com/ada"},{name:"Bob"}], byline:"Ada, Bob",
      description: "Description", cleanHtml: "<p>Snapshot</p><script>bad()</script>", cleanText: "Snapshot", completeness: "complete",
    });
    await source.savedItems.update(created.item.id, { siteIconAutoBackground: "dark", siteIconBackgroundOverride: "light" });
    const backup = parseBackup(JSON.parse(JSON.stringify(await createBackup(source))) as unknown);
    expect(backup.savedItems).toHaveLength(1);
    expect(backup.savedItems[0]?.cover.blob).toMatch(/^data:image\/png;base64,/);

    const target = makeDatabase();
    const targetRepository = new InspirationRepository(target);
    await targetRepository.initialize();
    const existing = await targetRepository.createSavedItem({ kind: "article", url: "https://example.com/existing", title: "Keep me" });
    await target.snapshots.add({ id: backup.snapshots[0]!.id, itemId: existing.item.id, capturedAt: 1, title: "Existing snapshot", cleanText: "Keep", cleanHtml: "<p>Keep</p>", captureMethod: "manual-url", completeness: "complete" });
    const first = await restoreBackup(backup, target);
    const second = await restoreBackup(backup, target);
    expect(first).toMatchObject({ added: 1, skipped: 0 });
    expect(second).toMatchObject({ added: 0, skipped: 1, views: 0 });
    expect((await target.savedItems.get(existing.item.id))?.title).toBe("Keep me");
    expect((await target.snapshots.where("itemId").equals(existing.item.id).first())?.cleanText).toBe("Keep");
    const stored = await target.savedItems.where("canonicalUrl").equals("https://example.com/page").first();
    expect(stored?.cover.blob).toBeUndefined();
    expect(stored?.localCover?.id).toHaveLength(64);
    const restored = await targetRepository.getSavedItem(stored!.id);
    expect(restored?.cover).toMatchObject({ source: "screenshot", ogImage: "https://example.com/og.jpg" });
    expect(restored?.cover.blob).toBeInstanceOf(Blob);
    expect(await restored?.cover.blob?.text()).toBe("image-bytes");
    expect(restored?.tagIds).toHaveLength(1);
    expect(restored?.siteIconAutoBackground).toBe("dark");
    expect(restored?.siteIconBackgroundOverride).toBe("light");
    const snapshot = await target.snapshots.where("itemId").equals(restored!.id).first();
    expect(snapshot?.id).toBe(restored?.snapshotId);
    expect(snapshot?.authors).toEqual([{name:"Ada",url:"https://example.com/ada"},{name:"Bob"}]);
    expect(snapshot?.cleanHtml).not.toContain("<script>");
    source.close(); target.close();
  });

  it("rejects an unsupported or broken backup before writing", async () => {
    const target = makeDatabase();
    expect(() => parseBackup({ format: "wanderland-backup", version: 999 })).toThrow("备份格式无效");
    const source = makeDatabase();
    const repository = new InspirationRepository(source);
    await repository.createSavedItem({ kind: "website", url: "https://example.com" });
    const backup = await createBackup(source);
    backup.savedItems[0]!.tagIds = ["missing-tag"];
    expect(() => parseBackup(backup)).toThrow("关联数据无效");
    expect(await target.savedItems.count()).toBe(0);
    source.close(); target.close();
  });

  it.each([true, false])("skips equivalent Sprrrint homepages when source is legacy: %s", async (sourceIsLegacy) => {
    const source = makeDatabase();
    const target = makeDatabase();
    const imported = await new InspirationRepository(source).createSavedItem({ kind: "website", url: "https://sprrrint.com/" });
    const existing = await new InspirationRepository(target).createSavedItem({ kind: "website", url: "https://sprrrint.com/", title: "Keep existing" });
    const [legacy, id] = sourceIsLegacy ? [source, imported.item.id] : [target, existing.item.id];
    await legacy.savedItems.update(id, { canonicalUrl: "https://sprrrint.com/?limit=48" });
    expect(await restoreBackup(parseBackup(await createBackup(source)), target)).toMatchObject({ added: 0, skipped: 1 });
    expect(await target.savedItems.toArray()).toMatchObject([{ id: existing.item.id, title: "Keep existing" }]);
    source.close(); target.close();
  });

  it("links a collection to an existing item when that item is skipped", async () => {
    const source = makeDatabase();
    const target = makeDatabase();
    const sourceRepository = new InspirationRepository(source);
    const targetRepository = new InspirationRepository(target);
    const sourceItem = await sourceRepository.createSavedItem({ kind: "website", url: "https://example.com/shared", title: "From backup" });
    const localItem = await targetRepository.createSavedItem({ kind: "website", url: "https://example.com/shared", title: "Already here" });
    const collection = await sourceRepository.createCollection("共用");
    await sourceRepository.addToCollection(collection.id, sourceItem.item.id);
    const outcome = await restoreBackup(parseBackup(JSON.parse(JSON.stringify(await createBackup(source)))), target);
    expect(outcome).toMatchObject({ added: 0, skipped: 1, collections: 1 });
    expect((await target.savedItems.get(localItem.item.id))?.title).toBe("Already here");
    expect(await target.collectionMemberships.toArray()).toMatchObject([{ itemId: localItem.item.id }]);
    source.close(); target.close();
  });

  it("reads an older backup that has no collections", async () => {
    const source = makeDatabase();
    await new InspirationRepository(source).createSavedItem({ kind: "article", url: "https://example.com/old-backup" });
    const exported = await createBackup(source);
    const { collections: _collections, collectionMemberships: _memberships, ...legacy } = exported;
    expect(() => parseBackup(legacy)).not.toThrow();
    const target = makeDatabase();
    expect(await restoreBackup(parseBackup(legacy), target)).toMatchObject({ added: 1, collections: 0 });
    source.close(); target.close();
  });
});

describe("digest backup", () => {
  it("keeps the historical link after deletion and rejects orphaned links on restore", async () => {
    const { DigestRepository } = await import("./digestRepository");
    const source = makeDatabase();
    const repository = new InspirationRepository(source);
    const old = await repository.createSavedItem({kind:"website",url:"https://example.com/old",title:"Typography examples"});
    await source.savedItems.update(old.item.id,{createdAt:Date.now()-14*86400000});
    const current = await repository.createSavedItem({kind:"article",url:"https://example.org/new",title:"Typography studies"});
    const digest = await new DigestRepository(source).generate("weekly");
    await repository.deleteSavedItem(old.item.id);
    const exported = JSON.parse(JSON.stringify(await createBackup(source)));
    const target = makeDatabase();
    await restoreBackup(parseBackup(exported),target);
    const restored = await target.digests.get(digest.id);
    expect(restored?.retrospective).toMatchObject([{id:old.item.id,connection:{currentId:current.item.id,term:"Typography"}}]);
    exported.digests[0].retrospective[0].connection.currentId="unknown";
    expect(()=>parseBackup(exported)).toThrow();
  });

  it("round-trips saved editions and blobs without replacing existing editions", async () => {
    const { DigestRepository } = await import("./digestRepository");
    const source = makeDatabase();
    const repository = new InspirationRepository(source);
    const created = await repository.createSavedItem({ kind: "website", url: "https://example.com/digest", title: "Saved title" });
    await source.savedItems.update(created.item.id, { cover: {
      ...created.item.cover,
      background: "var(--color-tag-surface)",
      foreground: "var(--color-brand)",
      blob: new Blob(["edition-cover"], { type: "image/png" }),
    } });
    const digests = new DigestRepository(source);
    const digest = await digests.generate("daily");
    const editorial: import("@/src/domain/digestEdition").Editorial = {
      language: "en", length: "standard",
      groups: [{ title: "Reading", items: [{ entryId: created.item.id, level: "title" }] }],
    };
    const generatedCover = "data:image/jpeg;base64,/9j/2Q==";
    await source.digests.update(digest.id, { editorial, generatedCover });
    await digests.markRead(digest.id);
    const exported = parseBackup(JSON.parse(JSON.stringify(await createBackup(source))));
    expect(exported.digests?.[0]?.entries[0]?.cover.blob).toMatch(/^data:image\/png;base64,/);
    const target = makeDatabase();
    await restoreBackup(exported, target);
    const restored = await new DigestRepository(target).get(digest.id);
    expect(restored?.editorial).toEqual(editorial);
    expect(restored?.generatedCover).toBe(generatedCover);
    expect(restored?.readAt).toBeTypeOf("number");
    const currentColors = { background: "var(--color-background-label-emphasis)", foreground: "var(--color-action-primary)" };
    expect((await target.savedItems.get(created.item.id))?.cover).toMatchObject(currentColors);
    expect(restored?.entries[0]?.cover).toMatchObject(currentColors);
    expect(await restored?.entries[0]?.cover.blob?.text()).toBe("edition-cover");
    await target.digests.update(digest.id, { title: "Keep this edition" });
    await restoreBackup(exported, target);
    expect((await target.digests.get(digest.id))?.title).toBe("Keep this edition");
    const { digests: _digests, ...legacy } = exported;
    expect(() => parseBackup(legacy)).not.toThrow();

    const upgraded = makeDatabase();
    const versionEight = new Dexie(upgraded.name);
    versionEight.version(8).stores({ savedItems: "id", digests: "id" });
    await versionEight.table("savedItems").add(await source.savedItems.get(created.item.id));
    await versionEight.table("digests").add(digest);
    versionEight.close();
    try {
      expect((await upgraded.savedItems.get(created.item.id))?.cover).toMatchObject(currentColors);
      expect((await upgraded.digests.get(digest.id))?.entries[0]?.cover).toMatchObject(currentColors);
    } finally {
      upgraded.close();
    }
    source.close(); target.close();
  });
});

it("drops legacy aliases on upgrade and restore while preserving current tags", async () => {
  const db = makeDatabase();
  const target = makeDatabase();
  const previous = new Dexie(db.name);
  previous.version(9).stores({ tags: "id,&normalizedName,usageCount,updatedAt" });
  const tag = { id: "t", name: "界面", normalizedName: "界面", usageCount: 0, createdAt: 1, updatedAt: 1 };
  try {
    await previous.table("tags").add({ ...tag, aliases: ["UI"] });
    previous.close();
    expect(await db.tags.get("t")).toEqual(tag);
    const backup = await createBackup(db);
    expect(backup.tags).toEqual([{ ...tag, aliases: [] }]);
    await restoreBackup(parseBackup({ ...backup, tags: [{ ...tag, aliases: ["UI"] }] }), target);
    expect((await target.tags.toArray())[0]).not.toHaveProperty("aliases");
    const repo = new InspirationRepository(target);
    await repo.createSavedItem({ kind: "website", url: "https://example.org", tags: ["UI"] });
    expect(await target.tags.count()).toBe(2);
  } finally {
    previous.close();
    db.close();
    target.close();
  }
});
