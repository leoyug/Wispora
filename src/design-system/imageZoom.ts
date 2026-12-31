export function bindImageZoom(
  origin: HTMLImageElement,
  options: {
    open: string;
    close: string;
    label: string;
    reduce?: () => boolean;
    beforeOpen?: () => void;
  },
) {
  let dispose: (() => void) | undefined;
  origin.dataset.imageZoom = "";
  origin.tabIndex = 0;
  origin.setAttribute("role", "button");
  origin.ariaLabel = options.open + " · " + origin.alt;
  bindImagePress(origin, zoomFigure);
  function reduceReaderMotion() {
    return (
      options.reduce?.() ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.motion === "reduce"
    );
  }
  function bindImagePress(el: HTMLImageElement, activate: () => void) {
    el.draggable = false;
    let press: Animation | null = null,
      pending = false;
    function release() {
      if (!press || pending) return;
      const scale = getComputedStyle(el).scale;
      press.cancel();
      press = null;
      if (!reduceReaderMotion())
        el.animate([{ scale }, { scale: "1" }], {
          duration: 150,
          easing: "ease-out",
        });
    }
    function down() {
      if (press || pending || reduceReaderMotion()) return;
      press = el.animate([{ scale: "1" }, { scale: "0.975" }], {
        duration: 90,
        easing: "ease-out",
        fill: "forwards",
      });
    }
    el.onpointerdown = (e) => {
      if (e.button === 0 && e.isPrimary) down();
    };
    el.onpointercancel = el.onpointerleave = el.onblur = release;
    el.onpointerup = () => setTimeout(release, 0);
    const key = (e: KeyboardEvent) => e.key === "Enter" || e.key === " ";
    el.onkeydown = (e) => {
      if (key(e)) {
        e.preventDefault();
        if (!e.repeat) down();
      }
    };
    el.onkeyup = (e) => {
      if (key(e)) {
        e.preventDefault();
        el.click();
      }
    };
    el.onclick = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (pending) return;
      pending = true;
      const animation = press;
      if (animation) await animation.finished.catch(() => {});
      if (el.isConnected && el.onclick) activate();
      pending = false;
      if (el.closest(".image-zoom-layer")) {
        press?.cancel();
        press = null;
      } else release();
    };
  }

  // Match the origin geometry, timing and easing of the digest EditionReader.
  function zoomFigure() {
    if (document.querySelector(".image-zoom-layer") || !origin.naturalWidth)
      return;
    options.beforeOpen?.();
    const overlay = document.createElement("dialog"),
      img = new Image();
    overlay.className = "image-zoom-layer";
    overlay.ariaLabel = options.label;
    img.src = origin.currentSrc || origin.src;
    img.style.setProperty(
      "--image-ratio",
      String(origin.naturalWidth / origin.naturalHeight),
    );
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    img.ariaLabel = options.close;
    img.alt = origin.alt;
    img.draggable = false;
    overlay.append(img);
    const host = origin.closest<HTMLElement>(".wd-dialog");
    const siblings = host ? Array.from(host.children).filter((node): node is HTMLElement => node instanceof HTMLElement && !node.inert) : [];
    if (host) {
      host.append(overlay);
      siblings.forEach(node => node.inert = true);
      overlay.show();
      overlay.onkeydown = event => {
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
      };
      img.focus({ preventScroll: true });
    } else {
      document.body.append(overlay);
      overlay.showModal();
    }
    let exiting = false;
    function animate(exit: boolean) {
      if (reduceReaderMotion()) return;
      const start = origin.getBoundingClientRect(),
        visible = img.getBoundingClientRect();
      img.getAnimations().forEach((a) => a.cancel());
      const end = img.getBoundingClientRect();
      if (!end.width || !end.height) return;
      const frame = (start: DOMRect) =>
        "translate(" +
        (start.x - end.x + (start.width - end.width) / 2) +
        "px," +
        (start.y - end.y + (start.height - end.height) / 2) +
        "px) scale(" +
        start.width / end.width +
        "," +
        start.height / end.height +
        ")";
      const current = frame(visible),
        transform = frame(start);
      return img.animate(
        exit
          ? [{ transform: current }, { transform }]
          : [{ transform }, { transform: "none" }],
        {
          duration: exit ? 320 : 440,
          easing: exit
            ? "cubic-bezier(.35,0,.2,1)"
            : "cubic-bezier(.2,.85,.25,1.05)",
          fill: "both",
        },
      );
    }
    dispose = finish;
    function finish() {
      if (!overlay.isConnected) return;
      dispose = undefined;
      origin.style.opacity = "";
      siblings.forEach(node => node.inert = false);
      overlay.close();
      overlay.remove();
      if (origin.isConnected) origin.focus({ preventScroll:true });
    }
    function close() {
      if (exiting) return;
      exiting = true;
      const animation = animate(true);
      if (animation) animation.finished.then(finish, finish);
      else finish();
    }
    bindImagePress(img, close);
    overlay.onclick = close;
    overlay.oncancel = (e) => {
      e.preventDefault();
      close();
    };

    origin.style.opacity = "0";
    if (img.complete) animate(false);
    else
      img.onload = () => {
        if (!exiting) animate(false);
      };
    img.onerror = finish;
  }

  return () => {
    origin.onclick =
      origin.onblur =
      origin.onpointerdown =
      origin.onpointercancel =
      origin.onpointerleave =
      origin.onpointerup =
      origin.onkeydown =
      origin.onkeyup =
        null;
    dispose?.();
  };
}
