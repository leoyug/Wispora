import "fake-indexeddb/auto";
import { joinedImportTarget, reconcileImport } from "@/src/features/import/importSavedUrls";
import { prefersShot, websiteImage, websiteSource } from "@/src/domain/websiteCover";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import type { SavedItem } from "@/src/domain/inspiration";
import type { PageCapture } from "@/src/capture/types";
import { readRemoteMetadata } from "@/src/capture/readRemoteMetadata";
import { getInspirationPresentation } from "@/src/components/inspiration/getInspirationPresentation";
import { WisporaDatabase } from "./database";
import { InspirationRepository } from "./repository";

const databaseNames: string[] = [];

function createDatabase() {
  const name = `wanderland-test-${crypto.randomUUID()}`;
  databaseNames.push(name);
  return new WisporaDatabase(name);
}

function createCapture(overrides: Partial<PageCapture> = {}): PageCapture {
  return {
    url: "https://example.com/article",
    canonicalUrl: "https://example.com/article",
    title: "A captured article",
    description: "Page description",
    cleanText: "Readable article text",
    cleanHtml: "<article><p>Readable article text</p></article>",
    completeness: "complete",
    favicon: "https://example.com/favicon.ico",
    ...overrides,
  };
}

afterEach(async () => {
  await Promise.all(databaseNames.splice(0).map((name) => Dexie.delete(name)));
});

