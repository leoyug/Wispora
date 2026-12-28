import { defaultDigestOptions } from "@/src/domain/digestOptions";
import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import { buildDigest, digestPeriod, localDateKey } from "@/src/domain/digest";
import type { LibraryItem } from "@/src/domain/inspiration";
import { WisporaDatabase } from "./database";
import { InspirationRepository } from "./repository";
import { DigestRepository } from "./digestRepository";

const names: string[] = [];
function database() { const name = `digest-test-${crypto.randomUUID()}`; names.push(name); return new WisporaDatabase(name); }
const date = (day: number, hour = 12) => new Date(2026, 8, day, hour).getTime();
function item(id: string, day: number, overrides: Partial<LibraryItem> = {}): LibraryItem {
  return { id, kind: "website", title: id, siteHost: "example.com", description: `Description of ${id}`, originalUrl: `https://example.com/${id}`, canonicalUrl: `https://example.com/${id}`, url: `https://example.com/${id}`, sourceLabel: "example.com", tags: ["设计"], tagIds: [], isFavorite: false, aiStatus: "complete", snapshotStatus: "pending", savedAt: "", snapshotText: "", createdAt: date(day), updatedAt: date(day), cover: { background: "var(--color-surface)", foreground: "var(--color-ink)", label: "", motif: "type" }, ...overrides };
}
afterEach(async () => { await Promise.all(names.splice(0).map((name) => Dexie.delete(name))); });
describe("content digests", () => {
  it("uses a local Monday-to-Sunday week and excludes the following Monday", () => {
    const period = digestPeriod("weekly", date(27));
    expect(localDateKey(period.start)).toBe("2026.09.21");
    expect(localDateKey(period.end)).toBe("2026.09.28");
    const digest = buildDigest("weekly", period.start, [item("first", 21, { createdAt: period.start }), item("last", 27), item("next", 28, { createdAt: period.end }), item("archived", 23, { archivedAt: date(24) })]);
    expect(digest.entries.map((entry) => entry.id)).toEqual(["first", "last"]);
  });
  it("keeps all weekly items, picks up to three earlier items and prioritizes favorites", () => {
    const current = Array.from({ length: 14 }, (_, index) => item(`current-${index}`, 22));
    const old = [item("old-1", 20), item("old-2", 19), item("favorite", 1, { isFavorite: true }), item("old-3", 18), item("duplicate-current", 18, { canonicalUrl: current[0]!.canonicalUrl })];
    const digest = buildDigest("weekly", date(21), [...current, ...old]);
    expect(digest.entries).toHaveLength(14);
    expect(digest.retrospective.map((entry) => entry.id)).toEqual(["favorite", "old-1", "old-2"]);
    expect(buildDigest("daily", date(22), [...current, ...old]).retrospective).toEqual([]);
  });
  it("deduplicates concurrent generation and preserves content and read state after edits and reopen", async () => {
    const db = database(); const repo = new InspirationRepository(db); const digests = new DigestRepository(db);
    const added = await repo.createSavedItem({ kind: "article", url: "https://example.com/article", title: "Original title", description: "User description" });
    await db.savedItems.update(added.item.id, { createdAt: date(24) });
    const [first, second] = await Promise.all([digests.generate("daily", date(24)), digests.generate("daily", date(24))]);
    expect(first.id).toBe(second.id); expect(await db.digests.count()).toBe(1);
    await digests.markRead(first.id);
    await db.savedItems.update(added.item.id, { title: "Edited title" });
    db.close();
    const reopened = new WisporaDatabase(db.name);
    const saved = await new DigestRepository(reopened).generate("daily", date(24));
    expect(saved.entries[0]!.title).toBe("Original title"); expect(saved.readAt).toBeTypeOf("number"); reopened.close();
  });
  it("skips empty weeks even when retrospective entries exist", async () => {
    const db = database(); const repo = new InspirationRepository(db); const digests = new DigestRepository(db);
    const old = await repo.createSavedItem({ kind: "website", url: "https://example.com/old" });
    const current = await repo.createSavedItem({ kind: "website", url: "https://example.com/current" });
    await db.savedItems.update(old.item.id, { createdAt: date(10) }); await db.savedItems.update(current.item.id, { createdAt: date(28) });
    await Promise.all([digests.ensureWeeklyDigests(date(28)), digests.ensureWeeklyDigests(date(28))]);
    const records = await digests.list("weekly");
    expect(records.map((record) => record.id)).toEqual(["weekly-2026.09.07"]);
    expect(await db.digestJobs.count()).toBe(0); db.close();
  });
  it("catches up daily digests from the selected period and keeps weekly editions in history", async () => {
    const db = database(); const repo = new InspirationRepository(db); const digests = new DigestRepository(db);
    const saved = [];
    for (const day of [17, 22, 24, 26]) {
      const { item } = await repo.createSavedItem({ kind: "website", url: `https://example.com/day-${day}` });
      await db.savedItems.update(item.id, { createdAt: date(day) });
      saved.push(item);
    }
    const weekly = await digests.generate("weekly", date(17));
    await db.digests.update(weekly.id, {createdAt: date(21)});
    await Promise.all([digests.ensureScheduledDigests("daily", date(26), date(22)), digests.ensureScheduledDigests("daily", date(26), date(22))]);
    const records = await digests.list();
    expect(records.map((record) => record.id)).toEqual(["daily-2026.09.24", "daily-2026.09.22", "weekly-2026.09.14"]);
    expect(records[1]!.entries.map((entry) => entry.id)).toEqual([saved[1]!.id]);
    expect(records[1]!.retrospective.map((entry) => entry.id)).toEqual([saved[0]!.id]);
    db.close();
  });
  it("upgrades existing collections without losing records", async () => {
    const name = `digest-test-${crypto.randomUUID()}`; names.push(name);
    const legacy = new Dexie(name);
    legacy.version(6).stores({
      savedItems: "id,&[kind+canonicalUrl],canonicalUrl,kind,isFavorite,archivedAt,aiStatus,snapshotStatus,createdAt,updatedAt,*tagIds",
      snapshots: "id,&itemId,capturedAt,completeness",
      tags: "id,&normalizedName,usageCount,updatedAt",
      savedViews: "id,isSystem,sortOrder,updatedAt,*tagIds",
      tasks: "id,itemId,type,status,updatedAt,[status+updatedAt]",
    });
    await legacy.table("savedItems").put(item("legacy", 24)); legacy.close();
    const reopened = new WisporaDatabase(name); await reopened.open();
    expect(await reopened.savedItems.count()).toBe(1); expect(await reopened.digests.count()).toBe(0); reopened.close();
  });
});

