import { prefersReducedMotion } from "@/src/lib/reducedMotion";
import { coverTransform } from "./detailGeometry";
// Strict Mode and a quick reversal can start a second flight before the first cancel event.
const flights = new WeakMap<HTMLElement, Animation>();
const reduced = () => prefersReducedMotion();
const easing = "cubic-bezier(.2,.75,.22,1)";
export function switchDetail(root: HTMLElement, direction: number, quick: boolean) {
  const stage = root.querySelector<HTMLElement>(".wd-stage:not(.wd-out)");
  if (!stage || reduced()) return;
  cancelShared(root);
  root.querySelectorAll(".wd-out").forEach((node) => node.remove());
  // Do not duplicate a long, syntax-highlighted document during a key repeat.
  if (quick || (stage.querySelector(".wd-reader") && stage.getElementsByTagName("*").length > 450)) return;
  const old = stage.cloneNode(true) as HTMLElement;
  old.inert = true;
  old.setAttribute("aria-hidden", "true");
  old.classList.add("wd-out");
  old.style.left = stage.offsetLeft + "px";
  old.style.width = stage.offsetWidth + "px";
  root.append(old);
  const reader = old.querySelector(".wd-reader");
  if (reader) reader.scrollTop = stage.querySelector(".wd-reader")?.scrollTop ?? 0;
  const animation = old.animate([{ opacity: 1 }, { opacity: 0, transform: "translateX(" + -12 * direction + "px)" }], {
    duration: 220,
    easing,
  });
  animation.onfinish = () => old.remove();
}
export function enterDetail(root: HTMLElement, direction: number, quick: boolean) {
  const stage = root.querySelector<HTMLElement>(".wd-stage:not(.wd-out)");
  if (!stage || reduced()) return;
  stage.animate(
    [
      { opacity: quick ? 0.8 : 0, transform: quick ? "none" : "translateX(" + 16 * direction + "px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: quick ? 95 : 320, easing },
  );
  root.querySelector(".wd-info")?.animate([{ opacity: quick ? 0.8 : 0 }, { opacity: 1 }], { duration: quick ? 95 : 240, easing });
}
function cancelShared(root: HTMLElement) {
  const active = root.querySelector<HTMLElement>(".wd-sharing");
  active?.getAnimations().forEach((animation) => animation.cancel());
  active?.classList.remove("wd-sharing");
}
export function sharedMedia(root: HTMLElement, id: string, exit = false) {
  if (reduced()) return;
  cancelShared(root);
  root.querySelectorAll(".wd-shot-bridge").forEach(node => node.remove());
  const card = document.querySelector<HTMLElement>(`[data-detail-id="${CSS.escape(id)}"]`);
  const source = card?.querySelector<HTMLElement>(".card-cover-wrap,.list-item-cover,.follow-avatar");
  const target = root.querySelector<HTMLElement>(".wd-stage:not(.wd-out) :is(.wd-web:not([inert]) .wd-photo,.wd-web:not([inert]) .wd-shot,.wd-profile .wd-avatar)");
  if (!source || !target || target.getAttribute("aria-pressed") === "true" || root.querySelector(".wd-lightbox,.wd-out")) return;
  const a = source.getBoundingClientRect(),
    b = target.getBoundingClientRect();
  if (
    !a.width ||
    !a.height ||
    !b.width ||
    !b.height ||
    a.bottom <= 0 ||
    a.top >= innerHeight ||
    a.right <= 0 ||
    a.left >= innerWidth
  )
    return;
  const dx = a.left + a.width / 2 - b.left - b.width / 2,
    dy = a.top + a.height / 2 - b.top - b.height / 2;
  const { scale, insetX, insetY } = coverTransform(a, b);
  const transform = "translate(" + dx + "px," + dy + "px) scale(" + scale + ")";
  const radius = getComputedStyle(source.querySelector("img") ?? source).borderTopLeftRadius;
  const corner = radius.endsWith("%") ? radius : parseFloat(radius) / scale + "px";
  const small = { transform, clipPath: "inset(" + insetY + "px " + insetX + "px round " + corner + ")" };
  const full = { transform: "translate(0px,0px) scale(1)", clipPath: "inset(-64px round 64px)" };
  target.classList.add("wd-sharing");
  const duration = exit ? 200 : 300;
  // Keep the actual card artwork in view when the destination is a different asset.
  const bridge = target.matches(".wd-shot") ? source.firstElementChild?.cloneNode(true) as HTMLElement | undefined : undefined;
  let reveal: Animation | undefined;
  if (bridge) {
    bridge.classList.add("wd-shot-bridge");
    bridge.ariaHidden = "true";
    if (bridge instanceof HTMLImageElement) bridge.loading = "eager";
    target.append(bridge);
  }
  const animation = target.animate(exit ? [full, small] : [small, full], { duration, easing, fill: "both" });
  flights.set(target, animation);
  if (bridge) {
    const shot = target.querySelector<HTMLImageElement>(".wd-shot-scroll img");
    if (exit) {
      reveal = bridge.animate([{ opacity: 0 }, { opacity: 1, offset: .65 }, { opacity: 1 }], { duration, fill: "both" });
    } else if (shot) {
      // Keep the source visible while the screenshot decodes. A late image
      // can finish its dissolve after the geometry has settled.
      const dissolve = () => {
        if (!bridge.isConnected || animation.playbackRate < 0 || reveal || root.closest(".wd-closing")) return;
        const delay = Math.max(0, 120 - Number(animation.currentTime));
        reveal = bridge.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 160, delay, easing: "ease-in-out", fill: "both",
        });
        reveal.onfinish = () => bridge.remove();
      };
      if (shot.complete && shot.naturalWidth) dissolve();
      else {
        shot.addEventListener("load", dissolve, { once: true });
        shot.addEventListener("error", () => bridge.remove(), { once: true });
      }
    }
  }
  const hide = source.animate([{ opacity: 0 }, { opacity: 0 }], { duration });
  function clear() {
    hide.cancel();
    if (exit || animation.playState === "idle" || animation.playbackRate < 0) bridge?.remove();
    if (target && flights.get(target) === animation) {
      flights.delete(target);
      target.classList.remove("wd-sharing");
    }
  }
  animation.oncancel = clear;
  animation.onfinish = () => {
    clear();
    if (!exit && animation.playbackRate > 0) {
      animation.oncancel = null;
      animation.cancel();
    }
  };
  return animation;
}