describe("InspirationRepository", () => {
  it("uses cleaned titles only for articles and keeps manual names on recapture", async () => {
    const db = createDatabase();
    const repo = new InspirationRepository(db);
    const capture = createCapture({title: "Guide | Example", articleTitle: "Guide"});
    for (const kind of ["website", "article"] as const) {
      const {item} = await repo.createSavedItem({kind, url: capture.url});
      await repo.completeCapture(item.id, capture, "manual-url");
      const title = kind === "article" ? "Guide" : "Guide | Example";
      expect((await repo.getSavedItem(item.id))?.title).toBe(title);
      expect((await repo.getSnapshot(item.id))?.title).toBe(title);
      await db.savedItems.update(item.id, {title: "My title"});
      await repo.completeCapture(item.id, capture, "active-tab", true);
      expect((await repo.getSavedItem(item.id))?.title).toBe("My title");
    }
    db.close();
  });

  it("keeps the readable snapshot and cover on a structurally degraded refresh",async()=>{
    const db=createDatabase();
    const repo=new InspirationRepository(db);
    const capture=createCapture({cleanHtml:'<article><p>Readable article text</p><pre>  test()</pre></article>',ogImage:"https://example.com/original.png",authors:[{name:"Ada"}]});
    const {item}=await repo.createSavedItem({kind:"article",url:capture.url,description:"My note"});
    await repo.completeCapture(item.id,capture);
    const previous=await repo.getSnapshot(item.id);
    await repo.completeCapture(item.id,createCapture({title:"Subscribe",ogImage:"https://example.com/avatar.png"}));
    expect(await repo.getSnapshot(item.id)).toEqual(previous);
    expect(await repo.getSavedItem(item.id)).toMatchObject({title:capture.title,description:"My note",cover:{image:capture.ogImage}});
    db.close();
  });
  it("prefills only the matching URL and keeps edits separate across capture kinds", async () => {
    const db = createDatabase();
    const repo = new InspirationRepository(db);
    const url = createCapture().url;
    const website = await repo.createSavedItem({ kind: "website", url, tags: ["Web"] });
    const article = await repo.createSavedItem({ kind: "article", url, title: "Custom", description: "Notes", tags: ["UX"] });
    await db.savedItems.update(article.item.id, { updatedAt: Date.now() + 100 });
    const { matches } = await repo.captureContext(url + "?utm_source=test#intro");
    expect(matches).toEqual([
      { kind: "article", id: article.item.id, description: "Notes", tags: ["UX"] },
      { kind: "website", id: website.item.id, description: "", tags: ["Web"] },
    ]);
    expect((await repo.captureContext(url + "/other")).matches).toEqual([]);
    await expect(repo.updateCapturedItem(article.item.id, { kind: "website", url, tags: [] })).rejects.toThrow();
    await repo.updateCapturedItem(article.item.id, { kind: "article", url, tags: [], description: "" });
    await repo.completeCapture(article.item.id, createCapture(), "active-tab", true);
    expect(await repo.getSavedItem(article.item.id)).toMatchObject({ title: "Custom", description: "", tagIds: [] });
    expect((await repo.captureContext(url)).matches.find(row => row.kind === "website")?.tags).toEqual(["Web"]);
    expect(await db.savedItems.count()).toBe(2);
  });

  it("remembers website overrides across reads and separates preview captures from selection", async () => {
    const db = createDatabase();
    const repo = new InspirationRepository(db);
    const { item } = await repo.createSavedItem({ kind: "website", url: createCapture().url });
    const read = async () => (await new InspirationRepository(db).getSavedItem(item.id))!.cover;
    const blob = new Blob(["sample"], { type: "image/webp" });
    const pageShot = { blob, preview: blob, width: 800, height: 1200 };
    await repo.updateSavedItem(item.id, { pageShot });
    expect(websiteSource(await read())).toBe("default");
    await repo.updateSavedItem(item.id, { coverSource: "screenshot" });
    expect(prefersShot(await read(), false)).toBe(true);
    const og = "https://example.com/image.png";
    await repo.updateSavedItem(item.id, { coverSource: "og", coverOgImage: og });
    expect(prefersShot(await read(), true)).toBe(false);
    expect(websiteImage(await read()).image).toBe(og);
    await repo.updateSavedItem(item.id, { coverSource: "screenshot", pageShot });
    expect(prefersShot(await read(), false)).toBe(true);
    await repo.updateSavedItem(item.id, { coverSource: "upload", coverBlob: blob });
    expect(prefersShot(await read(), true)).toBe(false);
    expect(websiteImage(await read()).blob).toBeTruthy();
    await repo.updateSavedItem(item.id, { coverSource: "default" });
    for (const global of [false, true]) expect(prefersShot(await read(), global)).toBe(global);
    expect(websiteImage(await read()).image).toBe(og);
    expect(websiteImage(await read()).blob).toBeUndefined();
  });

  it("adds and replaces a website screenshot independently of the OG image", async () => {
    const repo = new InspirationRepository(createDatabase());
    const { item } = await repo.createSavedItem({ kind: "website", url: createCapture().url });
    const ogImage = "https://example.com/og.png";
    await repo.completeCapture(item.id, createCapture({ ogImage }));
    for (const text of ["first", "replacement"]) {
      const blob = new Blob([text], { type: "image/webp" });
      await repo.updateSavedItem(item.id, { pageShot: { blob, preview: blob, width: 800, height: 1200 } });
      const saved = await repo.getSavedItem(item.id);
      expect(saved?.cover.image).toBe(ogImage);
      expect(await saved?.pageShot?.blob.text()).toBe(text);
    }
  });

  it("keeps the OG source across local cover changes and isolates manual covers from capture", async () => {
    const database = createDatabase();
    const repo = new InspirationRepository(database);
    const { item } = await repo.createSavedItem({ kind: "article", url: createCapture().url });
    const ogImage = "https://example.com/og.png";
    await repo.completeCapture(item.id, createCapture({ ogImage, articleCover: "https://example.com/article.jpg" }));
    await repo.updateSavedItem(item.id, { coverBlob: new Blob(["shot"]), coverSource: "screenshot" });
    await repo.completeCapture(item.id, createCapture({ ogImage }));
    const shot = (await repo.getSavedItem(item.id))!.cover;
    expect(shot).toMatchObject({ source: "screenshot", ogImage, isUserSelected: true });
    expect(shot.image).toBeUndefined();
    expect(await shot.blob?.text()).toBe("shot");
    await repo.updateSavedItem(item.id, { coverSource: "og", coverOgImage: ogImage });
    const explicit = (await repo.getSavedItem(item.id))!.cover;
    expect(explicit).toMatchObject({ source: "og", image: ogImage, isUserSelected: true });
    expect(explicit.blob).toBeUndefined();
    await repo.updateSavedItem(item.id, { coverSource: "default", coverOgImage: ogImage });
    expect(await repo.refreshArticleCover(item.id, item.canonicalUrl, "https://example.com/other.jpg")).toBe(false);
    expect((await repo.getSavedItem(item.id))!.cover).toMatchObject({ source: "default", image: ogImage, isUserSelected: false });
    database.close();
  });

  it("keeps displayed tag IDs aligned across renames and missing references", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const { item } = await repository.createSavedItem({ kind: "website", url: "https://example.com", tags: ["Design"] });
    const id = item.tagIds[0]!;
    await database.savedItems.update(item.id, { tagIds: ["missing", id] });
    expect((await repository.listLibraryItems())[0]).toMatchObject({ tags: ["Design"], tagIds: [id] });
    await database.tags.update(id, { name: "设计", normalizedName: "设计" });
    expect((await repository.listLibraryItems())[0]).toMatchObject({ tags: ["设计"], tagIds: [id] });
    expect((await database.savedItems.get(item.id))?.tagIds).toEqual(["missing", id]);
  });

  it("distinguishes a missing snapshot from malformed local content", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const { item } = await repository.createSavedItem({ kind: "article", url: createCapture().url });
    expect(await repository.getSnapshot(item.id)).toBeUndefined();
    await repository.completeCapture(item.id, createCapture());
    const snapshot = (await repository.getSnapshot(item.id))!;
    for (const damage of [{ cleanHtml: {} }, { cleanHtml: "  " }, { title: [] }]) {
      await database.snapshots.put({ ...snapshot, ...damage } as typeof snapshot);
      await expect(repository.getSnapshot(item.id)).rejects.toThrow("无法读取本地快照");
    }
    await database.snapshots.put({ ...snapshot, cleanHtml: {} } as typeof snapshot);
    await repository.completeCapture(item.id, createCapture({ cleanHtml: "<p>Recovered</p>" }));
    expect(await repository.getSnapshot(item.id)).toMatchObject({
      id: snapshot.id,
      cleanHtml: "<p>Recovered</p>",
    });
  });

  it("keeps the original title when storage fails and accepts a retry", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const { item } = await repository.createSavedItem({ kind: "article", url: createCapture().url });
    const fail = () => { throw new DOMException("Quota exceeded", "QuotaExceededError"); };
    database.savedItems.hook("updating", fail);
    const edit = { title: "Retried title" };
    await expect(repository.updateSavedItem(item.id, edit)).rejects.toThrow("Quota exceeded");
    database.savedItems.hook("updating").unsubscribe(fail);
    expect((await repository.getSavedItem(item.id))?.title).toBe(item.title);
    await repository.updateSavedItem(item.id, edit);
    expect((await repository.getSavedItem(item.id))?.title).toBe(edit.title);
  });

  it("toggles reading status only for articles and starts reclassified items unread", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const url = "https://example.com/reading";
    const { item } = await repository.createSavedItem({ kind: "article", url });
    expect(item.isRead).toBeUndefined();
    await repository.toggleArticleRead(item.id);
    expect((await repository.getSavedItem(item.id))?.isRead).toBe(true);
    await repository.toggleArticleRead(item.id);
    expect((await repository.getSavedItem(item.id))?.isRead).toBe(false);

    await repository.toggleArticleRead(item.id);
    const edit = { title: item.title, description: "", tags: [] };
    await repository.updateSavedItem(item.id, { ...edit, kind: "website" });
    await repository.toggleArticleRead(item.id);
    expect((await repository.getSavedItem(item.id))?.isRead).toBeUndefined();
    await repository.updateSavedItem(item.id, { ...edit, kind: "article" });
    expect((await repository.getSavedItem(item.id))?.isRead).toBeUndefined();
    database.close();
  });

  it("batches detail visits without overwriting newer activity in another tab", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const { item } = await repository.createSavedItem({ kind: "website", url: "https://example.com/batch" });
    await repository.recordDetailVisits(new Map([[item.id, 200], ["deleted", 180]]));
    await repository.recordDetailVisits(new Map([[item.id, 100]]));
    expect((await repository.getSavedItem(item.id))?.lastOpenedAt).toBe(200);
    expect(await repository.getSavedItem("deleted")).toBeUndefined();
    database.close();
  });

  it("records real detail opens without changing the saved or edited timestamp", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const { item } = await repository.createSavedItem({ kind: "article", url: "https://example.com/recent" });
    expect(item.lastOpenedAt).toBeUndefined();
    await repository.markOpened(item.id);
    const opened = await database.savedItems.get(item.id);
    expect(opened?.lastOpenedAt).toBeGreaterThanOrEqual(item.createdAt);
    expect(opened?.updatedAt).toBe(item.updatedAt);
    database.close();
  });
  it("deduplicates normalized URLs within the same content type", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);

    const first = await repository.createSavedItem({ kind: "website", url: "https://Example.com/work/?utm_source=test#intro" });
    const duplicate = await repository.createSavedItem({ kind: "website", url: "https://example.com/work" });
    const otherKind = await repository.createSavedItem({ kind: "article", url: "https://example.com/work" });

    expect(first.created).toBe(true);
    expect(duplicate).toEqual({ created: false, item: first.item });
    expect(otherKind.created).toBe(true);
    expect(await database.savedItems.count()).toBe(2);
    expect(await database.tasks.count()).toBe(4);
    database.close();
  });

  it("returns the newly created records needed for post-import metadata capture", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    await repository.createSavedItem({ kind: "website", url: "https://example.com/existing" });

    const result = await repository.importWebsiteUrls([
      "https://example.com/existing",
      "https://example.com/new",
      "https://other.example/page",
    ]);

    expect(result).toMatchObject({ added: 2, skipped: 1 });
    expect(result.addedItems.map((item) => item.url)).toEqual([
      "https://example.com/new",
      "https://other.example/page",
    ]);
    expect(result.addedItems.every((item) => item.id.length > 0)).toBe(true);
    expect(new Set(result.addedItems.map((item) => item.id)).size).toBe(2);
    database.close();
  });

  it("undoes a batch import without removing existing items or leaving snapshots and tasks", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const existing = await repository.createSavedItem({ kind: "website", url: "https://example.com/existing" });
    const imported = await repository.importWebsiteUrls([
      "https://example.com/existing",
      "https://example.com/new-one",
      "https://example.com/new-two",
    ]);
    const importedIds = imported.addedItems.map((item) => item.id);
    const firstImportedId = importedIds[0];
    if (!firstImportedId) throw new Error("批量导入未创建收藏项");
    await repository.completeCapture(firstImportedId, createCapture({
      url: "https://example.com/new-one",
      canonicalUrl: "https://example.com/new-one",
    }));

    expect(await repository.deleteSavedItems([...importedIds, firstImportedId])).toBe(2);
    expect(await repository.deleteSavedItems(importedIds)).toBe(0);
    expect((await database.savedItems.toArray()).map((item) => item.id)).toEqual([existing.item.id]);
    expect(await database.snapshots.where("itemId").anyOf(importedIds).count()).toBe(0);
    expect(await database.tasks.where("itemId").anyOf(importedIds).count()).toBe(0);
    expect(await database.tasks.where("itemId").equals(existing.item.id).count()).toBe(2);
    database.close();
  });

  it("imports pasted URLs using the selected content type", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);

    await repository.importUrls("follow", ["https://creator.example/profile", "https://creator.example/blog"]);

    expect((await database.savedItems.toArray()).map((item) => item.kind)).toEqual(["follow", "follow"]);
    database.close();
  });

  it("keeps same-site subpages separate and gives them distinct temporary identities", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    await repository.createSavedItem({ kind: "website", url: "https://example.com/gallery/web-design" });
    await repository.createSavedItem({ kind: "website", url: "https://example.com/gallery/motion-design" });

    const items = await repository.listLibraryItems();
    expect(items).toHaveLength(2);
    expect(new Set(items.map((item) => item.title))).toEqual(new Set(["gallery › motion design", "gallery › web design"]));
    expect(new Set(items.map((item) => item.sourceLabel))).toEqual(new Set([
      "example.com/gallery/motion-design",
      "example.com/gallery/web-design",
    ]));
    database.close();
  });

  it("persists favorite and saved-view state across database instances", async () => {
    const database = createDatabase();
    const name = database.name;
    const repository = new InspirationRepository(database);
    await repository.initialize();
    const created = await repository.createSavedItem({ kind: "article", url: "https://example.com/read" });
    await repository.toggleFavorite(created.item.id);
    const view = await repository.createSavedView({ name: "本周阅读", scope: "article", tags: [] });
    database.close();

    const reopened = new WisporaDatabase(name);
    const reopenedRepository = new InspirationRepository(reopened);
    expect((await reopenedRepository.listLibraryItems())[0]?.isFavorite).toBe(true);
    expect((await reopenedRepository.listLibrarySavedViews()).map((candidate) => candidate.id)).toContain(view.id);
    reopened.close();
  });

  it("persists archive state and allows restoring an item", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const created = await repository.createSavedItem({ kind: "website", url: "https://example.com/archive-me" });

    await repository.setArchived(created.item.id, true);
    expect((await repository.listLibraryItems())[0]?.archivedAt).toEqual(expect.any(Number));

    await repository.setArchived(created.item.id, false);
    expect((await repository.listLibraryItems())[0]?.archivedAt).toBeUndefined();
    database.close();
  });

  it("keeps existing records when upgrading the schema", async () => {
    const name = `wanderland-migration-${crypto.randomUUID()}`;
    databaseNames.push(name);
    const legacy = new Dexie(name);
    legacy.version(1).stores({
      savedItems: "id,&[kind+canonicalUrl],canonicalUrl,kind,isFavorite,aiStatus,createdAt,updatedAt",
      savedViews: "id,isSystem,sortOrder,updatedAt",
    });
    await legacy.open();
    const legacyItem = {
      id: "legacy-item",
      originalUrl: "https://example.com/legacy",
      canonicalUrl: "https://example.com/legacy",
      siteHost: "example.com",
      title: "Legacy",
      description: "",
      cover: { background: "#fff", foreground: "#000", label: "Legacy", motif: "type" },
      kind: "website",
      isFavorite: false,
      aiStatus: "pending",
      createdAt: 100,
      updatedAt: 100,
    };
    await legacy.table("savedItems").add(legacyItem);
    legacy.close();

    const upgraded = new WisporaDatabase(name);
    await upgraded.open();
    const item = await upgraded.savedItems.get("legacy-item") as SavedItem;
    expect(item.title).toBe("Legacy");
    expect(item.tagIds).toEqual([]);
    expect(item.snapshotStatus).toBe("pending");
    expect(await upgraded.snapshots.count()).toBe(0);
    upgraded.close();
  });

  it("stores a clean X article title and lets AI fill a title-only preview", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const url = "https://x.com/example/status/123";
    const { item } = await repository.createSavedItem({ kind: "article", url });
    await repository.completeCapture(item.id, createCapture({
      url,
      canonicalUrl: url,
      title: "Example (@example) on X",
      documentTitle: "(5) X 上的 Example：“How I work with Agents” / X",
      description: "How I work with Agents https://t.co/example",
    }));

    expect(await database.savedItems.get(item.id)).toMatchObject({
      title: "How I work with Agents",
      description: "",
    });
    const [task] = await repository.listRunnableAiTasks();
    await repository.markAiStarted(task!.id);
    await repository.completeAiTask(task!.id, { description: "The article explains how to delegate work to agents.", tags: ["AI"] });
    expect(await database.savedItems.get(item.id)).toMatchObject({
      description: "The article explains how to delegate work to agents.",
      descriptionSource: "ai",
    });
    database.close();
  });

  it("refreshes an existing article cover without replacing the snapshot or a manually selected cover", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const url = "https://example.com/article";
    const { item } = await repository.createSavedItem({ kind: "article", url });
    await repository.completeCapture(item.id, createCapture({ ogImage: "https://example.com/brand.png" }));
    const snapshot = await repository.getSnapshot(item.id);
    const image = "https://example.com/article.webp";
    expect(await repository.refreshArticleCover(item.id, url, image)).toBe(true);
    expect((await repository.getSavedItem(item.id))?.cover.image).toBe(image);
    expect(await repository.getSnapshot(item.id)).toEqual(snapshot);

    await repository.updateSavedItem(item.id, {
      title: "A captured article", description: "Page description", tags: [],
      coverBlob: new Blob(["manual"], { type: "image/png" }),
    });
    expect(await repository.refreshArticleCover(item.id, url, image)).toBe(false);
    expect((await repository.getSavedItem(item.id))?.cover.isUserSelected).toBe(true);
    database.close();
  });

  it("persists a sanitized snapshot and preserves a user description", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const created = await repository.createSavedItem({
      kind: "article",
      url: "https://example.com/article",
      description: "My own note",
      captureMethod: "active-tab",
    });

    await repository.markCaptureStarted(created.item.id);
    await repository.completeCapture(created.item.id, createCapture({ ogImage: "https://example.com/cover.jpg" }));

    const item = await database.savedItems.get(created.item.id);
    const snapshot = await database.snapshots.where("itemId").equals(created.item.id).first();
    const task = await database.tasks.where("itemId").equals(created.item.id).and((candidate) => candidate.type === "capture").first();
    expect(item).toMatchObject({
      title: "A captured article",
      description: "My own note",
      descriptionSource: "user",
      snapshotStatus: "complete",
      siteIcon: "https://example.com/favicon.ico",
    });
    expect(item?.cover.image).toBe("https://example.com/cover.jpg");
    expect(snapshot).toMatchObject({ cleanText: "Readable article text", completeness: "complete", captureMethod: "active-tab" });
    expect(task).toMatchObject({ status: "complete", attempts: 1 });
    database.close();
  });

  it("uses only an Open Graph image as an automatic cover", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const created = await repository.createSavedItem({ kind: "website", url: "https://example.com/work" });

    await repository.completeCapture(created.item.id, createCapture({
      ogImage: undefined,
      favicon: "https://example.com/favicon.ico",
    }));

    const item = await database.savedItems.get(created.item.id);
    expect(item?.cover.image).toBeUndefined();
    expect(item?.cover.blob).toBeUndefined();
    expect(item?.siteIcon).toBe("https://example.com/favicon.ico");
    database.close();
  });

  it("merges a redirect duplicate instead of creating two items", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const canonical = await repository.createSavedItem({ kind: "article", url: "https://example.com/article" });
    const alias = await repository.createSavedItem({ kind: "article", url: "https://example.com/article?edition=feed" });

    const result = await repository.completeCapture(alias.item.id, createCapture({ canonicalUrl: "https://example.com/" }));

    expect(result).toEqual({ itemId: canonical.item.id, mergedDuplicate: true });
    expect(await database.savedItems.count()).toBe(1);
    expect(await database.snapshots.where("itemId").equals(canonical.item.id).count()).toBe(1);
    expect(await database.tasks.where("itemId").equals(alias.item.id).count()).toBe(0);
    database.close();
  });

  it("preserves a complete snapshot when remote metadata merges a redirected alias", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const url = "https://example.com/article/";
    const { item } = await repository.createSavedItem({ kind: "article", url, description: "My notes" });
    await repository.completeCapture(item.id, createCapture({ url, baseUrl: url, ogImage: "https://example.com/cover.jpg" }));
    const previous = await repository.getSnapshot(item.id);
    expect(previous?.completeness).toBe("complete");
    const aliasUrl = "https://short.example/redirect";
    const { item: alias } = await repository.createSavedItem({ kind: "article", url: aliasUrl });
    const metadata = readRemoteMetadata('<title>New page title</title><link rel="canonical" href="/elsewhere">', aliasUrl, url);

    expect(await repository.completeCapture(alias.id, metadata, "manual-url")).toEqual({ itemId: item.id, mergedDuplicate: true });
    expect(await database.savedItems.count()).toBe(1);
    expect(await repository.getSnapshot(item.id)).toEqual(previous);
    expect(await repository.getSavedItem(item.id)).toMatchObject({
      originalUrl: url, title: "New page title", description: "My notes", snapshotStatus: "complete",
      cover: { image: "https://example.com/cover.jpg" },
    });
    expect(await database.tasks.where("itemId").equals(item.id).and((task) => task.type === "capture").first()).toMatchObject({ status: "complete" });
    database.close();
  });

  it("opens the original homepage and detects duplicates against a legacy saved URL", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const legacy = await repository.createSavedItem({ kind: "website", url: "https://sprrrint.com/?limit=48" });
    await database.savedItems.update(legacy.item.id, { canonicalUrl: legacy.item.originalUrl });

    const result = await repository.createSavedItem({ kind: "website", url: "https://sprrrint.com/" });
    expect(result).toMatchObject({ created: false, item: { id: legacy.item.id } });
    expect(await repository.listLibraryItems()).toMatchObject([
      { id: legacy.item.id, url: "https://sprrrint.com/?limit=48", sourceLabel: "sprrrint.com" },
    ]);
    database.close();
  });

  it.each(["article", "website"] as const)("prevents reclassification when the %s record has a legacy URL", async (legacyKind) => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const article = await repository.createSavedItem({ kind: "article", url: "https://sprrrint.com/" });
    const website = await repository.createSavedItem({ kind: "website", url: "https://sprrrint.com/" });
    await database.savedItems.update((legacyKind === "article" ? article : website).item.id, { canonicalUrl: "https://sprrrint.com/?limit=48" });

    await expect(repository.updateSavedItem(article.item.id, { kind: "website" })).rejects.toThrow("该链接已收藏为所选类型");
    expect((await repository.getSavedItem(article.item.id))?.kind).toBe("article");
    expect(await database.savedItems.count()).toBe(2);
    database.close();
  });

  it("keeps the fragment and trailing slash when opening a collection link", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const url = "https://example.com/guide/?utm_source=test#step-3";
    await repository.createSavedItem({ kind: "article", url });
    expect(await repository.listLibraryItems()).toMatchObject([
      { url, canonicalUrl: "https://example.com/guide", sourceLabel: "example.com/guide" },
    ]);
    database.close();
  });

  it("deduplicates multiple trailing slashes against current and legacy keys", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const url = "https://example.com/guide//?id=42";
    const first = await repository.createSavedItem({ kind: "website", url });
    expect(first.item.canonicalUrl).toBe("https://example.com/guide?id=42");
    expect(await repository.createSavedItem({ kind: "website", url })).toMatchObject({ created: false, item: { id: first.item.id } });
    await database.savedItems.update(first.item.id, { canonicalUrl: "https://example.com/guide/?id=42" });
    expect(await repository.createSavedItem({ kind: "website", url })).toMatchObject({ created: false, item: { id: first.item.id } });
    const article = await repository.createSavedItem({ kind: "article", url });
    await expect(repository.updateSavedItem(article.item.id, { kind: "website" })).rejects.toThrow("该链接已收藏为所选类型");
    database.close();
  });

  it("uses the final X address for presentation and the original short link for navigation", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const url = "https://t.co/short";
    const { item } = await repository.createSavedItem({ kind: "article", url });
    await repository.completeCapture(item.id, createCapture({ url: "https://x.com/designer/status/123" }));
    const [article] = await repository.listLibraryItems();
    expect(article?.url).toBe(url);
    expect(getInspirationPresentation(article!).sourceLabel).toBe("@designer");
    database.close();
  });

  it("restores a deleted legacy duplicate with its snapshot and exact URL", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const current = await repository.createSavedItem({ kind: "article", url: "https://example.com/guide" });
    const legacy = await repository.createSavedItem({ kind: "article", url: "https://example.com/legacy" });
    await repository.completeCapture(legacy.item.id, createCapture({
      url: "https://example.com/legacy/", baseUrl: "https://example.com/legacy/",
    }));
    await database.savedItems.update(legacy.item.id, { canonicalUrl: "https://example.com/guide/" });
    const deleted = await repository.deleteSavedItem(legacy.item.id);
    expect(await repository.restoreSavedItem(deleted!)).toBe(true);
    expect(await repository.getSavedItem(current.item.id)).toBeDefined();
    expect(await repository.getSavedItem(legacy.item.id)).toMatchObject({ canonicalUrl: "https://example.com/guide/" });
    expect(await repository.getSnapshot(legacy.item.id)).toMatchObject({
      sourceUrl: "https://example.com/legacy/", baseUrl: "https://example.com/legacy/",
    });
    database.close();
  });

  it("keeps content parameters from the final page when the declared canonical omits them", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const { item } = await repository.createSavedItem({ kind: "article", url: "https://example.com/out" });
    await repository.completeCapture(item.id, createCapture({
      url: "https://example.com/read?id=42&ref=feed",
      canonicalUrl: "https://example.com/read",
    }));

    expect(await repository.listLibraryItems()).toMatchObject([
      { id: item.id, url: "https://example.com/out", canonicalUrl: "https://example.com/read?id=42", sourceLabel: "example.com/read?id=42" },
    ]);
    database.close();
  });

  it("marks interrupted capture tasks and items as failed for manual retry", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const created = await repository.createSavedItem({ kind: "website", url: "https://example.com/work" });
    await repository.markCaptureStarted(created.item.id);

    await repository.recoverInterruptedCaptureTasks();

    expect(await database.savedItems.get(created.item.id)).toMatchObject({ snapshotStatus: "failed" });
    expect(await database.tasks.where("itemId").equals(created.item.id).and((candidate) => candidate.type === "capture").first()).toMatchObject({
      status: "failed",
      attempts: 1,
      lastError: "浏览器后台在采集期间中断，请在来源页面重试。",
    });
    database.close();
  });

  it("updates editable fields, creates reusable tags, and locks a manual cover", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const created = await repository.createSavedItem({ kind: "website", url: "https://example.com/work" });
    const coverBlob = new Blob(["cover"], { type: "image/png" });

    await repository.updateSavedItem(created.item.id, {
      title: "Edited title", description: "Edited description", tags: ["设计", "#前端", "设计"], coverBlob,
    });

    const item = await repository.getSavedItem(created.item.id);
    const tags = await database.tags.toArray();
    expect(item).toMatchObject({ title: "Edited title", description: "Edited description", descriptionSource: "user" });
    expect(item?.cover).toMatchObject({ blob: coverBlob, isUserSelected: true });
    expect(tags.map((tag) => [tag.name, tag.usageCount])).toEqual(expect.arrayContaining([["设计", 1], ["前端", 1]]));
    expect(item?.tagIds).toHaveLength(2);
    database.close();
  });

  it("preserves description and tags added since a title-only edit began", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const { item } = await repository.createSavedItem({ kind: "article", url: "https://example.com/article" });
    await repository.completeCapture(item.id, createCapture());
    await repository.updateSavedItem(item.id, { tags: ["Design"] });

    await repository.updateSavedItem(item.id, { title: "My title" });
    expect(await repository.listLibraryItems()).toMatchObject([
      { title: "My title", description: "Page description", descriptionSource: "page", tags: ["Design"] },
    ]);
    database.close();
  });

  it("keeps an icon correction above auto analysis and clears stale analysis when the icon changes", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const created = await repository.createSavedItem({ kind: "follow", url: "https://example.com/profile" });
    await repository.completeCapture(created.item.id, createCapture({ url: "https://example.com/profile", canonicalUrl: "https://example.com/profile" }));
    await repository.setSiteIconAutoBackground(created.item.id, "https://example.com/favicon.ico", "dark");
    await repository.updateSavedItem(created.item.id, {
      title: "Profile", description: "", tags: [], siteIconBackground: "light",
    });
    expect(await database.savedItems.get(created.item.id)).toMatchObject({
      siteIconAutoBackground: "dark", siteIconBackgroundOverride: "light",
    });

    await repository.completeCapture(created.item.id, createCapture({
      url: "https://example.com/profile", canonicalUrl: "https://example.com/profile", favicon: "https://example.com/new-icon.svg",
    }));
    await repository.setSiteIconAutoBackground(created.item.id, "https://example.com/favicon.ico", "dark");
    const afterChange = await database.savedItems.get(created.item.id);
    expect(afterChange?.siteIconAutoBackground).toBeUndefined();
    expect(afterChange?.siteIconBackgroundOverride).toBe("light");

    await repository.updateSavedItem(created.item.id, {
      title: "Profile", description: "", tags: [], siteIconBackground: "auto",
    });
    expect((await database.savedItems.get(created.item.id))?.siteIconBackgroundOverride).toBeUndefined();
    database.close();
  });

  it("adds selected popup tags without duplicating an existing item", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const first = await repository.createSavedItem({ kind: "website", url: "https://example.com/work", tags: ["设计"] });
    const second = await repository.createSavedItem({ kind: "website", url: "https://example.com/work#top", tags: ["前端"] });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(await database.savedItems.count()).toBe(1);
    expect((await repository.listLibraryItems())[0]?.tags).toEqual(expect.arrayContaining(["设计", "前端"]));
    database.close();
  });

  it("merges colliding tag renames and removes deleted items with their snapshot and task", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const created = await repository.createSavedItem({ kind: "article", url: "https://example.com/article" });
    await repository.updateSavedItem(created.item.id, { title: "Article", description: "", tags: ["UI", "界面"] });
    const tags = await repository.listTags();
    const ui = tags.find((tag) => tag.name === "UI")!;
    const interfaceTag = tags.find((tag) => tag.name === "界面")!;
    expect(await repository.renameTag(ui.id, "界面")).toBe("merged");
    await repository.completeCapture(created.item.id, createCapture());

    expect(await database.tags.get(ui.id)).toBeUndefined();
    expect((await database.savedItems.get(created.item.id))?.tagIds).toEqual([interfaceTag.id]);
    expect(await database.tags.get(interfaceTag.id)).not.toHaveProperty("aliases");
    expect(await repository.renameTag(interfaceTag.id, "界面设计")).toBe("renamed");

    await repository.deleteSavedItem(created.item.id);
    expect(await database.savedItems.count()).toBe(0);
    expect(await database.snapshots.count()).toBe(0);
    expect(await database.tasks.count()).toBe(0);
    database.close();
  });

  it("restores a deleted item with its snapshot and tasks", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const created = await repository.createSavedItem({ kind: "article", url: "https://example.com/undo" });
    await repository.completeCapture(created.item.id, createCapture({ url: "https://example.com/undo", canonicalUrl: "https://example.com/undo" }));

    const deleted = await repository.deleteSavedItem(created.item.id);
    expect(deleted?.item.id).toBe(created.item.id);
    expect(await database.savedItems.get(created.item.id)).toBeUndefined();
    expect(await database.snapshots.where("itemId").equals(created.item.id).count()).toBe(0);

    expect(await repository.restoreSavedItem(deleted!)).toBe(true);
    expect(await database.savedItems.get(created.item.id)).toMatchObject({ canonicalUrl: "https://example.com/undo" });
    expect(await database.snapshots.where("itemId").equals(created.item.id).count()).toBe(1);
    expect(await database.tasks.where("itemId").equals(created.item.id).count()).toBeGreaterThan(0);
    database.close();
  });

  it("applies validated AI output without replacing page descriptions", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const created = await repository.createSavedItem({ kind: "article", url: "https://example.com/article" });
    await repository.completeCapture(created.item.id, createCapture({ description: "Page description" }));
    const task = await database.tasks.where("itemId").equals(created.item.id).and((candidate) => candidate.type === "ai").first();

    await repository.markAiStarted(task!.id);
    await repository.completeAiTask(task!.id, { description: "AI description", tags: ["设计", "前端", "无障碍"] });

    const item = await database.savedItems.get(created.item.id);
    expect(item).toMatchObject({ description: "Page description", descriptionSource: "page", aiStatus: "complete" });
    expect((await repository.listLibraryItems())[0]?.tags).toEqual(expect.arrayContaining(["设计", "前端", "无障碍"]));
    expect(await database.tasks.get(task!.id)).toMatchObject({ status: "complete", attempts: 1 });
    database.close();
  });

  it("never changes tags after the user has edited them", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const created = await repository.createSavedItem({ kind: "website", url: "https://example.com", description: "User description", tags: ["人工标签"] });
    const task = await database.tasks.where("itemId").equals(created.item.id).and((candidate) => candidate.type === "ai").first();

    await repository.markAiStarted(task!.id);
    await repository.completeAiTask(task!.id, { description: "AI description", tags: ["设计", "前端", "工具"] });

    const item = await database.savedItems.get(created.item.id);
    expect(item).toMatchObject({ description: "User description", descriptionSource: "user", aiStatus: "complete" });
    expect((await repository.listLibraryItems())[0]?.tags).toEqual(["人工标签"]);
    database.close();
  });

  it("persists AI failure details and makes interrupted work retryable", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const created = await repository.createSavedItem({ kind: "website", url: "https://example.com" });
    const task = await database.tasks.where("itemId").equals(created.item.id).and((candidate) => candidate.type === "ai").first();
    await repository.markAiStarted(task!.id);

    await repository.recoverInterruptedAiTasks();

    expect(await database.savedItems.get(created.item.id)).toMatchObject({ aiStatus: "failed" });
    expect(await database.tasks.get(task!.id)).toMatchObject({
      status: "failed",
      attempts: 1,
      lastError: "浏览器后台在 AI 处理期间中断，可重试。",
    });
    database.close();
  });

  it("keeps collection membership independent from archive and delete", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const first = await repository.createSavedItem({ kind: "website", url: "https://example.com/one", title: "One" });
    const second = await repository.createSavedItem({ kind: "article", url: "https://example.com/two", title: "Two" });
    const design = await repository.createCollection("设计");
    const reading = await repository.createCollection("阅读");
    await repository.addToCollection(design.id, first.item.id);
    await repository.addToCollection(design.id, first.item.id);
    await repository.addToCollection(reading.id, first.item.id);
    await repository.addToCollection(design.id, second.item.id);
    expect(await database.collectionMemberships.count()).toBe(3);

    await repository.setArchived(first.item.id, true);
    expect(await database.collectionMemberships.where("itemId").equals(first.item.id).count()).toBe(2);
    await repository.setArchived(first.item.id, false);

    await repository.removeFromCollection(reading.id, first.item.id);
    await repository.deleteCollection(design.id);
    expect(await database.savedItems.count()).toBe(2);
    expect(await database.collectionMemberships.count()).toBe(0);

    const kept = await repository.createCollection("保留");
    await repository.addToCollection(kept.id, second.item.id);
    const removed = await repository.createCollection("将删除");
    await repository.addToCollection(removed.id, second.item.id);
    const deleted = await repository.deleteSavedItem(second.item.id);
    expect(deleted?.memberships).toHaveLength(2);
    expect(await database.collectionMemberships.count()).toBe(0);
    await repository.deleteCollection(removed.id);
    expect(await repository.restoreSavedItem(deleted!)).toBe(true);
    const restored = await database.collectionMemberships.toArray();
    expect(restored).toHaveLength(1);
    expect(restored[0]).toMatchObject({ collectionId: kept.id, itemId: second.item.id });
    database.close();
  });

  it("applies only changed memberships and preserves changes from another window", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const item = await repository.createSavedItem({ kind: "article", url: "https://example.com/project" });
    const original = await repository.createCollection("原有");
    const elsewhere = await repository.createCollection("另一窗口添加");
    await repository.addToCollection(original.id, item.item.id);
    await repository.addToCollection(elsewhere.id, item.item.id);

    await repository.updateItemCollections(item.item.id, { addIds: [], removeIds: [original.id], newName: "本次新建" });
    const created = (await repository.listCollections()).find((collection) => collection.name === "本次新建");
    expect(created).toBeDefined();
    const memberships = await database.collectionMemberships.where("itemId").equals(item.item.id).toArray();
    expect(memberships.map((membership) => membership.collectionId).sort()).toEqual([elsewhere.id, created!.id].sort());
    database.close();
  });

  it("does not create a collection if a membership change cannot be saved", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const item = await repository.createSavedItem({ kind: "article", url: "https://example.com/deleted-collection" });
    await expect(repository.updateItemCollections(item.item.id, {
      addIds: ["deleted-collection"], removeIds: [], newName: "本次新建",
    })).rejects.toThrow("灵感集不存在");
    expect(await repository.listCollections()).toEqual([]);
    expect(await database.collectionMemberships.count()).toBe(0);
    database.close();
  });

  it("saves items from a collection into the library and reuses existing links", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const collection = await repository.createCollection("官网参考");
    const existingUrl = "https://example.com/existing";
    const newUrl = "https://example.com/new";
    const existing = await repository.createSavedItem({ kind: "website", url: existingUrl, title: "Original title" });
    const result = await repository.importUrls("website", [newUrl, existingUrl, existingUrl], collection.id);
    expect(result).toMatchObject({ added: 1, skipped: 1, joinedExistingIds: [existing.item.id] });
    expect(await database.savedItems.count()).toBe(2);
    expect(await database.collectionMemberships.where("collectionId").equals(collection.id).count()).toBe(2);
    expect((await repository.getSavedItem(existing.item.id))?.title).toBe("Original title");
    database.close();
  });

  it("does not create a saved item or tasks when the destination collection was removed", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    await expect(repository.createSavedItem({ kind: "website", url: "https://example.com/missing-collection" }, "removed")).rejects.toThrow("灵感集不存在");
    expect(await database.savedItems.count()).toBe(0);
    expect(await database.tasks.count()).toBe(0);
    database.close();
  });

  it("turns a legacy saved view into a manually managed collection", async () => {
    const database = createDatabase();
    const repository = new InspirationRepository(database);
    const match = await repository.createSavedItem({ kind: "website", url: "https://example.com/match", tags: ["设计"] });
    await repository.createSavedItem({ kind: "article", url: "https://example.com/other" });
    const view = await repository.createSavedView({ name: "设计网站", scope: "website", tags: ["设计"] });
    const collection = await repository.migrateSavedViewToCollection(view.id, [match.item.id]);
    expect(await database.savedViews.get(view.id)).toBeUndefined();
    expect(collection.name).toBe("设计网站");
    expect(await database.collectionMemberships.toArray()).toMatchObject([{ collectionId: collection.id, itemId: match.item.id }]);
    database.close();
  });
});

