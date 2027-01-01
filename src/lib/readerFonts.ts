import { readFontNames } from "./fontFamilyName";
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import Dexie, { type Table } from "dexie";
import type { Language } from "./readerPreferences";

const recommendations = {
  zh: [
    ["霞鹜文楷屏幕版", "LXGW WenKai Screen", "霞鹜文楷屏幕阅读版"],
    ["朱雀仿宋", "Zhuque Fangsong", "Zhuque Fangsong (technical preview)", "朱雀仿宋（预览测试版）"],
    ["思源宋体", "Source Han Serif SC", "Source Han Serif SC VF", "Source Han Serif CN", "思源宋体 VF", "思源宋体 CN"],
    ["寒蝉全圆体", "ChillRoundF", "ChillRound", "Chill Round", "寒蝉全圆体 VF"],
  ],
  en: ["Charter", "Newsreader", "Inter", "Allo Variable", "Baskerville", "Source Serif 4", "JetBrains Mono"].map(
    (name) => [name],
  ),
};
export type ReaderFont = {
  id: string;
  name: string;
  family: string;
  language: Language;
  file?: boolean;
  identity?: string;
  enabled?: boolean;
  postscriptName?: string;
};
const db = new Dexie("wispora.readerFonts");
db.version(1).stores({ fonts: "id,language,&identity", files: "" });
const fonts: Table<ReaderFont, string> = db.table("fonts");
const files: Table<Blob, string> = db.table("files");
const useFontRecords = () => useLiveQuery(() => fonts.toArray(), []);
export const useImportedFonts = () => useFontRecords() ?? [];
export const setFontEnabled = (id: string, enabled: boolean) => fonts.update(id, { enabled });
export const renameFont = (id: string, name: string) => fonts.update(id, { name: name.trim() });
export const removeFont = (id: string) =>
  db.transaction("rw", fonts, files, async () => {
    await fonts.delete(id);
    await files.delete(id);
  });
const quote = (family: string) => JSON.stringify(family);
function supports(family: string, text: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 260;
  canvas.height = 50;
  const context = canvas.getContext("2d")!;
  function render(face: string) {
    context.clearRect(0, 0, 260, 50);
    context.font = "32px " + face;
    context.fillText(text, 0, 36);
    return context.getImageData(0, 0, 260, 50).data;
  }
  return ["monospace", "serif"].some((base) => {
    const sample = render(quote(family) + "," + base);
    const fallback = render(base);
    return sample.some((n, i) => n !== fallback[i]);
  });
}
export function fontIdentity(name: string, language: Language) {
  const simple = (label: string) => label.normalize("NFKC").toLowerCase().replace(/[ _-]/g, "");
  const key = simple(name);
  const alias = recommendations[language].find((group) => group.some((item) => simple(item) === key));
  return simple(alias?.[0] ?? name);
}
export function installedFonts(language: Language) {
  return recommendations[language].flatMap((aliases) => {
    const family = aliases.find((name) => supports(name, language === "zh" ? "阅读文字" : "Wispora"));
    return family
      ? [{ id: aliases[0]!, name: aliases[0]!, family, language, identity: fontIdentity(family, language) }]
      : [];
  });
}
export function displayFontName(font: ReaderFont) {
  if (font.file || font.name !== font.family) return font.name;
  return recommendations[font.language].find((aliases) => aliases.includes(font.family))?.[0] ?? font.name;
}

export async function updateLocalNames(names: Map<string, string>) {
  await fonts.filter((font) => !font.file).modify((font) => {
    const entry = names.get(font.family) ?? [...names].find(([family]) =>
      fontIdentity(family, font.language) === font.identity)?.[1];
    if (entry) font.postscriptName = entry;
  });
}

export async function importFont(source: File | string, postscriptName?: string) {
  let face: FontFace | undefined;
  try {
    const file = typeof source !== "string";
    let name = file ? source.name.replace(/\.[^.]+$/, "") : source;
    let family = name;
    if (file) {
      if (!/\.(ttf|otf|woff2?)$/i.test(source.name)) throw Error("format");
      const data = await source.arrayBuffer();
      if (![0x10000, 0x4f54544f, 0x774f4646, 0x774f4632].includes(new DataView(data).getUint32(0)))
        throw Error("format");
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
      family = "Wispora-" + Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join("");
      face = await new FontFace(family, data).load();
      document.fonts.add(face);
      const metadata = await readFontNames(data).catch(() => undefined);
      name = metadata?.family ?? name;
      postscriptName = metadata?.postscriptName;
    }
    const language = supports(family, "阅读文字") ? "zh" : supports(family, "Wispora") ? "en" : null;
    if (!language) throw Error("coverage");
    const identity = fontIdentity(name, language);
    const id = file ? family : "local:" + identity;
    await db.transaction("rw", fonts, files, async () => {
      await fonts.add({ id, family, name, language, file, identity, postscriptName });
      if (file) await files.add(source, id);
    });
  } finally {
    if (face) document.fonts.delete(face);
  }
}
export function useFontLoad(font?: ReaderFont) {
  const [result, setResult] = useState<{ id: string; loaded: boolean }>();
  useEffect(() => {
    setResult(undefined);
    if (!font) return;
    let disposed = false;
    let face: FontFace | undefined;
    async function load(current: ReaderFont) {
      if (current.file) {
        const blob = await files.get(current.id);
        if (!blob) return false;
        const data = await blob.arrayBuffer();
        if (current.postscriptName === undefined) {
          const names = await readFontNames(data).catch(() => undefined);
          if (!disposed) await fonts.update(current.id, { postscriptName: names?.postscriptName ?? "" }).catch(() => {});
        }
        face = await new FontFace(current.family, data).load();
        if (disposed) return;
        document.fonts.add(face);
      } else if (!supports(current.family, current.language === "zh" ? "阅读文字" : "Wispora")) return false;
      return true;
    }
    void load(font).catch(() => false).then((loaded) => {
      if (!disposed) setResult({ id: font.id, loaded: !!loaded });
    });
    return () => {
      disposed = true;
      if (face) document.fonts.delete(face);
    };
  }, [font?.id, font?.family, font?.file, font?.language]);
  const loaded = font && result?.id === font.id ? result.loaded : undefined;
  return { family: font && loaded ? quote(font.family) + ", var(--font-system)" : undefined, failed: loaded === false };
}
export function useFontFamily(font?: ReaderFont) {
  return useFontLoad(font).family;
}
export function useReaderFonts(language: Language, selected: string) {
  const imported = useFontRecords();
  const [installed, setInstalled] = useState<{ language: Language; fonts: ReaderFont[] }>();
  useEffect(() => setInstalled({ language, fonts: installedFonts(language) }), [language]);
  const list = [
    ...new Map(
      [...(installed?.fonts ?? []), ...(imported ?? [])].filter((f) => f.language === language).map((f) => [f.identity ?? f.id, f]),
    ).values(),
  ];
  const selection = ["auto", "system"].includes(selected)
    ? undefined
    : (list.find((f) => f.id === selected) ?? list.find((f) => f.identity === fontIdentity(selected, language)));
  const { family, failed } = useFontLoad(selection);
  const ready = installed?.language === language && imported !== undefined;
  return {
    // Filter after deduplication so an installed alias cannot restore a hidden font.
    fonts: list.filter((font) => font.enabled !== false).map((font) => ({ ...font, name: displayFontName(font) })),
    family,
    activeId: selection?.id ?? selected,
    missing: ready && (!selection || failed) && !["auto", "system"].includes(selected),
  };
}
