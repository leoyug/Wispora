import { ImageNavigation } from "../settings/ImageNavigation";
import { useResultBatch } from "./useResultBatch";
import {useLayoutPreferences} from "./useLayoutPreferences"
import {CompactSearch, SidebarToggle, SidebarSearch} from "@/src/components/layout/AppShell"
import {WorkbenchFilters} from "./WorkbenchFilters"
import {refine,type FiltersState} from "./filterLibrary"
import {initial,type ViewConfig} from '@/src/components/inspiration/LayoutPreferences'
import { FilterIcon } from "@/src/components/icons/tabler";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {ToolbarAddMenu} from "@/src/components/inspiration/FloatingAddMenu"

import { useBackupReminder } from "@/src/features/settings/useBackupReminder";
import { BatchToolbar, links, usePageOpener } from "./BatchToolbar";
import { useStatusPreview } from "./useStatusPreview";
import { useBatchSelection } from "./useBatchSelection";
import { usePinOrder } from "./usePinOrder";
import { orderControls } from "@/src/components/inspiration/orderControls";
import { SidebarNavItem } from "@/src/components/layout/SidebarNavItem";
import {
  ArchiveIcon,
  TagsIcon,
  ListChecksIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileIcon,
  ColorPaletteIcon,
  FolderPlusIcon,
  SparklesIcon,
  MinusCircleIcon,
  MoreIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
  StarIcon,
  TrashIcon,
} from "@/src/components/ui/icons";
import { useLiveQuery } from "dexie-react-hooks";
import { memo, useContext, useLayoutEffect, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { withRequestedHostPermissions } from "@/src/ai/hostPermissions";
import { capturePermissionPattern, importSavedUrls, joinedImportTarget } from "@/src/features/import/importSavedUrls";
import type { CaptureResponse, ExtensionRequest } from "@/src/capture/types";
import { CollectionCard } from "@/src/components/inspiration/CollectionCard";
import { CollectionEmptyState } from "@/src/components/inspiration/CollectionEmptyState";
import { InspirationCard } from "@/src/components/inspiration/InspirationCard";
import { InspirationListItem } from "@/src/components/inspiration/InspirationListItem";
import { getReadStatusAction } from "@/src/components/inspiration/ReadStatusButton";
import { AppShell, type LibraryDestination } from "@/src/components/layout/AppShell";
import { Breadcrumbs, BreadcrumbsItem } from "@/src/components/ui/Breadcrumbs";
import { Badge } from "@/src/components/ui/Badge";
import { Button } from "@/src/components/ui/Button";
import { ConfirmDialog } from "@/src/components/ui/ConfirmDialog";
import { SearchTrigger } from "@/src/components/ui/SearchTrigger";
import { AnchoredContextMenu, ContextMenu, type ContextMenuAction } from "@/src/components/ui/ContextMenu";

import { LibraryLayoutSelect, type LibraryLayoutMode } from "@/src/components/inspiration/LibraryLayoutSelect";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { SelectedTagBar } from "@/src/components/ui/SelectedTagBar";
import { useToast } from "@/src/components/ui/Toast";
import { seedDevelopmentData } from "@/src/db/developmentSeed";
import { comparePosition, inspirationRepository, type DeletedSavedItem } from "@/src/db/repository";
import { type CollectionMembership, type InspirationCollection, type LibraryItem, type LibraryScope, type SavedItemKind, type UpdateSavedItemInput } from "@/src/domain/inspiration";
import { isSavedItemProcessed, isUnreadArticle, readLaterViewId } from "@/src/domain/inspiration";
import { useAppLanguage } from "@/src/i18n/useLanguage";
import { createLibraryProjection, sameContent } from "./libraryProjection";
import { getAdjacentSearchPreviewId, createIndexSelector, queryLibraryItems, type LibrarySortOrder } from "@/src/search/librarySearch";
import { indexedSearchFields, readSearchFields, readSearchScope, readSearchTimeRange, searchConditionCount, searchFieldLabels, searchTimeLabels, searchTimeStart } from "@/src/search/searchQuery";
import { GlobalSearch } from "./GlobalSearch";
import { browseOffset, useSearchPage } from "./useSearchPage";
import { rangeIndex } from "@/src/search/workbenchSearch";
import { DigestSearchSlot } from "../digest/IssueList";
import { primaryModifier } from "@/src/lib/platform";
import { cn } from "@/src/lib/cn";
import { TagDialog } from "./TagDialog";
import { AddToCollectionDialog, SaveResultsMenu } from "./AddToCollectionDialog";
import { CollectionNameDialog } from "./CollectionNameDialog";
import { DataImportDialog } from "./DataImportDialog";
import { DetailDialog } from "./DetailDialog";
import { WindowDialog } from "./WindowDialog";
import { readWindow, type previewTabs } from "@/src/lib/windowTabs";
import { ImportDialog } from "./ImportDialog";
import { useFilterMotion } from "./useFilterMotion";
import { prefersReducedMotion } from "@/src/lib/reducedMotion";
import { useCardReveal } from "./useCardReveal";
import { LibrarySkeleton } from "./LibrarySkeleton";
import { CollectionIcon } from "./CollectionIcon";
import { CollectionIconPicker } from "./CollectionIconPicker";
import { LibraryEmptyState } from "./LibraryEmptyState";
import { type SearchDraft } from "./LibrarySearchDialog";
import { searchFilterIcons } from "./searchFilterIcons";
import { t, tf } from "@/src/i18n/ui";

import { rememberBrowse, startupParams, useGeneralPreferences, visitOriginal } from "@/src/lib/generalPreferences";

type SortOrder = LibrarySortOrder;
type SearchFilters = Pick<SearchDraft, "query" | "fields" | "timeRange" | "starred" | "readingStatus" | "collectionsOnly"> & { type: SearchDraft["scope"] };
const defaultSearchFilters: SearchFilters = { query: "", fields: ["all"], timeRange: "all", type: "all", starred: false, readingStatus: undefined, collectionsOnly: false };
interface SearchSession {
  mode: "search" | "preview";
  previewId: string | null;
  previewIds: string[];


}
const emptyItems: LibraryItem[] = [];
const kindLabels = { website: "网站", article: "文章", follow: "关注源" } as const;
const sortOptions = [
  { value: "newest", label: "最近收藏" },
  { value: "oldest", label: "最早收藏" },
] as const;
const relevanceOption = { value: "relevance", label: "最相关" } as const;

const validScopes = new Set<LibraryScope>(["all", "unprocessed", "favorites", "website", "article", "follow"]);
type LibraryPlace = { kind: "library" } | { kind: "read-later" } | { kind: "collections" } | { kind: "collection"; id: string };

function readPlace(view: string | null, collectionId: string | null): LibraryPlace {
  if (collectionId) return { kind: "collection", id: collectionId };
  if (view === "collections") return { kind: "collections" };
  if (view === readLaterViewId) return { kind: "read-later" };
  return { kind: "library" };
}

const facetParams = ['kind','folder','status','domain','period'] as const
function readInitialState() {
  const params = startupParams(location.search);
  if (params.get("scope") === "unprocessed") {
    params.set("scope", "all");
    if (!params.getAll("status").includes("未处理")) params.append("status", "未处理");
  }
  const scope = params.get("scope") as LibraryScope | null;
  const place = readPlace(params.get("view"), params.get("collection"));
  return {
    scope: place.kind === "read-later" ? "article" as const : scope && validScopes.has(scope) ? scope : "all" as LibraryScope,
    place,
    search: {
      query: params.get("q") ?? "",
      type: readSearchScope((params.get("type") as LibraryScope | null) ?? (place.kind === "collection" ? scope : null) ?? "all"),
      starred: params.get("starred") === "1",
      readingStatus: params.get("reading") === "read" ? "read" as const : params.get("reading") === "unread" ? "unread" as const : undefined,
      collectionsOnly: place.kind === "library" && (!scope || scope === "all") && params.get("type") === "collections",
      fields: readSearchFields(params.getAll("field")),
      timeRange: readSearchTimeRange(params.get("time")),
    },
    tags: [...params.getAll("tagId"), ...params.getAll("tag").map((name) => `legacy-tag:${name}`)],
    facets:Object.fromEntries(facetParams.map(key=>[key,params.getAll(key)])),
    sort: params.get("sort")==='updated'?'updated' as const:params.get("sort") === "relevance"  && params.get("q")?.trim() ? "relevance" as const : params.get("sort") === "oldest" ? "oldest" as const : "newest" as const,
    layout: params.get("layout") === "compact-list" ? "compact-list" as const : params.get("layout") === "compact" ? "list" as const : params.get("layout") === "list" ? "list" as const : "cards" as const,
    item: params.get("item"),
  };
}

function collectionCovers(collectionId: string, memberships: CollectionMembership[], items: LibraryItem[],limit=3) {
  const itemById = new Map(items.map((item) => [item.id, item]));
  const visible = memberships
    .filter((membership) => membership.collectionId === collectionId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .flatMap((membership) => {
      const item = itemById.get(membership.itemId);
      return item && !item.archivedAt ? [item] : [];
    });
  return visible.slice(0, limit);
}

interface ResultActions {
  open: (item: LibraryItem) => void;
  menu: (event: React.MouseEvent<HTMLElement>, id: string) => void;
  favorite: (id: string) => void;
  tag: (tag: string) => void;
}

type ResultProps = Pick<React.ComponentProps<typeof InspirationCard>, "item" | "selection" | "order"> & {
  masonry: boolean; compactTags: boolean; layout: LibraryLayoutMode; start:()=>void;
  actions: React.RefObject<ResultActions>;
};

// A live query can replace every row after one write. Keep unchanged cards mounted
// and use the latest committed callbacks for navigation, filters and quick toggles.
const LibraryResult = memo(function LibraryResult({ item, layout, actions, start, masonry, compactTags, ...controls }: ResultProps) {
  useAppLanguage();
  const props = {
    ...controls,
    item,
    onOpen: () => actions.current.open(item),
    onContextMenu: (event: React.MouseEvent<HTMLElement>) => actions.current.menu(event, item.id),
    onToggleFavorite: () => actions.current.favorite(item.id),
    onTagClick: (tag: string) => {
      // Names and IDs come from the same item snapshot, even while the tag catalog refreshes.
      const id = item.tagIds[item.tags.indexOf(tag)];
      if (id && item.tags.length === item.tagIds.length) actions.current.tag(id);
    },
  };
  return layout === "cards"
    ? <InspirationCard compactTags={compactTags} {...props} start={start} masonry={masonry} />
    : <InspirationListItem {...props} start={start} variant={layout === "compact-list" ? "compact" : "detail"} />;
}, (a, b) => a.masonry === b.masonry && a.compactTags === b.compactTags && a.layout === b.layout && a.actions === b.actions &&
  a.order === b.order && a.selection === b.selection &&
  (a.item === b.item || sameContent(a.item, b.item)));

// Toggling the filter row must not render the library or rebuild its card props.
function FilterToolbar({ children, header }: {
  header: React.RefObject<HTMLDivElement | null>;
  children: (expanded: boolean, toggle: () => void) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const lastBottom = useRef<number | null>(null);
  useLayoutEffect(() => {
    const bar = header.current;
    if (!bar) return;
    let animations: Animation[] = [];
    const observer = new ResizeObserver(() => {
      const from = lastBottom.current;
      lastBottom.current = null;
      if (from === null || prefersReducedMotion()) return;
      const delta = from - bar.getBoundingClientRect().bottom;
      animations.forEach(animation => animation.cancel());
      if (!delta) return;
      // Move the sticky surface and the results together after one layout.
      const targets = [
        bar.querySelector(".toolbar-surface"),
        bar.parentElement?.querySelector(".library-results"),
        bar.querySelector(".applied-search-filters"),
      ];
      animations = targets.filter((node): node is Element => !!node).map(node => node.animate(
        [{ translate: `0 ${delta}px` }, { translate: "0 0" }],
        { duration: 200, easing: "cubic-bezier(.2,.75,.25,1)" },
      ));
    });
    observer.observe(bar);
    return () => {
      observer.disconnect();
      animations.forEach(animation => animation.cancel());
    };
  }, [header]);

  return children(expanded, () => {
    const surface = header.current?.querySelector(".toolbar-surface");
    lastBottom.current = surface && !prefersReducedMotion() ? surface.getBoundingClientRect().bottom : null;
    setExpanded(open => !open);
  });
}

function FilterCount({ total }: { total: number }) {
  // Keep the last positive count during exit. Opening from zero never rolls.
  const [count, setCount] = useState({ total, value: total, previous: 0 });
  if (count.total !== total) {
    setCount({ total, value: total || count.value, previous: total ? count.total : count.previous });
  }
  const direction = count.value > count.previous ? "up" : "down";
  return (
    <span className="filter-count-slot" aria-hidden={!total}>
      <span className="filter-count" key={count.value} data-roll={count.previous ? direction : undefined}>
        {count.previous > 0 && <span aria-hidden="true">{count.previous}</span>}
        <span>{count.value}</span>
      </span>
    </span>
  );
}

export function LibraryPage({ digests, digestCount, hasNewDigest, onOpenSettings }: { onOpenSettings?:()=>void; digests?: ReactNode; digestCount?: number; hasNewDigest?: boolean }) {
  const imageNav = useContext(ImageNavigation);
  const imageItem = imageNav?.itemId;
  const libraryPanelActive = Boolean(digests);
  const searchRoute = useSearchPage();
  const resultPage = searchRoute.page;
  const [searchRevision, setSearchRevision] = useState(0);
  const returnFocus = useRef<HTMLElement | null>(null);
  const { remind } = useBackupReminder();
  const { showToast, showUndoToast } = useToast();
  const prefs = useGeneralPreferences();
  const initialState = useMemo(readInitialState, []);
  const startsInCollection = initialState.place.kind === "collection";
  const [activeScope, setActiveScope] = useState<LibraryScope>(startsInCollection ? "all" : initialState.scope);
  const [place, setPlace] = useState<LibraryPlace>(initialState.place);
  const [animateCollectionEntry, setAnimateCollectionEntry] = useState(false);
  const [librarySearch, setLibrarySearch] = useState<SearchFilters>(startsInCollection ? defaultSearchFilters : initialState.search);
  const [collectionSearch, setCollectionSearch] = useState<SearchFilters>(startsInCollection ? initialState.search : defaultSearchFilters);
  const inCollection = place.kind === "collection";
  const { query, fields: selectedSearchFields, timeRange: selectedSearchTime, type: selectedType, starred, readingStatus, collectionsOnly } = inCollection ? collectionSearch : librarySearch;
  const collectionsScope = place.kind === "collections";
  const showCollections = collectionsScope || (place.kind === "library" && activeScope === "all" && Boolean(collectionsOnly));
  const updateSearch = (patch: Partial<SearchFilters>) => {
    const setSearch = inCollection ? setCollectionSearch : setLibrarySearch;
    setSearch((current) => ({ ...current, ...patch }));
  };
  const [selectedTags, setSelectedTags] = useState<string[]>(initialState.tags);
  const [sortOrder, setSortOrder] = useState<SortOrder>(initialState.sort);
  const [cfg,setCfg]=useState<ViewConfig>(()=>initial(initialState.layout)),[filters,setFilters]=useState<FiltersState>(initialState.facets)
  const layoutMode=cfg.view==='l'?cfg.density:'cards',cardLayout=cfg.cards
  const {change}=useLayoutPreferences(cfg,setCfg)
  const total=Object.values(filters).flat().length+selectedTags.length;
  const [selectedId, setSelectedId] = useState<string | null>(initialState.item);
  const [windowRows,setWindowRows]=useState<ReturnType<typeof previewTabs>|null|undefined>();
  const [importKind, setImportKind] = useState<SavedItemKind | null>(null);
  const [bookmarkImportOpen, setBookmarkImportOpen] = useState(false);
  const [tagTargetId, setTagTargetId] = useState<string | null>(null);
  const [collectionTargetId, setCollectionTargetId] = useState<string | null>(null);
  const [nameDialog, setNameDialog] = useState<{ mode: "create"; pin?: boolean } | { mode: "rename"; id: string; name: string } | null>(null);
  const [deleteCollectionId, setDeleteCollectionId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ itemId: string; x: number; y: number; trigger: HTMLElement } | null>(null);
  const contextMenuFocusRef = useRef<HTMLElement | null>(null);
  const [detailIntent, setDetailIntent] = useState<{ mode: "details" | "snapshot"; editing: boolean }>({ mode: "details", editing: false });
  const searchRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const [restoredPanel,setRestoredPanel] = useState(() => history.state?.returnPanel as {q:string;s:number}|undefined);
  const [searchSession, setSearchSession] = useState<SearchSession | null>(restoredPanel ? { mode:"search", previewId:null,previewIds:[] } : null);
  useEffect(()=>{if(restoredPanel)history.replaceState({...history.state,returnPanel:undefined},"")},[restoredPanel]);


  const needsSearch = Boolean(query.trim() || resultPage || searchSession);
  const liveItems = useLiveQuery(() => inspirationRepository.listLibraryItems(needsSearch), [needsSearch]);
  const liveTags = useLiveQuery(() => inspirationRepository.listTags(), []);
  const liveCollections = useLiveQuery(() => inspirationRepository.listCollections(), []);
  const liveMemberships = useLiveQuery(() => inspirationRepository.listMemberships(), []);
  // Opening a detail only changes recency. Keep the wall and the search index
  // stable, but use the current records when ranking recently opened results.
  const stableLibrary = useMemo(createLibraryProjection, []);
  const items = useMemo(() => stableLibrary(liveItems ?? emptyItems), [stableLibrary, liveItems]);
  const collections = liveCollections ?? [];
  const memberships = liveMemberships ?? [];
  const searchScrollRef = useRef(0);
  const detailTriggerRef = useRef<HTMLElement | null>(null);
  const detailScrollRef = useRef(resultPage?.offsets[resultPage.s] ?? browseOffset() ?? 0);
  const overviewScrollRef = useRef(0);
  const collectionTitleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    // URL 同步 effect 会在挂载后重写地址栏，必须在它之前同步读取 seed 参数
    const shouldSeed = new URLSearchParams(window.location.search).get("seed") === "demo";
    void inspirationRepository.initialize().then(() => seedDevelopmentData(inspirationRepository, shouldSeed));
  }, []);

  useEffect(() => {
    if (!liveTags) return;
    setSelectedTags((current) => current.some((id) => id.startsWith("legacy-tag:")) ? current.map((id) => id.startsWith("legacy-tag:") ? liveTags.find((tag) => tag.name === id.slice(11))?.id ?? id : id) : current);
  }, [liveTags]);

  useEffect(() => {
    if (place.kind !== "collection" || !liveCollections) return;
    if (liveCollections.some((collection) => collection.id === place.id)) return;
    setPlace({ kind: "library" });
    setActiveScope("all");
    setLibrarySearch(defaultSearchFilters);
    setSelectedTags([]);
  }, [liveCollections, place]);

  useEffect(() => {
    // Resolve old tag-name links before emitting canonical ID parameters.
    if (selectedTags.some((id) => id.startsWith("legacy-tag:") && (!liveTags || liveTags.some((tag) => tag.name === id.slice(11))))) return;
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (!selectedSearchFields.includes("all")) selectedSearchFields.forEach((field) => params.append("field", field));
    if (place.kind === "library" && (activeScope !== "all" || prefs.start !== "all" || prefs.remember)) params.set("scope", activeScope);
    if (collectionsOnly) params.set("type", "collections");
    else if (selectedType !== "all") params.set("type", selectedType);
    if (starred) params.set("starred", "1");
    if (readingStatus) params.set("reading", readingStatus);
    if (selectedSearchTime !== "all") params.set("time", selectedSearchTime);
    for(const key of facetParams) filters[key]?.forEach(value=>params.append(key,value));
    selectedTags.forEach((tag) => params.append("tagId", tag));
    if ((sortOrder !== "newest" || prefs.sort !== "newest" || prefs.remember) && (sortOrder !== "relevance" || query.trim())) params.set("sort", sortOrder);
    if (layoutMode !== "cards" || prefs.layout !== "cards" || prefs.remember) params.set("layout", layoutMode);
    if (selectedId) params.set("item", selectedId);
    if (place.kind === "read-later") params.set("view", readLaterViewId);
    if (place.kind === "collections") params.set("view", "collections");
    if (place.kind === "collection") params.set("collection", place.id);
    if (!libraryPanelActive) rememberBrowse(params);
    if (import.meta.env.DEV && new URLSearchParams(location.search).has("digestDemo")) params.set("digestDemo", "1");
    const next = params.size ? `?${params}` : location.pathname;
    history.replaceState(history.state, "", next + location.hash);
  }, [filters,prefs, libraryPanelActive, activeScope, collectionsOnly, layoutMode, place, query, readingStatus, selectedSearchFields, selectedSearchTime, selectedType, starred, selectedId, selectedTags, sortOrder, liveTags]);

  const allTags = useMemo(() => liveTags ?? [], [liveTags]);
  const tagName = (id: string) => allTags.find((tag) => tag.id === id)?.name ?? t("标签已删除");

  const isReadLaterView = place.kind === "read-later";
  const activeCollection = place.kind === "collection" ? collections.find((collection) => collection.id === place.id) ?? null : null;
  const collectionItemIds = useMemo(() => place.kind === "collection" ? new Set(memberships.filter((membership) => membership.collectionId === place.id).map((membership) => membership.itemId)) : undefined, [memberships, place]);
  const selectIndex = useMemo(createIndexSelector, []);
  const searchIndex = useMemo(() => {
    try { return needsSearch ? selectIndex(items) : null; }
    catch { return null; }
  }, [items, selectIndex, needsSearch]);
  const browseScope: LibraryScope = isReadLaterView ? "article" : inCollection || collectionsScope ? "all" : activeScope;
  const findCollections = useCallback((keyword: string, time: SearchDraft["timeRange"]) => {
    const value = keyword.trim().normalize("NFKC").toLocaleLowerCase();
    const since = searchTimeStart(time);
    return (liveCollections ?? []).filter(({ name, createdAt }) =>
      name.normalize("NFKC").toLocaleLowerCase().includes(value) && (since === null || createdAt >= since));
  }, [liveCollections]);
  const [overviewSort, setOverviewSort] = useState<"manual"|"newest"|"oldest"|null>(null);
  const folderSort = overviewSort ?? (collections.some(row=>row.position!==undefined) ? "manual" : "newest");
  const visibleCollections = showCollections ? findCollections(query, selectedSearchTime).sort(folderSort==="manual" ? comparePosition : (a,b)=>folderSort==="newest"?b.createdAt-a.createdAt:a.createdAt-b.createdAt) : collections;
  const pinned = collections.filter(row=>row.pinPosition!==undefined).sort((a,b)=>a.pinPosition!-b.pinPosition!);
  const manual = !!activeCollection?.manualItems && !query.trim();
  const orderedMembers = useMemo(()=> (liveMemberships ?? []).filter(row=>row.collectionId===activeCollection?.id).sort(comparePosition),[liveMemberships,activeCollection?.id]);
  const memberRank = useMemo(()=>new Map(orderedMembers.map((row,index)=>[row.itemId,index])),[orderedMembers]);
  // Keep checkbox feedback responsive while the result tree catches up.
  const resultTags = useDeferredValue(selectedTags);
  const baseRows = useMemo(() => {
    try { const results = queryLibraryItems(items, searchIndex, { query, scope: browseScope, type: selectedType, starred, readingStatus, tagIds: resultTags, fields: selectedSearchFields, timeRange: selectedSearchTime, unreadArticlesOnly: isReadLaterView, itemIds: collectionItemIds, sort: sortOrder });
      return manual ? results.sort((a,b)=>(memberRank.get(a.id)??0)-(memberRank.get(b.id)??0)) : results;
    }
    catch { return []; }
  }, [manual, memberRank, browseScope, collectionItemIds, isReadLaterView, items, query, readingStatus, resultTags, searchIndex, selectedSearchFields, selectedSearchTime, selectedType, starred, sortOrder]);
  const { preview, display } = useStatusPreview(items);
  const hasLibraryItems = items.some((item) => !item.archivedAt);
  const hasCollectionItems = collectionItemIds ? items.some((item) => !item.archivedAt && collectionItemIds.has(item.id)) : false;
  const hasScopeItems = place.kind === "collection"
    ? hasCollectionItems
    : items.some((item) => !item.archivedAt && (!isReadLaterView || isUnreadArticle(item)) && (browseScope === "all" || (browseScope === "favorites" ? item.isFavorite : browseScope === "unprocessed" ? !isSavedItemProcessed(item) : item.kind === browseScope)));
  const emptyStateKind = place.kind === "collection" && !hasCollectionItems ? "scope" : !hasLibraryItems ? "library" : !hasScopeItems ? "scope" : !searchIndex && query.trim() ? "search-unavailable" : "filtered";
  const viewTitle = place.kind === "collections" || place.kind === "collection" ? (activeCollection?.name ?? t("灵感集")) : isReadLaterView ? t("稍后阅读") : activeScope === "all" ? t("全部") : activeScope === "favorites" ? t("星标") : activeScope === "unprocessed" ? t("未处理") : t(kindLabels[activeScope]);
  const previewing = searchSession?.mode === "preview";
  const selectedItem = items.find((item) => item.id === (imageItem ?? (previewing ? searchSession.previewId : selectedId)) && !item.archivedAt) ?? null;
  useEffect(() => {
    if (imageItem && liveItems !== undefined && !selectedItem) imageNav?.openItem(null);
  }, [imageItem, liveItems, selectedItem, imageNav]);
  const selectedSiteItemCount = selectedItem ? items.filter((item) => item.siteHost === selectedItem.siteHost).length : 0;
  const conditionCount = searchConditionCount({ query, scope: browseScope, fields: selectedSearchFields, tagIds: selectedTags, timeRange: selectedSearchTime, starred, readingStatus, collectionsOnly }) + Number(selectedType !== "all");
  const visibleItems=useMemo(()=>refine(baseRows,filters,memberships),[baseRows,filters,memberships]);
  const filterMotion = useFilterMotion(
    JSON.stringify([filters, selectedTags, place, activeScope, cfg.view, layoutMode]),
    resultTags === selectedTags,
    cfg.view === "m",
  );
  const batch = useBatchSelection(visibleItems, JSON.stringify([filters,place,activeScope,libraryPanelActive,query,selectedTags,selectedType,starred,readingStatus,selectedSearchTime,selectedSearchFields,collectionsOnly]));
  const blankPress = useRef<{ x: number; y: number } | null>(null);
  const canDismissSelection = batch.active && !batch.busy && !batch.selected.length;
  const isLibraryBlank = (target: EventTarget) => target instanceof HTMLElement &&
    target.matches(".library-page, .library-results, .library-results > .t-skel-content, .library-results > .t-skel-content > div, .inspiration-grid, .inspiration-list");

  const pages = usePageOpener();
  const modifier = primaryModifier();
  const openSearch = useCallback((tag?:string) => {
    if (batch.active) return;
    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
    searchScrollRef.current = (document.querySelector(".main-content")?.scrollTop||0);
    returnFocus.current = document.activeElement as HTMLElement;
    setRestoredPanel(typeof tag==="string"?{q:tag,s:0}:undefined);
    setSearchRevision(value => value+1);
    setSearchSession({mode:"search",previewId:null,previewIds:[]});
  }, [batch.active]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.shiftKey || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select"))) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      openSearch();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openSearch]);

  useEffect(() => {
    if (previewing && liveItems !== undefined && !selectedItem) {
      setSearchSession((current) => current ? { ...current, mode: "search", previewId: null } : null);
      showToast(t("该收藏项已不可用"), { tone: "info" });
    }
  }, [previewing, liveItems, selectedItem, showToast]);

  const cancelSearch = () => {
    setSearchSession(null);
    requestAnimationFrame(() => {
      document.querySelector(".main-content")?.scrollTo({ top: searchScrollRef.current });
      const trigger=returnFocus.current;
      (trigger?.isConnected && trigger.getClientRects().length ? trigger : searchRef.current)?.focus({preventScroll:true});
    });
  };
  const resetBrowseControls = () => { setFilters({}); setSelectedTags([]); setSortOrder(prefs.sort); };
  const changeScope = (scope: LibraryScope) => { setPlace({ kind: "library" }); setActiveScope(scope); setLibrarySearch((current) => ({ ...current, type: "all", starred: false, readingStatus: undefined, collectionsOnly: false })); resetBrowseControls(); };
  const openReadLater = () => { setPlace({ kind: "read-later" }); setActiveScope("article"); setLibrarySearch((current) => ({ ...current, type: "all", readingStatus: undefined, collectionsOnly: false })); resetBrowseControls(); };
  const openCollections = () => {
    const restoreOverview = place.kind === "collection";
    setPlace({ kind: "collections" });
    setLibrarySearch((current) => restoreOverview ? { ...defaultSearchFilters, query: current.query, timeRange: current.timeRange } : defaultSearchFilters);
    resetBrowseControls();
    requestAnimationFrame(() => document.querySelector(".main-content")?.scrollTo({ top: restoreOverview ? overviewScrollRef.current : 0 }));
  };
  const resetCollectionFilters = () => {
    setCollectionSearch(defaultSearchFilters);
    resetBrowseControls();
  };
  const openCollection = (id: string, animate = false) => {
    if (place.kind === "collections") overviewScrollRef.current = (document.querySelector(".main-content")?.scrollTop||0);
    setAnimateCollectionEntry(animate);
    setPlace({ kind: "collection", id });
    resetCollectionFilters();
    requestAnimationFrame(() => {
      document.querySelector(".main-content")?.scrollTo({ top: 0 });
      if (!animate) collectionTitleRef.current?.focus({ preventScroll: true });
    });
  };
  // A write can resolve before the live collection query exposes its new row.
  const [createdPin, setCreatedPin] = useState<string>();
  useEffect(() => {
    if (!createdPin || !liveCollections?.some(row => row.id === createdPin)) return;
    setCreatedPin(undefined);
    openCollection(createdPin);
  }, [createdPin, liveCollections]);

  const pinHintShown = useRef(false);
  const openCollectionsFromSidebar = () => {
    batch.exit();
    leaveLibraryPanel();
    openCollections();
    if (!pinHintShown.current && collections.length && !pinned.length) {
      pinHintShown.current = true;
      showToast(t("打开灵感集菜单，选择「固定到侧栏」，就能在侧栏快速访问。"), { tone: "info" });
    }
  };

  const saveCollectionName = async (name: string) => {
    if (!nameDialog) return;
    if (nameDialog.mode === "create") {
      if (nameDialog.pin) {
        setCreatedPin(await inspirationRepository.createPinnedCollection(name));
        showToast(t("灵感集已创建"), { tone: "success" });
      } else {
        const created = await inspirationRepository.createCollection(name);
        if (!pinned.length) pinHintShown.current = true;
        showToast(t("灵感集已创建"), {
          tone: "success",
          action: pinned.length ? undefined : {
            label: t("固定到侧栏"),
            onPress: async () => {
              try { await inspirationRepository.setPinned(created.id, true); }
              catch { showToast(t("操作失败，请重试"), { tone: "danger" }); }
            },
          },
        });
      }
      return;
    }
    await inspirationRepository.renameCollection(nameDialog.id, name);
    showToast(t("灵感集已重命名"), { tone: "success" });
  };
  const removeCollection = async () => {
    if (!deleteCollectionId) return;
    await inspirationRepository.deleteCollection(deleteCollectionId);
    showToast(t("灵感集已删除，收藏项仍在收藏库"), { tone: "success" });
  };
  const saveItemCollections = async (changes: Parameters<typeof inspirationRepository.updateItemCollections>[1]) => {
    if (!collectionTargetId) return;
    await inspirationRepository.updateItemCollections(collectionTargetId, changes);
    showToast(t("已更新灵感集"), { tone: "success" });
  };
  const toggleFavorite = useCallback((id: string) => {
    const row = items.find(item => item.id === id);
    if (!row) return;
    const rollback = preview("isFavorite", [row], !display(row).isFavorite);
    void inspirationRepository.toggleFavorite(id).catch(() => {
      rollback();
      showToast(t("操作失败，请重试"), { tone: "danger" });
    });
  }, [items, preview, display, showToast]);
  const toggleRead = (id: string) => {
    const row = items.find(item => item.id === id);
    const rollback = row && preview("isRead", [row], !display(row).isRead);
    return inspirationRepository.toggleArticleRead(id).then(() => true).catch(() => {
      rollback?.();
      showToast(t("未能更新阅读状态，请重试。"), { tone: "danger" });
      return false;
    });
  };
  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast(t("链接已复制"), { tone: "success" });
    } catch {
      showToast(t("复制链接失败"), { tone: "danger", description: t("请检查浏览器剪贴板权限后重试。") });
    }
  };
  const archiveItem = async (id: string, archived: boolean) => {
    const item = items.find((candidate) => candidate.id === id);
    await inspirationRepository.setArchived(id, archived);
    showUndoToast(archived ? t("已归档收藏项") : t("已取消归档"), {
      subject: item?.title,
      onUndo: async () => {
        try {
          await inspirationRepository.setArchived(id, !archived);
          showToast(archived ? t("已撤回归档") : t("已恢复归档"), { tone: "success" });
        } catch {
          showToast(t("撤回归档失败，请稍后重试"), { tone: "danger" });
        }
      },
    });
  };
  const restoreDeletedItem = async (deleted: DeletedSavedItem) => {
    try {
      const restored = await inspirationRepository.restoreSavedItem(deleted);
      showToast(restored ? t("已撤回删除") : t("撤回失败：收藏项已存在"), { tone: restored ? "success" : "danger" });
    } catch {
      showToast(t("撤回失败，请稍后重试"), { tone: "danger" });
    }
  };
  const deleteItem = async (id: string) => {
    const deleted = await inspirationRepository.deleteSavedItem(id);
    if (!deleted) return;
    showUndoToast(t("已删除收藏项"), { subject: deleted.item.title, onUndo: () => restoreDeletedItem(deleted) });
  };
  const undoAddedItems = async (ids: string[]) => {
    try {
      await inspirationRepository.deleteSavedItems(ids);
      showToast(ids.length === 1 ? t("已撤回添加") : t("已撤回批量添加"), { tone: "success" });
    } catch {
      showToast(t("撤回添加失败，请稍后重试"), { tone: "danger" });
    }
  };
  const updateItem = async (input: UpdateSavedItemInput) => {
    if (!selectedItem) return;
    const kindChanged = await inspirationRepository.updateSavedItem(selectedItem.id, input);
    if (kindChanged) {
      void browser.runtime.sendMessage({ type: "ai:process" } satisfies ExtensionRequest);
      showToast(t("内容类型已更改，AI 整理已重新排队"), { tone: "info" });
      return;
    }
    showToast(t("修改已保存"), { tone: "success" });
  };

  const detailOrder = useRef<string[]>([]);
  const origin = useRef(initialState.item);
  const order = previewing ? searchSession.previewIds : detailOrder.current;
  const matches = previewing || resultPage ? items : visibleItems;
  const currentId = selectedItem?.id ?? null;
  const sequence = order.length || !currentId ? order : matches.map(item => item.id);
  const adjacent = (direction: -1 | 1, id = currentId) =>
    getAdjacentSearchPreviewId(sequence, matches, id, direction);
  const previous = currentId && !imageItem ? adjacent(-1) : null;
  const following = currentId && !imageItem ? adjacent(1) : null;

  function navigateDetail(direction: -1 | 1) {
    const next = direction === 1 ? following : previous;
    if (!next) return;
    if (previewing) {
      setSearchSession(current => current ? { ...current, previewId: next } : null);
    } else {
      setDetailIntent({ mode: "details", editing: false });
      setSelectedId(next);
    }
  }

  async function removeDetail(archive: boolean) {
    if (!currentId) return;
    if (archive) await archiveItem(currentId, true);
    else await deleteItem(currentId);
    if (following || previous) navigateDetail(following ? 1 : -1);
    else closeDetail(true);
  }

  const openDetail = useCallback((id: string, intent: { mode?: "details" | "snapshot"; editing?: boolean } = {}) => {
    origin.current = id;
    detailOrder.current = visibleItems.map(item => item.id);
    detailTriggerRef.current = document.activeElement as HTMLElement | null;
    detailScrollRef.current = (document.querySelector(".main-content")?.scrollTop||0);
    setDetailIntent({ mode: intent.mode ?? "details", editing: intent.editing ?? false });
    setSelectedId(id);
  }, [visibleItems]);

  function closeDetail(removed = false) {
    if (imageItem) { imageNav?.openItem(null); return; }
    if (previewing) {
      setSearchSession((current) => current ? { ...current, mode: "search", previewId: null } : null);
      return;
    }
    setSelectedId(null);
    // Wait until React Aria releases the modal's inert background.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (document.querySelector('[role="dialog"]')) return;
      document.querySelector(".main-content")?.scrollTo({ top: detailScrollRef.current });
      const trigger = detailTriggerRef.current;
      const card = (id: string | null) => id && document.querySelector<HTMLElement>(`[data-detail-id="${CSS.escape(id)}"]`);
      const focus = card(origin.current) || card(adjacent(1, origin.current)) || card(adjacent(-1, origin.current))
        || document.querySelector<HTMLElement>(".empty-state-actions button") || (trigger?.isConnected ? trigger : searchRef.current);
      if (focus?.matches("[data-detail-id]")) {
        focus.dataset.detailReturn = "";
        focus.addEventListener("blur", () => delete focus.dataset.detailReturn, { once: true });
      }
      focus?.focus({ preventScroll: true });
    }));
  }

  async function addItem({ kind, url, description, enrichMetadata }: { kind: SavedItemKind; url: string; description: string; enrichMetadata: boolean }) {
    const collectionId = activeCollection?.id;
    const permissionPattern = capturePermissionPattern(url);
    const outcome = await withRequestedHostPermissions(enrichMetadata ? [permissionPattern] : [], async (granted) => {
      const result = await inspirationRepository.createSavedItem({ kind, url, description, captureMethod: "manual-url" }, collectionId);
      if (result.joinedCollection) return { joined: result.item } as const;
      if (collectionId && !result.created) return null;
      const refreshArticleCover = !result.created && kind === "article" && !result.item.cover.isUserSelected;
      if (granted && (result.created || refreshArticleCover)) {
        const response: CaptureResponse = await browser.runtime.sendMessage({
          type: "capture:remote", itemId: result.item.id, url, permissionPattern, refreshArticleCover,
        } satisfies ExtensionRequest);
        if (response.ok && response.coverUpdated) return { coverUpdated: true } as const;
        if (response.ok && response.itemId !== result.item.id) {
          const joined = joinedImportTarget(response, collectionId);
          return joined ? { joined } : null;
        }
      }
      return result.created ? { item: result.item } : null;
    });
    if (!outcome) return false;
    if ("joined" in outcome && outcome.joined && collectionId) {
      resetCollectionFilters();
      const joined = outcome.joined;
      showUndoToast(t("已加入当前灵感集"), { subject: joined.title, onUndo: () => inspirationRepository.removeFromCollection(collectionId, joined.id) });
      return true;
    }
    if ("coverUpdated" in outcome) {
      showToast(t("文章封面已更新"), { tone: "success" });
      return true;
    }
    if (!("item" in outcome) || !outcome.item) return false;
    const { item } = outcome;
    void browser.runtime.sendMessage({ type: "ai:process" } satisfies ExtensionRequest);
    if (collectionId) resetCollectionFilters();
    else changeScope(kind);
    const addedItem = await inspirationRepository.getSavedItem(item.id);
    showUndoToast(t(collectionId ? "已加入当前灵感集" : "已添加收藏项"), { subject: addedItem?.title ?? item.title, onUndo: () => undoAddedItems([item.id]) });
    return true;
  }

  async function importItems(kind: SavedItemKind, urls: string[], enrichMetadata: boolean) {
    const collectionId = activeCollection?.id;
    const result = await importSavedUrls(kind, urls, enrichMetadata, collectionId);
    void browser.runtime.sendMessage({ type: "ai:process" } satisfies ExtensionRequest);
    if (collectionId) {
      const joined = result.joinedExistingIds ?? [];
      const count = result.added + joined.length;
      if (count > 0) {
        resetCollectionFilters();
        const message = tf("已将 {count} 个收藏项加入当前灵感集", { count });
        showUndoToast(message, { onUndo: async () => {
          await Promise.all(joined.map((id) => inspirationRepository.removeFromCollection(collectionId, id)));
          if (result.addedItems.length) await undoAddedItems(result.addedItems.map((item) => item.id));
        } });
      }
      return result;
    }
    if (result.added > 0) {
      changeScope(kind);
      showUndoToast(tf("已添加 {count} 个收藏项", { count: result.added }), { onUndo: () => undoAddedItems(result.addedItems.map((item) => item.id)) });
    }
    return result;
  }

  const focusSearchAtTop = () => {
    requestAnimationFrame(() => {
      document.querySelector(".main-content")?.scrollTo({ top: 0 });
      searchRef.current?.focus({ preventScroll: true });
    });
  };
  const clearSearchText = () => {
    updateSearch({ query: "" });
    if (sortOrder === "relevance") setSortOrder(prefs.sort);
    focusSearchAtTop();
  };
  const clearConditions = () => {
    if (total) filterMotion.capture();
    updateSearch(defaultSearchFilters);
    resetBrowseControls();
    focusSearchAtTop();
  };
  const removeTag = (tag: string) => { filterMotion.capture(); setSelectedTags((current) => current.filter((value) => value !== tag)); };
  const appliedConditions = [
    ...(query.trim() ? [{ id: "query", Icon: searchFilterIcons.field, label: query, remove: clearSearchText }] : []),
    ...(selectedType !== "all" && !showCollections ? [{ id: "type", Icon: searchFilterIcons.type, label: t(kindLabels[selectedType]), remove: () => updateSearch({ type: "all", readingStatus: browseScope === "article" ? readingStatus : undefined }) }] : []),
    ...(collectionsOnly && !collectionsScope ? [{ id: "collections", Icon: searchFilterIcons.type, label: t("灵感集"), remove: () => updateSearch({ collectionsOnly: false }) }] : []),
    ...(starred && !showCollections ? [{ id: "starred", Icon: searchFilterIcons.status, label: t("星标"), remove: () => updateSearch({ starred: false }) }] : []),
    ...(readingStatus && !showCollections ? [{ id: "reading", Icon: searchFilterIcons.status, label: t(readingStatus === "read" ? "已读" : "未读"), remove: () => updateSearch({ readingStatus: undefined }) }] : []),
    ...(selectedSearchTime !== "all" ? [{ id: "time", Icon: searchFilterIcons.time, label: t(searchTimeLabels[selectedSearchTime]), remove: () => updateSearch({ timeRange: "all" }) }] : []),
  ];
  const appliedFields = showCollections ? [] : indexedSearchFields.filter((field) => selectedSearchFields.includes(field)).map((field) => ({
    id: field,
    Icon: searchFilterIcons.field,
    label: t(searchFieldLabels[field]),
    remove: () => updateSearch({ fields: readSearchFields(selectedSearchFields.filter((value) => value !== field)) }),
  }));
  const hasTagFilters = !showCollections && selectedTags.length > 0;
  const nonTagConditions = [...appliedConditions, ...appliedFields];
  const conditionRow = nonTagConditions.length ? (
    <div className="selected-tag-list">
      {nonTagConditions.map(({ id, Icon, label, remove }) => (
        <Badge key={id} variant="selected" size="sm" removable aria-label={tf("移除条件 {name}", { name: label })} onPress={() => {
          remove();
          requestAnimationFrame(() => searchRef.current?.focus({ preventScroll: true }));
        }}><Icon size={16} aria-hidden="true" /><span className="condition-label">{label}</span></Badge>
      ))}
    </div>
  ) : null;
  const reduceMotion = useReducedMotion() || prefersReducedMotion();
  const filterControls = (
    <WorkbenchFilters
      actions={<SaveResultsMenu items={visibleItems} collections={collections} memberships={memberships} />}
      rows={baseRows}
      sets={collections}
      tags={allTags}
      f={{ ...filters, tags: selectedTags }}
      set={({ tags = [], ...rest }) => {
        filterMotion.capture();
        if (tags.length || selectedTags.length) setSelectedTags(tags);
        setFilters(rest);
        document.querySelector(".main-content")?.scrollTo(0, 0);
      }}
    />
  );
  const appliedFilterSummary = (expanded: boolean) => (
    <AnimatePresence initial={false}>
      {(nonTagConditions.length > 0 || (!expanded && hasTagFilters)) && (
        <motion.section
          key="conditions"
          className="applied-search-filters"
          aria-label={t("当前搜索条件")}
          initial={hasTagFilters ? false : { opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={hasTagFilters ? undefined : { opacity: 0, height: 0 }}
          transition={{ duration: reduceMotion || hasTagFilters ? 0 : 0.16 }}
        >
          {conditionRow}
          {!expanded && hasTagFilters && liveTags && (
            <SelectedTagBar
              tags={selectedTags}
              getLabel={tagName}
              onRemove={removeTag}
              actions={<Button variant="ghost" size="sm" onPress={() => { filterMotion.capture(); setSelectedTags([]); }}>{t("清除")}</Button>}
            />
          )}
        </motion.section>
      )}
    </AnimatePresence>
  );
  const contextItem = contextMenu ? items.find((item) => item.id === contextMenu.itemId) ?? null : null;
  const openItemContextMenu = useCallback((event: React.MouseEvent<HTMLElement>, itemId: string) => {
    event.preventDefault();
    event.stopPropagation();
    contextMenuFocusRef.current = event.currentTarget;
    setContextMenu({ itemId, x: event.clientX, y: event.clientY, trigger: event.currentTarget });
  }, []);
  const closeItemContextMenu = () => {
    const focusTarget = contextMenuFocusRef.current;
    setContextMenu(null);
    requestAnimationFrame(() => (focusTarget?.isConnected ? focusTarget : searchRef.current)?.focus({ preventScroll: true }));
  };
  const contextActions: ContextMenuAction[] = contextItem ? [
    { id: "visit", label: t("访问网页"), icon: <ExternalLinkIcon size={18} />, onAction: () => visitOriginal(contextItem.url) },
    { id: "copy", label: t("复制链接"), icon: <CopyIcon size={18} />, onAction: () => copyLink(contextItem.url) },
    { id: "favorite", label: contextItem.isFavorite ? t("取消星标") : t("星标"), icon: <StarIcon variant={contextItem.isFavorite ? "fill" : "outline"} size={18} />, separatorBefore: true, onAction: () => toggleFavorite(contextItem.id) },
    ...(contextItem.kind === "article" ? [{
      id: "read",
      ...getReadStatusAction(contextItem.isRead),
      onAction: () => {
        if (isReadLaterView && !contextItem.isRead && contextMenu) {
          // This action removes the trigger from the unread view.
          const results = contextMenu.trigger.closest(".library-results");
          const entries = Array.from(results?.querySelectorAll<HTMLElement>("article[tabindex='0']") ?? []);
          const index = entries.indexOf(contextMenu.trigger);
          contextMenuFocusRef.current = entries[index + 1] ?? entries[index - 1] ?? searchRef.current;
        }
        toggleRead(contextItem.id);
      },
    }] : []),
    { id: "collection", label: t("加入灵感集"), icon: <FolderPlusIcon size={18} />, separatorBefore: true, onAction: () => setCollectionTargetId(contextItem.id) },
    ...(place.kind === "collection" ? [{ id: "remove-collection", label: t("从此灵感集移除"), icon: <MinusCircleIcon size={18} />, onAction: () => { void inspirationRepository.removeFromCollection(place.id, contextItem.id).then(() => showToast(t("已从灵感集移除"), { tone: "success" })); } }] : []),
    { id: "tags", label: t("标签"), icon: <TagsIcon size={18} />, onAction: () => setTagTargetId(contextItem.id) },
    { id: "edit", label: t("编辑信息"), icon: <PencilIcon size={18} />, onAction: () => openDetail(contextItem.id, { editing: true }) },
    { id: "snapshot", label: t("查看快照"), icon: <FileIcon size={18} />, separatorBefore: true, onAction: () => openDetail(contextItem.id, { mode: "snapshot" }) },
    { id: "ai", label: t("AI 整理"), icon: <SparklesIcon size={18} />, onAction: async () => { try {
        await browser.runtime.sendMessage({ type: "ai:retry", itemId: contextItem.id } satisfies ExtensionRequest);
      } catch (error) {
        showToast(error instanceof Error ? t(error.message) : t("重试 AI 任务失败"), { tone: "danger" });
      } } },
    { id: "archive", label: contextItem.archivedAt ? t("取消归档") : t("归档"), icon: <ArchiveIcon size={18} />, separatorBefore: true, onAction: () => archiveItem(contextItem.id, !contextItem.archivedAt) },
    { id: "delete", label: t("删除"), icon: <TrashIcon size={18} />, danger: true, onAction: () => deleteItem(contextItem.id) },
  ] : [];

  const destination: LibraryDestination = resultPage ? "results" : digests ? "digests" : place.kind === "read-later" ? "read-later" : place.kind === "library" ? "library" : "collections";
  const tagTarget = tagTargetId ? items.find((item) => item.id === tagTargetId) : undefined;
  const collectionTarget = collectionTargetId ? items.find((item) => item.id === collectionTargetId) ?? null : null;
  const targetMemberships = collectionTarget ? memberships.filter((membership) => membership.itemId === collectionTarget.id).map((membership) => membership.collectionId) : [];
  const collectionCounts = useMemo(() => {
    const activeIds = new Set((liveItems ?? []).filter((item) => !item.archivedAt).map((item) => item.id));
    const counts = new Map<string, number>();
    for (const { collectionId, itemId } of liveMemberships ?? []) {
      if (activeIds.has(itemId)) counts.set(collectionId, (counts.get(collectionId) ?? 0) + 1);
    }
    return counts;
  }, [liveItems, liveMemberships]);
  const visibleCollectionCount = useCallback((id: string) => collectionCounts.get(id) ?? 0,[collectionCounts]);
  const collectionToDelete = deleteCollectionId ? collections.find(row => row.id === deleteCollectionId) : undefined;
  const deleteCount = collectionToDelete ? visibleCollectionCount(collectionToDelete.id) : 0;
  const collectionsReady = liveCollections !== undefined && liveMemberships !== undefined;
  const libraryReady = liveItems !== undefined && (!showCollections && (place.kind === "library" || place.kind === "read-later") || collectionsReady);
  const collectionCount = collections.length;
  const visibleCount = visibleItems.length;
  const overviewCount = collectionsReady ? { value: visibleCollections.length, label: visibleCollections.length === 1 ? t("1 个灵感集") : tf("{count} 个灵感集", { count: visibleCollections.length }) } : undefined;
  const resultCount = libraryReady && (!inCollection || activeCollection) && emptyStateKind !== "search-unavailable"
    ? { value: visibleCount, label: visibleCount === 1 ? t("1 个收藏项") : tf("{count} 个收藏项", { count: visibleCount }) }
    : undefined;
  const addTag = useCallback((id: string) => {
    setSelectedTags((current) => current.includes(id) ? current : [...current, id]);
  }, []);
  const save = (promise: Promise<unknown>) => { void promise.catch(()=>showToast(t("操作失败，请重试"),{tone:"danger"})); };
  const canMove = !total && !batch.active && !query && !conditionCount;
  const reorder = (scope: Parameters<typeof inspirationRepository.saveOrder>[0], ids:string[]) =>
    orderControls(typeof scope==="string"?scope:scope.collectionId,ids,next=>save(inspirationRepository.saveOrder(scope,next)));
  const folderOrder = canMove && folderSort==="manual" ? reorder("overview",visibleCollections.map(row=>row.id)) : undefined;
  const pinOrder = usePinOrder(pinned.map(row=>row.id), canMove, next=>save(inspirationRepository.saveOrder("pins",next)));
  const iconAnchor = useRef<HTMLElement | null>(null);
  const [iconFolder, setIconFolder] = useState<InspirationCollection | null>(null);
  const [pinMenu, setPinMenu] = useState<{folder: InspirationCollection; x: number; y: number} | null>(null);
  const collectionActions = (folder:InspirationCollection): ContextMenuAction[] => {
    const empty = !visibleCollectionCount(folder.id);
    const getRows = () => {
      const members = new Map(memberships.filter(row=>row.collectionId===folder.id).map(row=>[row.itemId,row]));
      const rows = items.filter(row=>!row.archivedAt && members.has(row.id));
      if (folder.manualItems) rows.sort((a,b)=>comparePosition(members.get(a.id)!,members.get(b.id)!));
      else rows.sort((a,b)=>sortOrder==="oldest"?a.createdAt-b.createdAt:b.createdAt-a.createdAt);
      return rows;
    };
    const pinned = folder.pinPosition!==undefined;
    return [
      {id:"open",label:t("打开全部页面"),icon:<ExternalLinkIcon size={18}/>,disabled:empty,onAction:()=>pages.open(getRows(),memberships.filter(m=>m.collectionId===folder.id))},
      {id:"copy",label:t("复制全部链接"),icon:<CopyIcon size={18}/>,disabled:empty,onAction:()=>copyLink(links(getRows()))},
      {id:"markdown",label:t("复制为 Markdown"),icon:<FileIcon size={18}/>,disabled:empty,onAction:()=>copyLink(links(getRows(),true))},
      {id:"pin",label:t(pinned?"取消固定":"固定到侧栏"),icon:pinned?<PinOffIcon size={18}/>:<PinIcon size={18}/>,separatorBefore:true,onAction:()=>save(inspirationRepository.setPinned(folder.id,!pinned))},
    ];
  };
  const closeIconPicker = () => {
    const trigger = iconAnchor.current?.querySelector<HTMLButtonElement>(".pin-more");
    setIconFolder(null);
    requestAnimationFrame(() => trigger?.focus({ preventScroll: true }));
  };
  const pinnedActions = (folder: InspirationCollection): ContextMenuAction[] => [
    ...collectionActions(folder),
    { id: "rename", label: t("重命名"), icon: <PencilIcon size={18} />,
      onAction: () => setNameDialog({ mode: "rename", id: folder.id, name: folder.name }) },
    { id: "icon", label: t("更换图标"), icon: <ColorPaletteIcon size={18} />,
      onAction: () => setIconFolder(folder) },
    { id: "delete", label: t("删除"), icon: <TrashIcon size={18} />, danger: true, separatorBefore: true,
      onAction: () => setDeleteCollectionId(folder.id) },
  ];
  const moveItems = manual && canMove && activeCollection ? reorder({collectionId:activeCollection.id},visibleItems.map(row=>row.id)) : undefined;
  const actions: ResultActions = {
    open: (item) => prefs.action === "visit" ? visitOriginal(item.url) : openDetail(item.id),
    menu: openItemContextMenu,
    favorite: toggleFavorite,
    tag: addTag,
  };
  const resultActions = useRef(actions);
  useLayoutEffect(() => { resultActions.current = actions; });
  // Search results replace the grid. Restart measurement when browsing mounts it again.
  const cardView = libraryReady && !resultPage && !libraryPanelActive && !showCollections && layoutMode === "cards"
    ? JSON.stringify([place, activeScope]) : null;
  const { grid, mount, revealed } = useCardReveal(cardView, cfg.view === "m", !visibleItems.length);
  const resultsReady = libraryReady && revealed;
  const compactTags = cfg.view === "g" && cardLayout.cols >= 5;
  const renderCount = useResultBatch(grid, resultsReady && mount && !showCollections, visibleCount,
    currentId && !previewing ? visibleItems.findIndex(item => item.id === currentId) : -1);
  const resultCards = useMemo(() => {
    if (!mount || !libraryReady || showCollections || !visibleItems.length) return null;
    return <div ref={grid} className={layoutMode === "cards" ? "inspiration-grid" : "inspiration-list"}>
      {visibleItems.slice(0, renderCount).map((item) => (
        <LibraryResult
          key={item.id}
          masonry={cfg.view === "m"}
          compactTags={compactTags}
          item={display(item)}
          layout={layoutMode} start={()=>batch.toggle(item.id,false)}
          actions={resultActions}
          order={moveItems?.(item.id)}
          selection={batch.ids ? { checked: batch.ids.has(item.id), toggle: (shift) => batch.toggle(item.id, shift) } : undefined}
        />
      ))}
    </div>;
  }, [renderCount, cfg.view, compactTags, mount, grid, display, batch.ids, batch.toggle, moveItems, layoutMode, libraryReady, showCollections, visibleItems]);

  const restoreOrigin = useRef<(() => void) | null>(null);
  const leaveLibraryPanel = () => {
    restoreOrigin.current=null;
    searchRoute.leave();
    if (libraryPanelActive) window.location.hash = "";
  };

  const searchScope = resultPage ? (resultPage.global ? 0 : resultPage.s) : digests ? 7 : inCollection || showCollections ? 6 : isReadLaterView ? 2 : rangeIndex(activeScope);
  const searchText = resultPage?.q ?? (digests ? "" : query);
  const searchHint = t(searchScope===7?"搜索简报":searchScope===6?"搜索灵感集":searchScope?"搜索收藏":"全局搜索");
  const searchTrigger = () => (
    <SearchTrigger ref={searchRef} query={searchText} placeholder={searchHint} shortcut={[modifier, "K"]} aria-label={searchText ? t("搜索")+" · "+searchText : searchHint} onPress={()=>openSearch()} clearLabel={resultPage ? t("退出搜索") : undefined} onClear={resultPage ? searchRoute.back : clearSearchText} />
  );
  useEffect(() => {
    const restore = () => {
      if (!history.state?.fromResults && restoreOrigin.current) {
        restoreOrigin.current();
        restoreOrigin.current=null;
      }
    };
    window.addEventListener("popstate",restore);
    return () => window.removeEventListener("popstate",restore);
  },[]);
  const openFoundCollection = (id:string, draft?:{q:string;s:number}) => {
    setSearchSession(null);
    if(resultPage || draft){
      restoreOrigin.current=()=>{
        setPlace(place);setCollectionSearch(collectionSearch);setFilters(filters);setSelectedTags(selectedTags);setSortOrder(sortOrder);
        if(draft){
          setRestoredPanel(draft);
          setSearchRevision(value=>value+1);
          setSearchSession({mode:"search",previewId:null,previewIds:[]});
        }
      };
      searchRoute.enterFolder();
    }
    if (digests) window.location.replace(location.pathname + location.search + "#");
    openCollection(id);
  };
  return (
    <AppShell
      search={<div inert={batch.active}>{searchTrigger()}</div>}
      onCreateCollection={()=>{batch.exit();leaveLibraryPanel();setNameDialog({mode:"create",pin:true});}}
      items={items}
      activeScope={activeScope}
      destination={destination}
      collectionCount={collectionCount}
      pinActive={pinned.some(row=>row.id===activeCollection?.id)}
      pinnedNavigation={(compact,close)=>pinned.length ? <div className="nav-list"
        onPointerMove={event => {
          if (event.movementX || event.movementY) event.currentTarget.dataset.pointer = "true";
        }}
        onFocusCapture={event => { delete event.currentTarget.dataset.pointer; }}
        onKeyDownCapture={event => { delete event.currentTarget.dataset.pointer; }}>
        {(pinOrder.pending ? [...pinned].sort((a,b)=>pinOrder.pending!.indexOf(a.id)-pinOrder.pending!.indexOf(b.id)) : pinned).map(row=><span key={row.id} className="nav-entry" data-pin={row.id} {...pinOrder.row(row.id)}
          ref={iconFolder?.id === row.id ? iconAnchor : undefined}
          data-menu-open={pinMenu?.folder.id === row.id || iconFolder?.id === row.id || undefined}
          onContextMenu={event=>{
            event.preventDefault();
            const rect = event.currentTarget.getBoundingClientRect();
            setPinMenu({folder:row,x:event.clientX||rect.left+16,y:event.clientY||rect.top+16});
          }}
          onKeyDown={event=>{
            if (event.key==="ContextMenu" || (event.shiftKey && event.key==="F10")) {
              event.preventDefault();
              event.currentTarget.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true}));
            }
          }}>
          <SidebarNavItem icon={<CollectionIcon name={row.sidebarIcon} />} label={row.name} count={visibleCollectionCount(row.id)} isActive={!resultPage && !digests && activeCollection?.id===row.id} tooltip={compact?row.name:undefined} onPress={()=>{close?.();batch.exit();leaveLibraryPanel();openCollection(row.id);}}/>
          <AnchoredContextMenu label={tf("管理灵感集 {name}", {name:row.name})}
            trigger={<Button className="pin-more" variant="ghost" size="icon" aria-label={tf("管理灵感集 {name}", {name:row.name})}><MoreIcon size={16} aria-hidden="true" /></Button>}
            actions={pinnedActions(row)} />
        </span>)}
      </div>:null}
      digestCount={digestCount}
      hasNewDigest={hasNewDigest}
      backupDue={remind}
      onScopeChange={(scope) => { batch.exit(); leaveLibraryPanel(); changeScope(scope); }}
      onOpenReadLater={() => { batch.exit(); leaveLibraryPanel(); openReadLater(); }}
      onOpenCollections={openCollectionsFromSidebar}
      onOpenDigests={() => {
        restoreOrigin.current=null;
        searchRoute.leave();
        if (location.hash === "#digests") return;
        window.location.hash = "#digests";
        document.querySelector(".main-content")?.scrollTo(0, 0);
      }}
      onOpenSettings={onOpenSettings}
    >
      {pages.confirm}
      {iconFolder && <CollectionIconPicker anchor={iconAnchor} initial={iconFolder.sidebarIcon} onCancel={closeIconPicker}
        onConfirm={name => {
          if (name !== iconFolder.sidebarIcon) save(inspirationRepository.setCollectionIcon(iconFolder.id, name));
          closeIconPicker();
        }} />}
      {pinMenu && <ContextMenu label={t("管理灵感集")} position={pinMenu} actions={pinnedActions(pinMenu.folder)} onClose={()=>setPinMenu(null)}/>}
      {(resultPage || searchSession) && <GlobalSearch revision={searchRevision}
        page={resultPage} panel={searchSession?.mode==="search"} initial={restoredPanel ?? {q:searchText,s:searchScope}}
        searchTrigger={searchTrigger()} open={openSearch} cancel={cancelSearch}
        show={next=>{setSearchSession(null);searchRoute.show(next)}} save={searchRoute.save}
        items={liveItems??emptyItems} folders={collections} indexData={searchIndex} modifier={modifier} ready={libraryReady && collectionsReady}
        folderCount={visibleCollectionCount} covers={id=>collectionCovers(id,memberships,items,4)} toggle={toggleFavorite}
        onItem={(id,order,fromPanel)=>{
          if(fromPanel)setSearchSession({mode:"preview",previewId:id,previewIds:order});
          else {openDetail(id);detailOrder.current=order}
        }}
        onFolder={openFoundCollection}
        renderFolder={folder=><CollectionCard key={folder.id} extraActions={collectionActions(folder)} name={folder.name} count={visibleCollectionCount(folder.id)} covers={collectionCovers(folder.id,memberships,items)} onOpen={()=>openFoundCollection(folder.id)} onRename={()=>setNameDialog({mode:"rename",id:folder.id,name:folder.name})} onDelete={()=>setDeleteCollectionId(folder.id)}/>}
      />}
      {!resultPage && (digests ? <><SidebarSearch>{searchTrigger()}</SidebarSearch><DigestSearchSlot.Provider value={searchTrigger()}>{digests}</DigestSearchSlot.Provider></> : <>

      <div className="library-page"
        onPointerDownCapture={event => {
          blankPress.current = canDismissSelection && event.isPrimary && event.button === 0 && isLibraryBlank(event.target)
            ? { x: event.clientX, y: event.clientY } : null;
        }}
        onPointerCancel={() => { blankPress.current = null; }}
        onClick={event => {
          const start = blankPress.current;
          blankPress.current = null;
          if (canDismissSelection && start && !event.defaultPrevented && isLibraryBlank(event.target) &&
              Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) batch.exit();
        }}
        data-updated={sortOrder==="updated"&&!manual} data-mode={cfg.view} data-tags={cardLayout.tags} style={{'--cols':cardLayout.cols,'--gap':cardLayout.gap+'px','--pad':cardLayout.pad+'px'} as React.CSSProperties}>
        <div className="workbench-header" ref={headerRef}>
        <div className="toolbar-surface" aria-hidden="true" />
        <SidebarToggle/>
        <FilterToolbar header={headerRef}>{(expanded, toggleFilters) => showCollections ? (
          <div className="collection-toolbar">
            <div className="toolbar-main-row">
              <Breadcrumbs aria-label={t("面包屑")}>
                <BreadcrumbsItem count={overviewCount}><h1 className="breadcrumb-title" aria-current="page">{t("灵感集")}</h1></BreadcrumbsItem>
              </Breadcrumbs>
              <div className="toolbar-right">
                <CompactSearch>{searchTrigger()}</CompactSearch>
              <SelectMenu<"manual"|"newest"|"oldest"> className="collection-sort" label={t("排序方式")} value={folderSort} options={[{value:"manual",label:t("手动排序")},{value:"newest",label:t("最新创建")},{value:"oldest",label:t("最早创建")}]} onChange={value=>{
                if(value==="manual" && !collections.some(row=>row.position!==undefined)) {
                  const ids=[...collections].sort((a,b)=>folderSort==="oldest"?a.createdAt-b.createdAt:b.createdAt-a.createdAt).map(row=>row.id);
                  save(inspirationRepository.saveOrder("overview",ids));
                }
                setOverviewSort(value);
              }}/>
              <Button className="collection-create-trigger" variant="primary" aria-label={t("新建灵感集")} onPress={() => setNameDialog({ mode: "create" })}><PlusIcon size={18} aria-hidden="true" /><span>{t("新建灵感集")}</span></Button></div>
            </div>
            {appliedFilterSummary(expanded)}
          </div>
        ) : (
          <div className={cn("collection-toolbar", inCollection && "collection-detail-toolbar")}>
            <div className="toolbar-main-row">
              <Breadcrumbs aria-label={t(place.kind === "collection" ? "灵感集路径" : "面包屑")}>
                {place.kind === "collection" && (
                  <BreadcrumbsItem href="?view=collections" onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    if(history.state?.fromResults) history.back(); else openCollections();
                  }}>{t("灵感集")}</BreadcrumbsItem>
                )}
                <BreadcrumbsItem count={resultCount}>
                  <h1 ref={inCollection ? collectionTitleRef : undefined} className="breadcrumb-title" aria-current="page" tabIndex={inCollection ? -1 : undefined}>{viewTitle}</h1>
                </BreadcrumbsItem>
              </Breadcrumbs>
              <div className="toolbar-right" inert={batch.active}>
                <CompactSearch>{searchTrigger()}</CompactSearch>
                {activeCollection && <AnchoredContextMenu label={t("管理灵感集")} trigger={<Button variant="ghost" size="icon" aria-label={t("管理灵感集")}><MoreIcon/></Button>} actions={[
                  ...collectionActions(activeCollection),
                  {id:"rename",label:t("重命名"),icon:<PencilIcon size={18}/>,onAction:()=>setNameDialog({mode:"rename",id:activeCollection.id,name:activeCollection.name})},
                  {id:"delete",label:t("删除灵感集"),icon:<TrashIcon size={18}/>,danger:true,onAction:()=>setDeleteCollectionId(activeCollection.id)}
                ]}/>}
                <Button variant="ghost" size="sm" data-active={!!total} className="filter-toggle toolbar-trigger" aria-expanded={expanded} onPress={toggleFilters}><FilterIcon active={total > 0} />{t("筛选")}<FilterCount total={total} /></Button>
                <LibraryLayoutSelect<SortOrder|"manual"> value={layoutMode} cfg={cfg} change={change}
                  sort={manual?"manual":!query.trim() && sortOrder==="relevance"?"newest":sortOrder}
                  options={[...(activeCollection && !query && !conditionCount && !total?[{value:"manual" as const,label:"手动排序"}]:[]),...(query.trim()?[relevanceOption]:[]),...sortOptions,{value:"updated",label:t("最近更新")}]}
                  onSort={value=>{
                    if (value==="manual") {
                      if (!activeCollection) return;
                      save(orderedMembers.some(row=>row.position!==undefined)
                        ? inspirationRepository.setManualItems(activeCollection.id,true)
                        : inspirationRepository.saveOrder({collectionId:activeCollection.id},visibleItems.map(row=>row.id)));
                    } else {
                      if (activeCollection?.manualItems) save(inspirationRepository.setManualItems(activeCollection.id,false));
                      setSortOrder(value);
                    }
                  }}/>
                {!isReadLaterView && browseScope !== "favorites" && <ToolbarAddMenu onSelect={setImportKind} onWindow={()=>{
                  void readWindow(new Set(items.filter(i=>i.kind==="website").map(i=>i.canonicalUrl))).catch(()=>null).then(setWindowRows)
                }}/>}
              </div>
            </div>
            {!batch.active && (
              <div className="filter-disclosure" inert={!expanded}>
                <div className="filter-disclosure-content">
                  {filterControls}
                </div>
              </div>
            )}
            {appliedFilterSummary(expanded)}
          </div>
        )}</FilterToolbar>

        </div>
        <AnimatePresence>
          {batch.active && (
            <motion.div
              key="batch"
              className="collection-toolbar batch-toolbar"
              data-layout={layoutMode}
              layout={reduceMotion ? false : "size"}
              initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
              transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
            >
              <BatchToolbar display={display} preview={preview} batch={batch} count={visibleItems.length}
                collections={collections} memberships={memberships} collectionId={activeCollection?.id}
                tags={allTags} copy={copyLink} open={pages.open} />
            </motion.div>
          )}
        </AnimatePresence>
        <div ref={filterMotion.results} className={cn("library-results", "t-skel", resultsReady ? "is-revealed" : "is-resetting")} aria-busy={!resultsReady} aria-live={!resultsReady ? "polite" : undefined}>
          {!resultsReady ? <span className="sr-only">{t("正在打开本地收藏库")}</span> : null}
          <div className="t-skel-skeleton is-pulsing"><LibrarySkeleton
            config={cfg} scope={browseScope} collections={showCollections} items={visibleItems}
            count={libraryReady ? (showCollections ? visibleCollections.length : visibleCount) : undefined}
            busy={!resultsReady}
          /></div>
          {/* Keep the results inert throughout the search modal's focus setup. */}
          <div className="t-skel-content" inert={!resultsReady || searchSession?.mode === "search"}>
            <div className={inCollection && animateCollectionEntry ? "collection-detail-entry" : undefined}>
            {libraryReady && showCollections ? (visibleCollections.length ? <div className="collection-grid">{visibleCollections.map((collection) => <CollectionCard order={folderOrder?.(collection.id)} extraActions={collectionActions(collection)} key={collection.id} name={collection.name} count={visibleCollectionCount(collection.id)} covers={collectionCovers(collection.id, memberships, items)} onOpen={(animate) => openCollection(collection.id, animate)} onRename={() => setNameDialog({ mode: "rename", id: collection.id, name: collection.name })} onDelete={() => setDeleteCollectionId(collection.id)} />)}</div> : query || selectedSearchTime !== "all" ? <CollectionEmptyState onClear={clearConditions} onSearch={openSearch} /> : <CollectionEmptyState onCreate={() => setNameDialog({ mode: "create" })} />) : null}
            {libraryReady && !showCollections ? visibleItems.length ? resultCards : <LibraryEmptyState
              kind={total?"filtered":emptyStateKind}
              scope={browseScope}
              collectionFilter={!!filters.folder?.length}
              isReadLaterView={isReadLaterView}
              isCollection={place.kind === "collection"}
              onAdd={() => setImportKind(!inCollection && emptyStateKind !== "library" && (activeScope === "article" || activeScope === "follow") ? activeScope : "website")}
              onImport={() => setBookmarkImportOpen(true)}
              onShowAll={() => { if (place.kind === "collection") openCollections(); else { clearConditions(); changeScope("all"); } }}
              onClear={clearConditions}
            /> : null}
            </div>
          </div>
        </div>
      </div>

      </>)}
      {windowRows!==undefined && <WindowDialog rows={windowRows} collections={collections} initial={activeCollection?.id} close={()=>setWindowRows(undefined)}/>}
      <ImportDialog kind={importKind} collectionName={activeCollection?.name} onClose={() => setImportKind(null)} onAdd={addItem} onBulkAdd={importItems} />
      <DataImportDialog isOpen={bookmarkImportOpen} onClose={() => setBookmarkImportOpen(false)} onImport={(urls, enrichMetadata) => importItems("website", urls, enrichMetadata)} />
      {contextMenu && contextItem ? <ContextMenu label={tf("{title} 操作菜单", { title: contextItem.title })} position={contextMenu} actions={contextActions} onClose={closeItemContextMenu} /> : null}
      {tagTarget && (
        <TagDialog
          key={tagTarget.id}
          summary={tf("当前收藏：{title}", { title: tagTarget.title })}
          tags={allTags}
          initialNames={tagTarget.tags}
          close={() => setTagTargetId(null)}
          onSave={async (tags) => {
            await inspirationRepository.updateSavedItem(tagTarget.id, { tags });
            setTagTargetId(null);
            showToast(t("修改已保存"), { tone: "success" });
          }}
        />
      )}
      {collectionTarget && collectionsReady ? <AddToCollectionDialog key={collectionTarget.id} title={tf("当前收藏：{title}", { title: collectionTarget.title })} collections={collections} selectedIds={targetMemberships} onClose={() => setCollectionTargetId(null)} onSave={saveItemCollections} /> : null}
      {nameDialog ? <CollectionNameDialog title={nameDialog.mode === "create" ? t("新建灵感集") : t("重命名灵感集")} description={nameDialog.mode === "create" ? t("创建后可以从收藏菜单把内容加进来。") : t("只更改名称，里面的收藏项保持不变。")} initialName={nameDialog.mode === "rename" ? nameDialog.name : ""} submitLabel={nameDialog.mode === "create" ? t("创建") : t("保存")} onClose={() => setNameDialog(null)} onSubmit={saveCollectionName} /> : null}
      <ConfirmDialog
        isOpen={!!collectionToDelete}
        title={tf("确定删除「{title}」吗？", { title: collectionToDelete?.name ?? "" })}
        description={deleteCount === 0
          ? t("灵感集为空，删除不会影响其他灵感集。")
          : deleteCount === 1
            ? t("其中的 1 个收藏项会保留在收藏库中，其他灵感集不受影响。")
            : tf("其中的 {count} 个收藏项会保留在收藏库中，其他灵感集不受影响。", { count: deleteCount })}
        confirmLabel={t("删除灵感集")}
        onConfirm={removeCollection}
        onClose={() => setDeleteCollectionId(null)}
      />
      <DetailDialog settingsHost={imageItem ? imageNav?.host : null} catalog={{tags: allTags, collections, memberships}} item={selectedItem && display(selectedItem)} initialMode={imageItem || previewing ? "details" : detailIntent.mode} initialEditing={imageItem || previewing ? false : detailIntent.editing} returnToSearch={previewing} onClose={closeDetail} onToggleFavorite={toggleFavorite} onToggleRead={toggleRead} onNavigate={navigateDetail} onUpdate={updateItem} previous={!!previous} following={!!following} onRemove={removeDetail} onCopy={copyLink} siteItemCount={selectedSiteItemCount} onShowSite={imageItem || previewing || resultPage ? undefined : () => { if (!selectedItem) return; changeScope("all"); setLibrarySearch((current) => ({ ...current, query: selectedItem.siteHost, fields: ["all"] })); setSortOrder("relevance"); closeDetail(); }} />
    </AppShell>
  );
}
