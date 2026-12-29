import type { WisporaDatabase } from "./database";
import { LocalFiles } from "./localFiles";
import { maxBytes, readCachePolicy } from "@/src/lib/cachePreferences";

export const segmentHeight = 1536;
export type Rendition = "original" | "cover" | "shot" | "segment";
export interface ImageRequest {
  id: string;
  kind: Rendition;
  width?: number;
  top?: number;
  sourceWidth?: number;
  stripHeight?: number;
}

function key({ id, kind, width = 800, top = 0 }: ImageRequest) {
  return kind === "shot" && width === 800 ? "shot:" + id : [kind, id, width, top].join(":");
}

// One active decoder per context. Always drain visible work before the next background strip.
const foreground: Array<() => void> = [];
const background: Array<() => void> = [];
let running = false;
function pump() {
  if (running) return;
  const next = foreground.shift() ?? background.shift();
  if (next) { running = true; next(); }
}
function schedule<T>(work: () => Promise<T>, low = false) {
  return new Promise<T>((resolve, reject) => {
    (low ? background : foreground).push(() => {
      work().then(resolve, reject).finally(() => { running = false; pump(); });
    });
    pump();
  });
}

type Decoder = { bitmap?: ImageBitmap };
async function render(blob: Blob, request: ImageRequest, decoder?: Decoder) {
  // On a cache miss in the reader, retain only the requested crop. The background
  // generator instead reuses one decoded source across all strips of a new shot.
  const crop = !decoder && request.kind === "segment" && request.sourceWidth && request.stripHeight;
  const bitmap = decoder?.bitmap ?? (crop
    ? await createImageBitmap(blob, 0, request.top ?? 0, request.sourceWidth!, request.stripHeight!)
    : await createImageBitmap(blob));
  if (decoder) decoder.bitmap = bitmap;
  try {
    const top = crop ? 0 : request.top ?? 0;
    const height = request.kind === "segment" ? Math.min(segmentHeight, bitmap.height - top)
      : request.kind === "shot" ? Math.min(bitmap.height, Math.round(bitmap.width * 1.5)) : bitmap.height;
    const width = Math.min(bitmap.width, request.width ?? (request.kind === "segment" ? 1440 : 800));
    const canvas = new OffscreenCanvas(width, Math.max(1, Math.round(height * width / bitmap.width)));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Preview unavailable");
    ctx.drawImage(bitmap, 0, top, bitmap.width, height, 0, 0, width, canvas.height);
    return await canvas.convertToBlob({ type: "image/webp", quality: request.kind === "segment" ? .93 : .86 });
  } finally {
    if (!decoder) bitmap.close();
  }
}

export async function enforceCacheLimit(db: WisporaDatabase) {
  const limit = maxBytes(await readCachePolicy());
  if (Number.isFinite(limit)) await new LocalFiles(db).trimCache(limit);
}

async function load(db: WisporaDatabase, request: ImageRequest, signal?: AbortSignal, decoder?: Decoder) {
  const id = key(request);
  const cached = request.kind !== "original" && await db.previews.get(id);
  if (cached) {
    if (!decoder && Date.now() > cached.lastAccess) {
      await db.previews.update(id, { lastAccess: Date.now() }).catch(() => {});
    }
    return cached.blob;
  }
  signal?.throwIfAborted();
  const generation = (await db.cacheState.get("cache"))?.generation ?? 0;
  const source = await db.originals.get(request.id);
  if (!source) throw new Error("Missing original");
  if (request.kind === "original") return source.blob;
  signal?.throwIfAborted();
  let preview: Blob;
  try {
    preview = await render(source.blob, request, decoder);
  } catch (error) {
    // Browser image elements can still render some uploads unsupported by the canvas decoder.
    if (request.kind === "cover") return source.blob;
    throw error;
  }
  signal?.throwIfAborted();
  try {
    await db.transaction("rw", db.previews, db.localFiles, db.previewJobs, db.cacheState, async () => {
      if (!await db.localFiles.get(request.id)) return;
      if (decoder && !await db.previewJobs.get(request.id)) return;
      await new LocalFiles(db).cachePreview(id, request.id, preview, generation);
    });
    await enforceCacheLimit(db);
  } catch {
    // A full disk must not prevent viewing a freshly rendered image.
  }
  return preview;
}

export function loadImage(db: WisporaDatabase, request: ImageRequest, signal?: AbortSignal) {
  return schedule(async () => {
    signal?.throwIfAborted();
    return load(db, request, signal);
  });
}

async function drain(db: WisporaDatabase) {
  await enforceCacheLimit(db);
  for (const id of await db.previewJobs.toCollection().primaryKeys()) {
    const decoder: Decoder = {};
    try {
      for (;;) {
        const job = await db.previewJobs.get(id);
        if (!job) break;
        await schedule(async () => {
          if ((await db.previewJobs.get(id))?.next !== job.next) return;
          await load(db, { id, kind: "segment", top: job.next }, undefined, decoder);
          await db.transaction("rw", db.previewJobs, async () => {
            if ((await db.previewJobs.get(id))?.next !== job.next) return;
            const next = job.next + segmentHeight;
            if (next >= job.height) await db.previewJobs.delete(id);
            else await db.previewJobs.update(id, { next });
          });
        }, true);
      }
    } catch {
      // Leave the checkpoint for the next wake without blocking unrelated screenshots.
      console.warn("Wispora: screenshot preview deferred");
    } finally { decoder.bitmap?.close(); }
  }
}

const active = new WeakMap<WisporaDatabase, { pending: boolean }>();
export async function resumePreviews(db: WisporaDatabase) {
  if (typeof createImageBitmap === "undefined") return;
  const running = active.get(db);
  if (running) { running.pending = true; return; }
  const state = { pending: true };
  active.set(db, state);
  try {
    while (state.pending) {
      state.pending = false;
      if (globalThis.navigator?.locks) await navigator.locks.request(db.name + ":previews", () => drain(db));
      else await drain(db);
    }
  } finally { active.delete(db); }
}

export function startPreviews(db: WisporaDatabase) {
  void resumePreviews(db).catch(() => console.warn("Wispora: preview generation deferred"));
}

export function clearPreviews(db: WisporaDatabase) {
  return db.transaction("rw", db.previewJobs, db.previews, db.cacheState, async () => {
    const generation = (await db.cacheState.get("cache"))?.generation ?? 0;
    await db.previewJobs.clear();
    await db.previews.clear();
    await db.cacheState.put({ id: "cache", bytes: 0, generation: generation + 1 });
  });
}
