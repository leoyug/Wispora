import type { CoverData } from "./inspiration";

// The long screenshot is stored separately. Selecting it needn't replace an uploaded file.
export function websiteSource(cover: CoverData) {
  return cover.websiteSource ?? cover.source ??
    (cover.blob || cover.fileId ? "upload" : "default");
}

export function prefersShot(cover: CoverData, globalShot: boolean) {
  const source = websiteSource(cover);
  return source === "default" ? globalShot : source === "screenshot";
}

export function websiteImage(cover: CoverData): CoverData {
  if (websiteSource(cover) === "upload" || (cover.source === "screenshot" && !cover.websiteSource)) return { ...cover, image: undefined };
  return { ...cover, fileId: undefined, blob: undefined,
    image: cover.source === "og" ? cover.image ?? cover.ogImage : cover.ogImage ?? cover.image };
}
