import { tf } from "@/src/i18n/ui";
import type { LibraryItem } from "@/src/domain/inspiration";
import { cn } from "@/src/lib/cn";
import { useEffect, useState } from "react";

const fallbackCoverCount = 34;
const typographicCoverNumber = 28;

function getFallbackCoverNumber(id: string) {
  // FNV-1a keeps the background stable when the title or interface language changes.
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  }
  return (hash >>> 0) % fallbackCoverCount + 1;
}

export function CoverArt({ item, large = false, fit = "cover", eager = false, onUnavailable }: { item: Pick<LibraryItem, "id" | "title" | "cover">; large?: boolean; fit?: "cover" | "contain"; eager?: boolean; onUnavailable?: () => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [blobUrl, setBlobUrl] = useState<string>();
  useEffect(() => {
    setImageFailed(false);
    setLoadAttempt(0);
    if (!item.cover.blob) { setBlobUrl(undefined); return; }
    const nextUrl = URL.createObjectURL(item.cover.blob);
    setBlobUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [item.cover.blob, item.cover.image]);

  const image = item.cover.image ?? blobUrl;
  const loading = large || eager ? "eager" : "lazy";
  if (image && !imageFailed) {
    return <img key={`${image}:${loadAttempt}`} className={cn("cover-image", large && "cover-large", fit === "contain" && "cover-contain")} src={image} alt={tf("{title} 封面", { title: item.title })} loading={loading} decoding="async" onError={() => { if (loadAttempt === 0) setLoadAttempt(1); else { setImageFailed(true); onUnavailable?.(); } }} />;
  }
  const coverNumber = getFallbackCoverNumber(item.id);
  const background = `/assets/covers/gradient-wall/${String(coverNumber).padStart(2, "0")}.webp`;
  return (
    <div
      className={cn("cover-art", large && "cover-large")}
      aria-label={tf("{title} 的封面占位预览", { title: item.title })}
      role="img"
    >
      <img className="cover-art-background" src={background} alt="" loading={loading} decoding="async" />
      {coverNumber === typographicCoverNumber ? (
        <div className="cover-art-type-texture" aria-hidden="true">
          <div>{item.title}</div>
          <div>{item.title}</div>
          <div>{item.title}</div>
        </div>
      ) : null}
      <span className="cover-art-title" dir="auto">{item.title}</span>
    </div>
  );
}