it("persists more than eight generated tags and lists the matching task without overwriting the description", async () => {
  const database = createDatabase();
  try {
    const repository = new InspirationRepository(database);
    const created = await repository.createSavedItem({ kind: "website", url: "https://example.com/", description: "Manual" });
    const [task] = await repository.listRunnableAiTasks();
    const tags = Array.from({ length: 12 }, (_, i) => "tag" + i);
    await repository.markAiStarted(task!.id);
    await repository.completeAiTask(task!.id, { description: "", tags });
    expect((await repository.getSavedItem(created.item.id))?.tagIds).toHaveLength(12);
    expect((await repository.getSavedItem(created.item.id))?.description).toBe("Manual");
    expect(await repository.listAiTaskDetails()).toMatchObject([{ itemId: created.item.id, status: "complete", attempts: 1 }]);
  } finally { database.close(); }
});

describe("0.8.5 batch operations", () => {
  it("joins 12 with 3 existing, retries atomically and only undoes new memberships", async () => {
    const db = createDatabase();
    const repo = new InspirationRepository(db);
    const ids = [];
    for (let i = 0; i < 12; i++) ids.push((await repo.createSavedItem({kind:"website", url:"https://example.org/"+i})).item.id);
    const folder = await repo.createCollection("A");
    for (const id of ids.slice(0,3)) await repo.addToCollection(folder.id,id);
    const action = {kind:"join" as const, collections:[folder.id], name:""};
    await expect(repo.batch(ids,{...action,collections:[folder.id,"missing"],name:"B"})).rejects.toThrow();
    expect(await repo.listCollections()).toHaveLength(1);
    const result = await repo.batch(ids,action);
    expect(result).toMatchObject({changed:9, skipped:3});
    expect((await repo.batch(ids,action)).changed).toBe(0);
    await result.undo();
    expect(await repo.listMemberships()).toHaveLength(3);
    expect(await repo.listLibraryItems()).toHaveLength(12);
    const joined = await repo.batch(ids,{...action,name:"B"});
    expect(joined.changed).toBe(21);
    await joined.undo();
    expect(await repo.listMemberships()).toHaveLength(3);
  });

  it("preserves independent order and pinning across restart, backup, removal and delete undo", async () => {
    const {createBackup,restoreBackup,parseBackup} = await import("./backup");
    const db = createDatabase();
    const repo = new InspirationRepository(db);
    const a = (await repo.createSavedItem({kind:"website",url:"https://example.org"})).item.id;
    const b = (await repo.createSavedItem({kind:"article",url:"https://example.org/b"})).item.id;
    const x = (await repo.createCollection("X")).id;
    const y = (await repo.createCollection("Y")).id;
    await repo.batch([a,b],{kind:"join",collections:[x,y],name:""});
    await repo.setCollectionIcon(x, "layers");
    await repo.setPinned(x,true);
    await repo.setPinned(x,false);
    await repo.setPinned(x,true);
    await repo.setCollectionIcon(y, "camera");
    await repo.setCollectionIcon(y, undefined);
    expect((await db.collections.get(y))?.sidebarIcon).toBeUndefined();
    await repo.setPinned(y,true);
    await repo.saveOrder("pins",[y,x]);
    await repo.saveOrder("overview",[x,y]);
    await repo.saveOrder({collectionId:x},[a,b]);
    await repo.saveOrder({collectionId:y},[b,a]);
    db.close();
    await db.open();
    const restored = createDatabase();
    await restoreBackup(parseBackup(await createBackup(db)),restored);
    expect(await restored.collections.get(x)).toMatchObject({pinPosition:1,position:0,manualItems:true,sidebarIcon:"layers"});
    expect((await restored.collectionMemberships.where("itemId").equals(a).toArray()).map(r=>r.position).sort()).toEqual([0,1]);
    const removed = await repo.batch([a,b],{kind:"remove",collectionId:x});
    expect((await repo.listMemberships()).every(row=>row.collectionId===y)).toBe(true);
    await removed.undo();
    await repo.batch([a],{kind:"tags",names:["A"]});
    const tagged = await repo.batch([a,b],{kind:"tags",names:["A","B"]});
    await tagged.undo();
    expect((await db.savedItems.get(a))?.tagIds).toHaveLength(1);
    expect((await db.savedItems.get(b))?.tagIds).toHaveLength(0);
    expect((await repo.batch([a,b],{kind:"read",value:true})).changed).toBe(1);
    const deleted = await repo.batch([a,b],{kind:"delete"});
    expect(await repo.listMemberships()).toHaveLength(0);
    await deleted.undo();
    expect(await repo.listMemberships()).toHaveLength(4);
  });
});

