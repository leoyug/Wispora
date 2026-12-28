export function prefersReducedMotion() {
  return (typeof document !== "undefined" && document.documentElement.dataset.motion === "reduce")
    || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
