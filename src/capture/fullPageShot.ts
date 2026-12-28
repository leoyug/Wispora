import type { SavedItem } from "@/src/domain/inspiration";

import type { PageShotStatus } from "./types";

type ShotFailure = Exclude<PageShotStatus, "saved">;
class ShotError extends Error {
  constructor(readonly reason: ShotFailure) { super(reason); }
}

export function shotFailure(error: unknown): ShotFailure {
  if (error instanceof ShotError) return error.reason;
  if (error instanceof Error && /activeTab|Cannot access contents of url|missing host permission/i.test(error.message)) return "permission";
  return "failed";
}

// Injected independently into the active document. Return a structural selector
// because DOM nodes cannot cross the extension scripting boundary.
export function scrollAreaSelector() {
  if ((document.scrollingElement?.scrollHeight ?? 0) > innerHeight + 2) return "";
  let best: HTMLElement | undefined;
  let area = 0;
  for (const x of [.5, .3, .7]) {
    for (const node of document.elementsFromPoint(innerWidth * x, innerHeight / 2)) {
      if (!(node instanceof HTMLElement) || node === document.scrollingElement ||
          node.clientHeight < innerHeight * .5 || node.clientWidth < innerWidth * .4 ||
          node.scrollHeight <= node.clientHeight + 2 || !/^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY)) continue;
      const rect = node.getBoundingClientRect();
      if (rect.top < -1 || rect.bottom > innerHeight + 1 || rect.left < -1 || rect.right > innerWidth + 1) continue;
      const size = node.clientWidth * node.clientHeight;
      if (size > area) { best = node; area = size; }
    }
  }
  if (!best) return "";
  const path = [];
  while (best.parentElement) {
    path.unshift(":nth-child(" + (Array.prototype.indexOf.call(best.parentElement.children, best) + 1) + ")");
    best = best.parentElement;
  }
  return ":root > " + path.join(" > ");
}

