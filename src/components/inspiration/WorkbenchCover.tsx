import type { LibraryItem } from "@/src/domain/inspiration";
import { useGeneralPreferences } from "@/src/lib/generalPreferences";
import { CoverArt } from "./CoverArt";

type Item = Pick<LibraryItem, "id" | "kind" | "title" | "cover" | "pageShot" | "localShot">;

export function WorkbenchCover({ item, width = 800 }: { item: Item; width?: number }) {
  const { coverSource } = useGeneralPreferences();
  if (item.kind !== "website") return <CoverArt item={item} previewWidth={width} />;
  const { cover, pageShot } = item;
  const local = cover.source === "screenshot" || cover.source === "default";
  const screenshot = coverSource === "screenshot";
  const fileId = screenshot ? item.localShot?.id ?? (!pageShot && local ? cover.fileId : undefined)
    : !local ? cover.fileId : undefined;
  const blob = screenshot ? pageShot?.preview ?? (local ? cover.blob : undefined)
    : !local ? cover.blob : undefined;
  const image = screenshot || fileId || blob ? undefined : cover.ogImage ?? cover.image;
  return <CoverArt screenshot={screenshot} previewWidth={width}
    item={{ ...item, cover: { ...cover, image, fileId, blob } }} />;
}
