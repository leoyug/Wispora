import { useLayoutEffect, useRef } from "react";
import type { ViewConfig } from "@/src/components/inspiration/LayoutPreferences";
import type { LibraryScope, SavedItemKind } from "@/src/domain/inspiration";

interface SkeletonProps {
  config: ViewConfig;
  scope: LibraryScope;
  collections: boolean;
  items: readonly { kind: SavedItemKind }[];
  count?: number;
  busy: boolean;
}

export function LibrarySkeleton({ config, scope, collections, items, count, busy }: SkeletonProps) {
  const grid = useRef<HTMLDivElement>(null);
  const list = !collections && config.view === "l";
  const compact = list && config.density === "compact-list";
  const masonry = !collections && config.view === "m";
  const limit = list ? (compact ? 24 : 12) : collections ? 16 : config.cards.cols * 5;
  const length = Math.min(count ?? limit, limit);
  const fallback = scope === "article" || scope === "follow" ? scope : "website";

  // The real masonry grid uses one-pixel tracks. Measure only the loading tiles.
  useLayoutEffect(() => {
    const root = grid.current;
    if (!root || !masonry || !busy) return;
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        const height = entry.borderBoxSize[0]?.blockSize;
        if (height) (entry.target as HTMLElement).style.gridRowEnd = "span " + Math.ceil(height + config.cards.gap);
      }
    });
    for (const tile of root.children) observer.observe(tile, { box: "border-box" });
    return () => observer.disconnect();
  }, [masonry, busy, length, config.cards.gap]);

  return (
    <div key={collections ? "collections" : config.view} ref={grid} className={collections ? "collection-grid" : list ? "inspiration-list" : "inspiration-grid"} aria-hidden="true">
      {Array.from({ length }, (_, index) => {
        const kind = collections ? "collection" : items[index]?.kind ?? fallback;
        const media = kind !== "article" && !compact;
        return (
          <div key={index} className="library-skeleton-card" data-kind={kind} data-compact={compact}>
            {compact && <i className="library-skeleton-favicon" />}
            {!collections && !compact && <i className="library-skeleton-source" />}
            {media && <i className="library-skeleton-media" />}
            <div className="library-skeleton-lines">
              {masonry && <><i className="skeleton-wrap" /><i className="skeleton-wrap" /></>}
              <i />
              {!compact && <i />}
              {!list && (kind === "article" || kind === "follow") && <i />}
            </div>
            {compact && <i className="library-skeleton-domain" />}
            {!compact && !collections && (list || config.cards.tags) && <i className="library-skeleton-tags" />}
          </div>
        );
      })}
    </div>
  );
}
