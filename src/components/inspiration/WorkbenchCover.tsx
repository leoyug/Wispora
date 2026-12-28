import type { LibraryItem } from "@/src/domain/inspiration";
import { useGeneralPreferences } from "@/src/lib/generalPreferences";
import { CoverArt } from "./CoverArt";

type Item = Pick<LibraryItem, "id" | "kind" | "title" | "cover" | "pageShot">;

export function WorkbenchCover({ item }: { item: Item }) {
  const { coverSource } = useGeneralPreferences();
  if (item.kind !== "website") return <CoverArt item={item} />;
  const { cover, pageShot } = item;
  // Older manually captured viewport images live on the cover itself.
  const local = cover.source === "screenshot" || cover.source === "default" ? cover.blob : undefined;
  const screenshot = coverSource === "screenshot";
  const shot = pageShot?.preview ?? local;
  const original = cover.blob && !local ? cover.blob : cover.ogImage ?? cover.image;
  const asset = screenshot ? shot : original;
  return <CoverArt screenshot={screenshot} item={{ ...item, cover: { ...cover,
    image: typeof asset === "string" ? asset : undefined,
    blob: typeof asset === "string" ? undefined : asset,
  } }} />;
}
