import { startTransition, useLayoutEffect, useRef, useState } from "react";

// Let the skeleton paint before mounting the grid. A card marks itself measured
// only after writing its row span in InspirationCard's ResizeObserver callback.
export function useCardReveal(view: string | null) {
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
    if (!element || !view || view !== mounted) return;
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
  }, [view, mounted]);

  return { grid, mount: !view || mounted === view, revealed: !view || ready === view };
}
