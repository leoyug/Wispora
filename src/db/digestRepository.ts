import { buildDigest, digestId, digestPeriod, type ContentDigest, type DigestKind } from "@/src/domain/digest";
import { db, type WisporaDatabase } from "./database";
import { InspirationRepository } from "./repository";

export class DigestRepository {
  constructor(private readonly database: WisporaDatabase = db) {}
  list(kind?: DigestKind) {
    const editions = kind ? this.database.digests.where("kind").equals(kind) : this.database.digests.toCollection();
    return editions.reverse().sortBy("periodEnd");
  }
  latest() { return this.database.digests.orderBy("createdAt").last(); }
  get(id: string) { return this.database.digests.get(id); }
  async markRead(id: string) {
    await this.database.transaction("rw", this.database.digests, async () => {
      const digest = await this.database.digests.get(id);
      if (digest && !digest.readAt) await this.database.digests.update(id, { readAt: Date.now() });
    });
  }
  async generate(kind: DigestKind, timestamp = Date.now()): Promise<ContentDigest> {
    const { start } = digestPeriod(kind, timestamp);
    const id = digestId(kind, start);
    const existing = await this.get(id);
    if (existing) return existing;
    const items = await new InspirationRepository(this.database).listLibraryItems();
    const digest = buildDigest(kind, start, items);
    // An atomic snapshot is the only persisted outcome. Interrupted local generation can be retried.
    return this.database.transaction("rw", this.database.digests, async () => {
      const saved = await this.get(id);
      if (saved) return saved;
      await this.database.digests.add(digest);
      return digest;
    });
  }
  ensureWeeklyDigests(now = Date.now()) { return this.ensureScheduledDigests("weekly", now); }

  async ensureScheduledDigests(kind: DigestKind, now = Date.now(), since?: number) {
    const currentStart = digestPeriod(kind, now).start;
    const firstStart = since === undefined ? -Infinity : digestPeriod(kind, since).start;
    const items = (await new InspirationRepository(this.database).listLibraryItems()).filter((item) => !item.archivedAt);
    const completedStarts = new Set(items.filter((item) => item.createdAt >= firstStart && item.createdAt < currentStart).map((item) => digestPeriod(kind, item.createdAt).start));
    const previousStart = digestPeriod(kind, currentStart - 1).start;
    if (kind === "weekly" && previousStart >= firstStart && items.some((item) => item.createdAt < currentStart)) completedStarts.add(previousStart);
    const existing = new Set((await this.list(kind)).map((digest) => digest.id));
    for (const start of [...completedStarts].sort((a, b) => b - a)) {
      if (existing.has(digestId(kind, start))) continue;
      const digest = buildDigest(kind, start, items, now, true);
      await this.database.transaction("rw", this.database.digests, async () => {
        if (!await this.get(digest.id)) await this.database.digests.add(digest);
      });
    }
  }
}
export const digestRepository = new DigestRepository();