// Runs in the extension's isolated world, bound to the initiating document.
// A watchdog also restores the page if the extension worker disappears.
function scrollPage(step: "start" | "move" | "adjust" | "check" | "restore", offset: number, selector: string) {
  const scope = globalThis as typeof globalThis & {
    shotInterruption?: "cancelled" | "hidden" | "failed";
    wisporaShot?: { restore: () => void; shift: () => number; move: (y: number, adjust: boolean) => void; host: Element; area: Element };
  };
  if (step === "restore") {
    scope.wisporaShot?.restore();
    delete scope.shotInterruption;
    return null;
  }
  if (step === "start") {
    delete scope.shotInterruption;
    if (document.hidden) return "hidden" as const;
    const host = document.querySelector<HTMLElement>("wispora-capture-overlay");
    if (!host || scope.wisporaShot) return null;
    const area = selector ? document.querySelector(selector) : document.scrollingElement;
    if (!area) return null;
    const x = area.scrollLeft, y = area.scrollTop;
    const promoted = new Map<HTMLImageElement, string>();
    const hidden = new Map<HTMLElement, [string, string]>();
    function hide(element: HTMLElement) {
      if (hidden.has(element)) return;
      hidden.set(element, [element.style.visibility, element.style.getPropertyPriority("visibility")]);
      element.style.setProperty("visibility", "hidden", "important");
    }
    hide(host);
    const restore = () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", restore);
      window.removeEventListener("keydown", cancel, true);
      for (const [node, [value, priority]] of hidden) node.style.setProperty("visibility", value, priority);
      for (const [image, loading] of promoted) {
        if (image.getAttribute("loading") === "eager") image.setAttribute("loading", loading);
      }
      area.scrollTo({ left: x, top: y, behavior: "instant" });
      delete scope.wisporaShot;
    };
    const onHidden = () => {
      if (!document.hidden) return;
      scope.shotInterruption = "hidden";
      restore();
    };
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      scope.shotInterruption = "cancelled";
      restore();
    };
    const timer = window.setTimeout(() => { scope.shotInterruption = "failed"; restore(); }, 30000);
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", restore);
    window.addEventListener("keydown", cancel, true);
    const sidebars = new Map<HTMLElement, number>();
    // Virtual lists can reposition surviving rows as they recycle their neighbours.
    // Keep references locally, never send page content to the worker.
    const anchors = new Map<Element, { y: number; label: string | null }>();
    const shift = () => {
      const deltas: number[] = [];
      for (const [node, anchor] of anchors) {
        if (!node.isConnected || node.getAttribute("aria-label") !== anchor.label) continue;
        const delta = node.getBoundingClientRect().top + area.scrollTop - anchor.y;
        if (Math.abs(delta) <= 64) deltas.push(delta);
      }
      if (deltas.length < 3) return 0;
      const median = deltas.sort((a, b) => a - b)[Math.floor(deltas.length / 2)]!;
      return deltas.filter(value => Math.abs(value - median) < 1).length > deltas.length / 2 ? median : 0;
    };
    scope.wisporaShot = { restore, host, area, shift, move(top, adjust) {
      if (top && !adjust) {
        anchors.clear();
        const rect = selector ? area.getBoundingClientRect() : null;
        const edge = rect?.bottom ?? innerHeight;
        for (const fraction of [.3, .45, .6, .75, .9]) {
          const x = (rect?.left ?? 0) + area.clientWidth * fraction;
          for (const dy of [28, 82, 136]) {
            const node = document.elementFromPoint(x, edge - dy)?.closest("a,button,[role=listitem],[role=row]");
            if (!node || !area.contains(node)) continue;
            anchors.set(node, { y: node.getBoundingClientRect().top + area.scrollTop, label: node.getAttribute("aria-label") });
          }
        }
      }
      area.scrollTo({ left: 0, top, behavior: "instant" });
      // Fast programmatic scrolls can outrun native lazy loading. Only promote
      // visible images and the following strip, and restore the author's setting.
      const bounds = selector ? area.getBoundingClientRect() : null;
      const edge = bounds?.top ?? 0, bottom = bounds?.bottom ?? innerHeight;
      for (const image of document.images) {
        if (image.complete || image.loading !== "lazy" || !area.contains(image)) continue;
        const box = image.getBoundingClientRect();
        if (!box.width || !box.height || box.bottom <= edge || box.top >= bottom + area.clientHeight ||
            box.right <= (bounds?.left ?? 0) || box.left >= (bounds?.right ?? innerWidth)) continue;
        promoted.set(image, image.getAttribute("loading")!);
        image.loading = "eager";
      }
      if (!top) {
        for (const node of document.querySelectorAll<HTMLElement>("aside,nav,[role=navigation]")) {
          const rect = node.getBoundingClientRect();
          if (!node.contains(area) && rect.width < innerWidth * .4 && rect.height >= innerHeight * .5 &&
              rect.top >= 0 && rect.top < innerHeight * .5) sidebars.set(node, rect.top);
        }
        return;
      }
      // Some sites pin navigation with transforms rather than position: sticky.
      for (const [node, initial] of sidebars) {
        if (Math.abs(node.getBoundingClientRect().top - initial) < 1) hide(node);
      }
      // Pointer-transparent fixed wrappers aren't in elementsFromPoint. Walk
      // up from their interactive children, including stacked sticky toolbars.
      const seen = new Set<Element>();
      const left = bounds?.left ?? 0, width = bounds?.width ?? innerWidth;
      // Sidebar toggles can float away from the sampled viewport edges.
      for (const control of document.querySelectorAll<HTMLElement>("button[aria-controls], button[aria-expanded], button[aria-label]")) {
        if (control.offsetHeight && control.offsetHeight < 100 && getComputedStyle(control).position === "fixed") hide(control);
      }
      for (const px of [left + 12, left + 64, left + width / 2, left + width - 64, left + width - 12]) {
        for (const py of [edge + 4, edge + 52, edge + 100, edge + 148, bottom - 4, bottom - 40]) {
          for (const hit of document.elementsFromPoint(px, py)) {
            for (let node: Element | null = hit; node && node !== area && !seen.has(node); node = node.parentElement) {
              seen.add(node);
              if (!(node instanceof HTMLElement) || node.contains(area)) continue;
              const style = getComputedStyle(node);
              if (node.offsetHeight > innerHeight / 2) {
                // A fixed sidebar can wrap a much taller, independently scrolled nav.
                if (style.position === "fixed" && node.offsetWidth < innerWidth * .4 &&
                    (node.matches("nav,aside,[role=navigation]") || node.querySelector("nav,[role=navigation]"))) hide(node);
                continue;
              }
              if (style.position === "fixed" || (style.position === "sticky" &&
                  Math.abs(node.getBoundingClientRect().top - edge - parseFloat(style.top)) <= 1)) hide(node);
            }
          }
        }
      }
    }};
  }
  if (scope.shotInterruption) return scope.shotInterruption;
  if (!scope.wisporaShot?.host.isConnected || document.hidden) return null;
  if (step !== "check") scope.wisporaShot.move(offset, step === "adjust");
  const { area } = scope.wisporaShot;
  if (!area.isConnected) return null;
  const rect = selector ? area.getBoundingClientRect() : null;
  const pending = step === "check" && Array.from(document.images).some(image => {
    if (image.complete || !area.contains(image)) return false;
    const box = image.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && box.bottom > (rect?.top ?? 0) &&
      box.top < (rect?.bottom ?? innerHeight) && box.right > 0 && box.left < innerWidth;
  });
  return { pending, shift: step === "check" ? scope.wisporaShot.shift() : 0, width: rect ? area.clientWidth : innerWidth, viewport: rect ? area.clientHeight : innerHeight,
    left: rect ? Math.max(0, rect.left + area.clientLeft) : 0, top: rect ? Math.max(0, rect.top + area.clientTop) : 0,
    windowWidth: innerWidth, windowHeight: innerHeight, height: area.scrollHeight,
    y: area.scrollTop, url: location.href, pixelRatio: devicePixelRatio };
}

