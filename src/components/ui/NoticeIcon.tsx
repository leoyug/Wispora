import { useLayoutEffect, useState } from "react";
import type CircleCheck from "kubai-icons-react/line/icons/circle-check";
import { prefersReducedMotion } from "@/src/lib/reducedMotion";

// Mount once per status. Kubai owns the entire animation.
export function NoticeIcon({ icon: Icon, size = 18 }: { icon: typeof CircleCheck; size?: number }) {
  const [play, setPlay] = useState(false);
  useLayoutEffect(() => {
    if (prefersReducedMotion()) return;
    const frame = requestAnimationFrame(() => setPlay(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return <Icon trigger="none" hover={play} size={size} focusable="false" aria-hidden="true" />;
}
