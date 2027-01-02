import { SlidingHighlight } from "@/src/components/ui/SlidingHighlight";
import { searchFilterIcons } from "./searchFilterIcons";
import { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import { FacetFilter, FacetPanel } from "@/src/components/ui/FacetFilter";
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
  const [active, setActive] = useState("");
  const [sub, setSub] = useState("");
  const [menuKeys, setMenuKeys] = useState<string[]>([]);
  const more = active === "more";
  const ref = useRef<HTMLDivElement>(null);
  const previousHeight = useRef(0);
  const panel = (next: string) => {
    if (next === sub) return;
    previousHeight.current = next && sub
      ? ref.current?.querySelector<HTMLElement>(".facet-submenu")?.offsetHeight ?? 0
      : 0;
    setSub(next);
  };
  const domains = useMemo(() => [...new Set(rows.map(sourceDomain))].sort().map(id => ({ id, label: id })), [rows]);
  const open = (next: boolean) => {
    if (next) setMenuKeys(available);
    setActive(current => next ? "more" : current === "more" ? "" : current);
    panel("");
  };
  useLayoutEffect(() => {
    const trigger = ref.current;
    const menu = trigger?.querySelector<HTMLElement>(".facet-menu");
    if (!trigger || !menu) return;
    const position = () => {
      const rect = trigger.getBoundingClientRect();
      const edge = 12, gap = 6;
      const width = menu.offsetWidth;
      const rightSpace = innerWidth - edge - rect.left - width - gap;
      const leftSpace = rect.right - width - edge - gap;
      const left = leftSpace > rightSpace && rightSpace < 238;
      const room = left ? leftSpace : rightSpace;
      const stacked = room < 180;
      const x = Math.max(edge, Math.min(left ? rect.right - width : rect.left, innerWidth - edge - width));
      menu.style.left = (x - rect.left) + "px";
      menu.dataset.direction = stacked ? "bottom" : left ? "left" : "right";
      const child = menu.querySelector<HTMLElement>(".facet-submenu");
      if (!child) return;
      const childWidth = Math.min(238, stacked ? innerWidth - 2 * edge : room);
      const top = stacked ? menu.offsetHeight + gap : 0;
      const dx = stacked ? Math.min(0, innerWidth - edge - childWidth - x) : left ? -childWidth - gap : width + gap;
      child.style.width = childWidth + "px";
      child.style.left = dx + "px";
      child.style.top = top + "px";
      child.style.maxHeight = Math.max(96, innerHeight - edge - rect.bottom - 8 - top) + "px";
    };
    position();
    const child = menu.querySelector<HTMLElement>(".facet-submenu");
    const animations: Animation[] = [];
    if (child && previousHeight.current && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const height = child.offsetHeight;
      const easing = "cubic-bezier(.22, 1, .36, 1)";
      animations.push(child.animate([{ height: previousHeight.current + "px" }, { height: height + "px" }], { duration: 150, easing }));
      for (const content of child.children) {
        animations.push(content.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 120, easing }));
      }
    }
    previousHeight.current = 0;
    const observer = new ResizeObserver(position);
    observer.observe(trigger.closest(".workbench-facets") ?? trigger);
    window.addEventListener("resize", position);
    return () => {
      animations.forEach(animation => animation.cancel());
      observer.disconnect();
      window.removeEventListener("resize", position);
    };
  }, [more, sub]);

  useEffect(() => {
    if (!more) return;
    const outside = (event: PointerEvent) => {
      if (ref.current && !event.composedPath().includes(ref.current)) open(false);
    };
    const dismiss = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      const target = event.target;
      const back = event.key === "ArrowLeft" && target instanceof Element &&
        target.closest(".facet-submenu") && !target.closest(".facet-filter-search");
      if (!back && event.key !== "Escape") return;
      if (!back && target instanceof HTMLInputElement && target.closest(".facet-filter-search") && target.value) return;
      event.preventDefault();
      event.stopPropagation();
      if (sub) {
        ref.current?.querySelector<HTMLButtonElement>('.facet-menu > button[data-on="true"]')?.focus();
        panel("");
      } else {
        const bar = ref.current?.closest(".workbench-facets");
        open(false);
        // The trigger disappears once all additional filters are in the toolbar.
        requestAnimationFrame(() => {
          const target = bar?.querySelector<HTMLButtonElement>(".more-facets > button")
            ?? bar?.querySelector<HTMLButtonElement>(".facet-chip[data-promoted] .facet-filter-trigger");
          target?.focus();
        });
      }
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", dismiss, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", dismiss, true);
    };
  }, [more, sub]);
  function update(k: string, v: string[]) {
    if (k === "status") v = compatibleStatuses(v);
    set({ ...f, [k]: v });
  }
  const facet = (k: string, label: string, Icon: typeof Layers, options: { id: string; label: string }[], searchable = false) => (
    <div className="facet-chip" data-promoted={k === "domain" || k === "period" || undefined} data-on={!!f[k]?.length}>
      <FacetFilter
        isOpen={active === k}
        onOpenChange={next => setActive(current => next ? k : current === k ? "" : current)}
        showSummary
        label={tr(label)}
        icon={<Icon trigger="none" focusable="false" strokeWidth={1.2} aria-hidden="true" size={17} />}
        options={options}
        selectedValues={f[k] || []}
        onChange={(v) => update(k, v)}
        searchable={searchable}
        searchPlaceholder={tf("搜索{name}", { name: tr(label) })}
      />
      {!!f[k]?.length && (
        <button className="facet-remove" aria-label={tf("清除{name}", { name: tr(label) })} onClick={(event) => {
          const chip = event.currentTarget.closest(".facet-chip");
          const bar = chip?.closest(".workbench-facets");
          update(k, []);
          requestAnimationFrame(() => {
            // Additional filters return to the More menu when cleared.
            const target = chip?.isConnected ? chip.querySelector<HTMLButtonElement>(".facet-filter-trigger")
              : bar?.querySelector<HTMLButtonElement>(".more-facets > button");
            target?.focus();
          });
        }}>
          <X trigger="none" focusable="false" strokeWidth={1.2} aria-hidden="true" size={14} />
        </button>
      )}
    </div>
  );
  const available = more ? menuKeys : ["domain", "period"].filter((key) => !f[key]?.length);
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
      {!available.includes("domain") &&
        facet(
          "domain",
          "来源",
          Link2,
          domains,
          true,
        )}
      {!available.includes("period") &&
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
            onPress={() => open(!more)}
          >
            <Plus trigger="none" focusable="false" strokeWidth={1.2} aria-hidden="true" size={17} />
            {tr("更多筛选")}
          </Button>
          {more && (
            <div className="facet-menu highlight-viewport">
              <SlidingHighlight selector=".facet-menu > button" />
              {available.map((k) => (
                <button
                  key={k}
                  onMouseEnter={(event) => {
                    if (event.currentTarget.parentElement?.dataset.direction !== "bottom") panel(k);
                  }}
                  onFocus={() => panel(k)}
                  onClick={() => panel(k)}
                  aria-expanded={sub === k}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowRight") return;
                    event.preventDefault();
                    panel(k);
                    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(
                      ".facet-submenu input:not(:disabled), .facet-submenu button:not(:disabled)"
                    )?.focus());
                  }}
                  data-on={sub === k}
                >
                  {k === "period" ? (
                    <Calendar trigger="none" focusable="false" strokeWidth={1.2} aria-hidden="true" size={17} />
                  ) : (
                    <Link2 trigger="none" focusable="false" strokeWidth={1.2} aria-hidden="true" size={17} />
                  )}
                  {tr(k === "period" ? "时间" : "来源")}
                  <ChevronRight trigger="none" focusable="false" strokeWidth={1.2} aria-hidden="true" size={14} />
                </button>
              ))}
              {sub && (
                <div className="facet-submenu facet-filter-dialog">
                  <FacetPanel
                    key={sub}
                    label={tr(sub === "domain" ? "来源" : "时间")}
                    searchable={sub === "domain"}
                    searchPlaceholder={tr("搜索来源")}
                    options={sub === "domain" ? domains : dates.map(id => ({ id, label: tr(id) }))}
                    selectedValues={f[sub] || []}
                    onChange={values => update(sub, values)}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {Object.values(f).some((v) => v.length > 0) && (
        <Button className="clear-facets" variant="ghost" size="sm" onPress={(event) => {
          const bar = event.target.closest(".workbench-facets");
          set({});
          bar?.querySelector<HTMLButtonElement>(".facet-filter-trigger")?.focus();
        }}>
          {tr("清除")}
        </Button>
      )}
      {actions}
    </div>
  );
}
