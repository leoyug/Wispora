import { useLayoutEffect, useRef } from "react";

/** One decorative layer per scroll viewport. Selection and focus stay on the rows. */
export function SlidingHighlight({ selector, selectedId }: { selector: string; selectedId?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const layer = ref.current!;
    const viewport = layer.parentElement!;
    let active: HTMLElement | null = null;
    const clear = () => {
      active = null;
      layer.hidden = true;
    };
    // Rows in navigation sections may have different positioned wrappers.
    const position = (row: HTMLElement) => {
      let x = 0, y = 0;
      for (let node: HTMLElement | null = row; node && node !== viewport; node = node.offsetParent as HTMLElement | null) {
        x += node.offsetLeft;
        y += node.offsetTop;
      }
      return { x, y };
    };
    const place = (row: HTMLElement) => {
      const { x, y } = position(row);
      layer.style.width = row.offsetWidth + "px";
      layer.style.height = row.offsetHeight + "px";
      layer.style.transform = `translate(${x}px, ${y}px)`;
      layer.hidden = false;
    };
    // A listbox can keep focus on its input and drive the layer via aria-activedescendant.
    if (selectedId !== undefined) {
      const row = viewport.querySelector(`#${CSS.escape(selectedId)}`)?.closest<HTMLElement>(selector);
      if (!row) return clear();
      const update = () => place(row);
      update();
      const observer = new ResizeObserver(update);
      observer.observe(viewport);
      observer.observe(row);
      return () => observer.disconnect();
    }
    const track = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !(event.target instanceof Element)) return;
      const row = event.target.closest<HTMLElement>(selector);
      if (row === active && row) return;
      // Keep the last position across the narrow gap between neighboring rows.
      if (!row && active && (event.target === viewport || event.target.matches(".nav-list, .nav-entry"))) {
        const rect = active.getBoundingClientRect();
        if (event.clientY >= rect.top - 2 && event.clientY <= rect.bottom + 2) return;
      }
      if (!row || row.matches("[data-disabled], :disabled")) return clear();
      if (active && Math.abs(position(row).y - position(active).y) > 3 * row.offsetHeight) clear();
      active = row;
      place(row);
    };
    const resize = new ResizeObserver(() => {
      if (active && active.isConnected) place(active);
      else clear();
    });
    resize.observe(viewport);
    viewport.addEventListener("pointerover", track);
    viewport.addEventListener("pointermove", track);
    viewport.addEventListener("pointerleave", clear);
    viewport.addEventListener("pointercancel", clear);
    viewport.addEventListener("dragstart", clear);
    viewport.addEventListener("keydown", clear);
    viewport.addEventListener("scroll", clear);
    return () => {
      resize.disconnect();
      viewport.removeEventListener("pointerover", track);
      viewport.removeEventListener("pointermove", track);
      viewport.removeEventListener("pointerleave", clear);
      viewport.removeEventListener("pointercancel", clear);
      viewport.removeEventListener("dragstart", clear);
      viewport.removeEventListener("keydown", clear);
      viewport.removeEventListener("scroll", clear);
    };
  }, [selector, selectedId]);
  return <span ref={ref} hidden aria-hidden="true" className="sliding-highlight" />;
}
