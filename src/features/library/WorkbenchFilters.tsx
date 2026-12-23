import { searchFilterIcons } from "./searchFilterIcons";
import { CompactSearchField } from "@/src/components/ui/SearchField";
import { useState, useEffect, useRef } from "react";
import { FacetFilter, FacetFilterOption } from "@/src/components/ui/FacetFilter";
import { Button } from "@/src/components/ui/Button";
import { X, Folder, Plus, ChevronRight } from "kubai-icons-react/line";
import { t as tr, tf } from "@/src/i18n/ui";
import { compatibleStatuses, dates, statuses, sourceDomain, type FiltersState } from "./filterLibrary";
import type { LibraryItem, InspirationCollection, Tag as LibraryTag } from "@/src/domain/inspiration";
const { type: Layers, tag: Tag, status: CircleDot, domain: Link2, time: Calendar } = searchFilterIcons;
const kinds = ["website", "article", "follow"];
export function WorkbenchFilters({
  rows,
  tags,
  sets,
  f,
  set,
  actions,
}: {
  actions?: React.ReactNode;
  rows: LibraryItem[];
  tags: LibraryTag[];
  sets: InspirationCollection[];
  f: FiltersState;
  set: (f: FiltersState) => void;
}) {
  const [more, open] = useState(false),
    [sub, panel] = useState(""),
    [q, search] = useState(""),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: KeyboardEvent | PointerEvent) => {
      if (("key" in e && e.key === "Escape") || (e.type === "pointerdown" && !ref.current?.contains(e.target as Node)))
        open(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  function update(k: string, v: string[]) {
    if (k === "status") v = compatibleStatuses(v);
    if (more && (k === "domain" || k === "period")) {
      open(false);
      panel("");
    }
    set({ ...f, [k]: v });
  }
  const facet = (k: string, label: string, Icon: typeof Layers, options: { id: string; label: string }[], searchable = false) => (
    <div className="facet-chip" data-on={!!f[k]?.length}>
      <FacetFilter
        showSummary
        label={tr(label)}
        icon={<Icon trigger="none" focusable="false" aria-hidden="true" size={17} />}
        options={options}
        selectedValues={f[k] || []}
        onChange={(v) => update(k, k === "period" ? v.slice(-1) : v)}
        searchable={searchable}
        searchPlaceholder={tf("搜索{name}", { name: tr(label) })}
      />
      {!!f[k]?.length && (
        <button className="facet-remove" aria-label={tf("清除{name}", { name: tr(label) })} onClick={() => update(k, [])}>
          <X trigger="none" focusable="false" aria-hidden="true" size={14} />
        </button>
      )}
    </div>
  );
  const available = ["domain", "period"].filter((key) => !f[key]?.length);
  const opts = sub === "domain" ? [...new Set(rows.map(sourceDomain))].sort().filter((h) => h.includes(q.toLowerCase())) : dates;
  return (
    <div className="workbench-facets">
      {facet(
        "kind",
        "类型",
        Layers,
        kinds.map((id, i) => ({ id, label: tr(["网站", "文章", "关注源"][i]!) })),
      )}
      {facet(
        "tags",
        "标签",
        Tag,
        tags.map((d) => ({ id: d.id, label: d.name })),
        true,
      )}
      {facet(
        "folder",
        "灵感集",
        Folder,
        sets.map((d) => ({ id: d.id, label: d.name })),
        true,
      )}
      {facet(
        "status",
        "状态",
        CircleDot,
        statuses.map((id) => ({ id, label: tr(id) })),
      )}
      {!!f.domain?.length &&
        facet(
          "domain",
          "来源",
          Link2,
          [...new Set(rows.map(sourceDomain))].sort().map((id) => ({ id, label: id })),
          true,
        )}
      {!!f.period?.length &&
        facet(
          "period",
          "时间",
          Calendar,
          dates.map((id) => ({ id, label: tr(id) })),
        )}
      {available.length > 0 && (
        <div ref={ref} className="more-facets">
          <Button
            aria-expanded={more}
            variant="secondary"
            size="sm"
            onPress={() => {
              open(!more);
              panel("");
              search("");
            }}
          >
            <Plus trigger="none" focusable="false" aria-hidden="true" size={17} />
            {tr("更多筛选")}
          </Button>
          {more && (
            <div className="facet-menu">
              {available.map((k) => (
                <button
                  key={k}
                  onMouseEnter={() => panel(k)}
                  onFocus={() => panel(k)}
                  onClick={() => panel(k)}
                  data-on={sub === k}
                >
                  {k === "period" ? (
                    <Calendar trigger="none" focusable="false" aria-hidden="true" size={17} />
                  ) : (
                    <Link2 trigger="none" focusable="false" aria-hidden="true" size={17} />
                  )}
                  {tr(k === "period" ? "时间" : "来源")}
                  <ChevronRight trigger="none" focusable="false" aria-hidden="true" size={14} />
                </button>
              ))}
              {sub && (
                <div className="facet-submenu" key={sub}>
                  {sub === "domain" && (
                    <CompactSearchField
                      aria-label={tr("搜索来源")}
                      placeholder={tr("搜索来源")}
                      value={q}
                      onChange={search}
                      clearLabel={tr("清除")}
                      className="facet-filter-search"
                    />
                  )}
                  <div className="facet-filter-options">
                    {opts.map((id) => (
                      <FacetFilterOption
                        key={id}
                        label={sub === "domain" ? id : tr(id)}
                        isSelected={!!f[sub]?.includes(id)}
                        onChange={() =>
                          update(
                            sub,
                            f[sub]?.includes(id)
                              ? f[sub]!.filter((x) => x !== id)
                              : sub === "period"
                                ? [id]
                                : [...(f[sub] || []), id],
                          )
                        }
                      />
                    ))}
                    {!opts.length && tr("没有匹配的选项")}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {Object.values(f).some((v) => v.length > 0) && (
        <Button variant="ghost" size="sm" onPress={() => set({})}>
          {tr("清除")}
        </Button>
      )}
      {actions}
    </div>
  );
}
