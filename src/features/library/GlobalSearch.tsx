import { Tooltip } from "@/src/components/ui/Tooltip";
import { SlidingHighlight } from "@/src/components/ui/SlidingHighlight";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { highlightSearchText } from "@/src/lib/highlightSearchText";
import React, {
  useState,
  useMemo,
  useRef,
  useEffect,
  useLayoutEffect,
} from "react";
import { KeyboardShortcut } from "@/src/components/ui/KeyboardShortcut";
import { FavoriteButton } from "@/src/components/inspiration/FavoriteButton";
import {
  ModalOverlay,
  Modal as Surface,
  Dialog,
} from "@/src/components/ui/Modal";
import { EmptyState, EmptyStateIcon } from "@/src/components/ui/EmptyState";
import { NativeButton } from "@/src/components/ui/Button";
import { SidebarToggle, CompactSearch } from "@/src/components/layout/AppShell";
import {
  SearchInput,
  SearchClearButton,
} from "@/src/components/ui/SearchField";
import { InspirationCard } from "@/src/components/inspiration/InspirationCard";

import { DigestEditionLayout } from "@/src/components/inspiration/DigestEditionCard";
import { WorkbenchCover } from "@/src/components/inspiration/WorkbenchCover";
import {
  ArrowRightIcon,
  ClockIcon,
  TrashIcon,
  SearchIcon,
  CloseIcon,
  FolderIcon,
  GlobeIcon,
  FileIcon,
  UserCheckIcon,
  NewspaperIcon,
} from "@/src/components/ui/icons";

import { useLiveQuery } from "dexie-react-hooks";
import { digestRepository } from "@/src/db/digestRepository";
import { ProductCover } from "../digest/ProductCover";
import { archiveIssues, issueName, canResume } from "../digest/issueArchive";
import { digestStats } from "../digest/editionView";
import type {
  LibraryItem,
  InspirationCollection,
} from "@/src/domain/inspiration";
import {
  type Hit,
  matches,
  scopes,
  rangeIndex,
  wordsFor,
  searchWorkbench,
} from "@/src/search/workbenchSearch";
import type { LibrarySearchIndex } from "@/src/search/librarySearch";
import {
  searchHistoryRepository as repository,
  observeHistory,
  type RecentSearch,
} from "@/src/search/searchHistory";
import { useAppLanguage } from "@/src/i18n/useLanguage";
import { t, tf } from "@/src/i18n/ui";
import { BrandLogo } from "@/src/components/brand/BrandLogo";
import "./global-search.css";
import type { SearchPage } from "./useSearchPage";
const scopeNames = [
  "全部",
  "星标",
  "稍后阅读",
  "网站",
  "文章",
  "关注源",
  "灵感集",
  "内容简报",
  "收藏",
] as const;
const label = (i: number) => t(scopeNames[i] ?? scopeNames[0], "searchScope");
const icons = {
  3: GlobeIcon,
  4: FileIcon,
  5: UserCheckIcon,
  6: FolderIcon,
  7: NewspaperIcon,
};
function highlight(str: string, q: string) {
  const words = wordsFor(q);
  if (!words.length) return str;
  return highlightSearchText(str, words).map(({ text, match }, i) =>
    match ? <mark key={i}>{text}</mark> : text,
  );
}

type Covers = (id: string) => LibraryItem[];
function FolderPreview({ items }: { items: LibraryItem[] }) {
  if (!items.length) return <FolderIcon size={24} aria-hidden="true" />;
  return items.slice(0, 4).map((item) => (
    <span className="cover-cell" key={item.id}>
      <WorkbenchCover width={160} item={item} />
    </span>
  ));
}
function Thumb({ x, covers }: { x: Hit; covers: Covers }) {
  return (
    <span aria-hidden="true" className={"thumb kind" + x.k}>
      {"folder" in x ? (
        <FolderPreview items={covers(x.folder.id)} />
      ) : "issue" in x ? (
        <ProductCover digest={x.issue.digest} number={x.issue.number} />
      ) : (
        <WorkbenchCover width={160} item={x.item} />
      )}
    </span>
  );
}
function SearchTypeIcon({ kind, label }: { kind: Hit["k"]; label: string }) {
  const Icon = icons[kind];
  const anchor = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!hovered) return;
    const timer = window.setTimeout(() => setOpen(true), 400);
    const dismiss = () => setHovered(false);
    document.addEventListener("keydown", dismiss);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", dismiss);
      setOpen(false);
    };
  }, [hovered]);

  return (
    <span
      ref={anchor}
      className="mini"
      aria-hidden="true"
      onPointerEnter={(event) => setHovered(event.pointerType !== "touch")}
      onPointerLeave={() => setHovered(false)}
    >
      <Icon size={19} />
      {open && <Tooltip triggerRef={anchor} isOpen content={label} />}
    </span>
  );
}

