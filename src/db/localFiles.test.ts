import "fake-indexeddb/auto";
import { afterEach, expect, it } from "vitest";
import { WisporaDatabase } from "./database";
import { LocalFiles } from "./localFiles";

const db = new WisporaDatabase(crypto.randomUUID());
const files = new LocalFiles(db);
afterEach(() => db.delete({ disableAutoOpen: false }));

it("shares bytes across roles, preserves MIME and releases only the last link", async () => {
  const id = await files.replace("a", "cover", new Blob(["abc"]));
  await files.replace("b", "pageShot", new Blob(["abc"], { type: "image/png" }));
  expect(await db.originals.count()).toBe(1);
  await files.replace("a", "cover", new Blob(["def"]));
  expect((await files.read("b", "pageShot"))?.type).toBe("image/png");
  await files.replace("b", "pageShot");
  expect(await db.originals.get(id!)).toBeUndefined();
  expect(await (await files.read("a", "cover"))?.text()).toBe("def");
});

it("rolls back a replacement with its parent transaction", async () => {
  await files.replace("a", "cover", new Blob(["old"]));
  await expect(db.transaction("rw", files.tables, async () => {
    await files.replace("a", "cover", new Blob(["new"]));
    throw new DOMException("full", "QuotaExceededError");
  })).rejects.toMatchObject({ name: "QuotaExceededError" });
  expect(await (await files.read("a", "cover"))?.text()).toBe("old");
  expect(await db.localFiles.count()).toBe(1);
});

it("evicts oldest previews without removing originals", async () => {
  const blob = new Blob(["abc"]);
  const fileId = (await files.replace("a", "cover", blob))!;
  for (const lastAccess of [2, 1]) {
    await db.previews.add({ id: String(lastAccess), fileId, lastAccess, blob });
  }
  await files.trimCache(3);
  expect(await db.previews.toCollection().primaryKeys()).toEqual(["2"]);
  await files.trimCache(0);
  expect(await db.previews.count()).toBe(0);
  expect(await db.originals.count()).toBe(1);
});
