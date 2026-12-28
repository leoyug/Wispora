import { startTransition, useLayoutEffect, useRef, useState } from "react";

// Let the skeleton paint before mounting the grid. A card marks itself measured
// only after writing its row span in InspirationCard's ResizeObserver callback.
export function useCardReveal(view: string | null, masonry: boolean, empty = false) {
  const grid = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState<string | null>(null);
  const [ready, setReady] = useState<string | null>(null);

  useLayoutEffect(() => {
    setReady(null);
    setMounted(null);
    if (!view) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => startTransition(() => setMounted(view)));
    });
    return () => cancelAnimationFrame(frame);
  }, [view]);

  useLayoutEffect(() => {
    const element = grid.current;
    if (!view || view !== mounted) return;
    if (empty) { setReady(view); return; }
    if (!element) return;
    if (!masonry) {
      setReady(view);
      return;
    }
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (element.querySelector(":scope > :not([data-measured])")) return;
        observer.disconnect();
        setReady(view);
      });
    };
    const observer = new MutationObserver(check);
    observer.observe(element, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-measured"] });
    check();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [view, mounted, masonry]);

  return { grid, mount: !view || mounted === view, revealed: empty || !view || ready === view };
}
