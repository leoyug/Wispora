import { prefersReducedMotion } from "@/src/lib/reducedMotion";
import { useLayoutEffect, useRef } from "react";
import type { ViewConfig } from "@/src/components/inspiration/LayoutPreferences";
const key = "wispora.layout";
export function useLayoutPreferences(cfg: ViewConfig, set: (c: ViewConfig) => void) {
  const previous = useRef(new Map<HTMLElement, DOMRect>());
  const animations = useRef(new Map<HTMLElement, Animation>());
  const cards = () =>
    Array.from(document.querySelectorAll<HTMLElement>(".library-page .inspiration-grid > .inspiration-card-shell"));
  useLayoutEffect(() => {
    let active = true;
    if (typeof browser === "undefined") return;
    browser.storage.local
      .get(key)
      .then((data) => {
        const saved = data[key] as ViewConfig | undefined;
        if (active && saved?.cards && saved.cards.cols >= 2 && saved.cards.cols <= 6)
          set({
            ...saved,
            view: cfg.view === "l" ? "l" : saved.view === "g" ? "g" : "m",
            density: cfg.view === "l" ? cfg.density : saved.density,
          });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  useLayoutEffect(() => {
    if (cfg.view === "l") return;
    animations.current.forEach((a) => a.cancel());
    animations.current.clear();
    const nodes = cards();
    if (cfg.view === "m") {
      const heights = nodes.map((c) => c.offsetHeight);
      nodes.forEach((c, i) => (c.style.gridRowEnd = "span " + Math.ceil(heights[i]! + cfg.cards.gap)));
    }
    if (!previous.current.size) return;
    const end = nodes.map((c) => c.getBoundingClientRect());
    nodes.forEach((c, i) => {
      const r = previous.current.get(c),
        t = end[i]!;
      if (!r || !t.width || !t.height) return;
      const animation = c.animate(
        [
          {
            transformOrigin: "0 0",
            transform:
              "translate(" +
              (r.x - t.x) +
              "px," +
              (r.y - t.y) +
              "px) scale(" +
              r.width / t.width +
              "," +
              r.height / t.height +
              ")",
          },
          { transformOrigin: "0 0", transform: "none" },
        ],
        { duration: 270, easing: "cubic-bezier(.22,.8,.24,1)" },
      );
      animations.current.set(c, animation);
      animation.onfinish = () => animations.current.delete(c);
    });
    previous.current.clear();
  }, [cfg]);
  function change(next: ViewConfig) {
    if (next.view !== "l" && cfg.view !== "l" && !prefersReducedMotion()) {
      for (const c of cards()) {
        const rect = c.getBoundingClientRect();
        if (rect.top < innerHeight + 450 && rect.bottom > -100) previous.current.set(c, rect);
      }
    }
    set(next);
    if (typeof browser !== "undefined") void browser.storage.local.set({ [key]: next }).catch(() => {});
  }
  return { change };
}
