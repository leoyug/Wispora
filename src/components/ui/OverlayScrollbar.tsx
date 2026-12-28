import { prefersReducedMotion } from "@/src/lib/reducedMotion";
import { useLayoutEffect, useRef, type RefObject } from "react";

export function OverlayScrollbar({ viewport, main = false, local = false }: { viewport: RefObject<HTMLElement | null>; main?: boolean; local?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = viewport.current,
      r = track.current;
    if (!node || !r) return;
    const settings = local ? null : node.closest<HTMLElement>(".settings-dialog");
    // The dialog scales on entry. Keep its rails in untransformed layout coordinates.
    const localOffset = (element: HTMLElement, axis: "offsetLeft" | "offsetTop") => {
      let offset = 0;
      for (let parent: HTMLElement | null = element; parent && parent !== settings; parent = parent.offsetParent as HTMLElement | null) {
        offset += parent[axis];
      }
      return offset;
    };
    const settingsTitle = main && settings?.querySelector<HTMLElement>(".settings-sidebar-title");
    const headerSelector = settings ? ".settings-page-header" : ".workbench-header";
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
        head = main ? node.querySelector<HTMLElement>(headerSelector)?.offsetHeight || 0 : 4,
        H = node.clientHeight - head - (main ? (settings ? 20 : 7) : 10);
      if (settingsTitle) {
        // Wrapped descriptions can make the sticky header taller than its minimum.
        const height = head && !matchMedia("(max-width: 520px)").matches ? head + "px" : "";
        if (settingsTitle.style.minHeight !== height) settingsTitle.style.minHeight = height;
      }
      max = node.scrollHeight - node.clientHeight;
      if (!main && !local && !settings) node.toggleAttribute("data-more-below", max - node.scrollTop > 1);
      r.hidden = max <= 0 || H < 33 || !rect.width;
      if (r.hidden) return;
      const edge = main ? node : node.closest<HTMLElement>(".sidebar") ?? node;
      const right = local ? node.offsetLeft + node.clientWidth : settings ? localOffset(edge, "offsetLeft") + edge.offsetWidth : edge.getBoundingClientRect().right;
      top = (local ? node.offsetTop : settings ? localOffset(node, "offsetTop") : rect.top) + head + 3;
      len = Math.max(32, Math.min(H - 1, (H * (node.clientHeight - head)) / (node.scrollHeight - head)));
      travel = H - len;
      const y = (travel * node.scrollTop) / max;
      Object.assign(r.style, {
        left: right - (main ? 17 : 16) + "px",
        top: top + "px",
        height: H + "px",
        zIndex: main ? 21 : 22,
      });
      h.style.height = len + "px";
      h.style.transform = "translateY(" + y + "px)";
      if (main && !settings && drag !== null) {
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
          behavior: prefersReducedMotion() ? "instant" : "smooth",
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
        node.scrollTop = ((e.clientY - r.getBoundingClientRect().top - drag) * max) / travel;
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
      if (main) {
        const header = node.querySelector(headerSelector);
        if (header) observer.observe(header);
      }
      schedule();
    };
    const changes = new MutationObserver(observe);
    changes.observe(node, { childList: true, subtree: !!settings });
    observe();
    window.addEventListener("resize", schedule);
    return () => {
      observer.disconnect();
      changes.disconnect();
      node.classList.remove("overlay-viewport");
      node.removeAttribute("data-more-below");
      node.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      r.onpointerdown = r.onpointermove = r.onlostpointercapture = r.onpointercancel = r.onpointerup = r.onwheel = null;
    };
  }, [viewport, main, local]);
  return (
    <div ref={track} className={"scroll-rail " + (local ? "local-rail" : main ? "content-rail" : "navigation-rail")} aria-hidden="true" hidden>
      <div className="scroll-thumb" />
      {main && <div className="scroll-date" />}
    </div>
  );
}
