import type { LibraryItem } from "@/src/domain/inspiration";

export function sameContent(a: LibraryItem, b: LibraryItem) {
  // Dexie produces fresh objects, including blobs, for each live query.
  // Cover replacements update the item's revision even for same-size files.
  return a.id === b.id && a.updatedAt === b.updatedAt &&
    a.kind === b.kind && a.title === b.title && a.description === b.description &&
    a.descriptionSource === b.descriptionSource && a.siteIcon === b.siteIcon &&
    a.siteIconAutoBackground === b.siteIconAutoBackground && a.siteIconBackgroundOverride === b.siteIconBackgroundOverride &&
    a.isRead === b.isRead && a.isFavorite === b.isFavorite && a.archivedAt === b.archivedAt &&
    a.snapshotId === b.snapshotId && a.tagsEditedAt === b.tagsEditedAt &&
    a.siteHost === b.siteHost && a.url === b.url && a.sourceLabel === b.sourceLabel && a.savedAt === b.savedAt &&
    a.snapshotText === b.snapshotText && a.snapshotStatus === b.snapshotStatus &&
    a.aiError === b.aiError && a.aiAttempts === b.aiAttempts && a.aiStatus === b.aiStatus &&
    a.originalUrl === b.originalUrl && a.canonicalUrl === b.canonicalUrl && a.createdAt === b.createdAt &&
    a.localShot?.id === b.localShot?.id && a.cover.fileId === b.cover.fileId &&
    a.pageShot?.blob.size === b.pageShot?.blob.size && a.pageShot?.preview.size === b.pageShot?.preview.size &&
    a.cover.websiteSource === b.cover.websiteSource && a.cover.source === b.cover.source && a.cover.ogImage === b.cover.ogImage &&
    a.cover.image === b.cover.image && a.cover.blob?.size === b.cover.blob?.size &&
    a.cover.blob?.type === b.cover.blob?.type && a.cover.isUserSelected === b.cover.isUserSelected &&
    a.cover.width === b.cover.width && a.cover.height === b.cover.height &&
    a.cover.label === b.cover.label && a.cover.motif === b.cover.motif &&
    a.cover.background === b.cover.background && a.cover.foreground === b.cover.foreground &&
    a.tagIds.length === b.tagIds.length && a.tagIds.every((id, i) => id === b.tagIds[i]) &&
    a.tags.length === b.tags.length && a.tags.every((tag, i) => tag === b.tags[i]);
}

export function createLibraryProjection() {
  let previous: LibraryItem[] = [];
  return (next: LibraryItem[]) => {
    if (next.length !== previous.length || next.some((item, i) => !sameContent(item, previous[i]!))) previous = next;
    return previous;
  };
}
