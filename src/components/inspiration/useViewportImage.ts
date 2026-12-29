import { useEffect, useState } from "react";
import { requestImage } from "@/src/db/imageService";
import type { Rendition } from "@/src/db/previewCache";

const targets = new Map<Element, (near: boolean) => void>();
let observer: IntersectionObserver | undefined;
function resetObserver() {
  observer?.disconnect();
  const margin = window.innerHeight + "px 0px";
  // scrollMargin includes nested ScrollArea clips in the detail reader.
  const options = "scrollMargin" in IntersectionObserver.prototype
    ? { scrollMargin: margin, rootMargin: "0px" } : { rootMargin: margin };
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) targets.get(entry.target)?.(entry.isIntersecting);
  }, options);
  for (const node of targets.keys()) observer.observe(node);
}
function observe(node: Element, update: (near: boolean) => void) {
  if (!observer) {
    resetObserver();
    window.addEventListener("resize", resetObserver);
  }
  targets.set(node, update);
  observer!.observe(node);
  return () => {
    targets.delete(node);
    observer?.unobserve(node);
    if (!targets.size) {
      observer?.disconnect();
      observer = undefined;
      window.removeEventListener("resize", resetObserver);
    }
  };
}

// Only live consumers own a Blob. Sharing the request also shares useLocalImage's URL.
type Lease = { users: number; controller: AbortController; blob: Promise<Blob> };
const leases = new Map<string, Lease>();

export function useViewportImage(id?: string, kind: Rendition = "cover", width?: number, top?: number, sourceWidth?: number, stripHeight?: number) {
  const [node, ref] = useState<Element | null>(null);
  const [near, setNear] = useState(false);
  const [result, setResult] = useState<{ key: string; blob?: Blob }>();
  const key = [id, kind, width, top, sourceWidth, stripHeight].join(":");
  useEffect(() => {
    if (!id || !node) return;
    // content-visibility may skip laying out the image itself on a return scroll.
    return observe(node.closest(".inspiration-card-shell, .inspiration-list-item") ?? node, setNear);
  }, [!!id, node]);
  useEffect(() => {
    setResult(undefined);
    if (!near || !id) return;
    let lease = leases.get(key);
    if (!lease) {
      const controller = new AbortController();
      lease = { users: 0, controller, blob: requestImage({ id, kind, width, top, sourceWidth, stripHeight }, controller.signal) };
      leases.set(key, lease);
    }
    lease.users++;
    let active = true;
    void lease.blob.then(blob => {
      if (active) setResult({ key, blob });
    }, () => {
      if (active) setResult({ key });
    });
    return () => {
      active = false;
      if (!--lease.users) {
        leases.delete(key);
        lease.controller.abort();
      }
    };
  }, [id, kind, width, top, sourceWidth, stripHeight, key, near]);
  const current = near && result?.key === key ? result : undefined;
  return { ref, blob: current?.blob, failed: !!current && !current.blob };
}
