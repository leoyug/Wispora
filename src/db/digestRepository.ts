import { editorialSchema, validDigestSources } from "@/src/domain/digestEdition";
import type { SavedItemKind } from "@/src/domain/inspiration";
import { z } from "zod";
import { buildDigest, digestId, digestPeriod, type ContentDigest, type DigestKind } from "@/src/domain/digest";
import { db, type WisporaDatabase } from "./database";
import { InspirationRepository } from "./repository";

const editionResult = z.object({
  title: z.string().trim().min(1).max(300),
  introduction: z.string().trim().min(1).max(4000),
  editorial: editorialSchema,
});

interface DigestOptions {
  kinds?: readonly SavedItemKind[];
  includePast?: boolean;
  aiEnabled?: boolean;
}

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
    if (!digest.entries.length) throw new Error("Empty digest period");
    return this.saveNew(digest, false);
  }

  private saveNew(digest: ContentDigest, queue: boolean) {
    const { digests, digestJobs } = this.database;
    return this.database.transaction("rw", digests, digestJobs, async () => {
      const saved = await this.get(digest.id);
      if (saved) return saved;
      await digests.add(digest);
      if (queue) await digestJobs.add({ id: digest.id, status: "pending" });
      return digest;
    });
  }

  async claim(id: string) {
    const jobs = this.database.digestJobs;
    return this.database.transaction("rw", jobs, async () => {
      const job = await jobs.get(id);
      const now = Date.now();
      if (!job || job.status === "failed" || (job.status === "running" && job.expiresAt > now)) return;
      const token = crypto.randomUUID();
      await jobs.put({ id, status: "running", token, expiresAt: now + 5 * 60_000 });
      return token;
    });
  }

  async retry(id: string) {
    const jobs = this.database.digestJobs;
    return this.database.transaction("rw", jobs, async () => {
      if ((await jobs.get(id))?.status !== "failed") return false;
      await jobs.put({ id, status: "pending" });
      return true;
    });
  }

  async finish(id: string, token: string, result: unknown) {
    const { digests, digestJobs } = this.database;
    return this.database.transaction("rw", digests, digestJobs, async () => {
      const job = await digestJobs.get(id);
      if (job?.status !== "running" || job.token !== token || job.expiresAt <= Date.now()) return false;
      const edition = await digests.get(id);
      if (!edition || edition.editorial) {
        await digestJobs.delete(id);
        return false;
      }
      const parsed = editionResult.safeParse(result);
      if (!parsed.success || !validDigestSources({ ...edition, editorial: parsed.data.editorial })) {
        await digestJobs.put({ id, status: "failed" });
        return false;
      }
      await digests.update(id, parsed.data);
      await digestJobs.delete(id);
      return true;
    });
  }

  ensureWeeklyDigests(now = Date.now()) { return this.ensureScheduledDigests("weekly", now); }

  async ensureScheduledDigests(kind: DigestKind, now = Date.now(), since?: number, options: DigestOptions = {}) {
    const currentStart = digestPeriod(kind, now).start;
    const firstStart = since === undefined ? -Infinity : digestPeriod(kind, since).start;
    const items = (await new InspirationRepository(this.database).listLibraryItems()).filter((item) => !item.archivedAt && (!options.kinds || options.kinds.includes(item.kind)));
    const completedStarts = new Set(items.filter((item) => item.createdAt >= firstStart && item.createdAt < currentStart).map((item) => digestPeriod(kind, item.createdAt).start));
    const existing = new Set((await this.list(kind)).map((digest) => digest.id));
    for (const start of [...completedStarts].sort((a, b) => b - a)) {
      if (existing.has(digestId(kind, start))) continue;
      const digest = buildDigest(kind, start, items, now, options.includePast ?? true);
      if (digest.entries.length) await this.saveNew(digest, options.aiEnabled === true);
    }
  }
}
export const digestRepository = new DigestRepository();
