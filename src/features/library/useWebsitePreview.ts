import { useLayoutEffect, useRef, useState } from "react";

// Mount on first use, then keep both views local to this detail so returning
// to a long screenshot keeps its scroll position and decoded visible strips.
export function useWebsitePreview(wantsShot: boolean) {
  const shotRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(wantsShot);
  const [visitedBoth, setVisitedBoth] = useState(false);

  useLayoutEffect(() => {
    if (shown === wantsShot) return;
    const layer = wantsShot ? shotRef.current : coverRef.current;
    if (!layer) {
      setShown(wantsShot);
      return;
    }
    const viewport = layer.querySelector(".wd-shot-scroll") ?? layer;
    let revision = 0;
    const check = () => {
      const current = ++revision;
      const bounds = viewport.getBoundingClientRect();
      const images = Array.from(viewport.querySelectorAll("img")).filter(image => {
        if (!wantsShot) return true;
        const rect = image.getBoundingClientRect();
        return rect.bottom > bounds.top && rect.top < bounds.bottom;
      });
      // A segment can be mounted before its local blob URL has arrived.
      if (!images.length || images.some(image => !image.src || !image.complete || !image.naturalWidth)) return;
      void Promise.allSettled(images.map(image => image.decode())).then(() => {
        if (revision !== current) return;
        setVisitedBoth(true);
        setShown(wantsShot);
      });
    };
    const changes = new MutationObserver(check);
    changes.observe(viewport, { subtree: true, childList: true, attributeFilter: ["src"] });
    viewport.addEventListener("load", check, true);
    const size = new ResizeObserver(check);
    size.observe(viewport);
    check();
    return () => {
      revision++;
      changes.disconnect();
      size.disconnect();
      viewport.removeEventListener("load", check, true);
    };
  }, [shown, wantsShot]);

  return {
    shotRef, coverRef, shown,
    mountShot: wantsShot || shown || visitedBoth,
    mountCover: !wantsShot || !shown || visitedBoth,
  };
}