it("releases merged names for independent batch and manual tags", async () => {
  const db = createDatabase();
  const repo = new InspirationRepository(db);
  const a = (await repo.createSavedItem({ kind: "website", url: "https://example.org/a", tags: ["UI", "界面"] })).item.id;
  const b = (await repo.createSavedItem({ kind: "website", url: "https://example.org/b" })).item.id;
  const source = (await repo.listTags()).find(tag => tag.name === "UI")!;
  await repo.renameTag(source.id, "界面");
  const target = (await repo.listTags())[0]!;
  expect((await repo.getAiAnalysisInput(a))?.existingTags).toEqual(["界面"]);
  const result = await repo.batch([a, b], { kind: "tags", names: ["#ＵＩ", "UI", "界面"] });
  const fresh = (await repo.listTags()).find(tag => tag.name === "UI")!;
  expect([source.id, target.id]).not.toContain(fresh.id);
  expect(result.changed).toBe(2);
  expect((await db.savedItems.get(b))?.tagIds).toEqual([fresh.id, target.id]);
  expect((await db.tags.get(target.id))?.usageCount).toBe(2);
  await result.undo();
  expect((await db.savedItems.get(a))?.tagIds).toEqual([target.id]);
  expect((await db.savedItems.get(b))?.tagIds).toEqual([]);
  await repo.updateSavedItem(b, { tags: ["UI"] });
  expect((await db.savedItems.get(b))?.tagIds).toEqual([fresh.id]);
  expect(await db.tags.count()).toBe(2);
  await repo.renameTag(fresh.id, "UX");
  await repo.updateSavedItem(a, { tags: ["界面", "UI"] });
  expect((await repo.listTags()).find(tag => tag.name === "UI")!.id).not.toBe(fresh.id);
  db.close();
});

