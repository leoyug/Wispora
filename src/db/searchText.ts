import type { Snapshot } from "@/src/domain/inspiration";
import type { WisporaDatabase } from "./database";

// Keep just the excerpt needed by getArticleCardExcerpt on the browsing path.
const length = 540;
const keys = (id: string) => ["0:" + id, "1:" + id];
export function deleteSearchText(db: WisporaDatabase, ids: string[]) {
  return db.searchTexts.bulkDelete(ids.flatMap(keys));
}
export async function saveSearchText(db: WisporaDatabase, rows: Snapshot[]) {
  const parts = [];
  const stale = [];
  for (const { itemId, cleanText } of rows) {
    const text = cleanText ?? "";
    parts.push({ id: "0:" + itemId, cleanText: text.slice(0, length) });
    if (text.length > length) parts.push({ id: "1:" + itemId, cleanText: text.slice(length) });
    else stale.push("1:" + itemId);
  }
  if (stale.length) await db.searchTexts.bulkDelete(stale);
  if (parts.length) await db.searchTexts.bulkPut(parts);
}

export function readSearchText(db: WisporaDatabase, full: boolean) {
  return db.transaction("r", db.searchTexts, db.snapshots, db.migrationProgress, async () => {
    const text = new Map<string, string>();
    if (full && !(await db.migrationProgress.get("searchTexts"))?.done) {
      for (const s of await db.snapshots.toArray()) {
        text.set(s.itemId, full ? s.cleanText : s.cleanText?.slice(0, length));
      }
      return text;
    }
    const parts = full ? await db.searchTexts.toArray() : await db.searchTexts.where(":id").startsWith("0:").toArray();
    for (const part of parts) {
      const id = part.id.slice(2);
      text.set(id, (text.get(id) ?? "") + part.cleanText);
    }
    return text;
  });
}
