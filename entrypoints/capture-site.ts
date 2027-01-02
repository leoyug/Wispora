import html2canvas from "html2canvas-pro";
import { scrollAreaSelector, shotPlan } from "@/src/capture/fullPageShot";

// Runs in the isolated world of the temporary tab, after single-site consent.
export default defineUnlistedScript({
  globalName: true,
  async main() {
    const original = location.href;
    let cancelled = false;
    const cancel = (event: KeyboardEvent) => { if (event.key === "Escape") cancelled = true; };
    window.addEventListener("keydown", cancel, true);
    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    const check = () => {
      if (cancelled || document.hidden || location.href !== original) throw new Error("Capture interrupted");
    };
    try {
      await wait(450);
      const selector = scrollAreaSelector();
      const root = selector ? document.querySelector<HTMLElement>(selector)! : document.documentElement;
      const pageWidth = selector ? root.clientWidth : innerWidth;
      const plan = () => shotPlan(pageWidth, selector ? root.clientHeight : innerHeight, root.scrollHeight, devicePixelRatio);
      for (const top of plan().offsets) {
        check();
        root.scrollTo({ top, behavior: "instant" });
        await wait(160);
      }
      root.scrollTo({ top: 0, behavior: "instant" });
      await Promise.race([document.fonts.ready, wait(1200)]);
      check();
      const { width } = plan();
      const canvas = await html2canvas(root, {
        scale: width / pageWidth, width: pageWidth, height: root.scrollHeight,
        onclone: (doc, element) => {
          // html2canvas clips both axes even for overflow-x: clip on a
          // viewport-height document. Only relax the cloned page boundary.
          if (!selector) {
            for (const node of [doc.documentElement, doc.body]) {
              if (node.clientHeight < root.scrollHeight) node.style.setProperty("overflow", "visible", "important");
            }
            return;
          }
          element.style.setProperty("height", root.scrollHeight + "px", "important");
          element.style.setProperty("max-height", "none", "important");
          element.style.setProperty("overflow", "visible", "important");
          element.style.setProperty("flex-shrink", "0", "important");
        },
        useCORS: true, logging: false, imageTimeout: 5000, backgroundColor: null,
      });
      check();
      return canvas.toDataURL("image/webp", .9);
    } finally {
      window.removeEventListener("keydown", cancel, true);
    }
  },
});
