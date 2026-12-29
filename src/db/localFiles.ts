import Dexie from "dexie";
import type { WisporaDatabase } from "./database";

export async function fileId(blob: Blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export interface LocalFile {
  id: string;
  size: number;
  createdAt: number;
  lastAccess: number;
}
export interface FileLink {
  id: string;
  owner: string;
  role: "cover" | "pageShot" | "digestCover";
  fileId: string;
  type: string;
}
export interface Preview {
  size?: number;
  id: string;
  fileId: string;
  blob: Blob;
  lastAccess: number;
}

type Role = FileLink["role"];
const linkKey = (owner: string, role: Role) => JSON.stringify([owner, role]);

export class LocalFiles {
  constructor(private db: WisporaDatabase) {}

  // Include these tables in the outer transaction when updating a collection item.
  get tables() {
    const { localFiles, originals, fileLinks, previews } = this.db;
    return [localFiles, originals, fileLinks, previews, this.db.previewJobs, this.db.cacheState];
  }

  async replace(owner: string, role: Role, blob?: Blob) {
    const db = this.db;
    const id = linkKey(owner, role);
    const next = blob && await Dexie.waitFor(fileId(blob));
    return db.transaction("rw", this.tables, async () => {
      const previous = await db.fileLinks.get(id);
      if (blob && next) {
        if (!(await db.localFiles.get(next))) {
          const now = Date.now();
          await db.originals.add({ id: next, blob });
          await db.localFiles.add({ id: next, size: blob.size, createdAt: now, lastAccess: now });
        }
        await db.fileLinks.put({ id, owner, role, fileId: next, type: blob.type });
      } else {
        await db.fileLinks.delete(id);
      }
      if (previous && previous.fileId !== next) {
        const old = previous.fileId;
        if (!(await db.fileLinks.where("fileId").equals(old).count())) {
          await db.previewJobs.delete(old);
          if (await db.previews.where("fileId").equals(old).delete()) {
            await db.cacheState.update("cache", { bytes: undefined });
          }
          await db.originals.delete(old);
          await db.localFiles.delete(old);
        }
      }
      return next;
    });
  }

  async read(owner: string, role: Role) {
    const db = this.db;
    return db.transaction("rw", db.fileLinks, db.originals, db.localFiles, async () => {
      const link = await db.fileLinks.get(linkKey(owner, role));
      if (!link) return;
      const original = await db.originals.get(link.fileId);
      if (!original) throw new Error("Missing original");
      await db.localFiles.update(link.fileId, { lastAccess: Date.now() });
      return original.blob.slice(0, original.blob.size, link.type);
    });
  }

  // Recount from a covering index only after an upgrade or an owner deletion.
  async cacheUsage() {
    const state = await this.db.cacheState.get("cache");
    let bytes = state?.bytes;
    if (bytes === undefined) {
      let total = 0;
      await this.db.previews.orderBy("[lastAccess+size+id]").eachKey(key => {
        total += (key as [number, number, string])[1];
      });
      bytes = total;
    }
    return { id: "cache", bytes, generation: state?.generation ?? 0 };
  }

  // Caller holds the same transaction as the owner check.
  async cachePreview(id: string, fileId: string, blob: Blob, generation?: number) {
    const state = await this.cacheUsage();
    if (generation !== undefined && generation !== state.generation) return;
    if (await this.db.previews.get(id)) return;
    await this.db.previews.add({ id, fileId, blob, size: blob.size, lastAccess: Date.now() });
    await this.db.cacheState.put({ ...state, bytes: state.bytes + blob.size });
  }

  async trimCache(limit: number) {
    const { previews, cacheState } = this.db;
    return this.db.transaction("rw", previews, cacheState, async () => {
      const state = await this.cacheUsage();
      if (state.bytes <= limit) return;
      const stale: string[] = [];
      await previews.orderBy("[lastAccess+size+id]").eachKey(key => {
        if (state.bytes <= limit) return;
        const [, size, id] = key as [number, number, string];
        state.bytes -= size;
        stale.push(id);
      });
      await previews.bulkDelete(stale);
      await cacheState.put(state);
    });
  }
}