it.each([true, false])("counts only transferred memberships after redirects (already joined: %s)", async (alreadyJoined) => {
  const db = createDatabase();
  const repo = new InspirationRepository(db);
  const folder = await repo.createCollection("Folder");
  const url = "https://example.com/target";
  const { item } = await repo.createSavedItem({ kind: "website", url }, alreadyJoined ? folder.id : undefined);
  const original = await db.collectionMemberships.toArray();
  const imported = await repo.importUrls("website", ["https://example.com/s1", "https://example.com/s2", "https://example.com/new"], folder.id);
  const captures = [];
  for (const entry of imported.addedItems) {
    const target = entry.url.endsWith("/new") ? entry.url : url;
    const completed = await repo.completeCapture(entry.id, createCapture({ url: target, canonicalUrl: target }), "import");
    captures.push({ ...completed, ok: true as const, created: false, title: "Test", completeness: "complete" as const });
  }
  expect(joinedImportTarget(captures[0]!, folder.id)).toEqual(alreadyJoined ? null : { id: item.id, title: "Test" });
  expect(joinedImportTarget(captures[0]!, "other")).toBeNull();
  expect(joinedImportTarget(captures[1]!, folder.id)).toBeNull();
  const result = reconcileImport(imported, captures, folder.id);
  expect(result.addedItems).toEqual([imported.addedItems[2]]);
  expect(result.added).toBe(1);
  expect(result.skipped).toBe(alreadyJoined ? 2 : 1);
  expect(result.joinedExistingIds ?? []).toEqual(alreadyJoined ? [] : [item.id]);
  for (const id of result.joinedExistingIds ?? []) await repo.removeFromCollection(folder.id, id);
  await repo.deleteSavedItems(result.addedItems.map(row => row.id));
  expect(await db.collectionMemberships.toArray()).toEqual(original);
  expect(await db.savedItems.toCollection().primaryKeys()).toEqual([item.id]);
  db.close();
});

