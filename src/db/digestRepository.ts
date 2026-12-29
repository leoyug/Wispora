import { MediaStore } from "./mediaStore";
import {applyLocalPreferences} from "@/src/domain/localEdition"
import type {DigestOptions as Preferences} from "@/src/domain/digestOptions"
import {getAppLanguageSnapshot} from "@/src/i18n/language"
import { localOnlyDigest, generatedCoverSchema, editorialSchema, validDigestSources } from "@/src/domain/digestEdition";
import type { SavedItemKind } from "@/src/domain/inspiration";
import { z } from "zod";
import { newestIssueFirst, buildDigest, digestId, digestPeriod, type ContentDigest, type DigestEntry, type DigestKind } from "@/src/domain/digest";
import { db, type WisporaDatabase } from "./database";
import { InspirationRepository } from "./repository";

const editionResult = z.object({
  title: z.string().trim().min(1).max(300),
  introduction: z.string().trim().min(1).max(4000),
  editorial: editorialSchema,
  generatedCover: generatedCoverSchema.optional(),
});

interface DigestOptions {
  kinds?: readonly SavedItemKind[];
  includePast?: boolean;
  ai?: boolean;
}

export class DigestRepository {
  private get media() { return new MediaStore(this.database); }
  constructor(private readonly database: WisporaDatabase = db) {}
  async summaries() {
    return (await this.database.digests.toArray()).sort(newestIssueFirst).map(({ localImages, ...issue }) => {
      if (localImages) {
        issue.artworkId = localImages.generated?.id;
        for (const section of ["entries", "retrospective"] as const) {
          issue[section].forEach((entry, index) => { entry.cover.fileId = localImages[section + index]?.id; });
        }
      }
      return issue;
    });
  }
  list(kind?: DigestKind) {
    const editions = kind ? this.database.digests.where("kind").equals(kind) : this.database.digests.toCollection();
    return this.database.transaction("r", [this.database.digests, ...this.media.tables], async () => {
      const rows = await editions.toArray();
      return Promise.all(rows.sort(newestIssueFirst).map(row => this.media.digest(row)));
    });
  }
  count() { return this.database.digests.count(); }
  latest() { return this.read(); }
  get(id: string) { return this.read(id); }
  private read(id?: string) {
    const { digests } = this.database;
    return this.database.transaction("r", [digests, ...this.media.tables], async () => {
      const row = await (id === undefined ? digests.orderBy("createdAt").last() : digests.get(id));
      return row && this.media.digest(row);
    });
  }
  async productPreview(entries: readonly DigestEntry[]) {
    for (const entry of entries) {
      if (entry.cover.source === "screenshot" && (entry.cover.fileId || entry.cover.blob || entry.cover.image)) return entry;
      const saved = await this.database.savedItems.get(entry.id);
      if (saved?.localShot && saved.kind === "website" && saved.originalUrl === entry.url) {
        return { ...entry, cover: { ...entry.cover, source: "screenshot" as const, image: undefined, blob: undefined, fileId: saved.localShot.id } };
      }
      if (saved?.pageShot && saved.kind === "website" && saved.originalUrl === entry.url) {
        return { ...entry, cover: { ...entry.cover, source: "screenshot" as const, image: undefined, fileId: undefined, blob: saved.pageShot.preview } };
      }
    }
    return null;
  }
  async availableSources(entries: DigestEntry[]) {
    const rows = await this.database.savedItems.bulkGet(entries.map(entry => entry.id));
    return new Map(entries.map(({ id }, index) => {
      const row = rows[index];
      return [id, !row ? "deleted" : row.archivedAt ? "archived" : "active"] as const;
    }));
  }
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
    return this.saveNew(digest);
  }

  private saveNew(digest: ContentDigest, grant?: number) {
    const { digests, digestJobs } = this.database;
    return this.database.transaction("rw", [digests, digestJobs, ...this.media.tables], async () => {
      const saved = await this.get(digest.id);
      if (saved) return saved;
      // Freeze only the selected covers, including when multiple entries share one file.
      for (const entry of [...digest.entries, ...digest.retrospective]) {
        if (entry.cover.fileId) {
          entry.cover.blob = (await this.database.originals.get(entry.cover.fileId))?.blob;
          delete entry.cover.fileId;
        }
      }
      await digests.add(await this.media.storeDigest(digest));
      if (grant) await digestJobs.add({ id: digest.id, status: "pending", grant });
      return digest;
    });
  }

  jobs() { return this.database.digestJobs.toArray(); }

  discardObsoleteJobs(grant?: number) {
    return this.database.digestJobs.filter(job=>!grant || job.grant!==grant).delete();
  }

  async claim(id: string, grant?: number) {
    const jobs = this.database.digestJobs;
    return this.database.transaction("rw", jobs, async () => {
      const job = await jobs.get(id);
      const now = Date.now();
      if (!job || (grant !== undefined && job.grant !== grant) || job.status === "failed" || (job.status === "running" && job.expiresAt > now)) return;
      // A lost response may already have been billed. Only a user can retry it.
      if (job.status === "running" && job.dispatched) {
        await jobs.put({ id, grant: job.grant, status: "failed" });
        return;
      }
      const token = crypto.randomUUID();
      await jobs.put({ id, grant: job.grant, status: "running", token, expiresAt: now + 5 * 60_000 });
      return token;
    });
  }

  async markDispatched(id: string, token: string) {
    const jobs = this.database.digestJobs;
    return this.database.transaction("rw", jobs, async () => {
      const job = await jobs.get(id);
      if (job?.status !== "running" || job.token !== token || job.dispatched || job.expiresAt <= Date.now()) return false;
      await jobs.put({ ...job, dispatched: true });
      return true;
    });
  }

  async retry(id: string) {
    const jobs = this.database.digestJobs;
    return this.database.transaction("rw", jobs, async () => {
      const job = await jobs.get(id);
      if (job?.status !== "failed") return false;
      await jobs.put({ ...job, status: "pending" });
      return true;
    });
  }

  async finish(id: string, token: string, result: unknown) {
    const { digests, digestJobs } = this.database;
    return this.database.transaction("rw", [digests, digestJobs, ...this.media.tables], async () => {
      const job = await digestJobs.get(id);
      if (job?.status !== "running" || job.token !== token || job.expiresAt <= Date.now()) return false;
      const edition = await digests.get(id);
      if (!edition || edition.editorial || result === localOnlyDigest) {
        await digestJobs.delete(id);
        return false;
      }
      const parsed = editionResult.safeParse(result);
      if (!parsed.success || !validDigestSources({ ...edition, editorial: parsed.data.editorial })) {
        await digestJobs.put({ id, grant: job.grant, status: "failed" });
        return false;
      }
      const cited = new Set(parsed.data.editorial.groups.flatMap(group => group.items.map(item => item.related?.entryId)));
      const full = await this.media.digest(edition);
      await digests.put(await this.media.storeDigest({
        ...full, ...parsed.data, retrospective: full.retrospective.filter(e => cited.has(e.id)),
      }, edition));
      await digestJobs.delete(id);
      return true;
    });
  }

  ensureWeeklyDigests(now = Date.now()) { return this.ensureScheduledDigests("weekly", now); }

  async ensureScheduledDigests(kind: DigestKind, now = Date.now(), since?: number, options: DigestOptions | Preferences = {}, automaticSince?: number, english = getAppLanguageSnapshot()==="en-US") {
    const currentStart = digestPeriod(kind, now).start;
    const firstStart = since === undefined ? -Infinity : digestPeriod(kind, since).start;
    const items = (await new InspirationRepository(this.database).listLibraryItems()).filter((item) => !item.archivedAt && (!options.kinds || options.kinds.includes(item.kind)));
    const completedStarts = new Set(items.filter((item) => item.createdAt >= firstStart && item.createdAt < currentStart).map((item) => digestPeriod(kind, item.createdAt).start));
    const existing = new Set(await this.database.digests.where("kind").equals(kind).primaryKeys());
    for (const start of [...completedStarts].sort((a, b) => b - a)) {
      if (existing.has(digestId(kind, start))) continue;
      const digest = buildDigest(kind, start, items, now, options.includePast ?? true, {focus: "focus" in options ? options.focus : ""});
      if (digest.entries.length) await this.saveNew(
        "style" in options ? applyLocalPreferences(digest,options,english) : digest,
        options.ai && automaticSince && digest.periodEnd > automaticSince ? automaticSince : undefined,
      );
    }
  }
}
export const digestRepository = new DigestRepository();
