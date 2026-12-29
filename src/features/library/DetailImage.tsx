import { prefersReducedMotion } from "@/src/lib/reducedMotion";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { t } from "@/src/i18n/ui";

import { clampScale, imageOffset } from "./detailGeometry";
// Continuous gestures track the fingers. Only discrete zooms and settling use overshoot.
export function DetailImage({
  children,
  zoomed,
  onZoom,
  focus = false,
  controls,
  onMode,
  onPercent,
}: {
  children: ReactNode;
  zoomed: boolean;
  onZoom: (active: boolean) => void;
  focus?: boolean;
  onPercent?: (value: number) => void;
  onMode?: (mode: "fit" | "width" | "actual" | "custom") => void;
  controls?: { current: (mode: "width" | "fit" | "actual" | "+" | "-") => void };
}) {
  const button = useRef<HTMLButtonElement>(null);
  const reset = useRef(() => {});
  useLayoutEffect(() => {
    const node = button.current!;
    const frame = node.parentElement!;
    let settle: number | undefined;
    let draw: number | undefined;
    let wheelX = 0,
      wheelY = 0,
      zoomDelta = 0,
      anchorX = 0,
      anchorY = 0;
    const widthOfImage = () =>
      controls ? parseFloat(getComputedStyle(node).width) || node.offsetWidth : node.offsetWidth;
    const heightOfImage = () =>
      controls ? parseFloat(getComputedStyle(node).height) || node.offsetHeight : node.offsetHeight;
    const limit = (value: number) =>
      controls
        ? Math.max(
            1,
            Math.min(
              Math.max(
                6,
                (4 * (node.querySelector("img")?.naturalWidth ?? 0)) / Math.max(1, widthOfImage()),
                (4 * frame.clientWidth) / Math.max(1, widthOfImage()),
              ),
              value,
            ),
          )
        : clampScale(value);
    function interrupt() {
      if (node.classList.contains("wd-sharing")) node.getAnimations().forEach((a) => a.cancel());
      const transition = node
        .getAnimations()
        .find((a) => a instanceof CSSTransition && a.transitionProperty === "transform");
      if (!transition) return;
      // Start a new gesture at the currently displayed transform, not the old end point.
      const current = new DOMMatrixReadOnly(getComputedStyle(node).transform);
      scale = limit(current.a);
      x = current.e;
      y = current.f;
      transition.cancel();
      paint();
    }
    const points = new Map<number, { x: number; y: number }>();
    let scale = 1,
      x = 0,
      y = 0,
      moved = false,
      distance = 0;
    let reportedScale = 0;
    function paint(smooth = false) {
      if (onPercent && reportedScale !== scale) {
        const natural = node.querySelector("img")?.naturalWidth;
        if (natural) {
          reportedScale = scale;
          onPercent(Math.round(100 * widthOfImage() * scale / natural));
        }
      }
      x = imageOffset(x, widthOfImage(), frame.clientWidth, scale);
      y = imageOffset(y, heightOfImage(), frame.clientHeight, scale);
      node.dataset.smooth = String(smooth);
      node.style.transform = "translate3d(" + x + "px," + y + "px,0) scale(" + scale + ")";
    }
    let preset: "fit" | "width" | "actual" | "custom" = "fit";
    function resize(next: number, cx: number, cy: number, smooth = false) {
      const rect = frame.getBoundingClientRect();
      const ratio = limit(next) / scale;
      x += (cx - rect.left - rect.width / 2 - x) * (1 - ratio);
      y += (cy - rect.top - rect.height / 2 - y) * (1 - ratio);
      scale = limit(next);
      preset = scale === 1 ? "fit" : "custom";
      onMode?.(preset);
      paint(smooth);
      onZoom(scale > 1);
    }
    if (controls)
      controls.current = (mode) => {
        interrupt();
        const width = Math.max(1, widthOfImage());
        const rect = frame.getBoundingClientRect();
        if (mode === "+" || mode === "-") {
          resize(scale * (mode === "+" ? 1.4 : 1 / 1.4), rect.left + rect.width / 2, rect.top + rect.height / 2, true);
          return;
        }
        preset = mode;
        onMode?.(preset);
        scale = limit(
          mode === "fit"
            ? 1
            : mode === "width"
              ? frame.clientWidth / width
              : (node.querySelector("img")?.naturalWidth ?? width) / width,
        );
        x = 0;
        y = (heightOfImage() * scale - frame.clientHeight) / 2;
        paint();
        onZoom(scale > 1);
      };
    reset.current = () => {
      if (scale !== 1) resize(1, 0, 0, true);
    };
    function elasticLimit(next: number, cx: number, cy: number) {
      resize(next, cx, cy);
      if (next === scale || prefersReducedMotion()) return;
      const overshoot = Math.tanh((next - scale) / scale) * 0.06;
      node.style.transform = "translate3d(" + x + "px," + y + "px,0) scale(" + scale * (1 + overshoot) + ")";
    }
    function renderWheel() {
      draw = undefined;
      if (zoomDelta) {
        elasticLimit(scale * Math.exp(-zoomDelta * 0.012), anchorX, anchorY);
      } else if (scale > 1) {
        x -= wheelX;
        y -= wheelY;
        paint();
      }
      zoomDelta = wheelX = wheelY = 0;
    }
    function wheel(e: WheelEvent) {
      const pinch = e.ctrlKey || e.metaKey;
      if (!pinch && scale <= 1) return;
      if (e.cancelable) e.preventDefault();
      if (draw === undefined) {
        interrupt();
        draw = requestAnimationFrame(renderWheel);
      }
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? frame.clientHeight : 1;
      if (pinch) {
        zoomDelta += e.deltaY * unit;
        anchorX = e.clientX;
        anchorY = e.clientY;
      } else {
        wheelX += e.deltaX * unit;
        wheelY += e.deltaY * unit;
      }
      clearTimeout(settle);
      settle = window.setTimeout(() => paint(true), 90);
    }
    function down(e: PointerEvent) {
      if (e.button !== 0) return;
      if (!points.size) {
        clearTimeout(settle);
        if (draw !== undefined) {
          cancelAnimationFrame(draw);
          renderWheel();
        }
        moved = false;
      }
      node.setPointerCapture(e.pointerId);
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (points.size === 2) {
        interrupt();
        moved = true;
        distance = span();
      }
    }
    function span() {
      const [a, b] = [...points.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    }
    function move(e: PointerEvent) {
      const last = points.get(e.pointerId);
      if (!last) return;
      const dx = e.clientX - last.x,
        dy = e.clientY - last.y;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      if (!moved) interrupt();
      moved = true;
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...points.values()];
      if (a && b) {
        const d = span();
        if (distance) elasticLimit((scale * d) / distance, (a.x + b.x) / 2, (a.y + b.y) / 2);
        distance = d;
      } else if (scale > 1) {
        x += dx;
        y += dy;
        paint();
      }
    }
    function up(e: PointerEvent) {
      if (points.size === 2) paint(true);
      points.delete(e.pointerId);
    }
    function click(e: MouseEvent) {
      if (moved && e.detail) return;
      if (node.classList.contains("wd-sharing")) interrupt();
      const rect = frame.getBoundingClientRect();
      resize(
        scale > 1 ? 1 : 2,
        e.detail ? e.clientX : rect.left + rect.width / 2,
        e.detail ? e.clientY : rect.top + rect.height / 2,
        true,
      );
    }
    const controller = new AbortController();
    const options = { signal: controller.signal };
    // Fit real covers within the same bounds as the generated 16:9 artwork.
    // Size the actual button to the image so pan and zoom use its real edges.
    if (frame.classList.contains("wd-web")) {
      const fitCover = () => {
        const img = node.querySelector<HTMLImageElement>(":scope > img");
        if (!img?.naturalWidth || !img.naturalHeight) return;
        img.style.width = `min(1060px, calc(max(80px, 100cqh - 260px) * ${img.naturalWidth / img.naturalHeight}))`;
      };
      node.addEventListener("load", fitCover, { ...options, capture: true });
      fitCover();
    }
    frame.addEventListener("wheel", wheel, { ...options, passive: false });
    node.addEventListener("pointerdown", down, options);
    node.addEventListener("pointermove", move, options);
    node.addEventListener("pointerup", up, options);
    node.addEventListener("pointercancel", up, options);
    node.addEventListener("click", click, options);
    const observer = new ResizeObserver(() => {
      if (!frame.clientWidth || !frame.clientHeight) return;
      reportedScale = 0;
      if (controls && (preset === "width" || preset === "actual")) controls.current(preset);
      else paint();
    });
    observer.observe(frame);
    observer.observe(node);
    if (focus) node.focus({ preventScroll: true });
    return () => {
      clearTimeout(settle);
      if (draw !== undefined) cancelAnimationFrame(draw);
      controller.abort();
      observer.disconnect();
    };
  }, [onZoom, focus, controls, onMode, onPercent]);
  useLayoutEffect(() => {
    if (!zoomed) reset.current();
  }, [zoomed]);
  return (
    <button
      type="button"
      className="wd-photo"
      aria-label={zoomed ? t("恢复图片大小") : t("放大图片")}
      ref={button}
      aria-pressed={zoomed}
      onDragStart={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}