export function shotPlan(width: number, viewport: number, height: number, pixelRatio = 1) {
  if (width < 1 || viewport < 1 || height < 1) throw new ShotError("changed");
  if (Math.ceil(height / viewport) > 32) throw new ShotError("too-long");
  const scale = Math.min(pixelRatio, 2, 1920 / width, 16384 / height, Math.sqrt(18000000 / (width * height)));
  const offsets = [];
  for (let top = 0; top < height; top += viewport) offsets.push(Math.min(top, Math.max(0, height - viewport)));
  return { width: Math.round(width * scale), height: Math.round(height * scale), offsets };
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function captureFullPage(tab: Browser.tabs.Tab, documentId: string): Promise<NonNullable<SavedItem["pageShot"]>> {
  const tabId = tab.id!;
  const windowId = tab.windowId;
  const target = { tabId, documentIds: [documentId] };
  const [region] = await browser.scripting.executeScript({ target, func: scrollAreaSelector });
  const selector = region?.result ?? "";
  async function page(step: Parameters<typeof scrollPage>[0], y = 0) {
    const [frame] = await browser.scripting.executeScript({
      target, func: scrollPage, args: [step, y, selector],
    });
    const result = frame?.result;
    if (typeof result === "string") throw new ShotError(result);
    if (!result && step !== "restore") throw new ShotError("changed");
    return result;
  }
  return navigator.locks.request("wispora.full-page-shot", { ifAvailable: true }, async lock => {
    if (!lock) throw new ShotError("busy");
    try {
      const start = await page("start");
      if (!start || start.url !== tab.url) throw new ShotError("changed");
      let height = start.height;
      let plan = shotPlan(start.width, start.viewport, height, start.pixelRatio);
      const canvas = new OffscreenCanvas(plan.width, plan.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      let scale = plan.height / height;
      let last = 0;
      let bottom = 0;
      let covered = 0;
      let remainingWait = 6000;
      let resized = false;
      let stitched = 0;
      // Leave enough shared pixels to correct small shifts without exceeding 32 strips.
      const overlap = Math.min(72, Math.floor(start.viewport / 6), Math.floor((32 * start.viewport - height) / 31));
      const nextTop = () => Math.max(0, Math.min(covered - overlap, height - start.viewport));
      while (covered < height) {
        const top = nextTop();
        if (top) await page("move", top);
        await sleep(Math.max(220, 560 - (performance.now() - last)));
        const verify = async () => {
          const state = await page("check");
          const [active] = await browser.tabs.query({ windowId, active: true });
          if (active?.id !== tabId) throw new ShotError("hidden");
          if (!state || state.url !== start.url || active.pendingUrl ||
              state.windowWidth !== start.windowWidth || state.windowHeight !== start.windowHeight ||
              state.left !== start.left || state.top !== start.top || state.width !== start.width || state.viewport !== start.viewport)
            throw new ShotError("changed");
          return state;
        };
        let state = await verify();
        // Only wait for images in this strip. Never stall on offscreen lazy
        // images or use up the page's 30s restoration watchdog.
        let waited = 0;
        while (state.pending && waited < 2100 && remainingWait > 0) {
          await sleep(150);
          waited += 150;
          remainingWait -= 150;
          state = await verify();
        }
        // Remeasure at the tail. Lazy content may extend the document, or a
        // shrinking container may clamp the last scroll before the old offset.
        if (state.height !== height && top + start.viewport >= Math.min(height, state.height)) {
          if (resized || state.height <= covered) throw new ShotError("changed");
          resized = true;
          height = state.height;
          shotPlan(start.width, start.viewport, height, start.pixelRatio);
        }
        const targetY = nextTop();
        if (Math.abs(state.y - targetY) > 1) {
          await page("adjust", targetY);
          await sleep(220);
          state = await verify();
          if (Math.abs(state.y - targetY) > 1) throw new ShotError("changed");
        }
        last = performance.now();
        const data = await browser.tabs.captureVisibleTab(windowId, { format: "png" });
        const after = await verify();
        if (Math.abs(after.y - targetY) > 1 || (targetY + start.viewport >= height && after.height !== height))
          throw new ShotError("changed");
        const frame = await createImageBitmap(await (await fetch(data)).blob());
        try {
          const skip = covered ? covered - targetY + (after.shift ?? 0) : 0;
          if (skip < 0 || skip >= start.viewport) throw new ShotError("changed");
          covered = Math.min(targetY + start.viewport, height);
          stitched += start.viewport - skip;
          if (covered === height || stitched * scale > canvas.height) {
            // Only resample the already drawn part when the output dimensions change.
            const size = shotPlan(start.width, start.viewport, Math.ceil(stitched + height - covered), start.pixelRatio);
            if (size.width !== canvas.width || size.height !== canvas.height) {
              const previous = canvas.transferToImageBitmap();
              try {
                canvas.width = size.width;
                canvas.height = size.height;
                const rows = Math.round(bottom * size.width / previous.width);
                if (bottom) context.drawImage(previous, 0, 0, previous.width, bottom, 0, 0, size.width, rows);
                bottom = rows;
                plan = size;
                scale = size.height / (stitched + height - covered);
              } finally { previous.close(); }
            }
          }
          const end = covered === height ? plan.height : Math.round(stitched * scale);
          const sx = frame.width / start.windowWidth, sy = frame.height / start.windowHeight;
          context.drawImage(frame, start.left * sx, (start.top + skip) * sy, start.width * sx,
            (start.viewport - skip) * sy, 0, bottom, plan.width, end - bottom);
          bottom = end;
        } finally { frame.close(); }
      }
      if (bottom !== plan.height) throw new Error("Incomplete screenshot");
      const preview = await shotPreview(canvas);
      return { blob: await canvas.convertToBlob({ type: "image/webp", quality: .9 }), preview,
        width: plan.width, height: plan.height };
    } finally {
      await page("restore").catch(() => undefined);
    }
  });
}

export async function shotPreview(canvas: OffscreenCanvas | ImageBitmap) {
  // Both layouts crop from the top. Avoid decoding full pages in a wall of cards.
  const crop = Math.min(canvas.height, Math.round(canvas.width * 1.5));
  const width = Math.min(800, canvas.width);
  const thumb = new OffscreenCanvas(width, Math.max(1, Math.round(width * crop / canvas.width)));
  const ctx = thumb.getContext("2d");
  if (!ctx) throw new Error("Preview unavailable");
  ctx.drawImage(canvas, 0, 0, canvas.width, crop, 0, 0, width, thumb.height);
  return thumb.convertToBlob({ type: "image/webp", quality: .86 });
}
