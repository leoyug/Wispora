import { useEffect } from "react";
import { useLocalImage } from "@/src/components/inspiration/CoverArt";
import { useViewportImage } from "@/src/components/inspiration/useViewportImage";
import { segmentHeight } from "@/src/db/previewCache";
import type { LibraryItem } from "@/src/domain/inspiration";

type Shot = NonNullable<LibraryItem["localShot"]>;
function Strip({ shot, top, unavailable }: { shot: Shot; top: number; unavailable: () => void }) {
  const height = Math.min(segmentHeight, shot.height - top);
  const image = useViewportImage(shot.id, "segment", undefined, top, shot.width, height);
  const url = useLocalImage(image.blob);
  useEffect(() => { if (image.failed) unavailable(); }, [image.failed, unavailable]);
  return <div ref={image.ref} style={{ aspectRatio: shot.width / height }}>
    <img src={url} alt="" decoding="async" style={{ height: "100%" }} onError={unavailable} />
  </div>;
}
export function ShotSegments({ shot, label, unavailable }: { shot: Shot; label: string; unavailable: () => void }) {
  return <div role="img" aria-label={label}>
    {Array.from({ length: Math.ceil(shot.height / segmentHeight) }, (_, index) =>
      <Strip key={index} shot={shot} top={index * segmentHeight} unavailable={unavailable} />)}
  </div>;
}
