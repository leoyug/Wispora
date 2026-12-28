import { useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "@/src/lib/reducedMotion";

type Tile = { node: HTMLElement; rect: DOMRect; opacity: string };
const easing = "cubic-bezier(.22, 1, .36, 1)";

function nearby(grid: HTMLElement | null) {
  const tiles = new Map<string, Tile>();
  if (!grid) return tiles;
  for (const node of grid.children) {
    if (!(node instanceof HTMLElement)) continue;
    const rect = node.getBoundingClientRect();
    // Both list and non-dense grid place successive rows in reading order.
    if (rect.top > innerHeight + 80 && !node.getAnimations().length) break;
    if (rect.bottom < -80) continue;
    const id = node.dataset.detailId ?? node.querySelector<HTMLElement>("[data-detail-id]")?.dataset.detailId;
    if (id) tiles.set(id, { node, rect, opacity: getComputedStyle(node).opacity });
  }
  return tiles;
}

// Capture only explicit filter edits. Search, sorting and navigation have their own transitions.
export function useFilterMotion(filterKey: string, ready: boolean, masonry: boolean) {
  const results = useRef<HTMLDivElement>(null);
  const pending = useRef<Map<string, Tile> | null>(null);
  const grid = () => results.current?.querySelector<HTMLElement>(".t-skel-content :is(.inspiration-grid, .inspiration-list)") ?? null;
  const capture = () => {
    if (prefersReducedMotion()) return;
    const root = results.current;
    if (!root) return;
    const scroller = root.closest(".main-content");
    // A scroll reset changes coordinate spaces. Don't fly cards across the viewport.
    pending.current = scroller?.scrollTop ? new Map() : nearby(grid());
  };

  useLayoutEffect(() => {
    // Tags are deferred. Wait for that commit, not the intermediate render.
    if (!ready) return;
    const before = pending.current;
    pending.current = null;
    const root = results.current;
    if (!root || !before || prefersReducedMotion()) return;
    const surface = grid();
    const list = surface?.classList.contains("inspiration-list");
    const animations = new Set<Animation>();
    function track(animation: Animation) {
      animations.add(animation);
      animation.addEventListener("finish", () => animations.delete(animation), { once: true });
    }
    const copies = new Map<string, HTMLElement>();
    const origin = root.getBoundingClientRect();
    const waiting = () => masonry && surface?.querySelector(":scope > :not([data-measured])");
    const measuring = waiting();

    // Cards wrapping across a full row should not sweep over other titles.
    const wraps = (a: DOMRect, b: DOMRect) => !list &&
      Math.abs(a.left - b.left) > b.width * .85 && Math.abs(a.top - b.top) > b.height * .45;
    const positions = measuring ? null : nearby(surface);

    // Detached cards are visual only. During masonry measurement also hold the
    // previous frame in place until the grid has its final row spans.
    for (const [id, { node, rect, opacity }] of before) {
      const next = positions?.get(id);
      if (next && !wraps(rect, next.rect)) continue;
      const copy = node.cloneNode(true) as HTMLElement;
      copy.inert = true;
      copy.setAttribute("aria-hidden", "true");
      copy.removeAttribute("id");
      copy.removeAttribute("data-detail-id");
      copy.querySelectorAll("[id],[data-detail-id]").forEach(el => {
        el.removeAttribute("id");
        el.removeAttribute("data-detail-id");
      });
      Object.assign(copy.style, {
        position: "absolute", left: rect.left - origin.left + "px", top: rect.top - origin.top + "px",
        width: rect.width + "px", height: rect.height + "px", margin: "0", opacity, pointerEvents: "none",
      });
      copies.set(id, copy);
      root.append(copy);
    }

    const play = () => {
      const after = positions ?? nearby(surface);
      if (surface) surface.style.removeProperty("visibility");
      for (const [id, copy] of copies) {
        const next = after.get(id);
        const old = before.get(id);
        if (old && next && !wraps(old.rect, next.rect)) {
          copy.remove();
          copies.delete(id);
          continue;
        }
        const exit = copy.animate([{ opacity: 0, transform: list ? "translateY(-4px)" : "scale(.96)" }],
          { duration: 120, easing: "ease-out", fill: "forwards" });
        exit.onfinish = () => { copy.remove(); copies.delete(id); };
        track(exit);
      }
      for (const [id, { node, rect }] of after) {
        const old = before.get(id);
        if (!old || wraps(old.rect, rect)) {
          track(node.animate([
            { opacity: 0, transform: list ? "translateY(6px)" : "scale(.96)" },
            { opacity: 1, transform: "none" },
          ], { delay: 70, duration: 180, easing, fill: "backwards" }));
          continue;
        }
        const dx = list ? 0 : old.rect.left - rect.left;
        const dy = old.rect.top - rect.top;
        if (dx || dy || old.opacity !== "1") {
          track(node.animate([
            { transform: `translate(${dx}px,${dy}px)`, opacity: old.opacity },
            { transform: "none", opacity: 1 },
          ], { duration: list ? 180 : 240, easing }));
        }
      }
      before.clear();
      const empty = root.querySelector(".empty-state");
      if (empty) track(empty.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 }));
    }

    let timer: number | undefined;
    const observer = new MutationObserver(() => { if (!waiting()) finish(); });
    function stopWaiting() {
      observer.disconnect();
      clearTimeout(timer);
    }
    function finish() {
      stopWaiting();
      play();
    }
    if (surface && measuring) {
      surface.style.visibility = "hidden";
      observer.observe(surface, { attributes: true, subtree: true, attributeFilter: ["data-measured"] });
      timer = window.setTimeout(finish, 100);
    } else play();
    return () => {
      stopWaiting();
      surface?.style.removeProperty("visibility");
      animations.forEach(animation => animation.cancel());
      copies.forEach(copy => copy.remove());
    };
  }, [filterKey, ready, masonry]);

  return { results, capture };
}
