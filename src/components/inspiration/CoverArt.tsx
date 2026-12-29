import { useViewportImage } from "./useViewportImage";
import { tf } from "@/src/i18n/ui";
import type { LibraryItem } from "@/src/domain/inspiration";
import { cn } from "@/src/lib/cn";
import { useLayoutEffect, useState } from "react";

// A card and its detail share the same decoded local resource until the last
// consumer unmounts. Never keep user images in a permanent URL cache.
const localImages = new WeakMap<Blob, { url: string; users: number }>();

export function useLocalImage(blob?: Blob) {
  const [current, setCurrent] = useState<{ blob: Blob; url: string }>();
  useLayoutEffect(() => {
    if (!blob) {
      setCurrent(undefined);
      return;
    }
    const entry = localImages.get(blob) ?? { url: URL.createObjectURL(blob), users: 0 };
    localImages.set(blob, entry);
    entry.users++;
    setCurrent({ blob, url: entry.url });
    return () => {
      if (--entry.users === 0) {
        localImages.delete(blob);
        URL.revokeObjectURL(entry.url);
      }
    };
  }, [blob]);
  return current?.blob === blob ? current?.url : undefined;
}

function revealCover({ currentTarget }: React.SyntheticEvent<HTMLImageElement>) {
  currentTarget.dataset.coverReady = "";
}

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

export function CoverArt({ item, large = false, fit = "cover", eager = false, screenshot = false, previewWidth = 800, onUnavailable }: { item: Pick<LibraryItem, "id" | "title" | "cover">; large?: boolean; fit?: "cover" | "contain"; eager?: boolean; screenshot?: boolean; previewWidth?: number; onUnavailable?: () => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const fileId = item.cover.blob ? undefined : item.cover.fileId;
  const local = useViewportImage(fileId, large ? "original" : screenshot ? "shot" : "cover", previewWidth);
  const blobUrl = useLocalImage(item.cover.blob ?? local.blob);
  useLayoutEffect(() => {
    if (local.failed) { setImageFailed(true); onUnavailable?.(); }
  }, [local.failed]);
  useLayoutEffect(() => {
    setImageFailed(false);
    setLoadAttempt(0);
  }, [item.cover.blob, item.cover.image, fileId]);

  const image = fileId ? blobUrl : item.cover.image ?? blobUrl;
  const loading = large || eager ? "eager" : "lazy";
  if ((image || fileId) && !imageFailed) {
    return <img ref={fileId ? local.ref : undefined} key={`${fileId ?? image}:${loadAttempt}`} className={cn("cover-image", screenshot && "cover-screenshot", large && "cover-large", fit === "contain" && "cover-contain")} src={image} onLoad={revealCover} alt={image ? tf("{title} 封面", { title: item.title }) : ""} loading={loading} fetchPriority={large ? "high" : "auto"} decoding={large ? "auto" : "async"} onError={() => { if (loadAttempt === 0) setLoadAttempt(1); else { setImageFailed(true); onUnavailable?.(); } }} />;
  }
  const coverNumber = getFallbackCoverNumber(item.id);
  const background = `/assets/covers/gradient-wall/${String(coverNumber).padStart(2, "0")}.webp`;
  return (
    <div
      className={cn("cover-art", large && "cover-large")}
      aria-label={tf("{title} 的封面占位预览", { title: item.title })}
      role="img"
    >
      <img key={background} className="cover-art-background" src={background} onLoad={revealCover} alt="" loading={loading} decoding="async" />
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
