import "fake-indexeddb/auto";
import { readFile } from "node:fs/promises";
import { expect, it, vi } from "vitest";
import Dexie from "dexie";
import { importFont, removeFont, setFontEnabled, renameFont } from "./readerFonts";

it("rolls back a failed blob write and deduplicates renamed, disabled families across weights", async () => {
  const faces = new Set();
  vi.stubGlobal("FontFace", class {
    async load() { return this; }
  });
  vi.stubGlobal("document", {
    fonts: faces,
    createElement: () => ({
      getContext: () => ({
        font: "",
        clearRect() {},
        fillText() {},
        getImageData() { return { data: [Number(this.font.includes("Wispora-"))] }; },
      }),
    }),
  });
  const db = new Dexie("wispora.readerFonts");
  try {
    const file = async (weight: number) => new File([
      await readFile(`node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${weight}-normal.woff2`),
    ], weight + ".woff2");
    const regular = await file(400);
    await expect(importFont(new File(["bad"], "broken.ttf"))).rejects.toThrow();
    await expect(importFont(new File(["invalid"], "broken.woff2"))).rejects.toThrow("format");
    const original = IDBObjectStore.prototype.add;
    const write = vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === "files") throw new DOMException("Full", "QuotaExceededError");
      return original.apply(this, args);
    });
    await expect(importFont(regular)).rejects.toMatchObject({ name: "QuotaExceededError" });
    write.mockRestore();
    await db.open();
    const fonts = db.table("fonts");
    const files = db.table("files");
    expect(await fonts.count()).toBe(0);
    expect(await files.count()).toBe(0);
    expect(faces.size).toBe(0);
    await importFont(regular);
    await expect(importFont(regular)).rejects.toMatchObject({ name: "ConstraintError" });
    const [font] = await fonts.toArray();
    await renameFont(font.id, "Custom");
    await setFontEnabled(font.id, false);
    await expect(importFont(await file(700))).rejects.toMatchObject({ name: "ConstraintError" });
    expect(await fonts.toArray()).toMatchObject([{ name: "Custom", enabled: false }]);
    expect(await files.count()).toBe(1);
    await removeFont(font.id);
    expect(await files.count()).toBe(0);
    expect(faces.size).toBe(0);
  } finally {
    db.close();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