function SearchRow({
  x,
  q,
  small = false,
  covers,
}: {
  x: Hit;
  q: string;
  small?: boolean;
  covers?: Covers;
}) {
  const TypeIcon = icons[x.k];
  const type = t(scopeNames[x.k], "searchType");
  const descHit = wordsFor(q).some(
    (w) =>
      x.description.toLowerCase().includes(w) &&
      !x.title.toLowerCase().includes(w),
  );
  const details = small && descHit ? x.description : x.meta;
  const firstMatch =
    wordsFor(q)
      .map((w) => details.toLowerCase().indexOf(w))
      .filter((i) => i >= 0)
      .sort((a, b) => a - b)[0] ?? -1;
  const secondary =
    small && descHit && firstMatch > 12
      ? "…" + details.slice(firstMatch - 6)
      : details;
  return (
    <>
      {small ? (
        <SearchTypeIcon key={x.id} kind={x.k} label={type} />
      ) : (
        <Thumb x={x} covers={covers!} />
      )}
      <span className="textblock">
        <strong>{highlight(x.title, q)}</strong>
        {!small && !!x.description && (
          <span className="snippet">{highlight(x.description, q)}</span>
        )}
        <span className="meta">
          {!small && <>
            <span className="result-type">
              <TypeIcon size={16} aria-hidden="true" />
              {type}
            </span>
            <span className="result-type-separator" aria-hidden="true"> · </span>
          </>}
          {highlight(secondary, q)}
        </span>
      </span>
      {small && <span className="sr-only">{type}</span>}
    </>
  );
}
function Tabs({
  ids,
  scope,
  choose,
  count,
}: {
  ids: number[];
  scope: number;
  choose: (s: number, keyboard?: boolean) => void;
  count?: (i: number) => number;
}) {
  const language = useAppLanguage();
  const node = useRef<HTMLDivElement>(null);
  const previous = useRef<number | null>(null);
  useLayoutEffect(() => {
    const bar = node.current!;
    const target = bar.querySelector<HTMLElement>("[aria-pressed=true]")!;
    if (!target) return;
    function align(animate: boolean) {
      const x = target.offsetLeft,
        y = target.offsetTop;
      const width = target.getBoundingClientRect().width;
      const distance = Math.abs(x - Number(bar.dataset.x));
      const slide =
        animate &&
        Number(bar.dataset.y) === y &&
        distance <= bar.clientWidth * 0.65;
      bar.dataset.move = slide ? "slide" : "still";
      bar.dataset.x = String(x);
      bar.dataset.y = String(y);
      bar.style.setProperty("--pill-x", x + "px");
      bar.style.setProperty("--pill-y", y + "px");
      bar.style.setProperty("--pill-w", width + "px");
      // Keep visible tabs stationary. Only bring clipped edges into view.
      if (x < bar.scrollLeft) bar.scrollLeft = x;
      else if (x + width > bar.scrollLeft + bar.clientWidth)
        bar.scrollLeft = Math.ceil(x + width - bar.clientWidth);
    }
    align(previous.current !== null && previous.current !== scope);
    previous.current = scope;
    const observer = new ResizeObserver(() => {
      if (
        target.offsetLeft !== Number(bar.dataset.x) ||
        target.offsetTop !== Number(bar.dataset.y) ||
        target.getBoundingClientRect().width !==
          parseFloat(bar.style.getPropertyValue("--pill-w"))
      )
        align(false);
    });
    observer.observe(bar);
    for (const button of bar.children) observer.observe(button);
    return () => observer.disconnect();
  }, [scope, language]);
  return (
    <div
      className="ranges"
      role="group"
      aria-label={count ? t("结果分类") : t("搜索范围")}
      ref={node}
    >
      {ids.map((i) => (
        <NativeButton
          size="sm"
          variant="ghost"
          type="button"
          key={i}
          tabIndex={i === scope ? 0 : -1}
          aria-pressed={i === scope}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && !count) {
              e.preventDefault();
              const field = node
                .current!.closest('[role="dialog"]')!
                .querySelector("input");
              field?.focus();
              return;
            }
            if (
              !e.nativeEvent.isComposing &&
              !e.metaKey &&
              !e.altKey &&
              !e.ctrlKey &&
              !e.shiftKey &&
              ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
            ) {
              e.preventDefault();
              const j =
                e.key === "Home"
                  ? 0
                  : e.key === "End"
                    ? ids.length - 1
                    : (ids.indexOf(i) +
                        (e.key === "ArrowLeft" ? -1 : 1) +
                        ids.length) %
                      ids.length;
              (node.current!.children[j] as HTMLElement).focus({
                preventScroll: true,
              });
              choose(ids[j]!, true);
            }
          }}
          onClick={() => choose(i)}
        >
          <span className="scope-label" data-label={label(i)}>
            {label(i)}
          </span>
          {count && <span className="scope-count">{count(i)}</span>}
        </NativeButton>
      ))}
    </div>
  );
}
function Modal({
  children,
  close,
  name,
  cls = "",
}: {
  children: React.ReactNode;
  name: string;
  close: () => void;
  cls?: string;
}) {
  return (
    <ModalOverlay
      className="search-overlay global-search"
      isOpen
      isDismissable
      onOpenChange={(visible) => {
        if (!visible) close();
      }}
    >
      <Surface className={"sheet " + cls}>
        <Dialog aria-label={name}>{children}</Dialog>
      </Surface>
    </ModalOverlay>
  );
}
type Draft = { q: string; s: number };
type HistoryRow = [string, number, RecentSearch];
type SearchProps = {
  page: SearchPage | null;
  panel: boolean;
  revision: number;
  initial: Draft;
  modifier: string;
  items: LibraryItem[];
  folders: InspirationCollection[];
  indexData: LibrarySearchIndex | null;
  ready: boolean;
  searchTrigger: React.ReactNode;
  open: (tag?: string) => void;
  cancel: () => void;
  show: (next: SearchPage) => void;
  save: () => SearchPage | null;
  onItem: (id: string, order: string[], fromPanel: boolean) => void;
  onFolder: (id: string, draft?: Draft) => void;
  renderFolder: (folder: InspirationCollection) => React.ReactNode;
  covers: Covers;
  folderCount: (id: string) => number;
  toggle: (id: string) => void;
};
// Use only IDs for session recency. Persisted item and digest timestamps remain authoritative.
const recentOpens = new Map<string, number>();
export function GlobalSearch({
  page,
  panel,
  revision,
  initial,
  items,
  folders,
  indexData,
  modifier,
  searchTrigger,
  open,
  cancel,
  show,
  save,
  onItem,
  onFolder,
  renderFolder,
  covers,
  folderCount,
  toggle,
  ready,
}: SearchProps) {
  const language = useAppLanguage();
  const [draft, setDraft] = useState(initial);
  const [settled, setSettled] = useState(initial.q);
  const [composing, setComposing] = useState(false);
  useEffect(() => {
    if (!panel || composing || draft.q === settled) return;
    const timer = setTimeout(() => setSettled(draft.q), 200);
    return () => clearTimeout(timer);
  }, [draft.q, settled, composing, panel]);

  const lastRevision = useRef(revision);
  const [historyError, setHistoryError] = useState(false);
  const [recent, setRecent] = useState<RecentSearch[]>([]);
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null),
    list = useRef<HTMLDivElement>(null);
  const browsing = useRef(true),
    keyboardMove = useRef(false),
    scroll = useRef(0);
  useLayoutEffect(() => {
    if (lastRevision.current === revision) return;
    lastRevision.current = revision;
    browsing.current = true;
    change(initial);
  }, [revision, initial]);
  const archives = useLiveQuery(() => digestRepository.summaries(), []);
  const issues = useMemo(
    () => archiveIssues(archives ?? []),
    [archives, language],
  );
  const q = page?.q ?? "",
    s = page?.s ?? 0;
  const search = (value: string) =>
    searchWorkbench(
      items,
      indexData,
      folders,
      issues,
      folderCount,
      value,
      Object.fromEntries(recentOpens),
    );
  const results = useMemo(
    () => (page ? search(q) : []),
    [items, indexData, folders, issues, q, !!page, folderCount],
  );
  const pending = !ready || !archives || composing || settled !== draft.q;
  const candidates = useMemo(
    () =>
      panel && !pending
        ? page && draft.q === q
          ? results
          : search(draft.q)
        : [],
    [
      panel,
      pending,
      draft.q,
      items,
      indexData,
      folders,
      issues,
      results,
      folderCount,
    ],
  );
  const rows = useMemo(
    () => results.filter((x) => matches(x, s)),
    [results, s],
  );
  const count = (i: number) => results.filter((x) => matches(x, i)).length;
  const typed = !!draft.q.trim();
  const hits = useMemo(() => candidates.filter((x) => matches(x, draft.s)), [candidates, draft.s]);
  const expanded = typed && !hits.length && draft.s ? candidates.length : 0;
  const scopedHistory = recent
    .filter((h) => h.query && h.scope !== "unprocessed")
    .map((h): HistoryRow => [
      h.query,
      rangeIndex(h.range ?? (h.starred ? "favorites" : h.scope)),
      h,
    ])
    .filter((h) => !draft.s || draft.s === h[1]);
  const history = scopedHistory.slice(0, 3);
  const suggestions = typed ? [] : hits.filter((x) => x.opened).slice(0, 4);
  const opts = pending
    ? []
    : typed
      ? hits.length
        ? [null, ...hits.slice(0, 8)]
        : []
      : [...history, ...suggestions];
  const index = Math.min(cursor, Math.max(0, opts.length - 1));
  useEffect(() => {
    if (!panel) return;
    let current = true;
    const refresh = () =>
      void repository.list().then((entries) => {
        if (current) setRecent(entries);
      });
    refresh();
    const unsubscribe = observeHistory(refresh);
    return () => {
      current = false;
      unsubscribe();
    };
  }, [panel]);
  function removeHistory(entries: HistoryRow[]) {
    const removed = entries.map((h) => h[2]);
    setRecent(recent.filter((h) => !removed.includes(h)));
    void repository
      .remove(removed)
      .then((ok) => {
        setHistoryError(!ok);
        return repository.list();
      })
      .then(setRecent);
  }
  function remember() {
    if (!typed) return;
    const scope = scopes[draft.s] ?? "all";
    const range =
      scope === "later" || scope === "collections" || scope === "digests"
        ? scope
        : undefined;
    void repository.record({
      query: draft.q,
      scope:
        scope === "favorites" ||
        scope === "article" ||
        scope === "website" ||
        scope === "follow"
          ? scope
          : "all",
      range,
      tagIds: [],
      fields: ["all"],
    });
  }
  function change(next: Draft, typing = false) {
    if (!typing || !next.q.trim()) setSettled(next.q);
    setDraft(next);
    setCursor(0);
    scroll.current = 0;
    if (list.current) list.current.scrollTop = 0;
  }
  function clearDraft() {
    browsing.current = true;
    change({ ...draft, q: "" });
    input.current?.focus();
  }
  function selectScope(s: number, keyboard = false) {
    browsing.current = true;
    change({ ...draft, s });
    if (!keyboard) input.current?.focus({ preventScroll: true });
  }
  function expandScope() {
    selectScope(0);
  }
  function cycleScope(step: number) {
    selectScope((draft.s + step + 8) % 8);
  }
  function submit() {
    if (!typed || !hits.length || !ready || !archives) return;
    remember();
    show({ q: draft.q.trim(), s: draft.s, global: draft.s === 0, offsets: {} });
  }
  function switchCategory(next: number) {
    if (!page || next === s) return;
    const saved = save()!;
    show({ ...saved, s: next });
  }
  function track(x: Hit) {
    recentOpens.delete(x.id);
    recentOpens.set(x.id, Date.now());
    if (recentOpens.size > 24)
      recentOpens.delete(recentOpens.keys().next().value!);
  }
  function openDigest(id: string, fromPanel = false) {
    save();
    if (fromPanel)
      window.history.replaceState(
        { ...window.history.state, returnPanel: draft },
        "",
      );
    location.hash = "digest/" + id;
    window.history.replaceState(
      { searchReturn: fromPanel ? "panel" : "results" },
      "",
    );
  }
  function preview(x: Hit, fromPanel = false) {
    if (fromPanel) {
      remember();
      scroll.current = list.current?.scrollTop ?? 0;
    }
    track(x);
    if ("item" in x) {
      const order = (
        fromPanel ? (typed ? hits.slice(0, 8) : suggestions) : rows
      ).flatMap((row) => ("item" in row ? [row.item.id] : []));
      onItem(x.item.id, order, fromPanel);
    } else if ("folder" in x)
      onFolder(x.folder.id, fromPanel ? draft : undefined);
    else openDigest(x.issue.id, fromPanel);
  }
  function pick(x: Hit | HistoryRow | null | undefined) {
    if (Array.isArray(x)) {
      change({ q: x[0], s: x[1] });
      input.current?.focus();
    } else if (x) preview(x, true);
    else if (x === null) submit();
  }
  useLayoutEffect(() => {
    if (!panel) return;
    const frame = requestAnimationFrame(() => {
      if (list.current) list.current.scrollTop = scroll.current;
    });
    return () => cancelAnimationFrame(frame);
  }, [panel]);
  useEffect(() => {
    if (
      keyboardMove.current &&
      list.current &&
      input.current === document.activeElement
    )
      list.current
        .closest(".match-area")
        ?.querySelector(".active")
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    keyboardMove.current = false;
  }, [index]);
  function key(e: React.KeyboardEvent<HTMLInputElement>) {
    if (composing || e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const field = e.currentTarget;
      if (
        e.altKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.metaKey ||
        field.selectionStart !== field.selectionEnd
      ) {
        browsing.current = false;
        return;
      }
      const step = e.key === "ArrowLeft" ? -1 : 1;
      const edge =
        step === 1
          ? field.selectionEnd === field.value.length
          : field.selectionStart === 0;
      if (!field.value || browsing.current || edge) {
        e.preventDefault();
        cycleScope(step);
      }
      return;
    }
    if (e.key === "Home" || e.key === "End") browsing.current = false;

    if (e.key === "Enter") {
      e.preventDefault();
      if (!ready || !archives) return;
      if (pending) {
        setSettled(draft.q);
        const current = search(draft.q);
        if (typed && current.some((row) => matches(row, draft.s))) {
          remember();
          show({
            q: draft.q.trim(),
            s: draft.s,
            global: draft.s === 0,
            offsets: {},
          });
        } else if (current.length && draft.s && !e.metaKey && !e.ctrlKey)
          expandScope();
        return;
      }
      if (e.ctrlKey || e.metaKey) submit();
      else if (expanded) expandScope();
      else if (opts.length) pick(opts[index]);
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      browsing.current = true;
      keyboardMove.current = true;
      setCursor(
        (index + (e.key === "ArrowDown" ? 1 : -1) + opts.length) %
          (opts.length || 1),
      );
    }
  }
  const button = (
    x: Hit | HistoryRow | null,
    i: number,
    child: React.ReactNode,
  ) => (
    <button
      key={i}
      className={"option " + (i === index ? "active" : "")}
      tabIndex={-1}
      id={"hit" + i}
      role="option"
      aria-selected={index === i}
      onMouseMove={() => setCursor(i)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        setCursor(i);
        pick(x);
      }}
    >
      {child}
    </button>
  );
  // Do not rebuild the full result grid on every keystroke in the dialog.
  const resultView = useMemo(
    () =>
      page && (
        <div
          className="global-search library-page search-results-page"
          data-mode="g"
          style={
            {
              "--cols": 3,
              "--pad": "24px",
              "--gap": "16px",
            } as React.CSSProperties
          }
        >
          <header className="heading">
            <div className="headingline">
              <SidebarToggle />
              <h1>{page.global ? t("搜索结果") : label(s)}</h1>
              {!page.global && <span className="num">{rows.length}</span>}
              <CompactSearch>{searchTrigger}</CompactSearch>
            </div>
            {page.global && (
              <Tabs
                ids={[0, 8, 6, 7]}
                scope={s}
                choose={switchCategory}
                count={count}
              />
            )}
          </header>
          <div className="results">
            {!ready || !archives ? (
              <div role="status">{t("正在搜索…")}</div>
            ) : !rows.length ? (
              <EmptyState
                title={t("没有找到匹配项")}
                description={t("试试其他关键词或搜索范围。")}
                icon={<SearchIcon size={26} />}
                actions={
                  <NativeButton
                    variant="ghost"
                    raisedVariant={results.length ? "raisedContrast" : undefined}
                    size="sm"
                    onClick={() =>
                      results.length
                        ? show({ ...page, s: 0, global: true })
                        : open()
                    }
                  >
                    {results.length
                      ? tf("查看全部 {count} 个结果", { count: results.length })
                      : t("修改关键词")}
                  </NativeButton>
                }
              />
            ) : s === 0 ? (
              <div className="mixed lines">
                <SlidingHighlight key={q} selector=".result-row" />
                {rows.map((x) => (
                  <div className="result-row" key={x.id}>
                    <button className="entry" onClick={() => preview(x)}>
                      <SearchRow x={x} q={q} covers={covers} />
                    </button>
                    {"item" in x && x.item.isFavorite && (
                      <FavoriteButton
                        isFavorite
                        onToggle={() => toggle(x.item.id)}
                      />
                    )}
                  </div>
                ))}
              </div>
            ) : s === 6 ? (
              <div className="collection-grid">
                {rows.map((x) => "folder" in x && renderFolder(x.folder))}
              </div>
            ) : s === 7 ? (
              <div className="digest-edition-grid press-grid">
                {rows.map((x) => {
                  if (!("issue" in x)) return null;
                  const { issue } = x;
                  return (
                    <div key={x.id}>
                      <DigestEditionLayout
                        archiveLabel={issueName(issue.number)}
                        resume={canResume("digest.position." + issue.id)}
                        href={"#digest/" + issue.id}
                        onOpen={() => {
                          track(x);
                          openDigest(issue.id);
                        }}
                        title={issue.title}
                        introduction={issue.introduction}
                        metadata={digestStats(issue.digest)}
                        unread={!issue.digest.readAt}
                        date={issue.date}
                        cover={
                          <ProductCover
                            digest={issue.digest}
                            number={issue.number}
                          />
                        }
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="inspiration-grid">
                {rows.map(
                  (x) =>
                    "item" in x && (
                      <InspirationCard
                        key={x.id}
                        item={x.item}
                        onOpen={() => preview(x)}
                        onToggleFavorite={
                          x.item.isFavorite
                            ? () => toggle(x.item.id)
                            : undefined
                        }
                        onTagClick={(tag) => open(tag)}
                        start={() => preview(x)}
                      />
                    ),
                )}
              </div>
            )}
          </div>
        </div>
      ),
    [
      page,
      results,
      rows,
      archives,
      ready,
      language,
      searchTrigger,
      open,
      renderFolder,
      covers,
      toggle,
      onItem,
      onFolder,
      save,
      show,
    ],
  );
  return (
    <>
      {resultView}
      {draft && panel && (
        <Modal name={t("搜索")} close={cancel} cls="finder">
          <div className="inputline">
            <SearchIcon size={21} />
            <SearchInput
              autoFocus
              ref={input}
              autoComplete="off"
              role="combobox"
              aria-expanded="true"
              aria-controls="options"
              aria-autocomplete="list"
              aria-activedescendant={opts.length ? "hit" + index : undefined}
              aria-label={t("搜索关键词")}
              value={draft.q}
              onPointerDown={() => {
                browsing.current = false;
              }}
              onChange={(e) => {
                browsing.current = false;
                change({ ...draft, q: e.target.value }, true);
              }}
              onCompositionStart={() => setComposing(true)}
              onCompositionEnd={() => setComposing(false)}
              onKeyDown={key}
              placeholder={
                draft.s === 7
                  ? t("搜索期号、标题或日期…")
                  : draft.s === 6
                    ? t("搜索灵感集名称…")
                    : t("搜索名称、描述或关键词…")
              }
            />
            {draft.q && (
              <SearchClearButton
                aria-label={t("清除搜索词")}
                onPress={clearDraft}
              />
            )}
          </div>
          <Tabs
            ids={[0, 1, 2, 3, 4, 5, 6, 7]}
            scope={draft.s}
            choose={selectScope}
          />
          <div
            className="match-area"
            id="options"
            role="listbox"
            aria-label={t("搜索结果")}
          >
            {typed &&
              !!hits.length &&
              button(
                null,
                0,
                <>
                  <SearchIcon size={18} />
                  <strong>
                    {tf("查看全部 {count} 个结果", { count: hits.length })}
                  </strong>
                  <KeyboardShortcut keys={[modifier, "↵"]} />
                </>,
              )}
            <ScrollArea
              orientation="vertical"
              viewportProps={{
                className: "options overlay-viewport highlight-viewport",
                ref: list,
              }}
            >
              <SlidingHighlight
                key={JSON.stringify([draft.s, draft.q, history, pending, opts.length])}
                selector=".recent-row, .options > .option"
                selectedId={`hit${index}`}
              />
              {historyError && (
                <div role="alert">{t("最近搜索未能清空，请重试。")}</div>
              )}
              {pending ? (
                <div className="empty" role="status">
                  {t("正在搜索…")}
                </div>
              ) : typed ? (
                <>
                  {hits
                    .slice(0, 8)
                    .map((x, i) =>
                      button(x, i + 1, <SearchRow x={x} q={draft.q} small />),
                    )}
                  {!hits.length && (
                    <div className="empty">
                      <EmptyStateIcon><SearchIcon size={24} /></EmptyStateIcon>
                      <strong>{t("没有找到匹配项")}</strong>
                      {expanded > 0 ? (
                        <NativeButton
                          variant="ghost"
                          size="sm"
                          onClick={expandScope}
                        >
                          {tf("查看全部范围的 {count} 条结果", {
                            count: expanded,
                          })}{" "}
                          <ArrowRightIcon size={15} />
                        </NativeButton>
                      ) : (
                        <NativeButton
                          size="sm"
                          variant="ghost"
                          onClick={clearDraft}
                        >
                          {t("清空关键词")}
                        </NativeButton>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {!!history.length && (
                    <div className="sub">
                      {t("最近搜索")}
                      <NativeButton
                        variant="ghost"
                        size="sm"
                        className="clear-recent"
                        aria-label={t("清空最近搜索")}
                        onClick={() => {
                          removeHistory(scopedHistory);
                          setCursor(0);
                          input.current?.focus();
                        }}
                      >
                        <TrashIcon size={15} />
                        {t("清空")}
                      </NativeButton>
                    </div>
                  )}
                  {history.map((h, i) => (
                    <div
                      key={JSON.stringify([h[0], h[1], h[2].usedAt, i])}
                      className="recent-row"
                      onMouseMove={() => setCursor(i)}
                    >
                      {button(
                        h,
                        i,
                        <>
                          <span className="history-clock">
                            <ClockIcon size={18} />
                          </span>
                          <span className="textblock">
                            <strong>{h[0]}</strong>
                            <span className="meta">{label(h[1])}</span>
                          </span>
                        </>,
                      )}
                      <NativeButton
                        size="icon"
                        variant="ghost"
                        className="remove ico"
                        aria-label={tf("移除记录 {query}", { query: h[0] })}
                        onClick={() => {
                          removeHistory([h]);
                          setCursor(0);
                          input.current?.focus();
                        }}
                      >
                        <CloseIcon size={15} />
                      </NativeButton>
                    </div>
                  ))}
                  {!!suggestions.length && (
                    <div className="sub">{t("最近打开")}</div>
                  )}
                  {suggestions.map((x, i) =>
                    button(
                      x,
                      i + history.length,
                      <SearchRow x={x} q="" small />,
                    ),
                  )}
                  {!opts.length && (
                    <div className="empty">{t("输入关键词搜索")}</div>
                  )}
                </>
              )}
            </ScrollArea>
          </div>
          <div role="status" className="sr-only">
            {typed && !pending
              ? tf("{count} 个结果", { count: hits.length })
              : ""}
          </div>
          <footer>
            <span className="hint scope-hint">
              <button aria-label={t("上一分类")} onClick={() => cycleScope(-1)}>
                <KeyboardShortcut keys={["←"]} />
              </button>
              <button aria-label={t("下一分类")} onClick={() => cycleScope(1)}>
                <KeyboardShortcut keys={["→"]} />
              </button>
              {t("分类")}
            </span>
            <span className="hint">
              <KeyboardShortcut keys={["↑"]} />
              <KeyboardShortcut keys={["↓"]} />
              {t("选择")}
            </span>
            <span className="hint">
              <KeyboardShortcut keys={["↵"]} />
              {t("确认")}
            </span>
            <button className="hint" onClick={cancel}>
              <KeyboardShortcut keys={["Esc"]} />
              {t("关闭")}
            </button>
            <BrandLogo />
          </footer>
        </Modal>
      )}
    </>
  );
}
