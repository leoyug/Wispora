import { useEffect, useState, useLayoutEffect, useRef } from "react";
export type SearchPage = {
  q: string;
  s: number;
  global: boolean;
  offsets: Record<number, number>;
};
const viewport = () => document.querySelector(".main-content");
const current = (): SearchPage | null => history.state?.searchPage ?? null;
function browseKey() {
  const params = new URLSearchParams(location.search);
  params.delete("item");
  return params.toString();
}

export function browseOffset(): number | null {
  return history.state?.browseKey === browseKey() ? history.state.browseScroll : null;
}

export function useSearchPage() {
  const [page, setPage] = useState(current);
  const restore = useRef<number | null>(page ? page.offsets[page.s] ?? 0 : browseOffset());
  useEffect(() => {
    const pop = () => {
      const next = current();
      restore.current =
        next?.offsets[next.s] ?? browseOffset() ?? 0;
      setPage(next);
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useLayoutEffect(() => {
    if (restore.current === null) return;
    const top = restore.current;
    const main = viewport();
    if (!main) return;
    // After a reader round trip the live queries and card measurements arrive later.
    const cancel = () => {
      restore.current = null;
      stop();
    };
    const apply = () => {
      if (restore.current === null) return;
      main.scrollTo(0, top);
      if (main.scrollTop >= top - 1) {
        cancel();
      }
    };
    const observer = new ResizeObserver(apply);
    const stop = () => {
      observer.disconnect();
      main.removeEventListener("wheel", cancel);
      main.removeEventListener("pointerdown", cancel);
    };
    const content = main.querySelector(".library-page");
    if (content) observer.observe(content);
    main.addEventListener("wheel", cancel);
    main.addEventListener("pointerdown", cancel);
    const frame = requestAnimationFrame(apply);
    return () => {
      cancelAnimationFrame(frame);
      stop();
    };
  }, [page]);
  function save() {
    const y = viewport()?.scrollTop ?? 0;
    const saved = page
      ? { ...page, offsets: { ...page.offsets, [page.s]: y } }
      : null;
    history.replaceState(
      {
        ...history.state,
        ...(saved ? { searchPage: saved } : { browseScroll: y, browseKey: browseKey() }),
      },
      "",
    );
    return saved;
  }
  useEffect(() => {
    const main = viewport();
    if (!main) return;
    const persist = () => {
      const live = current();
      if (restore.current !== null) return;
      if (page ? live?.q === page.q && live.s === page.s : !live && !location.hash) save();
    };
    // The browser can snapshot a reload before pagehide. Write once per completed scroll.
    main.addEventListener("scrollend", persist);
    window.addEventListener("pagehide", persist);
    return () => {
      main.removeEventListener("scrollend", persist);
      window.removeEventListener("pagehide", persist);
    };
  }, [page]);

  function show(next: SearchPage) {
    if (!page) {
      save();
      history.pushState({ searchPage: next }, "");
    } else history.replaceState({ ...history.state, searchPage: next }, "");
    restore.current = next.offsets[next.s] ?? 0;
    setPage(next);
  }
  function enterFolder() {
    save();
    history.pushState({ fromResults: true }, "");
    setPage(null);
  }
  function leave() {
    if (!page && !history.state?.fromResults) return;
    history.replaceState(null, "");
    setPage(null);
  }
  return { page, show, save, leave, enterFolder, back: () => history.back() };
}
