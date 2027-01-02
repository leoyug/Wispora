export const readLaterViewId = "read-later";

export type AiStatus = "complete" | "pending" | "failed";
export type SavedItemKind = "website" | "article" | "follow";
export type LibraryScope = "all" | "unprocessed" | "favorites" | SavedItemKind;
export type DescriptionSource = "user" | "page" | "ai";
export type SnapshotStatus = "pending" | "complete" | "partial" | "failed";
export type SnapshotCompleteness = "complete" | "partial" | "failed";
export type CaptureMethod = "active-tab" | "manual-url" | "import";
export type TaskType = "capture" | "ai";
export type TaskStatus = "pending" | "running" | "failed" | "complete";

export interface DescriptionValue {
  description: string;
  descriptionSource?: DescriptionSource;
}

const descriptionPriority: Record<DescriptionSource, number> = { user: 3, page: 2, ai: 1 };

export function resolveDescription(current: DescriptionValue, candidate: { description: string; source: DescriptionSource }): DescriptionValue {
  const description = candidate.description.trim();
  if (!description) return current;

  const currentPriority = current.descriptionSource
    ? descriptionPriority[current.descriptionSource]
    : current.description.trim() ? descriptionPriority.page : 0;

  return descriptionPriority[candidate.source] >= currentPriority
    ? { description, descriptionSource: candidate.source }
    : current;
}

export interface CoverData {
  background: string;
  foreground: string;
  label: string;
  motif: "type" | "grid" | "orb";
  image?: string;
  blob?: Blob;
  /** Read model only. Resolved when the image approaches the viewport. */
  fileId?: string;
  width?: number;
  height?: number;
  isUserSelected?: boolean;
  websiteSource?: "default" | "screenshot";
  source?: "default" | "og" | "screenshot" | "upload";
  ogImage?: string;
}

/** The durable SavedItem shape stored in IndexedDB. */
export interface SavedItem {
  id: string;
  originalUrl: string;
  canonicalUrl: string;
  siteHost: string;
  title: string;
  description: string;
  descriptionSource?: DescriptionSource;
  cover: CoverData;
  // Stored separately from the cover so a card preference never destroys the original.
  pageShot?: { blob: Blob; preview: Blob; width: number; height: number };
  kind: SavedItemKind;
  tagIds: string[];
  isFavorite: boolean;
  /** A missing value represents unread, including in older local data. */
  isRead?: boolean;
  archivedAt?: number;
  snapshotId?: string;
  snapshotStatus: SnapshotStatus;
  aiStatus: AiStatus;
  /** Once present, later AI runs must not add, remove, or replace tags. */
  tagsEditedAt?: number;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt?: number;
  /** Local merge time for backup counts. Never exported. */
  restoredAt?: number;
  siteIcon?: string;
  /** Set only when local pixel analysis finds a light mark on transparency. */
  siteIconAutoBackground?: "dark";
  /** A user's explicit correction always wins over automatic analysis. */
  siteIconBackgroundOverride?: "light" | "dark";
}

export interface Snapshot {
  translation?: {
    version?: number;
    previous?: Snapshot["translation"];
    model?: string;
    completedAt?: number;
    retained?: number;
    layoutLimit?: number;
    source: string;
    service: string;
    language: string;
    parts: string[];
    // Completed batches beyond the contiguous prefix. Older caches have only parts.
    pending?: Record<number, string>;
    total: number;
  };
  id: string;
  itemId: string;
  capturedAt: number;
  sourceUrl?: string;
  baseUrl?: string;
  title: string;
  byline?: string;
  authors?: {name:string;url?:string}[];
  excerpt?: string;
  cleanText: string;
  cleanHtml: string;
  captureMethod: CaptureMethod;
  completeness: SnapshotCompleteness;
  error?: string;
}

export interface Tag {
  id: string;
  name: string;
  normalizedName: string;
  usageCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface SavedView {
  id: string;
  name: string;
  isSystem: boolean;
  scope: LibraryScope;
  tagIds: string[];
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export const collectionIcons = [
  "layers", "palette", "pen-tool", "lightbulb", "shapes", "image",
  "sparkles", "pencil", "puzzle", "monitor", "smartphone", "code",
  "globe", "terminal", "database", "cpu", "cloud", "link",
  "rocket", "settings", "package", "book-open", "camera", "bookmark",
  "newspaper", "graduation-cap", "music", "film", "headphones", "mic",
  "gamepad", "notebook", "heart", "star", "coffee", "compass",
  "plane", "home", "shopping-bag", "briefcase", "calendar", "leaf",
] as const;
export type CollectionIconName = typeof collectionIcons[number];

/** A manually curated set. Membership is explicit and independent of filters. */
export interface InspirationCollection {
  position?: number;
  pinPosition?: number;
  sidebarIcon?: CollectionIconName;
  manualItems?: boolean;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

/** One saved item appears at most once in a collection, and may belong to many collections. */
export interface CollectionMembership {
  tab?: import("@/src/lib/windowTabs").SavedTab;
  position?: number;
  id: string;
  collectionId: string;
  itemId: string;
  createdAt: number;
}

export interface PersistentTask {
  id: string;
  itemId: string;
  type: TaskType;
  status: TaskStatus;
  attempts: number;
  captureMethod?: CaptureMethod;
  createdAt: number;
  updatedAt: number;
  lastError?: string;
  nextAttemptAt?: number;
}

/** A read model for the Dashboard. Business writes still use ids and repository methods. */
export interface LibraryItem extends SavedItem {
  localShot?: { id: string; type: string; width: number; height: number };
  url: string;
  sourceLabel: string;
  tags: string[];
  savedAt: string;
  snapshotText: string;
  aiError?: string;
  aiAttempts?: number;
}

export interface UpdateSavedItemInput {
  kind?: SavedItemKind;
  title?: string;
  description?: string;
  tags?: string[];
  pageShot?: SavedItem["pageShot"];
  coverBlob?: Blob;
  coverSource?: CoverData["source"];
  coverOgImage?: string;
  descriptionEdited?: boolean;
  siteIconBackground?: "auto" | "light" | "dark";
}

export interface LibrarySavedView extends SavedView {
  tags: string[];
}

export interface CreateSavedItemInput {
  kind: SavedItemKind;
  url: string;
  description?: string;
  tags?: string[];
  title?: string;
  captureMethod?: CaptureMethod;
}

export function isSavedItemProcessed(item: Pick<SavedItem, "descriptionSource" | "tagIds">) {
  return item.descriptionSource === "user" || item.tagIds.length > 0;
}

export function isUnreadArticle(item: Pick<SavedItem, "kind" | "isRead">) {
  return item.kind === "article" && item.isRead !== true;
}

/** Match a legacy saved view's stored scope and tags. Read later is no longer one of these records. */
export function itemMatchesSavedView(item: Pick<SavedItem, "archivedAt" | "kind" | "isFavorite" | "descriptionSource" | "tagIds">, view: Pick<SavedView, "scope" | "tagIds">) {
  if (item.archivedAt) return false;
  const scopeMatches = view.scope === "all"
    || (view.scope === "favorites" ? item.isFavorite : view.scope === "unprocessed" ? !isSavedItemProcessed(item) : item.kind === view.scope);
  return scopeMatches && view.tagIds.every((id) => item.tagIds.includes(id));
}