it("restores the original middle membership when undoing a single removal", async () => {
  const db = createDatabase();
  const repo = new InspirationRepository(db);
  const collectionId = (await repo.createCollection("Manual")).id;
  const { addedItems } = await repo.importUrls("website", ["a", "b", "c"].map(key => "https://example.org/" + key), collectionId);
  await repo.saveOrder({ collectionId }, addedItems.map(row => row.id));
  const original = await repo.listMemberships();
  const middle = original.find(row => row.position === 1)!;
  const removal = await repo.batch([middle.itemId], { kind: "remove", collectionId });
  expect(await db.collectionMemberships.get(middle.id)).toBeUndefined();
  await removal.undo();
  expect(await repo.listMemberships()).toEqual(original);
  db.close();
});

it("restores the same tag in place after rename, name reuse and concurrent additions", async () => {
  const db = createDatabase();
  const repo = new InspirationRepository(db);
  const { item } = await repo.createSavedItem({ kind: "website", url: "https://example.org/tags", tags: ["A", "B", "C"] });
  const ids = async () => (await db.savedItems.get(item.id))!.tagIds;
  const original = await ids();
  const middle = original[1]!;
  const removal = await repo.removeItemTag(item.id, middle);
  expect((await db.tags.get(middle))?.usageCount).toBe(0);
  await repo.renameTag(middle, "Renamed");
  await repo.batch([item.id], { kind: "tags", names: ["B", "D"] });
  const additions = (await ids()).slice(2);
  expect(additions).not.toContain(middle);
  await removal.undo();
  await removal.undo();
  expect(await ids()).toEqual([...original, ...additions]);
  expect((await db.tags.get(middle))?.usageCount).toBe(1);
  const second = await repo.removeItemTag(item.id, middle);
  await repo.deleteTag(middle);
  await expect(second.undo()).rejects.toThrow("标签不存在");
  expect((await repo.listTags()).some(tag => tag.name === "Renamed")).toBe(false);
  db.close();
});

