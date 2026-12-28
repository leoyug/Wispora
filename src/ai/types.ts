import type { Preferences } from "./preferences";
import { z } from "zod";
import type { SavedItemKind } from "@/src/domain/inspiration";

export const pageAnalysisSchema = z.object({
  description: z.string().trim().max(320),
  tags: z.array(z.string().trim().min(1).max(32)).refine(
    (tags) => new Set(tags.map((tag) => tag.trim().replace(/^#/, "").normalize("NFKC"))).size === tags.length,
    "标签不能重复",
  ),
});

export type PageAnalysis = z.infer<typeof pageAnalysisSchema>;

export interface AiAnalysisInput {
  originalUrl?: string;
  url: string;
  kind: SavedItemKind;
  title: string;
  currentDescription: string;
  pageExcerpt: string;
  pageText: string;
  existingTags: string[];
}

export interface AiProvider {
  analyze(input: AiAnalysisInput): Promise<PageAnalysis>;
}

export type ApiKeyStorage = "local" | "session";
export type AiProviderId = "openai" | "deepseek" | "gemini" | "qwen" | "moonshot" | "openrouter" | "claude" | "glm" | "siliconflow" | "doubao" | "minimax" | "ollama" | "zenmux" | "custom";

export type ModelLimits = { context?: number; output?: number; reasoning?: boolean };

export interface AiSettings {
  media?: { endpoint: string; vision: string[]; images: string[]; textOnlyCatalog?: boolean; limits?: Array<ModelLimits & { id: string }> };
  preferences?: Preferences;
  enabled: boolean;
  provider: AiProviderId;
  endpoint: string;
  model: string;
  apiKeyStorage: ApiKeyStorage;
}

export interface AiSettingsView extends AiSettings {
  hasApiKey: boolean;
}

export interface AiTaskSummary {
  pending: number;
  running: number;
  failed: number;
  complete: number;
}

/** Provider-supplied metadata; only id is sent in generation requests. */
export interface AiModelOption {
  limits?: ModelLimits;
  input?: string[];
  output?: string[];
  id: string;
  name?: string;
}
