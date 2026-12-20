import { ArrowUp, ChevronRight, ChevronUp } from "kubai-icons-react/line";
import { Button } from "@/src/components/ui/Button";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { t } from "@/src/i18n/ui";
import type { Group, Story } from "./editionView";
export function anchors(groups: Group[], hasClosing = false) {
  const rows = groups.flatMap((g, i) => [
    { id: "group-" + i, label: g.title, group: true },
    ...g.items.flatMap((item, j) => {
      const source = item.level === "source";
      return source && g.items[j - 1]?.level === "source"
        ? []
        : [{ id: "entry-" + item.id, label: source ? t("延伸阅读") : item.name, group: false }];
    }),
  ]);
  if (hasClosing) rows.push({ id: "closing", label: t("写在最后"), group: true });
  return rows;
}
export function ReadingIndex({
  groups,
  hasClosing,
  viewport,
  related,
  openDetail,
  positionKey,
}: {
  groups: Group[];
  hasClosing: boolean;
  viewport: RefObject<HTMLElement | null>;
  related: Story[];
  openDetail: (entry: Story) => void;
  positionKey?: string;
}) {
  const rows = anchors(groups, hasClosing);
  const [narrow, setNarrow] = useState(() => matchMedia("(max-width:880px)").matches);
  const [expanded, setExpanded] = useState(false);
  const open = !narrow || expanded;
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const nav = useRef<HTMLElement>(null),
    marker = useRef<HTMLElement>(null),
    bar = useRef<HTMLElement>(null),
    percent = useRef<HTMLOutputElement>(null);
  const pinned = useRef<number | null>(null);
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const outside = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node)) setExpanded(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector('[role="dialog"]')) {
        setExpanded(false);
        toggle.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [expanded]);
  function go(i: number, instant = false) {
    const target = document.getElementById(rows[i]!.id),
      main = viewport.current;
    if (!target || !main) return;
    pinned.current = i;
    setActive(i);
    setExpanded(false);
    main.scrollTo({
      top: main.scrollTop + target.getBoundingClientRect().top - 80,
      behavior: instant || reduced() ? "instant" : "smooth",
    });
  }
  useEffect(() => {
    const main = viewport.current!;
    const media = matchMedia("(max-width:880px)");
    const resize = () => {
      setNarrow(media.matches);
      setExpanded(false);
    };
    media.addEventListener("change", resize);
    const targets = rows.map((row) => document.getElementById(row.id)!);
    function track() {
      const max = main.scrollHeight - main.clientHeight,
        progress = max ? Math.max(0, Math.min(1, main.scrollTop / max)) : 0;
      setShowTop(main.scrollTop > Math.min(480, main.clientHeight * 0.65));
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
    const section = new URLSearchParams(location.hash.split("?")[1]).get("section");
    const index = rows.findIndex((row) => row.id === section);
    if (index >= 0) go(index, true);
    else if (positionKey)
      try {
        main.scrollTop = Number(localStorage.getItem(positionKey));
      } catch {
        /* storage unavailable */
      }
    main.focus({ preventScroll: true });
    track();
    main.addEventListener("scroll", track);
    main.addEventListener("scrollend", save);
    window.addEventListener("pagehide", save);
    for (const name of ["wheel", "touchstart", "keydown", "pointerdown"])
      main.addEventListener(name, reset, { passive: true });
    return () => {
      save();
      media.removeEventListener("change", resize);
      main.removeEventListener("scroll", track);
      main.removeEventListener("scrollend", save);
      window.removeEventListener("pagehide", save);
      for (const name of ["wheel", "touchstart", "keydown", "pointerdown"]) main.removeEventListener(name, reset);
    };
  }, [positionKey, hasClosing]);
  useLayoutEffect(() => {
    const list = nav.current,
      dot = marker.current,
      a = list?.querySelector<HTMLElement>("[aria-current]");
    if (!list || !a || !dot || !open) return;
    const top = a.offsetTop,
      end = top + a.offsetHeight / 2 - 3,
      start = new DOMMatrix(getComputedStyle(dot).transform).m42;
    dot.getAnimations().forEach((anim) => anim.cancel());
    dot.style.transform = "translateY(" + end + "px)";
    if (!narrow && start && start !== end && !reduced()) {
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
  }, [active, open, narrow]);
  return (
    <aside ref={panel} className="issue-index" data-open={open}>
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
        <div className="issue-heading">
          {narrow ? (
            <Button
              ref={toggle}
              variant="ghost"
              className="issue-toggle"
              aria-expanded={expanded}
              aria-controls="issue-menu"
              onPress={() => setExpanded((v) => !v)}
            >
              {t("本期目录")}
              <ChevronUp size={16} aria-hidden="true" />
            </Button>
          ) : t("本期目录")}
          <output aria-live="off" ref={percent} />
          <i>
            <b ref={bar} />
          </i>
        </div>
        <div className="issue-menu" id="issue-menu" inert={!open}>
          <nav ref={nav} aria-label={t("本期目录")}>
            <i className="issue-marker" ref={marker} />
            {rows.map((row, i) => {
              const href = location.hash.split("?")[0] + "?section=" + encodeURIComponent(row.id);
              return (
                <a
                  key={row.id}
                  title={row.label}
                  className={row.group ? "group" : ""}
                  aria-current={active === i ? "location" : undefined}
                  href={href}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    e.preventDefault();
                    if (positionKey) history.replaceState(null, "", href);
                    if (narrow) viewport.current?.focus({ preventScroll: true });
                    go(i);
                  }}
                >
                  {row.label}
                </a>
              );
            })}
          </nav>
          {!!related.length && (
            <div className="issue-related">
              <strong>{t("相关收藏")}</strong>
              {related.map((entry) => (
                <button aria-haspopup="dialog" key={entry.id} title={entry.name} onClick={() => openDetail(entry)}>
                  <span>{entry.name}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {showTop && (
        <Button
          className="issue-top"
          variant="ghost"
          size="icon"
          aria-label={t("回到顶部")}
          onPress={() => {
            pinned.current = null;
            if (positionKey) history.replaceState(null, "", location.hash.split("?")[0]);
            setExpanded(false);
            viewport.current?.focus({ preventScroll: true });
            viewport.current?.scrollTo({ top: 0, behavior: reduced() ? "instant" : "smooth" });
          }}
        >
          <ArrowUp size={18} aria-hidden="true" focusable="false" />
        </Button>
      )}
    </aside>
  );
}
