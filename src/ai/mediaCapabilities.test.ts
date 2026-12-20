import { expect, it, vi, afterEach } from "vitest";
import { mediaCatalog, imageModels, readsImages } from "./mediaCapabilities";
import { defaultAiSettings } from "./config";
import { fetchModelCatalog } from "./modelCatalog";
import { supportsVision } from "./digestMedia";
import { defaultPreferences } from "./preferences";

afterEach(() => vi.unstubAllGlobals());

it("separates image readers and generators, and scopes metadata to its endpoint", async () => {
  const endpoint = "https://example.org/v1";
  vi.stubGlobal("fetch", async () => Response.json({ data: [
    { id: "eye", input_modalities: ["image","text"], output_modalities: ["text"] },
    { id: "paint", architecture: { input_modalities: ["text","image"], output_modalities: ["image"] } },
    { id: "gpt-5.4-mini", input_modalities: ["text"], output_modalities: ["text"] },
  ] }));
  const media = mediaCatalog(endpoint, await fetchModelCatalog(endpoint, ""));
  const s = { ...defaultAiSettings, endpoint, media, model: "eye", preferences: defaultPreferences };
  expect(supportsVision(s)).toBe(true);
  expect(supportsVision({ ...s, preferences: { ...defaultPreferences, body: false } })).toBe(false);
  expect(readsImages({ ...s, model: "paint" })).toBe(false);
  expect(readsImages({ ...s, model: "gpt-5.4-mini" })).toBe(false);
  expect(imageModels(s)).toEqual(["paint"]);
  expect(imageModels({ ...s, endpoint: endpoint + "/other" })).toEqual([]);
  expect(readsImages({ ...s, endpoint: endpoint + "/other" })).toBe(false);
});

it("uses the AI Assistant default for missing preferences but respects an explicit opt-out", () => {
  const legacy = { ...defaultAiSettings, provider: "custom" as const, endpoint: "https://zenmux.ai/api/v1",
    model: "openai/gpt-5.6-terra", preferences: undefined };
  expect(supportsVision(legacy)).toBe(true);
  expect(supportsVision({ ...legacy, preferences: { ...defaultPreferences, body: false } })).toBe(false);
  expect(supportsVision({ ...legacy, model: "unknown" })).toBe(false);
});
