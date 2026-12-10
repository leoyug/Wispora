import { withRequestedHostPermissions } from "@/src/ai/hostPermissions";
import type { CaptureResponse, ExtensionRequest } from "@/src/capture/types";
import { inspirationRepository, type ImportSavedItemsResult } from "@/src/db/repository";
import type { SavedItemKind } from "@/src/domain/inspiration";

export function capturePermissionPattern(value: string) {
  const url = new URL(value);
  return `${url.protocol}//${url.hostname}/*`;
}

export async function importSavedUrls(kind: SavedItemKind, urls: string[], enrichMetadata: boolean, collectionId?: string): Promise<ImportSavedItemsResult & { mergedInCollection?: number }> {
  const origins = enrichMetadata ? [...new Set(urls.map(capturePermissionPattern))] : [];
  return withRequestedHostPermissions(origins, async (granted) => {
    const result = await inspirationRepository.importUrls(kind, urls, collectionId);
    if (!granted || !result.addedItems.length) return result;
    const items = result.addedItems.map(({ id, url }) => ({
      itemId: id, url, permissionPattern: capturePermissionPattern(url),
    }));
    const captures: CaptureResponse[] = await browser.runtime.sendMessage({
      type: "capture:remote-batch", items,
    } satisfies ExtensionRequest);
    const addedItems = result.addedItems.filter(({ id }, index) => {
      const capture = captures[index];
      return !capture?.ok || capture.itemId === id;
    });
    const merged = result.added - addedItems.length;
    return { ...result, addedItems, added: addedItems.length, skipped: result.skipped + (collectionId ? 0 : merged), ...(collectionId && merged ? { mergedInCollection: merged } : {}) };
  });
}
