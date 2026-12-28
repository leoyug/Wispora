import type { FileEntry } from "@zip.js/zip.js/index-native.js";
import { z } from "zod";
import { parseBackup, type Backup, type readLibrary } from "./backup";
import { portablePreferences, type PortablePreferences } from "@/src/lib/backupPreferences";

const MiB = 1024 ** 2;
const maxBytes = 512 * MiB;
const maxFiles = 50000;
const tables = [
  "savedItems",
  "digests",
  "snapshots",
  "tags",
  "savedViews",
  "tasks",
  "collections",
  "collectionMemberships",
] as const;
const manifestSchema = z.object({
  format: z.literal("wispora-archive"),
  version: z.literal(1),
  exportedAt: z.number().finite(),
  counts: z.record(z.enum(tables), z.number().int().nonnegative()),
  preferences: portablePreferences,
});
export const damaged = "备份文件已损坏或内容不完整。";
const outdated = "请更新 Wispora 后再恢复此备份。";
const tooLarge = "备份超出当前支持的大小，请保留原始数据。";
export class BackupFileError extends Error {}

function checkLimit(size: number, count: number) {
  if (size > maxBytes || count > maxFiles) throw new BackupFileError(tooLarge);
}
function invalid(): never {
  throw new BackupFileError(damaged);
}
export function backupFilename(now: Date) {
  const two = (value: number) => String(value).padStart(2, "0");
  return `Wispora-Backup-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}.zip`;
}
async function hash(blob: Blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Write binary attachments once. Keep large text stores in independently readable chunks.
export async function createArchive(
  library: Awaited<ReturnType<typeof readLibrary>>,
  preferences: PortablePreferences,
) {
  const { BlobReader, BlobWriter, ZipWriter } = await import("@zip.js/zip.js/index-native.js");
  const writer = new ZipWriter(new BlobWriter("application/zip"), { useWebWorkers: false });
  let total = 0;
  const paths = new Set<string>();
  async function add(name: string, blob: Blob, level: number) {
    if (paths.has(name)) return;
    paths.add(name);
    total += blob.size;
    checkLimit(total, paths.size);
    await writer.add(name, new BlobReader(blob), { level });
  }
  const counts = Object.fromEntries(tables.map((key) => [key, library[key].length]));
  const manifest = manifestSchema.parse({
    format: "wispora-archive",
    version: 1,
    exportedAt: library.exportedAt,
    counts,
    preferences,
  });
  await add("manifest.json", new Blob([JSON.stringify(manifest)]), 6);
  for (const key of tables) {
    let part = 0;
    let lines: string[] = [];
    let length = 0;
    async function flush() {
      if (!lines.length) return;
      await add(`${key}/${part++}.jsonl`, new Blob(lines), 6);
      lines = [];
      length = 0;
    }
    for (const row of library[key]) {
      const names = new Map<Blob, string>();
      const covers =
        "cover" in row
          ? [row.cover]
          : "entries" in row
            ? [...row.entries, ...row.retrospective].map((entry) => entry.cover)
            : [];
      const images = covers.map(cover => cover.blob);
      if ("pageShot" in row && row.pageShot) images.push(row.pageShot.blob, row.pageShot.preview);
      for (const blob of images) {
        if (!blob) continue;
        checkLimit(blob.size, paths.size);
        const path = "covers/" + (await hash(blob));
        await add(path, blob, 0);
        names.set(blob, path);
      }
      const line =
        JSON.stringify(row, (_, value) =>
          value instanceof Blob ? { path: names.get(value), type: value.type } : value,
        ) + "\n";
      lines.push(line);
      length += line.length;
      if (length >= 2 * MiB) await flush();
    }
    await flush();
  }
  const file = await writer.close();
  checkLimit(file.size, paths.size);
  return file;
}

export type ImportedLibrary = { backup: Backup; preferences?: PortablePreferences };
export async function openArchive(file: Blob): Promise<ImportedLibrary> {
  try {
    checkLimit(file.size, 1);
    if ((await file.slice(0, 2).text()) !== "PK") {
      if (file.size > 100 * MiB) throw new BackupFileError(tooLarge);
      const data = JSON.parse(await file.text());
      if (data?.format === "wispora-backup" && data.version > 1) throw new BackupFileError(outdated);
      return { backup: parseBackup(data) };
    }
    const { BlobReader, BlobWriter, ZipReader } = await import("@zip.js/zip.js/index-native.js");
    const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false });
    try {
      const files = new Map<string, FileEntry>();
      let size = 0;
      for await (const entry of reader.getEntriesGenerator()) {
        if (entry.directory || entry.encrypted || files.has(entry.filename)) invalid();
        size += entry.uncompressedSize;
        checkLimit(size, files.size + 1);
        files.set(entry.filename, entry);
      }
      async function take(name: string) {
        const entry = files.get(name);
        if (!entry) return invalid();
        files.delete(name);
        const data = await entry.getData(new BlobWriter(), {
          checkSignature: true,
          onprogress(bytes) {
            if (bytes > entry.uncompressedSize) invalid();
          },
        });
        if (data.size !== entry.uncompressedSize) invalid();
        return data;
      }
      const header = JSON.parse(await (await take("manifest.json")).text());
      if (header.format === "wispora-archive" && header.version > 1) throw new BackupFileError(outdated);
      const manifest = manifestSchema.parse(header);
      const assets = new Map<string, Blob>();
      const data: Record<string, unknown> = { format: "wispora-backup", version: 1, exportedAt: manifest.exportedAt };
      for (const key of tables) {
        const rows = [];
        for (let part = 0; rows.length < manifest.counts[key]; part++) {
          const text = await (await take(`${key}/${part}.jsonl`)).text();
          for (const line of text.trimEnd().split("\n")) {
            const row = JSON.parse(line);
            const sources =
              key === "savedItems" ? [row] : key === "digests" ? [...row.entries, ...row.retrospective] : [];
            const images = sources.map(entry => ({ owner: entry.cover, field: "blob" }));
            if (key === "savedItems" && row.pageShot) {
              images.push({ owner: row.pageShot, field: "blob" }, { owner: row.pageShot, field: "preview" });
            }
            for (const { owner, field } of images) {
              if (owner[field] === undefined) continue;
              const { path, type } = owner[field];
              if (typeof type !== "string" || typeof path !== "string" || !/^covers\/[a-f0-9]{64}$/.test(path))
                invalid();
              let blob = assets.get(path);
              if (!blob) {
                blob = await take(path);
                if ("covers/" + (await hash(blob)) !== path) invalid();
                assets.set(path, blob);
              }
              owner[field] = blob.slice(0, blob.size, type);
            }
            rows.push(row);
          }
        }
        if (rows.length !== manifest.counts[key]) invalid();
        data[key] = rows;
      }
      if (files.size) invalid();
      return { backup: parseBackup(data), preferences: manifest.preferences };
    } finally {
      await reader.close();
    }
  } catch (error) {
    if (error instanceof BackupFileError) throw error;
    return invalid();
  }
}
