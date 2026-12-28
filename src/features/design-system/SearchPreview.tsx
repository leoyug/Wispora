import { t } from "@/src/i18n/ui";
import { useCallback, useRef, useState } from "react";
import { SlidingHighlight } from "@/src/components/ui/SlidingHighlight";
import { Button } from "@/src/components/ui/Button";
import { DigestSearch } from "@/src/features/digest/DigestSearch";
import { SearchTrigger } from "@/src/components/ui/SearchTrigger";
import { inspirationItems } from "@/src/data/demo";
import { LibrarySearchDialog, type SearchPosition, type SearchDraft } from "@/src/features/library/LibrarySearchDialog";
import { useToast } from "@/src/components/ui/Toast";
import { createSearchHistoryRepository, type RecentSearch } from "@/src/search/searchHistory";
import { type LibraryQuery } from "@/src/search/searchQuery";
import { primaryModifier } from "@/src/lib/platform";
import { createSearchPresentations, createLibrarySearchIndex, queryLibraryItems } from "@/src/search/librarySearch";

const previewItems = inspirationItems.map((item, i) => ({ ...item, tagIds: item.tags, snapshotText: i === 0 ? "A saved design system reference with accessible motion examples." : "", lastOpenedAt: i < 3 ? 100 - i : undefined }));
const index = createLibrarySearchIndex(previewItems);
const previewTags = [...new Set(previewItems.flatMap((item) => item.tags))].map((name) => ({ id: name, name }));
const defaultPreviewQuery = { query: "", scope: "all", fields: ["all"], tagIds: [] } satisfies LibraryQuery;
const scenarios = [
  ["default", "默认"], ["results", "搜索结果"], ["empty", "零结果"], ["loading", "加载"], ["error", "失败"], ["long", "长内容"], ["snapshot", "正文命中"], ["fields", "字段多选"],
] as const;
type Scenario = typeof scenarios[number][0];

export function SearchPreview() {
  const [historyRepository] = useState(() => {
    let entries: RecentSearch[] = [{ query: "design", scope: "website", fields: ["description"], tagIds: [], usedAt: 1 }];
    return createSearchHistoryRepository({ read: async () => entries, write: async (next) => { entries = next; } });
  });
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [selectedId, setSelectedId] = useState("preview-hit-0");
  const [digestQuery, setDigestQuery] = useState("");
  const [draft, setDraft] = useState<SearchDraft>({ ...defaultPreviewQuery, timeRange: "all", unreadArticlesOnly: false, immediateRevision: 0 });
  const [applied, setApplied] = useState<LibraryQuery>({ ...defaultPreviewQuery, query: "design", fields: ["title", "tags"] });
  const searchRef = useRef<HTMLButtonElement>(null);
  const position = useRef<SearchPosition>({ activeId: null, scrollTop: 0 });
  const { showToast } = useToast();
  const search = useCallback((value: string) => {
    if (scenario === "error") throw new Error("Design system search error specimen");
    if (scenario === "empty") return { items: [], presentations: new Map() };
    if (scenario === "long") return { items: [{ ...inspirationItems[0]!, title: t("一个用于检查中英文长标题与换行的设计系统参考 Design System Reference With A Very Long Name"), description: t("用于验证窄屏、缩放与单行省略；描述保持清晰，并且不会将底部提交操作挤出面板。") }], presentations: new Map() };
    if (draft.collectionsOnly) {
      const collection = { id: "preview-collection", name: t("设计参考"), createdAt: Date.now(), updatedAt: Date.now() };
      const collections = collection.name.toLocaleLowerCase().includes(value.trim().toLocaleLowerCase()) ? [collection] : [];
      return { items: [], collections, presentations: new Map() };
    }
    const options = { ...draft, query: value };
    const matches = queryLibraryItems(previewItems, index, { ...options, sort: "relevance" });
    return { items: matches, presentations: createSearchPresentations(matches, index, value, draft.fields) };
  }, [scenario, draft.collectionsOnly, draft.scope, draft.fields, draft.tagIds, draft.timeRange, draft.starred, draft.readingStatus]);
  const open = (next: Scenario) => {
    position.current = { activeId: null, scrollTop: 0 };
    setDraft({ query: next === "default" ? "" : next === "empty" ? "没有匹配的示例" : "design", scope: "all", fields: next === "snapshot" ? ["snapshotText"] : next === "fields" ? ["title", "tags"] : ["all"], tagIds: [], timeRange: "all", unreadArticlesOnly: false, immediateRevision: 0 });
    setScenario(next);
  };
  const modifier = primaryModifier();
  return (
    <div className="component-stack">
      <div className="component-row search-trigger-preview">
      <div className="sidebar-search"><SearchTrigger ref={searchRef} query={applied.query} placeholder={t("搜索收藏")} shortcut={[modifier, "K"]} aria-label={t("打开搜索预览")} onPress={() => open(applied.query ? "results" : "default")} onClear={() => { setApplied(current => ({ ...current, query: "" })); searchRef.current?.focus(); }} />
      </div>
      <div className="compact-search"><SearchTrigger query="" placeholder={t("搜索收藏")} shortcut={[modifier,"K"]} aria-label={t("打开搜索预览")} onPress={()=>open("default")} /></div>
      </div>
      <div className="scroll-area-viewport highlight-viewport search-highlight-preview">
        <SlidingHighlight selector="button" selectedId={selectedId} />
        {previewItems.slice(0, 3).map(({ title }, i) => {
          const id = `preview-hit-${i}`;
          return (
            <Button key={id} id={id} variant="ghost"
              onHoverStart={() => setSelectedId(id)} onFocus={() => setSelectedId(id)}>
              <span>{title}</span>
            </Button>
          );
        })}
      </div>
      <DigestSearch digests={[]} search={digestQuery} onSearch={setDigestQuery} onOpen={() => undefined} />
      <div className="component-row">{scenarios.map(([value, label]) => <Button key={value} size="sm" onPress={() => open(value)}>{t(label)}</Button>)}</div>
      {scenario ? <LibrarySearchDialog onOpenCollection={() => setScenario(null)} historyRepository={historyRepository} draft={draft} onDraftChange={setDraft} onClose={() => setScenario(null)} onSubmit={(value) => { setApplied(value); setScenario(null); }} onPreview={() => showToast(t("这是设计系统中的结果行；完整预览往返请在工作台验证。"), { tone: "info" })} search={search} ready={scenario !== "loading"} tags={previewTags} position={position} /> : null}
    </div>
  );
}
