import { useLayoutEffect, useRef, useState, type HTMLAttributes } from "react";
import { moveBeforeOrAfter, orderControls } from "@/src/components/inspiration/orderControls";
import { prefersReducedMotion } from "@/src/lib/reducedMotion";

export function usePinOrder(ids: string[], enabled: boolean, save: (next: string[]) => void) {
  const controls = orderControls("pins", ids, save);
  const cleanup = useRef<(() => void) | null>(null);
  const [pending, setPending] = useState<string[] | null>(null);
  const orderKey = JSON.stringify(ids);

  useLayoutEffect(() => {
    setPending(null);
    return () => cleanup.current?.();
  }, [orderKey, enabled]);

  // Keep the dropped order visible until the repository publishes the new rows.
  useLayoutEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setPending(null), 1500);
    return () => window.clearTimeout(timer);
  }, [pending]);

  const row = (id: string): HTMLAttributes<HTMLSpanElement> => {
    if (!enabled || ids.length < 2) return {};
    const keyboard = controls(id);
    return {
      "aria-description": keyboard["aria-description"],
      "aria-keyshortcuts": keyboard["aria-keyshortcuts"],
      onKeyDownCapture: keyboard.onKeyDownCapture,
      onPointerDownCapture(event) {
        if (!event.isPrimary || event.button !== 0 || event.pointerType === "touch" ||
            pending || cleanup.current || (event.target as Element).closest(".pin-more")) return;
        const node = event.currentTarget;
        const list = node.parentElement!;
        const rows = Array.from(list.querySelectorAll<HTMLElement>("[data-pin]"));
        const start = rows.indexOf(node);
        const pitch = rows[1]!.offsetTop - rows[0]!.offsetTop;
        if (pitch <= 0) return;
        const grab = event.clientY - node.getBoundingClientRect().top;
        const { pointerId, clientY } = event;
        const abort = new AbortController();
        const options = { signal: abort.signal, capture: true };
        let active = false;
        let target = start;
        let lastY = clientY;
        let frame = 0;
        const viewport = list.closest<HTMLElement>(".sliding-nav")!;
        const reset = () => {
          abort.abort();
          cancelAnimationFrame(frame);
          delete list.dataset.sorting;
          delete node.dataset.lifted;
          for (const item of rows) item.style.removeProperty("transform");
          cleanup.current = null;
        };
        cleanup.current = reset;

        const shift = (i: number) => i > start && i <= target ? -1 : i < start && i >= target ? 1 : 0;
        const position = () => {
          const top = list.getBoundingClientRect().top;
          const y = Math.max(0, Math.min((rows.length - 1) * pitch, lastY - top - grab));
          node.style.transform = `translateY(${y - start * pitch}px)`;
          const next = Math.round(y / pitch);
          if (next === target) return;
          target = next;
          rows.forEach((item, i) => {
            if (i === start) return;
            const step = shift(i);
            item.style.transform = `translateY(${step * pitch}px)`;
          });
        };
        const scroll = () => {
          const rect = viewport.getBoundingClientRect();
          const dy = lastY < rect.top + 28 ? -6 : lastY > rect.bottom - 28 ? 6 : 0;
          const before = viewport.scrollTop;
          if (dy) viewport.scrollTop += dy;
          if (before !== viewport.scrollTop) {
            position();
            frame = requestAnimationFrame(scroll);
          } else frame = 0;
        };
        const finish = (commit: boolean) => {
          if (!active) return reset();
          // Measure before React moves the keyed rows, then animate the remaining distance.
          const listTop = list.getBoundingClientRect().top;
          const offsets = rows.map((item, i) => {
            const dest = !commit ? i : i === start ? target : i + shift(i);
            return item.getBoundingClientRect().top - listTop - dest * pitch;
          });
          reset();
          if (!prefersReducedMotion()) {
            const easing = getComputedStyle(list).getPropertyValue("--ease-smooth-out").trim();
            rows.forEach((item, i) => {
              if (Math.abs(offsets[i]!) < 0.5) return;
              const motion = item.animate([{ transform: `translateY(${offsets[i]}px)` }, { transform: "translateY(0)" }],
                { duration: 180, easing, id: "pin-settle" });
              if (item === node) {
                node.dataset.settling = "true";
                motion.onfinish = motion.oncancel = () => { delete node.dataset.settling; };
              }
            });
          }
          if (commit && target !== start) {
            const next = moveBeforeOrAfter(ids, id, ids[target]!);
            setPending(next);
            save(next);
          }
        };
        window.addEventListener("pointermove", e => {
          if (e.pointerId !== pointerId) return;
          lastY = e.clientY;
          if (!active) {
            if (Math.abs(lastY - clientY) < 5) return;
            active = true;
            for (const item of rows) {
              for (const animation of item.getAnimations()) {
                if (animation.id === "pin-settle") animation.cancel();
              }
            }
            node.setPointerCapture(pointerId);
            list.dataset.sorting = "true";
            node.dataset.lifted = "true";
          }
          position();
          if (!frame) frame = requestAnimationFrame(scroll);
        }, options);
        window.addEventListener("pointerup", e => {
          if (e.pointerId !== pointerId) return;
          if (active && lastY !== e.clientY) {
            lastY = e.clientY;
            position();
          }
          finish(true);
        }, options);
        window.addEventListener("pointercancel", e => {
          if (e.pointerId === pointerId) finish(false);
        }, options);
        window.addEventListener("keydown", e => {
          if (e.key === "Escape") { e.preventDefault(); finish(false); }
        }, options);
        window.addEventListener("blur", () => finish(false), { signal: abort.signal });
      },
    };
  };
  return { row, pending };
}
