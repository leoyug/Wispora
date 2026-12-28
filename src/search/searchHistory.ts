import { expandSearchFields, hasSearchResultIntent, readSearchFields, readSearchTimeRange, type LibraryQuery } from "./searchQuery";

type SearchRange = "later" | "collections" | "digests";
type HistoryQuery = LibraryQuery & { range?: SearchRange };
export interface RecentSearch extends HistoryQuery { usedAt: number }
export const SEARCH_HISTORY_KEY = "wispora.search.history";
const scopes = new Set(["all", "website", "article", "follow", "favorites", "unprocessed"]);

export function normalizeRecentSearches(value: unknown): RecentSearch[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((entry): RecentSearch[] => {
    if (!entry || typeof entry !== "object" || typeof entry.query !== "string" || !scopes.has(entry.scope)
      || !Array.isArray(entry.tagIds) || !entry.tagIds.every((id: unknown) => typeof id === "string")
      || typeof entry.usedAt !== "number" || !Number.isFinite(entry.usedAt)) return [];
    return [{ ...(["later", "collections", "digests"].includes(entry.range) ? { range: entry.range } : {}), query: entry.query.trim().replace(/\s+/g, " "), scope: entry.scope, tagIds: [...new Set<string>(entry.tagIds)].sort(), timeRange: readSearchTimeRange(entry.timeRange), fields: readSearchFields(entry.fields ?? entry.field), ...(entry.starred === true ? { starred: true } : {}), ...(entry.readingStatus === "read" || entry.readingStatus === "unread" ? { readingStatus: entry.readingStatus } : {}), usedAt: entry.usedAt }];
  }).sort((a, b) => b.usedAt - a.usedAt).filter((entry) => {
    if (!hasSearchResultIntent(entry) && !entry.starred && !entry.readingStatus) return false;
    const key = JSON.stringify([entry.query.toLocaleLowerCase(), entry.scope, entry.range, expandSearchFields(entry.fields) ?? "all", entry.tagIds, entry.timeRange, entry.starred, entry.readingStatus]);
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).slice(0, 6);
}

const enabledKey = "wispora.search.history.enabled";
const extension = () => typeof browser !== "undefined" && !!browser.runtime?.id;

export async function historyEnabled() {
  return extension() ? (await browser.storage.local.get(enabledKey))[enabledKey] !== false
    : window.localStorage.getItem(enabledKey) !== "false";
}

export async function setHistoryEnabled(enabled: boolean) {
  await navigator.locks.request(SEARCH_HISTORY_KEY, async () => {
    if (extension()) await browser.storage.local.set({ [enabledKey]: enabled });
    else window.localStorage.setItem(enabledKey, String(enabled));
  });
}

export function observeHistory(refresh: () => void) {
  if (!extension()) {
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }
  const listener = (changes: Record<string, unknown>) => {
    if (enabledKey in changes || SEARCH_HISTORY_KEY in changes) refresh();
  };
  browser.storage.local.onChanged.addListener(listener);
  return () => browser.storage.local.onChanged.removeListener(listener);
}

export interface SearchHistoryStorage { enabled?: () => Promise<boolean>; read: () => Promise<unknown>; write: (value: RecentSearch[]) => Promise<void> }
const storage: SearchHistoryStorage = {
  enabled: historyEnabled,
  async read() {
    if (typeof browser !== "undefined" && browser.runtime?.id) return (await browser.storage.local.get(SEARCH_HISTORY_KEY))[SEARCH_HISTORY_KEY];
    const value = window.localStorage.getItem(SEARCH_HISTORY_KEY);
    return value ? JSON.parse(value) : [];
  },
  async write(value) {
    if (typeof browser !== "undefined" && browser.runtime?.id) await browser.storage.local.set({ [SEARCH_HISTORY_KEY]: value });
    else window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(value));
  },
};

export function createSearchHistoryRepository(adapter: SearchHistoryStorage = storage) {
  const read = async () => { try { return normalizeRecentSearches(await adapter.read()); } catch { return []; } };
  const mutate = (update: (current: RecentSearch[]) => RecentSearch[], recording = false) => {
    return navigator.locks.request(SEARCH_HISTORY_KEY, async () => {
      const next = update(await read());
      try {
        if (recording && adapter.enabled && !await adapter.enabled()) return true;
        await adapter.write(next);
        return true;
      } catch { return false; }
    }).catch(() => false);
  };
  return {
    list: read,
    remove: (entries: RecentSearch[]) => mutate((current) => current.filter(row => !entries.some(entry =>
      entry.usedAt === row.usedAt && entry.query === row.query && entry.scope === row.scope && entry.range === row.range))),
    record: (query: HistoryQuery) => mutate((current) => normalizeRecentSearches([{ ...query, usedAt: Date.now() }, ...current]), true),
    clear: () => mutate(() => []),
  };
}
export const searchHistoryRepository = createSearchHistoryRepository();
export type SearchHistoryRepository = ReturnType<typeof createSearchHistoryRepository>;
