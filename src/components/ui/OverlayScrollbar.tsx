import { useLayoutEffect, useRef, type RefObject } from "react";

export function OverlayScrollbar({ viewport, main = false }: { viewport: RefObject<HTMLElement | null>; main?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = viewport.current,
      r = track.current;
    if (!node || !r) return;
    const h = r.firstElementChild as HTMLElement,
      b = r.lastElementChild as HTMLElement;
    let drag: number | null = null,
      travel = 0,
      max = 0,
      top = 0,
      len = 0,
      frame = 0;
    node.classList.add("overlay-viewport");
    const update = () => {
      frame = 0;
      const rect = node.getBoundingClientRect(),
        head = main ? node.querySelector<HTMLElement>(".workbench-header")?.offsetHeight || 0 : 4,
        H = rect.height - head - (main ? 7 : 10);
      if (main) {
        node.style.setProperty("--barX", rect.left + rect.width / 2 + "px");
        node.style.setProperty("--barW", rect.width - 48 + "px");
      }
      max = node.scrollHeight - node.clientHeight;
      r.hidden = max <= 0 || H < 33 || !rect.width;
      if (r.hidden) return;
      top = rect.top + head + 3;
      len = Math.max(32, Math.min(H - 1, (H * (node.clientHeight - head)) / (node.scrollHeight - head)));
      travel = H - len;
      const y = (travel * node.scrollTop) / max;
      Object.assign(r.style, {
        left: (main ? rect.right - 17 : (node.closest(".sidebar")?.getBoundingClientRect().right ?? rect.right) - 16) + "px",
        top: top + "px",
        height: H + "px",
        zIndex: main ? 21 : 22,
      });
      h.style.height = len + "px";
      h.style.transform = "translateY(" + y + "px)";
      if (main && drag !== null) {
        const upd = node.querySelector<HTMLElement>(".library-page")?.dataset.updated === "true",
          mid = rect.top + head + H / 2;
        let nearest = Infinity,
          dt = "";
        for (const el of node.querySelectorAll<HTMLElement>("[data-date]")) {
          const box = el.getBoundingClientRect(),
            dist = Math.abs(box.top + box.height / 2 - mid);
          if (dist < nearest) {
            nearest = dist;
            dt = upd ? (el.dataset.update ?? "") : (el.dataset.date ?? "");
          }
        }
        b.textContent = dt
          ? new Date(Number(dt)).toLocaleDateString(document.documentElement.lang, { year: "numeric", month: "long" })
          : "";
        b.style.top = Math.max(0, Math.min(H - 40, y + len / 2 - 20)) + "px";
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    node.addEventListener("scroll", schedule);
    r.onpointerdown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const offset = e.clientY - h.getBoundingClientRect().top;
      if (offset < 0 || offset > len) {
        node.scrollBy({
          top: (offset < 0 ? -1 : 1) * 0.9 * node.clientHeight,
          behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth",
        });
        return;
      }
      drag = offset;
      r.setPointerCapture(e.pointerId);
      r.classList.add("drag");
      schedule();
    };
    r.onpointermove = (e) => {
      if (drag !== null && travel) {
        node.scrollTop = ((e.clientY - top - drag) * max) / travel;
        schedule();
      }
    };
    r.onlostpointercapture =
      r.onpointercancel =
      r.onpointerup =
        () => {
          drag = null;
          r.classList.remove("drag");
        };
    r.onwheel = (e) => {
      if (!e.ctrlKey) {
        e.preventDefault();
        node.scrollTop += e.deltaY * (e.deltaMode ? 18 : 1);
      }
    };
    const observer = new ResizeObserver(schedule);
    const observe = () => {
      observer.disconnect();
      observer.observe(node);
      for (const child of node.children) observer.observe(child);
      schedule();
    };
    const changes = new MutationObserver(observe);
    changes.observe(node, { childList: true });
    observe();
    window.addEventListener("resize", schedule);
    return () => {
      observer.disconnect();
      changes.disconnect();
      node.classList.remove("overlay-viewport");
      node.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      r.onpointerdown = r.onpointermove = r.onlostpointercapture = r.onpointercancel = r.onpointerup = r.onwheel = null;
    };
  }, [viewport, main]);
  return (
    <div ref={track} className={"scroll-rail " + (main ? "content-rail" : "navigation-rail")} aria-hidden="true" hidden>
      <div className="scroll-thumb" />
      <div className="scroll-date" />
    </div>
  );
}
