import { OverlayScrollbar } from "@/src/components/ui/OverlayScrollbar";
import { prefersReducedMotion } from "@/src/lib/reducedMotion";
import { ArrowUp, ChevronDown, ChevronRight, ChevronUp } from "kubai-icons-react/line";
import { Tooltip } from "@/src/components/ui/Tooltip";
import { Button } from "@/src/components/ui/Button";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { t } from "@/src/i18n/ui";
import type { Group, Story } from "./editionView";
// Keep the full source title on the link for assistive technology and hover.
export function indexName(title: string) {
  const [first, ...rest] = title.trim().split(/\s*[|｜]\s*|\s+[–—-]\s+|[:：]\s+/);
  const last = rest.at(-1);
  if (!first || !last) return title;
  if (first.length >= 23 && last.length < first.length && last.length <= 28 && last.split(/\s+/).length <= 4)
    return last;
  return first;
}

export function anchors(groups: Group[], hasClosing = false, individualSources = false) {
  const rows = groups.flatMap((g, i) => [
    { id: "group-" + i, label: g.title, group: true },
    ...g.items.flatMap((item, j) => {
      const source = !individualSources && item.level === "source";
      return source && g.items[j - 1]?.level === "source"
        ? []
        : [{ id: "entry-" + item.id, label: source ? t("延伸阅读") : item.name, group: false }];
    }),
  ]);
  if (hasClosing) rows.push({ id: "closing", label: t("写在最后"), group: true });
  return rows;
}
export function ReadingIndex({
  paper = false,
  groups,
  hasClosing,
  viewport,
  related,
  openDetail,
  positionKey,
}: {
  paper?: boolean;
  groups: Group[];
  hasClosing: boolean;
  viewport: RefObject<HTMLElement | null>;
  related: Story[];
  openDetail: (entry: Story) => void;
  positionKey?: string;
}) {
  const rows = anchors(groups, hasClosing, paper);
  if (paper) {
    rows.unshift({ id: "paper-intro", label: t("本期导读"), group: true });
    if (hasClosing) rows[rows.length - 1]!.label = t("刊末寄语");
  }
  const signature = JSON.stringify(rows.map((row) => row.id));
  const mediaQuery = paper ? "(width < 1180px), (max-height: 490px)" : "(max-width:880px)";
  const [narrow, setNarrow] = useState(() => matchMedia(mediaQuery).matches);
  const [detailed, setDetailed] = useState(false);
  const DetailChevron = detailed ? ChevronUp : ChevronDown;
  const detailLabel = detailed ? t("收起章节下的收藏") : t("展开章节下的收藏");

  const [expanded, setExpanded] = useState(false);
  const open = !narrow || expanded;
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  let visibleActive = Math.min(active, rows.length - 1);
  if (paper && !detailed) while (visibleActive > 0 && !rows[visibleActive]?.group) visibleActive--;
  const relatedList = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null),
    marker = useRef<HTMLElement>(null),
    bar = useRef<HTMLElement>(null),
    percent = useRef<HTMLOutputElement>(null);
  const tipAnchor = useRef<HTMLElement | null>(null);
  const [tip, setTip] = useState("");
  const tipTimer = useRef<number | undefined>(undefined);
  function dismissTip() {
    window.clearTimeout(tipTimer.current);
    setTip("");
  }
  useEffect(() => {
    if (!paper) return;
    const escapeTip = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissTip();
    };
    document.addEventListener("keydown", escapeTip);
    return () => {
      window.clearTimeout(tipTimer.current);
      document.removeEventListener("keydown", escapeTip);
    };
  }, [paper]);
  function titleProps(label: string) {
    if (!paper) return { title: label };
    function showTip(element: HTMLElement) {
      dismissTip();
      const text = element.querySelector("span") ?? element;
      if (text.textContent === label && text.scrollWidth <= text.clientWidth) return;
      tipAnchor.current = element;
      tipTimer.current = window.setTimeout(() => setTip(label), 400);
    }
    return {
      onPointerEnter: (event: React.PointerEvent<HTMLElement>) => {
        if (event.pointerType !== "touch") showTip(event.currentTarget);
      },
      onFocus: (event: React.FocusEvent<HTMLElement>) => {
        if (event.currentTarget.matches(":focus-visible")) showTip(event.currentTarget);
      },
      onPointerLeave: dismissTip,
      onPointerDown: dismissTip,
      onBlur: dismissTip,
    };
  }
  const pinned = useRef<number | null>(null);
  const reduced = () => prefersReducedMotion();
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const focusFrame = requestAnimationFrame(()=>{if(paper)nav.current?.querySelector<HTMLElement>("[aria-current]")?.focus({preventScroll:true})});
    const outside = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node)) setExpanded(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector(".press-overlay")) {
        event.stopPropagation();
        event.preventDefault();
        setExpanded(false);
        toggle.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [expanded, paper]);
  function go(i: number, instant = false) {
    const target = document.getElementById(rows[i]!.id),
      main = viewport.current;
    if (!target || !main) return;
    pinned.current = i;
    setActive(i);
    setExpanded(false);
    main.scrollTo({
      top: paper && i === 0 ? 0 : main.scrollTop + target.getBoundingClientRect().top - 80,
      behavior: instant || reduced() ? "instant" : "smooth",
    });
  }
  useEffect(() => {
    const main = viewport.current!;
    const media = matchMedia(mediaQuery);
    const resize = () => {
      setNarrow(media.matches);
      setExpanded(false);
    };
    media.addEventListener("change", resize);
    pinned.current = null;
    const targets = rows.map((row) => document.getElementById(row.id));
    function track() {
      const max = main.scrollHeight - main.clientHeight,
        progress = max ? Math.max(0, Math.min(1, main.scrollTop / max)) : 0;
      setShowTop(main.scrollTop > Math.min(480, main.clientHeight * 0.65));
      if (paper) {
        const degrees = progress * 360;
        if (toggle.current) toggle.current.style.setProperty("--read", degrees + "deg");
        if (nav.current) nav.current.style.setProperty("--read", progress * 100 + "%");
      }
      if (bar.current) bar.current.style.transform = "scaleX(" + progress + ")";
      if (percent.current) percent.current.value = Math.round(progress * 100) + "%";
      if (pinned.current !== null) return;
      let i = 0;
      if (main.scrollTop > 80)
        targets.forEach((node, j) => {
          if (node && node.getBoundingClientRect().top <= Math.max(96, main.clientHeight * 0.3)) i = j;
        });
      setActive(max > 0 && main.scrollTop >= max - 1 ? Math.max(0, rows.length - 1) : i);
    }
    const reset = (e: Event) => {
      stopRestoring();
      if (nav.current?.contains(e.target as Node)) return;
      pinned.current = null;
      if (positionKey && location.hash.includes("?section="))
        history.replaceState(null, "", location.hash.split("?")[0]);
    };
    function save() {
      if (!positionKey) return;
      try {
        localStorage.setItem(positionKey, String(main.scrollTop));
      } catch {
        /* optional reading position */
      }
    }
    let savedTop = 0;
    const section = new URLSearchParams(location.hash.split("?")[1]).get("section");
    const index = rows.findIndex((row) => row.id === section);
    if (index >= 0) go(index, true);
    else if (positionKey)
      try {
        savedTop = Number(localStorage.getItem(positionKey)) || 0;
        main.scrollTop = savedTop;
      } catch {
        /* storage unavailable */
      }
    main.focus({ preventScroll: true });
    // Blob-backed pictures and the local font may settle after the initial layout.
    let restoring = paper;

    function stopRestoring() {
      restoring = false;
    }
    function reflow() {
      if (restoring) {
        if (index >= 0) go(index, true);
        else main.scrollTop = savedTop;
      }
      track();
    }
    track();
    const ready =
      paper &&
      Promise.all([
        document.fonts.ready,
        ...Array.from(main.querySelectorAll("img"), (img) => img.decode().catch(() => undefined)),
      ]);
    let frame = 0;
    if (ready)
      void ready.then(() => {
        if (restoring)
          frame = requestAnimationFrame(() => {
            reflow();
            stopRestoring();
          });
      });
    const observer = new ResizeObserver(reflow);
    observer.observe(main);
    if (paper && main.querySelector(".paper-sheet")) observer.observe(main.querySelector(".paper-sheet")!);
    main.addEventListener("scroll", track);
    main.addEventListener("scrollend", save);
    window.addEventListener("pagehide", save);
    for (const name of ["wheel", "touchstart", "keydown", "pointerdown"])
      main.addEventListener(name, reset, { passive: true });
    return () => {
      save();
      stopRestoring();
      cancelAnimationFrame(frame);
      observer.disconnect();
      media.removeEventListener("change", resize);
      main.removeEventListener("scroll", track);
      main.removeEventListener("scrollend", save);
      window.removeEventListener("pagehide", save);
      for (const name of ["wheel", "touchstart", "keydown", "pointerdown"]) main.removeEventListener(name, reset);
    };
  }, [positionKey, hasClosing, signature, mediaQuery]);
  useLayoutEffect(() => {
    const list = nav.current,
      dot = marker.current,
      a = list?.querySelector<HTMLElement>("[aria-current]");
    if (!list || !a || !dot || !open) return;
    function align(list: HTMLElement, dot: HTMLElement, a: HTMLElement) {
      const top = a.offsetTop,
        end = top + a.offsetHeight / 2 - 3,
        start = new DOMMatrix(getComputedStyle(dot).transform).m42;
      dot.getAnimations().forEach((anim) => anim.cancel());
      dot.style.transform = "translateY(" + end + "px)";
      if (!paper && !narrow && start && start !== end && !reduced()) {
        const sign = Math.sign(end - start);
        dot.animate(
          [start, (start + end) / 2, end + 4 * sign, end - 2 * sign, end].map((y, i) => ({
            transform: "translate(" + (i === 1 ? -5 : 0) + "px," + y + "px)",
            offset: [0, 0.34, 0.65, 0.82, 1][i],
          })),
          { duration: 360, easing: "ease-out" },
        );
      }
      if (narrow) {
        const centered = top + (a.offsetHeight - list.clientHeight) / 2;
        list.scrollTop = centered < a.offsetHeight ? 0 : centered;
      } else if (top < list.scrollTop || top + a.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTo({ top: top - list.clientHeight / 3, behavior: reduced() ? "instant" : "smooth" });
    }
    align(list, dot, a);
    if (!paper || narrow || !dot.parentElement) return;
    const observer = new ResizeObserver(() => {
      const y = a.offsetTop + a.offsetHeight / 2 - 3;
      if (dot.style.transform !== "translateY(" + y + "px)") align(list, dot, a);
    });
    observer.observe(dot.parentElement);
    observer.observe(a);
    return () => observer.disconnect();
  }, [visibleActive, open, narrow, detailed, signature]);
  function navigate(event: React.KeyboardEvent<HTMLElement>) {
    if (!paper || !open || event.metaKey || event.altKey || event.ctrlKey) return;
    const links = Array.from(nav.current?.querySelectorAll<HTMLElement>("a,button") ?? []);
    const current = links.indexOf(event.target as HTMLElement);
    const next = (
      { Home: 0, End: links.length - 1, ArrowUp: current - 1, ArrowDown: current + 1 } as Record<string, number>
    )[event.key];
    if (next === undefined) return;
    event.preventDefault();
    links[Math.max(0, Math.min(next, links.length - 1))]?.focus();
  }
  return (
    <aside ref={panel} className={paper ? "paper-index" : "issue-index"} data-open={open}>
      {narrow && (
        <div
          className="issue-scrim"
          aria-hidden="true"
          onClick={() => {
            setExpanded(false);
            toggle.current?.focus({ preventScroll: true });
          }}
        />
      )}
      <div className="issue-panel">
        <div className="issue-heading" onKeyDown={navigate}>
          {narrow ? (
            <Button
              ref={toggle}
              variant="ghost"
              className="issue-toggle"
              aria-expanded={expanded}
              aria-controls="issue-menu"
              onPress={() => setExpanded((v) => !v)}
            >
              {paper ? (
                <span className="sr-only">{t("本期目录")}</span>
              ) : (
                <>
                  {t("本期目录")}
                  <ChevronUp size={16} trigger="none" focusable="false" aria-hidden="true" />
                </>
              )}
            </Button>
          ) : paper ? null : t("本期目录")}
          <output aria-live="off" ref={percent} />
          <i>
            <b ref={bar} />
          </i>
        </div>
        <div className="issue-menu" id="issue-menu" inert={!open} onScrollCapture={paper ? dismissTip : undefined}>
          {paper && open && tip && tipAnchor.current?.isConnected && (
            <Tooltip key={tip} content={tip} triggerRef={tipAnchor} isOpen placement={narrow ? "top" : "end"} offset={12} className="paper-index-tip" />
          )}
          {paper && (
            <div className="paper-index-header">
              <strong>{t("本期目录")}</strong>
              {rows.some((row) => !row.group) && (
                <Tooltip content={detailLabel} placement={narrow ? "start" : "end"}>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={detailLabel}
                    aria-controls="paper-contents"
                    aria-expanded={detailed}
                    onPress={() => setDetailed((value) => !value)}
                  >
                    <DetailChevron size={16} trigger="none" focusable="false" aria-hidden="true" />
                  </Button>
                </Tooltip>
              )}
            </div>
          )}
          <div className={paper ? "scroll-area paper-nav-area" : "issue-nav-contents"}>
            <nav ref={nav} id={paper ? "paper-contents" : undefined} onKeyDown={navigate} aria-label={t("本期目录")}>
              <div className={paper ? "paper-track" : undefined} style={paper ? undefined : { display: "contents" }}>
                <i className="issue-marker" ref={marker} />
                {paper && narrow && (
                  <button
                    className="paper-first"
                    onClick={() => {
                      if (positionKey) history.replaceState(null, "", location.hash.split("?")[0]);
                      go(0);
                      viewport.current?.focus({ preventScroll: true });
                    }}
                  >
                    {t("回到刊首")}
                  </button>
                )}
                {rows.map((row, i) => {
                  if (paper && !detailed && !row.group) return null;
                  const href = location.hash.split("?")[0] + "?section=" + encodeURIComponent(row.id);
                  return (
                    <a
                      key={row.id}
                      {...(paper && row.group ? {} : titleProps(row.label))}
                      aria-label={paper && !row.group ? row.label : undefined}
                      className={row.group ? "group" : ""}
                      aria-current={visibleActive === i ? "location" : undefined}
                      href={href}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                        e.preventDefault();
                        if (positionKey) history.replaceState(null, "", href);
                        if (narrow) viewport.current?.focus({ preventScroll: true });
                        go(i);
                      }}
                    >
                      {paper && (row.id === "paper-intro" || row.id === "closing") && (
                        <span aria-hidden="true">{row.id === "paper-intro" ? "📖" : "✉️"}</span>
                      )}
                      {paper && row.id.startsWith("group-") && (
                        <span>{String(Number(row.id.slice(6)) + 1).padStart(2, "0")}</span>
                      )}
                      {paper && !row.group ? indexName(row.label) : row.label}
                    </a>
                  );
                })}
              </div>
            </nav>
            {paper && <OverlayScrollbar viewport={nav} local />}
          </div>
          {!!related.length && (
            <div className="issue-related">
              <strong>{t("相关收藏")}</strong>
              <div className={paper ? "scroll-area paper-related-area" : "issue-nav-contents"}>
                <div ref={relatedList} className="issue-related-items">
                  {related.map((entry) => (
                    <button
                      aria-haspopup="dialog"
                      key={entry.id}
                      {...titleProps(entry.name)}
                      aria-label={paper ? entry.name : undefined}
                      onClick={() => openDetail(entry)}
                    >
                      <span>{paper ? indexName(entry.name) : entry.name}</span>
                      <ChevronRight size={15} trigger="none" focusable="false" aria-hidden="true" />
                    </button>
                  ))}
                </div>
                {paper && <OverlayScrollbar viewport={relatedList} local />}
              </div>
            </div>
          )}
        </div>
      </div>
      {(paper ? !narrow : showTop) && (
        <Button
          className="issue-top"
          aria-hidden={!showTop || undefined}
          isDisabled={!showTop}
          variant="ghost"
          size={paper ? "md" : "icon"}
          aria-label={t("回到顶部")}
          onPress={() => {
            pinned.current = null;
            if (positionKey) history.replaceState(null, "", location.hash.split("?")[0]);
            setExpanded(false);
            viewport.current?.focus({ preventScroll: true });
            viewport.current?.scrollTo({ top: 0, behavior: reduced() ? "instant" : "smooth" });
          }}
        >
          <ArrowUp size={18} trigger="none" aria-hidden="true" focusable="false" />
          {paper && t("回到顶部")}
        </Button>
      )}
    </aside>
  );
}