// The floating controls live outside the moving stage and panel.
function animateControls(root: HTMLElement, closing: boolean) {
  for (const node of root.querySelectorAll(".wd-close,.wd-controls,.wd-edges,.wd-preview-switch")) {
    node.animate(closing ? [{ opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], {
      duration: closing ? 85 : 130, easing: "ease-out", fill: closing ? "forwards" : "none",
    });
  }
}

export function openDetailMotion(root: HTMLElement, id: string, search: boolean) {
  const backdrop = document.querySelector<HTMLElement>(".wd-backdrop");
  if (backdrop) backdrop.style.opacity = "1";
  if (reduced()) return;
  const shared = !search && sharedMedia(root, id);
  // Use the same animation timeline as the cover, including after a slow mount.
  backdrop?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: shared ? 235 : 150, easing: "ease-in-out" });
  animateControls(root, false);
  const panel = root.querySelector(".wd-panel:not([hidden])");
  panel?.animate(
    [
      { opacity: 0, transform: "translateX(12px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 190, fill: "backwards", easing },
  );
  if (shared) {
    root.querySelector(".wd-note")?.animate(
      [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 120, delay: 65, fill: "backwards", easing },
    );
  } else {
    root.querySelector(".wd-stage")?.animate(
      [
        { opacity: 0, transform: "translateY(8px) scale(.99)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 180, easing },
    );
  }
}

export function closeDetailMotion(root: HTMLElement, id: string, search: boolean, done: () => void) {
  if (reduced()) {
    done();
    return;
  }
  const current = root
    .querySelector(".wd-sharing")
    ?.getAnimations()
    .find((a) => a.playState === "running");
  const interrupted =
    !!root.querySelector(".wd-out") ||
    root
      .querySelector(".wd-stage")
      ?.getAnimations()
      .some((a) => a.playState === "running");
  if (current) {
    current.reverse();
    root.querySelector(".wd-sharing .wd-shot-bridge")?.getAnimations().forEach(a => a.reverse());
  }
  const shared = current || (!search && !interrupted && sharedMedia(root, id, true));
  root.closest(".wd-overlay")?.classList.add("wd-closing");
  animateControls(root, true);
  // Start from the current opacity even if the user closes during entry.
  const backdrop = document.querySelector(".wd-backdrop")?.animate(
    [{ opacity: 0 }], { duration: 140, easing: "ease-in", fill: "forwards" },
  );
  root.querySelector(".wd-panel:not([hidden])")?.animate(
    [{ opacity: 0, transform: "translateX(8px)" }],
    { duration: 115, fill: "forwards", easing },
  );
  const view = root.querySelector(".wd-stage:not(.wd-out)");
  if (shared) {
    root.querySelectorAll(".wd-note,.wd-banner,.wd-bio > :not(.wd-avatar)").forEach(node =>
      node.animate([{ opacity: 0 }], { duration: 95, fill: "forwards" }),
    );
  }
  const exit = shared || view?.animate([{ opacity: 0 }], { duration: 130, fill: "forwards" });
  // Keep the source and the returning cover aligned without compositing the
  // whole dialog a second time. Cancellation should also release the modal.
  void Promise.allSettled([backdrop?.finished, exit?.finished]).then(() => {
    if (!root.isConnected) return;
    root.style.visibility = "hidden";
    done();
  });
}
