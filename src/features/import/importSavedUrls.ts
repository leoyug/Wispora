import { withRequestedHostPermissions } from "@/src/ai/hostPermissions";
import type { CaptureResponse, ExtensionRequest } from "@/src/capture/types";
import { inspirationRepository, type ImportSavedItemsResult } from "@/src/db/repository";
import type { BookmarkRecord } from "./bookmarkFiles";
import type { SavedItemKind } from "@/src/domain/inspiration";

export function capturePermissionPattern(value: string) {
  const url = new URL(value);
  return `${url.protocol}//${url.hostname}/*`;
}

export async function importSavedUrls(kind: SavedItemKind, urls: string[], enrichMetadata: boolean, collectionId?: string): Promise<ImportSavedItemsResult> {
  return importWithCapture(urls, enrichMetadata, () => inspirationRepository.importUrls(kind, urls, collectionId), collectionId);
}

export async function importBookmarkRecords(records: BookmarkRecord[], enrich: boolean) {
  const result = await importWithCapture(records.map(record => record.url), enrich, () => inspirationRepository.importBookmarks(records));
  if (result.added && typeof browser !== "undefined") {
    void browser.runtime.sendMessage({ type: "ai:process" } satisfies ExtensionRequest).catch(() => undefined);
  }
  return result;
}

async function importWithCapture(urls: string[], enrichMetadata: boolean, write: () => Promise<ImportSavedItemsResult>, collectionId?: string) {
  const origins = enrichMetadata ? [...new Set(urls.map(capturePermissionPattern))] : [];
  return withRequestedHostPermissions(origins, async (granted) => {
    const result = await write();
    if (!granted || !result.addedItems.length) return result;
    const items = result.addedItems.map(({ id, url }) => ({
      itemId: id, url, permissionPattern: capturePermissionPattern(url),
    }));
    const captures: CaptureResponse[] = await browser.runtime.sendMessage({
      type: "capture:remote-batch", items,
    } satisfies ExtensionRequest);
    return reconcileImport(result, captures, collectionId);
  });
}

export function joinedImportTarget(capture: CaptureResponse, collectionId?: string) {
  return capture.ok && collectionId && capture.joinedCollectionIds?.includes(collectionId)
    ? { id: capture.itemId, title: capture.title }
    : null;
}

export function reconcileImport(result: ImportSavedItemsResult, captures: CaptureResponse[], collectionId?: string): ImportSavedItemsResult {
  const joined = new Set(result.joinedExistingIds);
  let skipped = result.skipped;
  const addedItems = result.addedItems.filter(({ id }, index) => {
    const capture = captures[index];
    if (!capture?.ok || capture.itemId === id) return true;
    // Only a transferred membership belongs to this import. A duplicate was discarded.
    if (joinedImportTarget(capture, collectionId) && !joined.has(capture.itemId)) {
      joined.add(capture.itemId);
    } else {
      skipped++;
    }
    return false;
  });
  return { addedItems, added: addedItems.length, skipped, ...(joined.size ? { joinedExistingIds: [...joined] } : {}) };
}
