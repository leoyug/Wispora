import type { Tag, SavedItemKind, SnapshotCompleteness } from "@/src/domain/inspiration";
import type { AiSettings } from "@/src/ai/types";

export interface PageCapture {
  url: string;
  baseUrl?: string;
  canonicalUrl?: string;
  title: string;
  articleTitle?: string;
  documentTitle?: string;
  description: string;
  siteName?: string;
  byline?: string;
  authors?: {name:string;url?:string}[];
  excerpt?: string;
  cleanText: string;
  cleanHtml: string;
  completeness: SnapshotCompleteness;
  ogImage?: string;
  articleCover?: string;
  favicon?: string;
}

export interface CaptureContext {
  tags: Tag[];
  matches: Array<{ id: string; kind: SavedItemKind; description: string; tags: string[] }>;
}

export type ExtensionRequest =
  | { type: "dashboard:open"; itemId?: string }
  | { type: "capture:context" }
  | { type: "capture:current"; url: string; itemId?: string; fullPage?: boolean; kind: SavedItemKind; description?: string; tags?: string[] }
  | { type: "capture:retry-shot"; itemId: string; url: string }
  | { type: "capture:retry"; fullPage?: boolean; itemId: string }
  | { type: "capture:remote"; itemId: string; url: string; permissionPattern: string; refreshArticleCover?: boolean }
  | { type: "capture:remote-batch"; items: Array<{ itemId: string; url: string; permissionPattern: string }> }
  | { type: "ai:digest:sync" }
  | { type: "ai:digest:retry"; id: string }
  | { type: "ai:digest:preview"; confirmation: string }
  | { type: "ai:config:get" }
  | { type: "ai:config:save"; settings: AiSettings & { apiKey?: string } }
  | { type: "ai:models:list"; settings: AiSettings & { apiKey?: string } }
  | { type: "ai:preview"; settings: AiSettings & { apiKey?: string } }
  | { type: "ai:config:test"; settings: AiSettings & { apiKey?: string } }
  | { type: "ai:process" }
  | { type: "ai:translate:cancel"; jobId: string }
  | import("@/src/ai/translation").TranslationRequest
  | { type: "ai:retry"; itemId: string }
  | { type: "ai:retry-failed" }
  | { type: "ai:tasks:summary" };

export type PageShotStatus = "saved" | "cancelled" | "hidden" | "changed" | "too-long" | "busy" | "permission" | "failed";

export type CaptureResponse =
  | { ok: true; pageShotStatus?: PageShotStatus; created: boolean; itemId: string; title: string; completeness: SnapshotCompleteness; coverUpdated?: boolean; joinedCollectionIds?: string[] }
  | { ok: false; itemId?: string; error: string };
