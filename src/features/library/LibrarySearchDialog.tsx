import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { BrandLogo } from "@/src/components/brand/BrandLogo";
import { FolderIcon, RecentIcon, SearchIcon } from "@/src/components/ui/icons";
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import type { InspirationCollection, LibraryItem } from "@/src/domain/inspiration";
import { SiteIcon } from "@/src/components/inspiration/SiteIcon";
import { Button } from "@/src/components/ui/Button";
import { CommandMenu, CommandMenuDescription, CommandMenuFooter, CommandMenuItem, CommandMenuKeyboardHints, CommandMenuLabel, CommandMenuList, CommandMenuSearch, CommandMenuSection } from "@/src/components/ui/CommandMenu";
import { t, tf } from "@/src/i18n/ui";
import { selectSearchPreview, highlightSearchText } from "@/src/search/librarySearch";
import { hasSearchResultIntent, readSearchScope, searchFieldLabels, searchScopes, searchTimeLabels, scopeLabels, type LibraryQuery, type SearchScope, type SearchTimeRange } from "@/src/search/searchQuery";
import { observeHistory, searchHistoryRepository, type RecentSearch, type SearchHistoryRepository } from "@/src/search/searchHistory";
import { useDebouncedSearch, type SearchItems } from "./useDebouncedSearch";

export interface SearchPosition { activeId: string | null; scrollTop: number }
export interface SearchDraft extends LibraryQuery {
  scope: SearchScope;
  timeRange: SearchTimeRange;
  unreadArticlesOnly: boolean;
  immediateRevision: number;
}
interface LibrarySearchDialogProps {
  draft: SearchDraft;
  rangeLabel?: string;
  fixedScope?: LibraryQuery["scope"];
  collectionsScope?: boolean;
  inCollection?: boolean;
  collectionItemCount?: (id: string) => number;
  onOpenCollection?: (id: string) => void;
  onDraftChange: (draft: SearchDraft) => void;
  onClose: () => void;
  onSubmit: (query: LibraryQuery) => void;
  onPreview: (id: string, previewIds: string[], recent: boolean) => void;
  search: SearchItems;
  ready: boolean;
  onRetry?: () => void;
  tags: ReadonlyArray<{ id: string; name: string }>;
  libraryEmpty?: boolean;
  position: MutableRefObject<SearchPosition>;
  historyRepository?: SearchHistoryRepository;
}
export const collectionSearchPlaceholder = (searchingCollections: boolean) =>
  t(searchingCollections ? "搜索灵感集名称…" : "搜索此灵感集…");

const kindLabels = { website: "网站", article: "文章", follow: "关注源" } as const;
function Highlight({ text, terms }: { text: string; terms: readonly string[] }) {
  const parts = highlightSearchText(text, terms);
  const hit = parts.findIndex((part) => part.match);
  const match = parts[hit];
  if (!match) return text;
  return (
    <span className="search-hit">
      {hit > 0 && <span className="search-hit-before"><bdi>{parts[0]?.text}</bdi></span>}
      <mark>{match.text}</mark>
      <span className="search-hit-after">
        {parts.slice(hit + 1).map((part, i) => part.match ? <mark key={i}>{part.text}</mark> : part.text)}
      </span>
    </span>
  );
}

