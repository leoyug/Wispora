import { BrandLogo } from "@/src/components/brand/BrandLogo";
import {Filter as FilterIcon} from "kubai-icons-react/line";
import { FolderIcon, RecentIcon, SearchIcon } from "@/src/components/ui/icons";
import { useCallback, useEffect, useId, useRef, useState, type MutableRefObject } from "react";
import type { InspirationCollection, LibraryItem } from "@/src/domain/inspiration";
import { SiteIcon } from "@/src/components/inspiration/SiteIcon";
import { Badge } from "@/src/components/ui/Badge";
import { Button } from "@/src/components/ui/Button";
import { CommandMenu, CommandMenuDescription, CommandMenuFooter, CommandMenuItem, CommandMenuKeyboardHints, CommandMenuLabel, CommandMenuList, CommandMenuSearch, CommandMenuSection } from "@/src/components/ui/CommandMenu";
import { FacetFilter } from "@/src/components/ui/FacetFilter";
import { ToggleGroup, ToggleGroupItem } from "@/src/components/ui/ToggleGroup";
import { t, tf } from "@/src/i18n/ui";
import { selectSearchPreview, highlightSearchText } from "@/src/search/librarySearch";
import { expandSearchFields, hasSearchResultIntent, indexedSearchFields, readSearchFields, readSearchScope, searchFieldLabels, searchScopes, searchTimeLabels, searchTimeRanges, scopeLabels, type LibraryQuery, type SearchScope, type SearchTimeRange } from "@/src/search/searchQuery";
import { observeHistory, searchHistoryRepository, type RecentSearch, type SearchHistoryRepository } from "@/src/search/searchHistory";
import { searchFilterIcons } from "./searchFilterIcons";
import { useDebouncedSearch, type SearchItems } from "./useDebouncedSearch";

