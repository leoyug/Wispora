import "fake-indexeddb/auto";
import { afterEach, expect, it, vi } from "vitest";
import { defaultPolicy, limits, maxBytes } from "@/src/lib/cachePreferences";
import { WisporaDatabase } from "./database";
import { LocalFiles } from "./localFiles";
import { clearPreviews, loadImage, resumePreviews, segmentHeight } from "./previewCache";
import { InspirationRepository } from "./repository";
import { DigestRepository } from "./digestRepository";
import { indexSnapshotText } from "./mediaMigration";
import { currentSignature, librarySignature } from "./libraryUsage";
import { readLibrary } from "./backup";

const db = new WisporaDatabase(crypto.randomUUID());
const repo = new InspirationRepository(db);
const files = new LocalFiles(db);
const original = new Blob(["source"]);
const request = (id: string, width: number) => ({ id, width, kind: "cover" as const });
function mockImages() {
  const close = vi.fn();
  const decode = vi.fn(async () => ({ width: 1600, height: 4100, close }));
  const draws: number[][] = [];
  vi.stubGlobal("createImageBitmap", decode);
  vi.stubGlobal("OffscreenCanvas", class {
    constructor(public width: number, public height: number) {}
    getContext() { return { drawImage: (_: unknown, ...rect: number[]) => draws.push(rect) }; }
    async convertToBlob() { return new Blob([String(this.width)]); }
  });
  return { close, decode, draws };
}
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await db.delete({ disableAutoOpen: false });
});

it("keeps list, search text, issue summaries and backup reminders independent of originals", async () => {
  const { item } = await repo.createSavedItem({ kind: "website", url: "https://example.com/", tags: ["Design"] });
  await repo.updateSavedItem(item.id, { coverBlob: original, pageShot: { blob: original, preview: original, width: 100, height: 4000 } });
  await db.snapshots.add({ id: "s", title: "Example", itemId: item.id, capturedAt: 2, cleanText: "search phrase".padEnd(550, ".") + "needle", cleanHtml: "<p>search phrase</p>", captureMethod: "active-tab", completeness: "complete" });
  await indexSnapshotText(db);
  const issues = new DigestRepository(db);
  const issue = await issues.generate("daily");
  expect(await issue.entries[0]?.cover.blob?.text()).toBe("source");
  const signature = await librarySignature(await readLibrary(db));
  const read = vi.spyOn(db.originals, "get");
  const html = vi.spyOn(db.snapshots, "toArray");
  const [row] = await repo.listLibraryItems();
  expect(row?.snapshotText).toHaveLength(540);
  expect((await repo.listLibraryItems(true))[0]?.snapshotText).toContain("needle");
  expect(html).not.toHaveBeenCalled();
  expect(row?.cover.blob).toBeUndefined();
  expect(row?.pageShot).toBeUndefined();
  expect(row?.localShot?.id).toHaveLength(64);
  expect((await issues.summaries())[0]?.entries[0]?.cover.fileId).toBe(row?.localShot?.id);
  expect(await currentSignature(db)).toBe(signature);
  expect(read).not.toHaveBeenCalled();
});

it("uses the configured binary byte limits, including disabled and unlimited", () => {
  expect(maxBytes(defaultPolicy)).toBe(500 * 1024 ** 2);
  expect(limits.map(limit => maxBytes({ automatic: true, limit }) / 1024 ** 2)).toEqual([200, 500, 1024, 2048, Infinity]);
  expect(maxBytes({ ...defaultPolicy, automatic: false })).toBe(Infinity);
});

it("caches each requested width, touches hits, evicts the least recently used and rebuilds offline", async () => {
  const id = (await files.replace("owner", "cover", original))!;
  const { decode, close } = mockImages();
  let now = 1000;
  vi.spyOn(Date, "now").mockImplementation(() => ++now);
  for (const width of [160, 240, 800, 160]) expect(await (await loadImage(db, request(id, width))).text()).toBe(String(width));
  expect(decode).toHaveBeenCalledTimes(3);
  expect((await files.cacheUsage()).bytes).toBe(9);
  await files.trimCache(6);
  expect((await db.previews.toArray()).map(p => p.id)).not.toContain("cover:" + id + ":240:0");
  await clearPreviews(db);
  expect((await files.cacheUsage()).bytes).toBe(0);
  expect(await (await loadImage(db, request(id, 160))).text()).toBe("160");
  expect(close).toHaveBeenCalledTimes(4);
  expect(await (await files.read("owner", "cover"))?.text()).toBe("source");
});

it("resumes at the first missing strip, handles the short last strip and closes the decoder", async () => {
  const id = (await files.replace("owner", "pageShot", original))!;
  await db.previewJobs.add({ id, height: 4100, next: segmentHeight });
  db.close();
  await db.open();
  const { draws, close } = mockImages();
  await resumePreviews(db);
  expect(draws.map(d => [d[1], d[3]])).toEqual([[1536, 1536], [3072, 1028]]);
  expect(close).toHaveBeenCalledOnce();
  await clearPreviews(db);
  await loadImage(db, { id, kind: "segment", top: 3072, sourceWidth: 1600, stripHeight: 1028 });
  expect(createImageBitmap).toHaveBeenLastCalledWith(expect.any(Blob), 0, 3072, 1600, 1028);
  expect(await db.previewJobs.count()).toBe(0);
  await files.replace("owner", "pageShot");
  expect((await files.cacheUsage()).bytes).toBe(0);
});

it("abandons queued requests and prevents a concurrent clear from resurrecting previews", async () => {
  const id = (await files.replace("owner", "cover", original))!;
  const { decode, close } = mockImages();
  decode.mockImplementationOnce(async () => {
    await clearPreviews(db);
    return { width: 1000, height: 1000, close };
  });
  const controller = new AbortController();
  const first = loadImage(db, request(id, 240));
  const second = loadImage(db, request(id, 800), controller.signal);
  controller.abort();
  await first;
  await expect(second).rejects.toMatchObject({ name: "AbortError" });
  expect(decode).toHaveBeenCalledOnce();
  expect(await db.previews.count()).toBe(0);
});

it("manual cleanup preserves notes, snapshots, shared originals and collection links", async () => {
  const { item } = await repo.createSavedItem({ kind: "website", url: "https://example.org/keep" });
  await repo.updateSavedItem(item.id, {
    description: "Handwritten note", tags: ["Design"], coverBlob: original,
    pageShot: { blob: original, preview: new Blob(["thumb"]), width: 800, height: 6000 },
  });
  const folder = await repo.createCollection("Bookmarks");
  await repo.addToCollection(folder.id, item.id);
  await db.snapshots.add({ id: "keep", title: "Keep", itemId: item.id, capturedAt: 1, cleanText: "text", cleanHtml: "<p>text</p>", captureMethod: "active-tab", completeness: "complete" });
  const before = await readLibrary(db, false);
  const links = await db.fileLinks.toArray();
  expect(await db.previews.count()).toBe(1);
  expect(await db.previewJobs.count()).toBe(1);
  await clearPreviews(db);
  expect(await db.previews.count()).toBe(0);
  expect(await db.previewJobs.count()).toBe(0);
  expect(await db.fileLinks.toArray()).toEqual(links);
  const after = await readLibrary(db, false);
  expect({ ...after, exportedAt: 0 }).toEqual({ ...before, exportedAt: 0 });
  expect(await after.savedItems[0]?.pageShot?.blob.text()).toBe("source");
});