it("keeps one primary entry and all same-URL source IDs", () => {
  const first = item("a", 21);
  const duplicate = item("b", 22, { kind: "article", canonicalUrl: first.canonicalUrl });
  const digest = buildDigest("weekly", date(21), [duplicate, first]);
  expect(digest.entries).toMatchObject([{ id: "a", duplicateIds: ["b"] }]);
});

it("recovers expired jobs, rejects stale writes and retries invalid citations on the same edition", async () => {
  const db = database();
  const repo = new InspirationRepository(db);
  const digests = new DigestRepository(db);
  const { item } = await repo.createSavedItem({ kind: "article", url: "https://example.com/one" });
  await db.savedItems.update(item.id, { createdAt: date(24) });
  await digests.ensureScheduledDigests("daily", date(25), undefined, { kinds: ["website"], ai: true });
  expect(await db.digests.count()).toBe(0);
  const schedule = () => digests.ensureScheduledDigests("daily", date(25), undefined, { includePast: false, ai: true }, date(24));
  await Promise.all([schedule(), schedule()]);
  const local = (await digests.list())[0]!;
  const id = local.id;
  const tokens = (await Promise.all([digests.claim(id), digests.claim(id)])).filter(Boolean);
  expect(tokens).toHaveLength(1);
  await db.digestJobs.put({ id, status: "running", token: tokens[0]!, expiresAt: 0 });
  db.close();
  await db.open();
  const token = (await digests.claim(id))!;
  expect(token).toBeTruthy();
  const entry = { entryId: item.id, level: "title" };
  const result = (items: unknown[]) => ({
    title: "Test", introduction: "Intro",
    editorial: { language: "en", length: "standard", groups: [{ title: "Group", items }] },
  });
  expect(await digests.finish(id, tokens[0]!, result([entry]))).toBe(false);
  let active = token;
  for (const invalid of [null, result([entry, entry]), result([{ ...entry, entryId: "unknown" }]),
    result([{ ...entry, related: { entryId: "past", reason: "Related" } }])]) {
    expect(await digests.finish(id, active, invalid)).toBe(false);
    expect(await digests.get(id)).toEqual(local);
    expect(await digests.claim(id)).toBeUndefined();
    expect(await digests.retry(id)).toBe(true);
    active = (await digests.claim(id))!;
  }
  await digests.markRead(id);
  const readAt = (await digests.get(id))!.readAt;
  expect(await digests.finish(id, active, result([entry]))).toBe(true);
  await schedule();
  expect(await digests.list()).toMatchObject([{ id, readAt, ...result([entry]) }]);
  expect(await digests.retry(id)).toBe(false);
  expect(await db.digestJobs.count()).toBe(0);
  db.close();
});