export function LibrarySearchDialog({ draft, rangeLabel = t("全部收藏"), fixedScope = "all", collectionsScope = false, inCollection = false, collectionItemCount, onOpenCollection, onDraftChange, onClose, onSubmit, onPreview, search, ready, onRetry, tags, libraryEmpty = false, position, historyRepository = searchHistoryRepository }: LibrarySearchDialogProps) {
  const { query } = draft;
  const [composing, setComposing] = useState(false);
  const composingRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [history, setHistory] = useState<RecentSearch[]>([]);
  const [historyError, setHistoryError] = useState(false);
  const { items, collections, presentations, pending, failed, runNow } = useDebouncedSearch(query, search, ready, composing, String(draft.immediateRevision));
  const searchingCollections = collectionsScope || Boolean(draft.collectionsOnly);
  const fixedType = searchScopes.includes(fixedScope as SearchScope) && fixedScope !== "all";
  const canChooseType = !fixedType && !collectionsScope;
  const canStar = !searchingCollections && fixedScope !== "favorites";
  const tagName = (id: string) => tags.find((tag) => tag.id === id)?.name ?? t("标签已删除");
  const showResults = searchingCollections || hasSearchResultIntent(draft) || Boolean(draft.starred || draft.readingStatus);
  const previewItems = searchingCollections ? (collections ?? []).slice(0, 8) : selectSearchPreview(items, showResults);
  const recentSearches = !showResults && !failed ? history.slice(0, 3).map((entry) => ({ ...entry, id: `history:${JSON.stringify([entry.query, entry.scope, entry.fields, entry.tagIds, entry.timeRange, entry.starred, entry.readingStatus])}` })) : [];
  const resultCount = searchingCollections ? collections?.length ?? 0 : items.length;
  const showAll = showResults && ready && !pending && !failed && resultCount > 0;
  const allLabel = tf("查看全部 {count} 条结果", { count: resultCount });
  const focusId = [...recentSearches, ...previewItems].some((item) => item.id === position.current.activeId) ? position.current.activeId : showAll ? "action:all" : recentSearches[0]?.id ?? previewItems[0]?.id;
  const focusRequest = `${showAll}:${query}:${draft.immediateRevision}:${[...recentSearches, ...previewItems].map((item) => item.id).join(",")}`;
  const onActiveChange = useCallback((id: string) => { position.current.activeId = id; }, [position]);
  const restoredScroll = useRef(false);
  const initialScroll = useRef(position.current.scrollTop);

  useEffect(() => {
    let active = true;
    const refresh = () => void historyRepository.list().then((entries) => { if (active) setHistory(entries.filter((entry) => searchScopes.includes(entry.scope as SearchScope))); });
    refresh();
    const unsubscribe = observeHistory(refresh);
    return () => { active = false; unsubscribe(); };
  }, [historyRepository]);
  useEffect(() => {
    if (!pending && listRef.current && !restoredScroll.current) {
      const frame = requestAnimationFrame(() => {
        if (!listRef.current) return;
        listRef.current.scrollTop = initialScroll.current;
        position.current.scrollTop = listRef.current.scrollTop;
        restoredScroll.current = true;
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [pending, position]);

  const change = (patch: Partial<SearchDraft>, immediate = true) => {
    const scrollTop = immediate ? listRef.current?.scrollTop ?? 0 : 0;
    position.current = { activeId: null, scrollTop };
    initialScroll.current = scrollTop;
    restoredScroll.current = false;
    onDraftChange({ ...draft, ...patch, immediateRevision: draft.immediateRevision + Number(immediate) });
  };
  const submit = () => {
    if (runNow() !== null) onSubmit({ query: query.trim(), scope: draft.scope, tagIds: draft.tagIds, fields: draft.fields, timeRange: draft.timeRange, starred: draft.starred, readingStatus: draft.readingStatus, collectionsOnly: draft.collectionsOnly });
  };
  const clearHistory = async () => {
    const cleared = await historyRepository.clear();
    if (cleared) { setHistory([]); setHistoryError(false); }
    else setHistoryError(true);
  };
  return (
    <CommandMenu isOpen isPending={pending} heightMode={query.trim() ? "content" : undefined} aria-label={t("搜索收藏")} inputValue={query} onInputChange={(value) => change({ query: value }, false)} disableAutoFocusFirst={Boolean(position.current.activeId)} onOpenChange={(open) => { if (!open && !composingRef.current) onClose(); }} onKeyDownCapture={(event) => {
      if (composingRef.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
        if (["Enter", "Escape", "ArrowDown", "ArrowUp"].includes(event.key)) event.stopPropagation();
        return;
      }
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); return; }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); event.stopPropagation(); inputRef.current?.focus(); return; }
      if (event.target === inputRef.current && event.key === "Enter") {
        if (pending || failed) { event.preventDefault(); event.stopPropagation(); }
      }
    }}>
      <CommandMenuSearch inputRef={inputRef} label={t("搜索收藏项")} placeholder={searchingCollections || inCollection ? collectionSearchPlaceholder(searchingCollections) : t("搜索名称、描述或关键词…")} clearLabel={t("清除搜索词")} onClear={() => { change({ query: "" }, false); inputRef.current?.focus(); }} onCompositionStart={() => { composingRef.current = true; setComposing(true); }} onCompositionEnd={(event) => { composingRef.current = false; setComposing(false); change({ query: event.currentTarget.value }, false); }} />
      <ScrollArea orientation="vertical" viewportProps={{ className: "command-menu-body", ref: listRef, "aria-busy": pending, onScroll: (event) => { if (restoredScroll.current && event.target === event.currentTarget) position.current.scrollTop = event.currentTarget.scrollTop; } }}>
        <p className="search-scope-note">{tf("搜索范围：{scope}", { scope: rangeLabel })}</p>
          {!ready || pending || failed || (showResults && !showAll) ? <div className="command-menu-status" role="status" aria-live="polite">{!ready ? t("正在准备本地搜索…") : pending ? t("正在更新…") : failed ? t("本地搜索暂时不可用") : tf("共 {count} 条结果 · 最多预览 8 条", { count: resultCount })}</div> : null}
          {draft.fields.length === 1 && draft.fields[0] === "snapshotText" ? <p className="search-snapshot-note">{t("仅搜索已保存的正文快照")}</p> : null}
          {failed ? <div className="command-menu-empty"><p>{t("本地搜索暂时不可用")}</p><span>{t("请重试，或返回工作台继续浏览。")}</span><Button variant="secondary" size="sm" onPress={() => { if (onRetry) onRetry(); else runNow(); }}>{t("重试")}</Button></div> : <>
            {!showResults && recentSearches.length ? <div className="search-history"><div className="search-group-heading"><h3>{t("最近搜索")}</h3><Button variant="ghost" size="sm" onPress={() => { void clearHistory(); }}>{t("清空最近搜索")}</Button></div>{historyError ? <p role="status" className="search-filter-help">{t("最近搜索未能清空，请重试。")}</p> : null}</div> : null}
            {!pending && !previewItems.length && !recentSearches.length ? <div className="command-menu-empty"><SearchIcon size={28} aria-hidden="true" /><p>{searchingCollections ? t("没有找到匹配的灵感集") : libraryEmpty ? t("还没有收藏项") : showResults ? t("没有找到匹配的收藏项") : t("开始查找收藏项")}</p><span>{searchingCollections ? t("换一个灵感集名称，或调整时间筛选。") : showResults ? t("换一个关键词，或调整工作台筛选条件。") : t("搜索名称、描述、域名、标签或已保存的正文。")}</span></div> : null}
          </>}
        <CommandMenuList style={{ display: !failed && (recentSearches.length || previewItems.length) ? undefined : "none" }} aria-label={t("搜索收藏")} preferredFocusId={focusId} focusRequest={focusRequest} onActiveChange={onActiveChange} onAction={(key) => {
          if (showAll && key === "action:all") { submit(); return; }
          const entry = recentSearches.find((item) => item.id === key);
          if (entry) { change({ query: entry.query, fields: entry.fields, scope: canChooseType ? readSearchScope(entry.scope) : "all", tagIds: entry.tagIds, timeRange: entry.timeRange ?? "all", starred: canStar && entry.starred, readingStatus: !draft.unreadArticlesOnly && (fixedScope === "article" || (canChooseType && entry.scope === "article")) ? entry.readingStatus : undefined }); inputRef.current?.focus(); return; }
          if (pending || !previewItems.some((item) => item.id === key)) return;
          position.current.scrollTop = listRef.current?.scrollTop ?? 0;
          if (searchingCollections) onOpenCollection?.(String(key));
          else onPreview(String(key), (showResults ? items : previewItems).map((item) => item.id), !showResults);
        }}>
          {showAll && <CommandMenuItem id="action:all" textValue={allLabel} className="search-view-all">
            <SearchIcon size={22} aria-hidden="true" /><CommandMenuLabel>{allLabel}</CommandMenuLabel>
          </CommandMenuItem>}
          {recentSearches.length ? <CommandMenuSection items={recentSearches}>
            {(entry) => <CommandMenuItem id={entry.id} textValue={entry.query || t("筛选收藏")} className="search-history-entry"><RecentIcon size={18} aria-hidden="true" /><span><strong>{entry.query || t("筛选收藏")}</strong><small>{[t(scopeLabels[entry.scope]), ...(entry.timeRange && entry.timeRange !== "all" ? [t(searchTimeLabels[entry.timeRange])] : []), ...entry.fields.filter((field) => field !== "all").map((field) => t(searchFieldLabels[field])), ...(entry.starred ? [t("星标")] : []), ...(entry.readingStatus ? [t(entry.readingStatus === "read" ? "已读" : "未读")] : []), ...entry.tagIds.map(tagName)].join(" · ")}</small></span></CommandMenuItem>}
          </CommandMenuSection> : null}
          <CommandMenuSection<LibraryItem | InspirationCollection> label={!showResults && previewItems.length ? t("最近打开") : undefined} items={failed ? [] : previewItems}>
          {(item) => {
            if ("name" in item) {
              const count = collectionItemCount?.(item.id);
              return <CommandMenuItem id={item.id} textValue={item.name}>
                <FolderIcon size={20} aria-hidden="true" />
                <div className="command-menu-item-copy">
                  <CommandMenuLabel>{item.name}</CommandMenuLabel>
                  {count !== undefined ? <CommandMenuDescription><span className="command-menu-host">
                    {count === 1 ? t("1 个收藏项") : tf("{count} 个收藏项", { count })}
                  </span></CommandMenuDescription> : null}
                </div>
                <span className="command-menu-kind">{t("灵感集")}</span>
              </CommandMenuItem>;
            }
            const presentation = presentations.get(item.id); return <CommandMenuItem id={item.id} textValue={item.title}><SiteIcon item={item} /><div className="command-menu-item-copy"><CommandMenuLabel><Highlight text={item.title} terms={presentation?.titleTerms ?? []} /></CommandMenuLabel><CommandMenuDescription><span className="command-menu-host">{item.siteHost}</span>{(presentation?.text || item.description) ? <span className="command-menu-excerpt">{presentation?.source === "snapshotText" ? `${t("正文")} · ` : presentation?.source === "tags" ? `${t("标签")} · ` : ""}<Highlight text={presentation?.text ?? item.description} terms={presentation?.terms ?? []} /></span> : null}</CommandMenuDescription></div><span className="command-menu-kind">{t(kindLabels[item.kind])}</span></CommandMenuItem>; }}
          </CommandMenuSection>
        </CommandMenuList>
      </ScrollArea>
      <CommandMenuFooter><CommandMenuKeyboardHints action={t("打开")} />
        <svg aria-hidden="true" width="0" height="0" style={{ position: "absolute" }}>
          <filter id="search-brand-ink" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" result="ink" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 -1.1 1.1 0" />
            <feFlood floodColor="var(--color-border-strong)" />
            <feComposite in2="ink" operator="in" />
          </filter>
        </svg>
        <BrandLogo decorative className="search-brand" /></CommandMenuFooter>
    </CommandMenu>
  );
}