it("imports metadata only on new records and rolls back incomplete bookmark batches", async () => {
  const repository = new InspirationRepository(createDatabase());
  const record = { kind: "website" as const, url: "https://example.org/", title: "Original", description: "Text", tags: ["design"], favorite: true };
  const result = await repository.importBookmarks([record, { ...record, url: record.url + "?utm_source=x", title: "Duplicate", tags: ["other"] }]);
  expect(result).toMatchObject({ added: 1, skipped: 1 });
  expect(await repository.listLibraryItems()).toMatchObject([{ title: "Original", tags: ["design"], description: "Text", isFavorite: true }]);
  await expect(repository.importBookmarks([{ ...record, kind: "article" }, { ...record, url: "invalid" }])).rejects.toThrow();
  expect(await repository.listLibraryItems()).toHaveLength(1);
});

it("creates a sidebar collection first without pinning ordinary collections", async () => {
  const repo = new InspirationRepository(createDatabase());
  const ordinary = await repo.createCollection("Ordinary");
  const a = await repo.createPinnedCollection("First");
  const b = await repo.createPinnedCollection("Second");
  const rows = await repo.listCollections();
  expect(rows.find(row => row.id === ordinary.id)?.pinPosition).toBeUndefined();
  expect(rows.find(row => row.id === a)?.pinPosition).toBe(1);
  expect(rows.find(row => row.id === b)?.pinPosition).toBe(0);
});

