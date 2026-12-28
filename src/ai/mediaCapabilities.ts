import { z } from "zod";
import type { AiSettings, AiModelOption } from "./types";

const ids = z.array(z.string().min(1).max(256)).max(4096);
export const mediaCatalogSchema = z.object({
  endpoint: z.string(), vision: ids, images: ids,
  textOnlyCatalog: z.boolean().optional(),
  limits: z.array(z.object({
    id: z.string().min(1).max(256),
    context: z.number().int().positive().optional(),
    output: z.number().int().positive().optional(),
    reasoning: z.boolean().optional(),
  })).max(4096).optional(),
});

export function mediaCatalog(endpoint: string, models: AiModelOption[]) {
  const advertised = models.filter(m => m.input && m.output);
  const limits = models.flatMap(m => m.limits ? [{ id: m.id, ...m.limits }] : []).slice(0, 4096);
  if (!advertised.length && !limits.length) return undefined;
  return {
    ...(limits.length ? { limits } : {}),
    ...(!advertised.length ? { textOnlyCatalog: true } : {}),
    endpoint: endpoint.replace(/\/$/, ""),
    vision: advertised.filter(m => m.input!.includes("image") && m.output!.includes("text")).map(m => m.id),
    images: advertised.filter(m => m.input!.includes("text") && m.output!.includes("image")).map(m => m.id),
  };
}

function catalog(s: AiSettings) {
  return s.media?.endpoint === s.endpoint && !s.media.textOnlyCatalog ? s.media : undefined;
}
export function imageModels(s: AiSettings): string[] {
  const saved = catalog(s);
  if (saved) return saved.images;
  // Both paths use the configured origin. Never substitute another service for media.
  if (isZenMux(s)) return ["openai/gpt-image-2.5-flare", "openai/gpt-image-2.5-sunburst"];
  if (/^https:\/\/api\.openai\.com\/v1(?:\/chat\/completions)?\/?$/.test(s.endpoint))
    return ["gpt-image-2.5-flare", "gpt-image-2.5-sunburst"];
  return [];
}
export function isZenMux(s: AiSettings) {
  return /^https:\/\/zenmux\.ai\/api\/v1(?:\/chat\/completions)?\/?$/.test(s.endpoint);
}
export function readsImages(s: AiSettings) {
  const saved = catalog(s);
  if (saved) return saved.vision.includes(s.model);
  // Presets are only a fallback for connections without modality metadata.
  if (/^https:\/\/api\.deepseek\.com(?:\/v1)?\/?$/.test(s.endpoint))
    return ["deepseek-flash", "deepseek-v4-flash", "deepseek-v4-flash-vision-exp"].includes(s.model);
  return /^(?:openai\/)?gpt-(?:4\.1(?:-mini|-nano)?(?:-2025-04-14)?|5\.4(?:-2026-03-05|-mini(?:-2026-03-17)?)?|5\.6-(?:terra|luna|sol)|6\.1-terra)$/.test(s.model);
}
