import { prefersShot, websiteImage } from "@/src/domain/websiteCover";
import type { LibraryItem } from "@/src/domain/inspiration";
import { useGeneralPreferences } from "@/src/lib/generalPreferences";
import { CoverArt } from "./CoverArt";

type Item = Pick<LibraryItem, "id" | "kind" | "title" | "cover" | "pageShot" | "localShot">;

export function WorkbenchCover({ item, width = 800 }: { item: Item; width?: number }) {
  const { coverSource } = useGeneralPreferences();
  if (item.kind !== "website") return <CoverArt item={item} previewWidth={width} />;
  const { cover, pageShot } = item;
  const local = cover.source === "screenshot" || cover.source === "default";
  const screenshot = prefersShot(cover, coverSource === "screenshot");
  if (!screenshot) return <CoverArt item={{ ...item, cover: websiteImage(cover) }} previewWidth={width} />;
  const fileId = item.localShot?.id ?? (!pageShot && local ? cover.fileId : undefined);
  const blob = pageShot?.preview ?? (local ? cover.blob : undefined);
  return <CoverArt screenshot previewWidth={width}
    item={{ ...item, cover: { ...cover, image: undefined, fileId, blob } }} />;
}
