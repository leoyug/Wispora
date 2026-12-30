import { db } from "./database";
import { LocalFiles, type FileLink, type LocalFile } from "./localFiles";

export type ManagedFile = LocalFile & {
  name: string;
  links: (FileLink & { title: string; url?: string; itemId?: string; digestId?: string; archived?: boolean })[];
};

export async function listFiles(database = db) {
  const { localFiles, fileLinks, savedItems, digests } = database;
  return database.transaction("r", [localFiles, fileLinks, savedItems, digests], async () => {
    const files = new Map<string, ManagedFile>();
    await localFiles.each((row) => {
      files.set(row.id, { ...row, name: row.id, links: [] });
    });
    const links = await fileLinks.toArray();
    const owners = [...new Set(links.filter((l) => l.role !== "digestCover").map((l) => l.owner))];
    const items = new Map((await savedItems.bulkGet(owners)).map((row) => [row?.id, row]));
    const issues = new Map((await digests.toArray()).map((row) => [row.id, row.title]));
    for (const link of links) {
      const file = files.get(link.fileId);
      if (!file) continue;
      const item = link.role === "digestCover" ? undefined : items.get(link.owner);
      const issue = link.role === "digestCover" ? JSON.parse(link.owner)[0] as string : undefined;
      const digestId = issue && issues.has(issue) ? issue : undefined;
      const title = item?.title ?? (digestId ? issues.get(digestId) : undefined) ?? link.owner;
      if (!file.links.length) {
        const ext = /^image\/(png|jpeg|webp|gif|avif)$/i.exec(link.type)?.[1] ?? "bin";
        file.name = file.id + "." + ext;
      }
      file.links.push({ ...link, title, itemId: item?.id, digestId, archived: Boolean(item?.archivedAt), url: item?.originalUrl });
    }
    return [...files.values()];
  });
}

export async function readOriginal(file: ManagedFile, database = db) {
  const row = await database.originals.get(file.id);
  if (!row) throw new Error("Missing original");
  // Access metadata is best effort. A full disk must not prevent rescue downloads.
  await database.localFiles.update(file.id, { lastAccess: Date.now() }).catch(() => {});
  return row.blob.slice(0, row.blob.size, file.links[0]?.type ?? row.blob.type);
}

export function originalNames(files: ManagedFile[]) {
  const used = new Set<string>();
  return files.map((file) => {
    const ext = file.name.split(".").pop() || "bin";
    const title = file.links.find((link) => link.itemId)?.title || file.links[0]?.title || "Wispora";
    const clean = title.normalize("NFC").replace(/[\\/:*?"<>|\x00-\x1f]/g, "-")
      .replace(/\.(?:png|jpe?g|webp|avif|gif)$/i, "").trim();
    let stem = Array.from(clean).slice(0, /^[\x00-\x7F]*$/.test(clean) ? 160 : 60).join("").replace(/[. ]+$/, "") || "Wispora";
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(stem)) stem = "_" + stem;
    let name = stem + "." + ext;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = stem + " (" + i + ")." + ext;
    used.add(name.toLowerCase());
    return name;
  });
}

export async function exportOriginals(files: ManagedFile[], archiveName: string) {
  const names = originalNames(files);
  if (files.length === 1) return { name: names[0]!, blob: await readOriginal(files[0]!) };
  const { BlobReader, BlobWriter, ZipWriter } = await import("@zip.js/zip.js/index-native.js");
  const zip = new ZipWriter(new BlobWriter("application/zip"), { useWebWorkers: false });
  for (const [index, file] of files.entries()) {
    await zip.add(names[index]!, new BlobReader(await readOriginal(file)), { level: 0 });
  }
  return { name: archiveName, blob: await zip.close() };
}

export async function removeOriginals(files: ManagedFile[], database = db) {
  const media = new LocalFiles(database);
  const { savedItems, digests, fileLinks } = database;
  await database.transaction("rw", [savedItems, digests, ...media.tables], async () => {
    for (const file of files) {
      const current = await fileLinks.where("fileId").equals(file.id).toArray();
      const expected = new Set(file.links.map((link) => link.id));
      if (!current.length || current.length !== expected.size || current.some((link) => !expected.has(link.id)))
        throw new Error("References changed");
      for (const { owner, role } of current) {
        if (role === "digestCover") {
          const [id, slot] = JSON.parse(owner);
          const issue = await digests.get(id);
          if (issue?.localImages?.[slot]?.id !== file.id) throw new Error("Issue changed");
          delete issue.localImages[slot];
          await digests.put(issue);
        } else {
          const item = await savedItems.get(owner);
          const field = role === "cover" ? "localCover" : "localShot";
          if (!item || item[field]?.id !== file.id) throw new Error("Item changed");
          delete item[field];
          if (role !== "cover" && item.cover.websiteSource === "screenshot") item.cover.websiteSource = "default";
          if (role === "cover" || (item.cover.source === "screenshot" && !item.localCover)) {
            item.cover.source = "default";
            item.cover.image ??= item.cover.ogImage;
            delete item.cover.isUserSelected;
            delete item.cover.width;
            delete item.cover.height;
          }
          item.updatedAt = Date.now();
          await savedItems.put(item);
        }
        await media.replace(owner, role);
      }
    }
  });
}
