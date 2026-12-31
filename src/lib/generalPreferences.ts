import { initialReader, normalizeReader, type ReaderChoice, type Language } from "./readerPreferences";
import { useSyncExternalStore, type MouseEvent } from "react";

export const appearanceChoices = {
  interfaceDensity: { relaxed: "宽松", standard: "标准", compact: "紧凑" },
  cardRadius: { small: "小", medium: "中", large: "大" },
  coverSource: { og: "页面 OG 图", screenshot: "网站截图" },
  detailPreview: { screenshot: "网站截图", cover: "封面" },
  coverRatio: { auto: "自动", original: "原始比例", wide: "16:9", classic: "4:3" },
  motion: { system: "跟随系统", reduce: "始终减少" },
};
export const choices = {
  ...appearanceChoices,
  readerFont: { system: "系统字体" },
  readerSize: { normal: "16 px", large: "18 px", larger: "20 px", largest: "22 px" },
  start: { all: "全部收藏", unprocessed: "未处理", "read-later": "稍后阅读", last: "上次浏览位置" },
  layout: { cards: "卡片", list: "列表", "compact-list": "紧凑列表" },
  sort: { newest: "最新添加", oldest: "最早添加" },
  action: { details: "查看详情", visit: "访问网页" },
  tab: { foreground: "前台新标签页", background: "后台新标签页" },
};
export type GeneralPreferences = { [K in keyof typeof choices]: keyof typeof choices[K] } & { remember: boolean; reading: Record<Language, ReaderChoice> };
export const defaults: GeneralPreferences = {
  interfaceDensity: "standard", cardRadius: "medium", coverRatio: "auto", coverSource: "og", detailPreview: "screenshot", motion: "system",
  reading: { zh: initialReader, en: initialReader },
  readerFont: "system", readerSize: "normal",
  start: "all", layout: "cards", sort: "newest", remember: false, action: "details", tab: "foreground",
};
const key = "wispora.general";
const stateKey = "wispora.browse";
let current = defaults;
let last = "";
const listeners = new Set<() => void>();

export function normalizeGeneral(value: unknown): GeneralPreferences {
  const result = { ...defaults };
  if (!value || typeof value !== "object") return result;
  const data = value as Record<string, unknown>;
  for (const name of Object.keys(choices) as (keyof typeof choices)[]) {
    const option = data[name];
    if (typeof option === "string" && Object.hasOwn(choices[name], option)) Object.assign(result, { [name]: option });
  }
  if (data.layout === "compact") result.layout = "list";
  const reading = data.reading as Partial<GeneralPreferences["reading"]> | undefined;
  result.reading = { zh: normalizeReader(reading?.zh), en: normalizeReader(reading?.en) };
  result.remember = data.remember === true;
  return result;
}

function update(value: unknown) {
  current = normalizeGeneral(value);
  if (typeof document !== "undefined") {
    const root = document.documentElement.dataset;
    root.interfaceDensity = current.interfaceDensity;
    root.cardRadius = current.cardRadius;
    root.coverRatio = current.coverRatio;
    root.motion = current.motion;
  }
  listeners.forEach((notify) => notify());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function useGeneralPreferences() {
  return useSyncExternalStore(subscribe, () => current);
}
function extension() {
  return typeof browser !== "undefined" && browser.runtime?.id;
}
export async function initializeGeneral() {
  try {
    if (extension()) {
      const data = await browser.storage.local.get([key, stateKey]);
      update(data[key]);
      last = typeof data[stateKey] === "string" ? data[stateKey] : "";
      browser.storage.onChanged.addListener((changes, area) => {
        if (area !== "local") return;
        if (changes[key]) update(changes[key].newValue);
        if (changes[stateKey]) last = typeof changes[stateKey].newValue === "string" ? changes[stateKey].newValue : "";
      });
    } else {
      update(JSON.parse(localStorage.getItem(key) ?? "null"));
      last = localStorage.getItem(stateKey) ?? "";
    }
  } catch { /* The library remains available without storage. */ }
}
async function write(name: string, value: string | GeneralPreferences) {
  if (extension()) await browser.storage.local.set({ [name]: value });
  else localStorage.setItem(name, typeof value === "string" ? value : JSON.stringify(value));
}
export async function saveGeneral(next: GeneralPreferences) {
  const previous = current;
  update(next);
  const pending = current;
  try {
    await write(key, next);
  } catch (error) {
    if (current === pending) update(previous);
    throw error;
  }
  if (!next.remember) rememberBrowse(new URLSearchParams(last));
}

const locations = ["scope", "view", "collection"];
const filters = ["q", "tag", "tagId", "field", "type", "starred", "reading", "time", "kind", "folder", "status", "domain", "period"];
export function browseSnapshot(params: URLSearchParams, prefs: GeneralPreferences) {
  const snapshot = new URLSearchParams();
  const keys = prefs.remember ? [...locations, ...filters, "sort", "layout"] : prefs.start === "last" ? locations : [];
  for (const name of keys) for (const value of params.getAll(name)) snapshot.append(name, value);
  return snapshot.toString();
}
export function rememberBrowse(params: URLSearchParams) {
  const next = browseSnapshot(params, current);
  if (next === last) return;
  last = next;
  void write(stateKey, next).catch(() => undefined);
}

export function startupParams(search: string, prefs = current, saved = last) {
  const params = new URLSearchParams(search);
  const prior = new URLSearchParams(saved);
  const explicit = [...locations, ...filters, "item"].some((name) => params.has(name));
  if (!explicit) {
    if (prefs.start === "last") {
      for (const name of locations) if (prior.has(name)) params.set(name, prior.get(name)!);
    } else if (prefs.start === "read-later") params.set("view", "read-later");
    else if (prefs.start === "unprocessed") params.set("scope", "unprocessed");
    // The canonical URL may spell out scope=all when restoration is enabled.
    const samePlace = locations.every((name) => {
      const fallback = name === "scope" ? "all" : "";
      return (params.get(name) ?? fallback) === (prior.get(name) ?? fallback);
    });
    if (prefs.remember && samePlace) {
      for (const name of filters) for (const value of prior.getAll(name)) params.append(name, value);
    }
  }
  for (const name of ["layout", "sort"] as const) {
    if (params.has(name)) continue;
    const value = prefs.remember && prior.get(name);
    if (name === "layout" && value === "compact") { params.set(name,"list"); continue; }
    params.set(name, value && (Object.hasOwn(choices[name], value) || (name === "sort" && value === "updated") || (name === "sort" && value === "relevance" && params.get("q"))) ? value : prefs[name]);
  }
  return params;
}

export function visitOriginal(url: string) {
  if (!/^https?:\/\//i.test(url)) return;
  if (current.tab === "background" && extension()) {
    void browser.tabs.create({ url, active: false }).catch(() => window.open(url, "_blank", "noopener,noreferrer"));
  } else window.open(url, "_blank", "noopener,noreferrer");
}
export function onOriginalLink(event: MouseEvent<HTMLAnchorElement>) {
  event.stopPropagation();
  if (current.tab !== "background" || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  visitOriginal(event.currentTarget.href);
}

export async function openBackgroundPages(urls: string[]) {
  let opened = 0;
  for (const url of urls) {
    if (!/^https?:\/\//i.test(url)) continue;
    try {
      await browser.tabs.create({ url, active: false });
      opened++;
    } catch { /* A closed window or invalid page must not cancel the remaining tabs. */ }
  }
  return opened;
}
