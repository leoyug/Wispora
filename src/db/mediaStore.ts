import { startPreviews, segmentHeight } from "./previewCache";
import { shotPreview } from "@/src/capture/fullPageShot";
import { encodeBlob, decodeCoverBlob } from "./imageData";
import Dexie from "dexie";
import type { SavedItem } from "@/src/domain/inspiration";
import type { ContentDigest } from "@/src/domain/digest";
import type { WisporaDatabase } from "./database";
import { LocalFiles, fileId } from "./localFiles";

type Ref = { id: string; type: string };
export type StoredItem = SavedItem & {
  localCover?: Ref;
  localShot?: Ref & { width: number; height: number };
};
export type StoredDigest = ContentDigest & { localImages?: Record<string, Ref> };
const previewKey = (id: string) => "shot:" + id;
const digestOwner = (id: string, slot: string) => JSON.stringify([id, slot]);

export class MediaStore extends LocalFiles {
  constructor(private database: WisporaDatabase, private snapshot?: Map<string, Blob>) { super(database); }

  // Only the read-only backup snapshot shares Blob handles across rows.
  private async resolve(ref: Ref) {
    const key = ref.id + ":" + ref.type;
    const existing = this.snapshot?.get(key);
    if (existing) return existing;
    const row = await this.database.originals.get(ref.id);
    if (!row) throw new Error("Missing local image");
    const blob = this.snapshot?.get(key) ?? row.blob.slice(0, row.blob.size, ref.type);
    this.snapshot?.set(key, blob);
    return blob;
  }

  private async save(owner: string, role: "cover" | "pageShot" | "digestCover", blob: Blob) {
    const id = (await this.replace(owner, role, blob))!;
    return { id, type: blob.type };
  }

  async item(row: StoredItem, includePreview = true): Promise<SavedItem> {
    const { localCover, localShot, ...item } = row;
    if (localCover) item.cover = { ...item.cover, blob: await this.resolve(localCover) };
    if (localShot) {
      const { width, height, id } = localShot;
      const blob = await this.resolve(localShot);
      const preview = includePreview ? (await this.database.previews.get(previewKey(id)))?.blob ?? blob : blob;
      item.pageShot = { width, height, blob, preview };
    }
    return item;
  }

  // Leave unchanged inline images for the verified migration, even during metadata edits.
  async storeItem(row: StoredItem, previous?: StoredItem): Promise<StoredItem> {
    const item = { ...row };
    if (item.cover.blob && item.cover.blob !== previous?.cover.blob) {
      item.localCover = await this.save(item.id, "cover", item.cover.blob);
      item.cover = { ...item.cover };
      delete item.cover.blob;
    }
    if (item.pageShot && item.pageShot !== previous?.pageShot) {
      const { blob, preview, width, height } = item.pageShot;
      const ref = await this.save(item.id, "pageShot", blob);
      item.localShot = { ...ref, width, height };
      if (height > segmentHeight) {
        await this.database.previewJobs.put({ id: ref.id, height, next: 0 });
      }
      Dexie.currentTransaction?.on("complete", () => startPreviews(this.database));
      const id = previewKey(ref.id);
      if (!await this.database.previews.get(id)) {
        // New archives omit the derivative. Older archives carry an explicit preview.
        const thumb = preview === blob ? await Dexie.waitFor(rebuildPreview(blob)) : preview;
        if (thumb) await this.cachePreview(id, ref.id, thumb);
      }
      delete item.pageShot;
    }
    return item;
  }

  async unlink(row: StoredItem) {
    if (row.localCover) await this.replace(row.id, "cover");
    if (row.localShot) await this.replace(row.id, "pageShot");
  }

  async digest(row: StoredDigest): Promise<ContentDigest> {
    const { localImages, ...digest } = row;
    if (!localImages) return digest;
    if (localImages.generated) {
      digest.generatedCover = await Dexie.waitFor(encodeBlob(await this.resolve(localImages.generated)));
    }
    for (const section of ["entries", "retrospective"] as const) {
      digest[section] = await Promise.all(row[section].map(async (entry, index) => {
        const ref = localImages[section + index];
        return ref ? { ...entry, cover: { ...entry.cover, blob: await this.resolve(ref) } } : entry;
      }));
    }
    return digest;
  }

  async storeDigest(row: ContentDigest, previous?: StoredDigest): Promise<StoredDigest> {
    const refs: Record<string, Ref> = {};
    const digest: StoredDigest = { ...row };
    if (row.generatedCover) {
      refs.generated = await this.save(digestOwner(row.id, "generated"), "digestCover", decodeCoverBlob(row.generatedCover));
      delete digest.generatedCover;
    }
    for (const section of ["entries", "retrospective"] as const) {
      digest[section] = [...row[section]];
      for (const [index, entry] of row[section].entries()) {
        if (!entry.cover.blob) continue;
        const slot = section + index;
        refs[slot] = await this.save(digestOwner(row.id, slot), "digestCover", entry.cover.blob);
        const cover = { ...entry.cover };
        delete cover.blob;
        digest[section][index] = { ...entry, cover };
      }
    }
    for (const slot of Object.keys(previous?.localImages ?? {})) {
      if (!refs[slot]) await this.replace(digestOwner(row.id, slot), "digestCover");
    }
    if (Object.keys(refs).length) digest.localImages = refs;
    // Editorial completion can also rewrite an issue before the migration reaches it.
    if (previous && (previous.generatedCover || [...previous.entries, ...previous.retrospective].some(e => e.cover.blob))) {
      for (const ref of Object.values(refs)) await this.verify(ref);
    }
    return digest;
  }

  async verify(ref: Ref) {
    const blob = await this.resolve(ref);
    if (await Dexie.waitFor(fileId(blob)) !== ref.id) throw new Error("Local image verification failed");
  }
}

async function rebuildPreview(blob: Blob) {
  if (typeof createImageBitmap === "undefined") return;
  try {
    const bitmap = await createImageBitmap(blob);
    try {
      return await shotPreview(bitmap);
    } finally {
      bitmap.close();
    }
  } catch {
    // A decoder failure must not prevent recovery of the original.
    return undefined;
  }
}