it("retains the last good article, translation and status across incomplete, failed and interrupted refreshes", async () => {
  const db = createDatabase();
  const repo = new InspirationRepository(db);
  const capture = createCapture({ cleanHtml: '<p>Readable article text</p><img src="/a"><img src="/b"><pre>code</pre>', authors: [{ name: "Ada" }] });
  const { item } = await repo.createSavedItem({ kind: "article", url: capture.url });
  await repo.completeCapture(item.id, capture);
  const saved = (await repo.getSnapshot(item.id))!;
  await repo.saveTranslation(saved, { language: "en-US", service: "test", source: "test", parts: ["cached"], total: 1 });
  const previous = await repo.getSnapshot(item.id);
  await db.savedItems.update(item.id, { title: "Personal title" });
  await repo.completeCapture(item.id, { ...capture, cleanHtml: capture.cleanHtml.replace('<img src="/b">', '') });
  expect(await repo.getSnapshot(item.id)).toEqual(previous);
  await repo.markCaptureStarted(item.id);
  await repo.failCapture(item.id, "offline");
  expect((await repo.getSavedItem(item.id))?.snapshotStatus).toBe("complete");
  await repo.markCaptureStarted(item.id);
  await repo.recoverInterruptedCaptureTasks();
  expect(await repo.getSavedItem(item.id)).toMatchObject({ title: "Personal title", snapshotStatus: "complete" });
  await repo.completeCapture(item.id, capture);
  expect(await repo.getSnapshot(item.id)).toEqual(previous);
  await repo.completeCapture(item.id, { ...capture, cleanHtml: capture.cleanHtml + "<p>New</p>", cleanText: capture.cleanText + " New" });
  expect((await repo.getSnapshot(item.id))?.translation).toBeUndefined();
  expect((await repo.getSavedItem(item.id))?.title).toBe("Personal title");
  db.close();
});
