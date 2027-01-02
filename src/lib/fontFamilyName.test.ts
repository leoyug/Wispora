import { expect, it } from "vitest";
import { localFontNames, readFontNames } from "./fontFamilyName";

it("reads the PostScript record independently of the preferred family", async () => {
  const bytes = new ArrayBuffer(256);
  const view = new DataView(bytes);
  view.setUint32(0, 0x10000);
  view.setUint16(4, 1);
  view.setUint32(12, 0x6e616d65);
  view.setUint32(20, 28);
  view.setUint32(24, 228);
  view.setUint16(30, 2);
  view.setUint16(32, 30);
  let offset = 0;
  for (const [i, id, text] of [[0, 16, "Demo Font"], [1, 6, "DemoFont-Regular"]] as const) {
    const record = 34 + i * 12;
    view.setUint16(record, 3);
    view.setUint16(record + 6, id);
    view.setUint16(record + 8, text.length * 2);
    view.setUint16(record + 10, offset);
    for (const char of text) {
      view.setUint16(58 + offset, char.charCodeAt(0));
      offset += 2;
    }
  }
  expect(await readFontNames(bytes)).toEqual({ family:"Demo Font", postscriptName:"DemoFont-Regular" });
});

it("prefers a regular face over another weight", () => {
  const faces = ["Bold", "Regular", "Italic"].map(style => ({ family:"Demo", style, postscriptName:"Demo-" + style }));
  expect(localFontNames(faces).get("Demo")).toBe("Demo-Regular");
});

it("reads a shared family and embedded PostScript names from real WOFF2 weights", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const weight of [400, 700]) {
    const data = await readFile(`node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${weight}-normal.woff2`);
    expect(await readFontNames(Uint8Array.from(data).buffer)).toEqual({
      family: "JetBrains Mono",
      // Both Fontsource subsets embed the same name, including weight 700.
      postscriptName: "JetBrainsMono-Regular",
    });
  }
});
