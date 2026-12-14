import { coverTransform } from "./detailGeometry";
// Strict Mode and a quick reversal can start a second flight before the first cancel event.
const flights = new WeakMap<HTMLElement, Animation>();
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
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
  const card = document.querySelector<HTMLElement>(`[data-detail-id="${CSS.escape(id)}"]`);
  const source = card?.querySelector<HTMLElement>(".card-cover-wrap,.list-item-cover,.follow-avatar");
  const target = root.querySelector<HTMLElement>(".wd-stage:not(.wd-out) .wd-photo,.wd-profile .wd-avatar");
  if (!source || !target || target.getAttribute("aria-pressed") === "true" || root.querySelector(".wd-lightbox,.wd-out")) return;
  const a = source.getBoundingClientRect(),
    b = target.getBoundingClientRect();
  if (
    !a.width ||
    !a.height ||
    !b.width ||
    !b.height ||
    a.top < 0 ||
    a.bottom > innerHeight ||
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
  const duration = exit ? 300 : 380;
  const animation = target.animate(exit ? [full, small] : [small, full], { duration, easing, fill: "both" });
  flights.set(target, animation);
  const hide = source.animate([{ opacity: 0 }, { opacity: 0 }], { duration });
  function clear() {
    hide.cancel();
    if (target && flights.get(target) === animation) {
      flights.delete(target);
      target.classList.remove("wd-sharing");
    }
  }
  animation.oncancel = clear;
  animation.onfinish = () => {
    clear();
    if (!exit && animation.playbackRate > 0) animation.cancel();
  };
  return animation;
}

export function openDetailMotion(root: HTMLElement, id: string, search: boolean) {
  if (reduced()) return;
  const shared = !search && sharedMedia(root, id);
  const panel = root.querySelector(".wd-panel:not([hidden]),.wd-controls");
  panel?.animate(
    [
      { opacity: 0, transform: "translateX(-12px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 260, delay: 0, fill: "backwards", easing },
  );
  if (shared) {
    root.querySelector(".wd-note")?.animate(
      [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 140, delay: 115, fill: "backwards", easing },
    );
  } else {
    root.querySelector(".wd-stage")?.animate(
      [
        { opacity: 0, transform: "translateY(14px) scale(.982)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 240, easing },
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
  const duration = current ? Math.max(160, Number(current.currentTime)) : 300;
  if (current) current.reverse();
  const shared = current || (!search && !interrupted && sharedMedia(root, id, true));
  root.closest(".wd-overlay")?.classList.add("wd-closing");
  const panel = root.querySelector<HTMLElement>(".wd-panel:not([hidden]),.wd-controls");
  panel?.animate(
    [
      { opacity: getComputedStyle(panel).opacity, transform: getComputedStyle(panel).transform },
      { opacity: 0, transform: "translateX(-12px)" },
    ],
    { duration: 160, fill: "forwards", easing },
  );
  const view = root.querySelector<HTMLElement>(".wd-stage");
  if (shared) {
    root
      .querySelectorAll(".wd-banner,.wd-bio > :not(.wd-avatar)")
      .forEach((node) => node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" }));
    root.querySelector(".wd-note")?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 125, fill: "forwards" });
  } else if (view) {
    view.animate([{ opacity: getComputedStyle(view).opacity }, { opacity: 0 }], { duration: 165, fill: "forwards" });
  }
  const end = root.animate([{ opacity: 1 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }], {
    duration: shared ? duration : 175,
    fill: "forwards",
  });
  end.onfinish = done;
}
