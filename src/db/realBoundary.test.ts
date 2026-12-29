vi.mock("dompurify", () => ({ default: { sanitize: (html: string) => html } }));
import "fake-indexeddb/auto";
import { afterEach, expect, it, vi } from "vitest";
import { WisporaDatabase } from "./database";
import { InspirationRepository } from "./repository";
import { createBackup, readLibrary } from "./backup";
import { createArchive, openArchive } from "./backupArchive";
const source = new WisporaDatabase("real-boundary");
afterEach(() => source.delete());
it.runIf(import.meta.env.WISPORA_LARGE_TEST === "1")(
  "checks real legacy and zip sizes",
  async () => {
    const repo = new InspirationRepository(source);
    await repo.createSavedItem({ kind: "website", url: "https://example.org/" });
    const json = JSON.stringify(await createBackup(source));
    const legacy = new Blob([json, " ".repeat(100 * 1024 ** 2 - new Blob([json]).size)]);
    expect((await openArchive(legacy)).backup.savedItems.length).toBe(1);
    await expect(openArchive(new Blob([legacy, " "]))).rejects.toThrow(/超出/);
    console.log("JSON", legacy.size);
    const library = await readLibrary(source);
    const limit = 512 * 1024 ** 2;
    const blob = new Blob([new Uint8Array(limit - 32768)], { type: "image/png" });
    library.savedItems[0]!.cover.blob = blob;
    const archive = await createArchive(library, {});
    // Fill the remaining bytes with a legal ZIP end-of-central-directory comment.
    const gap = limit - archive.size;
    expect(await archive.slice(-22, -20).text()).toBe("PK");
    const padded = new Blob([archive.slice(0, -2), new Uint16Array([gap]), new Uint8Array(gap)]);
    expect(padded.size).toBe(limit);
    expect((await openArchive(padded)).backup.savedItems[0]?.cover.blob).toMatchObject({ size: blob.size });
    await expect(openArchive(new Blob([padded, " "]))).rejects.toThrow(/超出/);
    console.log("ZIP", padded.size);
  },
  120000,
);