it("keeps the saved cover when scheduled preferences change", async () => {
  const db = database();
  const { item } = await new InspirationRepository(db).createSavedItem({ kind: "article", url: "https://example.com/one" });
  await db.savedItems.update(item.id, { createdAt: date(24) });
  const repository = new DigestRepository(db);
  await repository.ensureScheduledDigests("daily", date(25), undefined, {
    ...defaultDigestOptions, style: "art", language: "en", kinds: ["article"], includePast: false,
  });
  await repository.ensureScheduledDigests("daily", date(25), undefined, defaultDigestOptions);
  expect((await db.digests.toArray()).map(issue => issue.coverStyle)).toEqual(["art"]);
  expect(await db.digestJobs.count()).toBe(0);
  db.close();
});

describe("digest connections", () => {
  it("ranks focus and shared concepts above recency and unrelated favorites", () => {
    const recent = item("current", 23, { title: "Design systems", tags: ["CSS", "排版"] });
    const rows = [
      recent,
      item("favorite", 19, { title: "Cooking", tags: ["Food"], isFavorite: true }),
      item("new", 20, { title: "Styles", tags: ["css"] }),
      item("older", 1, { title: "中文排版", tags: ["排版"] }),
      item("archived", 10, { tags: ["排版"], archivedAt: date(11) }),
      item("duplicate", 8, { tags: ["排版"], canonicalUrl: recent.canonicalUrl, isFavorite:true }),
    ];
    const edition = buildDigest("weekly",date(23),rows,Date.now(),true,{focus:"排版"});
    expect(edition.retrospective).toMatchObject([{id:"older",connection:{currentId:"current",via:"focus",term:"排版"}}]);
    expect(buildDigest("weekly",date(23),rows,Date.now(),false).retrospective).toEqual([]);
    expect(buildDigest("weekly",date(23),rows.slice(0,2)).retrospective).toEqual([]);
  });

  it("matches bilingual titles without tags and only links entries included in the preview", async () => {
    const rows = [item("a", 23, {title:"Animation",tags:[]}),item("b",23,{title:"Typography 排版",tags:[]}),
      item("c",19,{title:"Animation guide",tags:[],isFavorite:true}),item("d",18,{title:"Typography layouts",tags:[]})];
    const edition=buildDigest("daily",date(23),rows,Date.now(),true,{focus:"排版",previewLimit:1});
    expect(edition.retrospective).toMatchObject([{id:"d",connection:{currentId:"b",via:"title"}}]);
    const {readingGroups}=await import("@/src/features/digest/editionView");
    const story=readingGroups(edition)[0]!.items[0]!;
    expect(story.related?.reason).toContain("Typography");
    expect(story.related?.entry.savedDate).toBe("2026.09.18");
  });
});

it("keeps snapshot text while distinguishing live, archived and deleted original saves", async () => {
  const db = database();
  const repo = new InspirationRepository(db);
  const digests = new DigestRepository(db);
  const { item } = await repo.createSavedItem({ kind: "website", title: "Original", url: "https://example.com/grid" });
  const digest = await digests.generate("daily", item.createdAt);
  const state = async () => (await digests.availableSources(digest.entries)).get(item.id);
  expect(await state()).toBe("active");
  await repo.setArchived(item.id, true);
  expect(await state()).toBe("archived");
  await db.savedItems.delete(item.id);
  expect(await state()).toBe("deleted");
  expect((await digests.get(digest.id))?.entries[0]?.title).toBe("Original");
});

it("requires explicit retry after shutdown with a potentially billed request", async () => {
  const db = database();
  const repo = new DigestRepository(db);
  const id = "interrupted";
  await db.digestJobs.put({ id, status: "pending", grant: 1 });
  const token = (await repo.claim(id, 1))!;
  expect(await repo.markDispatched(id, "stale")).toBe(false);
  expect(await repo.markDispatched(id, token)).toBe(true);
  expect(await repo.markDispatched(id, token)).toBe(false);
  db.close();
  await db.open();
  await db.digestJobs.update(id, job => { if (job.status === "running") job.expiresAt = 0; });
  expect(await repo.claim(id, 1)).toBeUndefined();
  expect(await repo.jobs()).toEqual([{ id, status: "failed", grant: 1 }]);
  expect(await repo.retry(id)).toBe(true);
  expect(await repo.claim(id, 1)).toBeTruthy();
  db.close();
});