export interface SearchPosition { activeId: string | null; scrollTop: number }
export interface SearchDraft extends LibraryQuery {
  scope: SearchScope;
  timeRange: SearchTimeRange;
  unreadArticlesOnly: boolean;
  filtersOpen: boolean;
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
  const filterId = useId();
  const filterCheckpoint = useRef(draft);
  const filterPosition = useRef({ ...position.current });
  const { items, collections, presentations, pending, failed, runNow } = useDebouncedSearch(query, search, ready, composing, String(draft.immediateRevision));
  const searchingCollections = collectionsScope || Boolean(draft.collectionsOnly);
  const fixedType = searchScopes.includes(fixedScope as SearchScope) && fixedScope !== "all";
  const canChooseType = !fixedType && !collectionsScope;
  const canChooseReading = !searchingCollections && !draft.unreadArticlesOnly
    && (fixedScope === "article" || draft.scope === "article");
  const canStar = !searchingCollections && fixedScope !== "favorites";
  const showResults = searchingCollections || hasSearchResultIntent(draft) || Boolean(draft.starred || draft.readingStatus);
  const previewItems = searchingCollections ? (collections ?? []).slice(0, 8) : selectSearchPreview(items, showResults);
  const recentSearches = !showResults && !draft.filtersOpen && !failed ? history.slice(0, 3).map((entry) => ({ ...entry, id: `history:${JSON.stringify([entry.query, entry.scope, entry.fields, entry.tagIds, entry.timeRange, entry.starred, entry.readingStatus])}` })) : [];
  const resultCount = searchingCollections ? collections?.length ?? 0 : items.length;
  const showAll = showResults && ready && !pending && !failed && !draft.filtersOpen && resultCount > 0;
  const allLabel = tf("查看全部 {count} 条结果", { count: resultCount });
  const focusId = [...recentSearches, ...previewItems].some((item) => item.id === position.current.activeId) ? position.current.activeId : showAll ? "action:all" : recentSearches[0]?.id ?? previewItems[0]?.id;
  const focusRequest = `${showAll}:${query}:${draft.immediateRevision}:${[...recentSearches, ...previewItems].map((item) => item.id).join(",")}:${draft.filtersOpen}`;
  const onActiveChange = useCallback((id: string) => { position.current.activeId = id; }, [position]);
  const restoredScroll = useRef(false);
  const initialScroll = useRef(position.current.scrollTop);
  const resultScroll = useRef(position.current.scrollTop);
  const selectedFields = expandSearchFields(draft.fields) ?? [];
  const tagName = (id: string) => tags.find((tag) => tag.id === id)?.name ?? t("标签已删除");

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
  }, [pending, position, draft.filtersOpen]);

  const change = (patch: Partial<SearchDraft>, immediate = true) => {
    const scrollTop = draft.filtersOpen || immediate ? listRef.current?.scrollTop ?? 0 : 0;
    position.current = { activeId: null, scrollTop };
    initialScroll.current = scrollTop;
    if (!draft.filtersOpen) resultScroll.current = 0;
    restoredScroll.current = false;
    onDraftChange({ ...draft, ...patch, immediateRevision: draft.immediateRevision + Number(immediate) });
  };
  const showFilters = (open: boolean, apply = false) => {
    if (open) {
      resultScroll.current = listRef.current?.scrollTop ?? 0;
      filterCheckpoint.current = draft;
      filterPosition.current = { ...position.current, scrollTop: resultScroll.current };
    }
    // Filter edits remain a draft until confirmed. Cancellation keeps the current
    // keyword while restoring only the filter values and prior result position.
    const checkpoint = filterCheckpoint.current;
    const restore = !open && !apply ? {
      scope: checkpoint.scope, tagIds: checkpoint.tagIds, fields: checkpoint.fields,
      timeRange: checkpoint.timeRange, starred: checkpoint.starred, readingStatus: checkpoint.readingStatus, collectionsOnly: checkpoint.collectionsOnly,
    } : {};
    initialScroll.current = open || apply ? 0 : resultScroll.current;
    if (!open) position.current = apply ? { activeId: null, scrollTop: 0 } : { ...filterPosition.current };
    restoredScroll.current = false;
    onDraftChange({ ...draft, ...restore, filtersOpen: open, immediateRevision: draft.immediateRevision + Number(!open) });
    if (!open) requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  };
  const submit = () => {
    if (runNow() !== null) onSubmit({ query: query.trim(), scope: draft.scope, tagIds: draft.tagIds, fields: draft.fields, timeRange: draft.timeRange, starred: draft.starred, readingStatus: draft.readingStatus, collectionsOnly: draft.collectionsOnly });
  };
  const reset = () => {
    change({ scope: "all", tagIds: [], fields: ["all"], timeRange: "all", starred: false, readingStatus: undefined, collectionsOnly: false });
    // The now-disabled clear action cannot keep focus. Keep Escape and typing
    // inside the command menu rather than falling through to modal dismissal.
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  };
  const clearHistory = async () => {
    const cleared = await historyRepository.clear();
    if (cleared) { setHistory([]); setHistoryError(false); }
    else setHistoryError(true);
  };
  const conditions = [
    ...(draft.scope !== "all" ? [{ id: "scope", label: t(scopeLabels[draft.scope]), remove: () => change({ scope: "all", readingStatus: undefined }) }] : []),
    ...(draft.collectionsOnly ? [{ id: "collections", label: t("灵感集"), remove: () => change({ collectionsOnly: false }) }] : []),
    ...(draft.starred ? [{ id: "starred", label: t("星标"), remove: () => change({ starred: false }) }] : []),
    ...(draft.readingStatus ? [{ id: "reading", label: t(draft.readingStatus === "read" ? "已读" : "未读"), remove: () => change({ readingStatus: undefined }) }] : []),
    ...(draft.timeRange !== "all" ? [{ id: "time", label: t(searchTimeLabels[draft.timeRange]), remove: () => change({ timeRange: "all" }) }] : []),
    ...draft.tagIds.map((id) => ({ id: `tag:${id}`, label: `#${tagName(id)}`, remove: () => change({ tagIds: draft.tagIds.filter((value) => value !== id) }) })),
    ...selectedFields.map((field) => ({ id: `field:${field}`, label: t(searchFieldLabels[field]), remove: () => change({ fields: readSearchFields(selectedFields.filter((value) => value !== field)) }) })),
  ];
  const tagOptions = [...tags.map((tag) => ({ id: tag.id, label: `#${tag.name}` })), ...draft.tagIds.filter((id) => !tags.some((tag) => tag.id === id)).map((id) => ({ id, label: `#${t("标签已删除")}` }))];

  return (
    <CommandMenu isOpen isPending={pending} heightMode={!draft.filtersOpen && query.trim() ? "content" : undefined} aria-label={t("搜索收藏")} inputValue={query} onInputChange={(value) => change({ query: value }, false)} disableAutoFocusFirst={Boolean(position.current.activeId)} onOpenChange={(open) => { if (!open && !composingRef.current) onClose(); }} onKeyDownCapture={(event) => {
      if (composingRef.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
        if (["Enter", "Escape", "ArrowDown", "ArrowUp"].includes(event.key)) event.stopPropagation();
        return;
      }
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (draft.filtersOpen) showFilters(false); else onClose(); return; }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); event.stopPropagation(); inputRef.current?.focus(); return; }
      if (draft.filtersOpen && (event.metaKey || event.ctrlKey) && event.key === "Enter") { event.preventDefault(); event.stopPropagation(); showFilters(false, true); return; }
      if (event.target === inputRef.current && event.key === "Enter") {
        if (draft.filtersOpen) { event.preventDefault(); event.stopPropagation(); showFilters(false, true); }
        else if (pending || failed) { event.preventDefault(); event.stopPropagation(); }
      }
    }}>
      <CommandMenuSearch inputRef={inputRef} label={t("搜索收藏项")} placeholder={searchingCollections || inCollection ? collectionSearchPlaceholder(searchingCollections) : t("搜索名称、描述或关键词…")} clearLabel={t("清除搜索词")} onClear={() => { change({ query: "" }, false); inputRef.current?.focus(); }} onCompositionStart={() => { composingRef.current = true; setComposing(true); }} onCompositionEnd={(event) => { composingRef.current = false; setComposing(false); change({ query: event.currentTarget.value }, false); }} actions={<Button slot={null} variant="secondary" size="sm" className="toolbar-trigger search-filter-toggle" aria-label={draft.filtersOpen ? t("取消筛选更改，返回结果") : t("打开筛选")} aria-expanded={draft.filtersOpen} aria-controls={draft.filtersOpen ? filterId : undefined} onPress={() => showFilters(!draft.filtersOpen)}><FilterIcon size={18} aria-hidden="true" />{t("筛选")}</Button>} />
      <div className="command-menu-body" ref={listRef} onScroll={(event) => { if (restoredScroll.current && event.target === event.currentTarget) position.current.scrollTop = event.currentTarget.scrollTop; }} aria-busy={pending}>
        <p className="search-scope-note">{tf("搜索范围：{scope}", { scope: rangeLabel })}</p>
        {draft.filtersOpen ? <div className="search-filter-panel" id={filterId}>
          <div className="search-filter-heading"><div className="search-filter-heading-copy"><h2>{t("筛选条件")}</h2>{!searchingCollections ? <span id={`${filterId}-help`}>{t("未限定时搜索全部字段")}</span> : null}</div><Button variant="ghost" size="sm" isDisabled={!conditions.length} onPress={reset}>{t("清空筛选")}</Button></div>
          {canChooseType ? <ToggleGroup label={t("类型")} labelIcon={<searchFilterIcons.type size={14} aria-hidden="true" />} selectedKeys={draft.collectionsOnly ? ["collections"] : draft.scope === "all" ? [] : [draft.scope]} onSelectionChange={(keys) => {
            const type = String([...keys][0] ?? "all");
            if (type === "collections") change({ collectionsOnly: true, scope: "all", tagIds: [], fields: ["all"], starred: false, readingStatus: undefined });
            else change({ collectionsOnly: false, scope: readSearchScope(type as SearchScope), readingStatus: undefined });
          }}>{searchScopes.filter((scope) => scope !== "all").map((scope) => <ToggleGroupItem key={scope} id={scope}>{t(scopeLabels[scope])}</ToggleGroupItem>)}{fixedScope === "all" && onOpenCollection ? <ToggleGroupItem id="collections">{t("灵感集")}</ToggleGroupItem> : null}</ToggleGroup> : null}
          {canStar || canChooseReading ? <ToggleGroup label={t("状态")} labelIcon={<searchFilterIcons.status size={14} aria-hidden="true" />} selectionMode="multiple" selectedKeys={[...(draft.starred ? ["starred"] : []), ...(draft.readingStatus ? [draft.readingStatus] : [])]} onSelectionChange={(keys) => {
            const statuses = [...keys].filter((key) => key === "read" || key === "unread");
            const readingStatus = statuses.find((key) => key !== draft.readingStatus) ?? statuses[0];
            change({ starred: keys.has("starred"), readingStatus });
          }}>
            {canStar ? <ToggleGroupItem id="starred">{t("星标")}</ToggleGroupItem> : null}
            {canChooseReading ? <ToggleGroupItem id="read">{t("已读")}</ToggleGroupItem> : null}
            {canChooseReading ? <ToggleGroupItem id="unread">{t("未读")}</ToggleGroupItem> : null}
          </ToggleGroup> : null}
          <ToggleGroup label={t("时间")} labelIcon={<searchFilterIcons.time size={14} aria-hidden="true" />} selectedKeys={draft.timeRange === "all" ? [] : [draft.timeRange]} onSelectionChange={(keys) => change({ timeRange: String([...keys][0] ?? "all") as SearchTimeRange })}>{searchTimeRanges.map((time) => <ToggleGroupItem key={time} id={time}>{t(searchTimeLabels[time])}</ToggleGroupItem>)}</ToggleGroup>
          {!searchingCollections && tagOptions.length ? <FacetFilter label={t("标签")} icon={<searchFilterIcons.tag size={14} aria-hidden="true" />} presentation="inline" options={tagOptions} selectedValues={draft.tagIds} onChange={(tagIds) => change({ tagIds })} /> : null}
          {!searchingCollections ? <ToggleGroup label={t("搜索字段")} labelIcon={<searchFilterIcons.field size={14} aria-hidden="true" />} aria-describedby={`${filterId}-help`} selectionMode="multiple" selectedKeys={selectedFields} onSelectionChange={(keys) => change({ fields: readSearchFields([...keys]) })}>{indexedSearchFields.map((field) => <ToggleGroupItem key={field} id={field}>{t(searchFieldLabels[field])}</ToggleGroupItem>)}</ToggleGroup> : null}
        </div> : <>
          {conditions.length ? <section className="search-condition-summary" aria-label={t("当前搜索条件")}><p>{tf("筛选条件 {count}", { count: conditions.length })}</p><div className="search-condition-chips">{conditions.map((condition) => <Badge key={condition.id} variant="choice" removable onPress={() => { condition.remove(); requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true })); }} aria-label={tf("移除条件 {name}", { name: condition.label })}>{condition.label}</Badge>)}</div></section> : null}
          {!ready || pending || failed || (showResults && !showAll) ? <div className="command-menu-status" role="status" aria-live="polite">{!ready ? t("正在准备本地搜索…") : pending ? t("正在更新…") : failed ? t("本地搜索暂时不可用") : tf("共 {count} 条结果 · 最多预览 8 条", { count: resultCount })}</div> : null}
          {draft.fields.length === 1 && draft.fields[0] === "snapshotText" ? <p className="search-snapshot-note">{t("仅搜索已保存的正文快照")}</p> : null}
          {failed ? <div className="command-menu-empty"><p>{t("本地搜索暂时不可用")}</p><span>{t("请重试，或返回工作台继续浏览。")}</span><Button variant="secondary" size="sm" onPress={() => { if (onRetry) onRetry(); else runNow(); }}>{t("重试")}</Button></div> : <>
            {!showResults && recentSearches.length ? <div className="search-history"><div className="search-group-heading"><h3>{t("最近搜索")}</h3><Button variant="ghost" size="sm" onPress={() => { void clearHistory(); }}>{t("清空最近搜索")}</Button></div>{historyError ? <p role="status" className="search-filter-help">{t("最近搜索未能清空，请重试。")}</p> : null}</div> : null}
            {!pending && !previewItems.length && !recentSearches.length ? <div className="command-menu-empty"><SearchIcon size={28} aria-hidden="true" /><p>{searchingCollections ? t("没有找到匹配的灵感集") : libraryEmpty ? t("还没有收藏项") : showResults ? t("没有找到匹配的收藏项") : t("开始查找收藏项")}</p><span>{searchingCollections ? t("换一个灵感集名称，或调整时间筛选。") : showResults ? t("换一个关键词，或调整搜索范围和字段。") : t("搜索名称、描述、域名、标签或已保存的正文。")}</span>{showResults && conditions.length ? <Button variant="secondary" size="sm" onPress={reset}>{t("清空筛选")}</Button> : null}</div> : null}
          </>}
        </>}
        <CommandMenuList style={{ display: !draft.filtersOpen && !failed && (recentSearches.length || previewItems.length) ? undefined : "none" }} aria-label={t("搜索收藏")} preferredFocusId={focusId} focusRequest={focusRequest} onActiveChange={onActiveChange} onAction={(key) => {
          if (showAll && key === "action:all") { submit(); return; }
          const entry = recentSearches.find((item) => item.id === key);
          if (entry) { change({ query: entry.query, fields: entry.fields, scope: canChooseType ? readSearchScope(entry.scope) : "all", tagIds: entry.tagIds, timeRange: entry.timeRange ?? "all", starred: canStar && entry.starred, readingStatus: !draft.unreadArticlesOnly && (fixedScope === "article" || (canChooseType && entry.scope === "article")) ? entry.readingStatus : undefined }); inputRef.current?.focus(); return; }
          if (pending || draft.filtersOpen || !previewItems.some((item) => item.id === key)) return;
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
          <CommandMenuSection<LibraryItem | InspirationCollection> label={!showResults && previewItems.length ? t("最近打开") : undefined} items={draft.filtersOpen || failed ? [] : previewItems}>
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
      </div>
      {draft.filtersOpen ? <CommandMenuFooter className="search-filter-footer"><Button variant="ghost" size="sm" onPress={() => showFilters(false)} aria-keyshortcuts="Escape">{t("取消")}</Button><Button variant="contrast" size="sm" onPress={() => showFilters(false, true)} isDisabled={composing}>{t("确定")}</Button></CommandMenuFooter> : <CommandMenuFooter><CommandMenuKeyboardHints action={t("打开")} />
        <svg aria-hidden="true" width="0" height="0" style={{ position: "absolute" }}>
          <filter id="search-brand-ink" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" result="ink" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 -1.1 1.1 0" />
            <feFlood floodColor="var(--color-border-strong)" />
            <feComposite in2="ink" operator="in" />
          </filter>
        </svg>
        <BrandLogo decorative className="search-brand" /></CommandMenuFooter>}
    </CommandMenu>
  );
}
