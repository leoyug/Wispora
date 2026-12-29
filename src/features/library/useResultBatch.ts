import { startTransition, useLayoutEffect, useState, type RefObject } from "react";

const batchSize = 60;

// Append in DOM order. Selection, filtering, ordering and detail navigation still use
// the entire result set. Keep mounted batches when returning from search or detail.
export function useResultBatch(
  grid: RefObject<HTMLDivElement | null>, ready: boolean, total: number, selectedIndex: number,
) {
  const [limit, setLimit] = useState(batchSize);
  const count = Math.min(total, Math.max(limit, selectedIndex + 1));
  useLayoutEffect(() => {
    if (selectedIndex >= limit) setLimit(selectedIndex + batchSize);
  }, [selectedIndex, limit]);

  useLayoutEffect(() => {
    const root = grid.current;
    if (!ready || !root || count >= total) return;
    const viewport = root.closest(".main-content");
    const append = () => startTransition(() => setLimit(previous => Math.max(count + batchSize, previous)));
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) append();
    }, { root: viewport, rootMargin: "0px 0px 150% 0px" });
    // Follow the tail even in a masonry layout with unequal card heights.
    for (let n = Math.max(0, count - 8); n < count; n++) {
      const tile = root.children.item(n);
      if (tile) observer.observe(tile);
    }
    const onFocus = (event: FocusEvent) => {
      const tile = event.target instanceof Element && event.target.closest(".inspiration-card-shell, .inspiration-list-item");
      if (tile && !tile.nextElementSibling) append();
    };
    root.addEventListener("focusin", onFocus);
    return () => {
      observer.disconnect();
      root.removeEventListener("focusin", onFocus);
    };
  }, [ready, grid, count, total, limit]);
  return count;
}
