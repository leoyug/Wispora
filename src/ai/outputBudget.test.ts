import { afterEach, expect, it, vi } from "vitest";
import { outputBudget } from "./outputBudget";
import { fetchModelCatalog } from "./modelCatalog";
import { mediaCatalog, mediaCatalogSchema, readsImages } from "./mediaCapabilities";
import { aiRequestOptions } from "./presets";
import { defaultAiSettings } from "./config";
import { defaultPreferences } from "./preferences";
import { OpenAiCompatibleProvider } from "./openAiCompatibleProvider";
import { describeScreenshot } from "./digestMedia";

afterEach(() => vi.unstubAllGlobals());
const target = { ...defaultAiSettings, endpoint: "https://zenmux.ai/api/v1", model: "openai/gpt-6.1-terra", provider: "custom" as const };
const analysis = { kind: "analysis", preferences: defaultPreferences } as const;

it("uses catalog limits only for the matching service and model, without changing vision support", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ data: [
    { id: target.model, max_tokens: 900, context_length: 2048, capabilities: { reasoning: true } },
    { id: "other", top_provider: { max_completion_tokens: 256 }, context_length: -1 },
  ] }));
  const media = mediaCatalogSchema.parse(mediaCatalog(target.endpoint, await fetchModelCatalog(target.endpoint, "")));
  const saved = { ...target, media };
  expect(readsImages(saved)).toBe(true);
  const options = aiRequestOptions(saved);
  expect(options.limits).toMatchObject({ output: 900, context: 2048, reasoning: true });
  expect(aiRequestOptions({ ...saved, model: "other" }).limits?.output).toBe(256);
  expect(aiRequestOptions({ ...saved, endpoint: "https://other.example" }).limits).toBeUndefined();
  const budget = (text: string) => outputBudget({ ...saved, ...options }, analysis, text);
  expect((await budget("short"))?.tokens).toBe(900);
  expect((await budget("字".repeat(1000)))!.tokens).toBeLessThan(600);
  expect(await budget("字".repeat(2000))).toBeNull();
});

it("budgets by enabled fields, issue size, length and batch phase", async () => {
  const base = (await outputBudget(target, analysis, ""))!.tokens;
  expect((await outputBudget(target, { ...analysis, preferences: { ...defaultPreferences, tags: false } }, ""))!.tokens).toBeLessThan(base);
  const budget = async (payload: object, length: "brief" | "rich" = "brief") =>
    (await outputBudget(target, { kind: "digest", payload, length }, "input"))!.tokens;
  const many = { current: Array(20) };
  expect(await budget(many)).toBeGreaterThan(await budget({ current: [1] }));
  expect(await budget(many, "rich")).toBeGreaterThan(await budget(many));
  expect(await budget({ topics: Array(20) })).toBeLessThan(await budget(many));
});

it("rejects even parseable truncated analysis and raises only the next matching request", async () => {
  const cache: Record<string, number> = {};
  vi.stubGlobal("browser", { storage: { session: { get: async () => cache, set: async (v: object) => Object.assign(cache, v) } } });
  const send = vi.fn(async (_url: string, _init: RequestInit) => Response.json({
    choices: [{ finish_reason: "length", message: { content: '{"description":"partial","tags":[]}' } }],
  }));
  vi.stubGlobal("fetch", send);
  const provider = new OpenAiCompatibleProvider({ ...target, apiKey: "" });
  await expect(provider.analyze({ title: "QA", kind: "website", url: "https://example.org", pageText: "", pageExcerpt: "", currentDescription: "", existingTags: [] })).rejects.toThrow("截断");
  expect(send).toHaveBeenCalledTimes(1);
  const sent = JSON.parse(String(send.mock.calls[0]![1].body)).max_tokens;
  expect((await outputBudget(target, analysis, ""))!.tokens).toBe(sent * 2);
  expect((await outputBudget({ ...target, model: "other" }, analysis, ""))!.tokens).toBeLessThan(sent);
});

it("respects the image model ceiling and discards incomplete observations without re-sending", async () => {
  const send = vi.fn(async (_url: string, _init: RequestInit) => Response.json({
    choices: [{ finish_reason: "length", message: { content: "partial" } }],
  }));
  vi.stubGlobal("fetch", send);
  const media = mediaCatalog(target.endpoint, [{ id: target.model, limits: { context: 4096, output: 850 } }]);
  expect(await describeScreenshot({ settings: { ...target, media } }, "data:image/jpeg;base64," + "a".repeat(8000), "zh")).toBeUndefined();
  expect(send).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(send.mock.calls[0]![1].body)).max_completion_tokens).toBe(850);
});

it("uses near-limit reasoning usage for the next screenshot and keeps other tasks independent", async () => {
  const cache: Record<string, number> = {};
  vi.stubGlobal("browser", { storage: { session: { get: async () => cache, set: async (v: object) => Object.assign(cache, v) } } });
  const next = () => outputBudget(target, { kind: "vision", language: "zh" }, "synthetic");
  const first = (await next())!;
  await first.observe("stop", first.tokens - 1);
  expect((await next())!.tokens).toBeGreaterThan(first.tokens);
  expect(Object.values(cache)).toHaveLength(1);
  expect(JSON.stringify(cache)).not.toContain("synthetic");
  expect((await outputBudget({ ...target, endpoint: "https://other.example" }, { kind: "vision", language: "zh" }, "synthetic"))!.tokens).toBe(first.tokens);
});

it("fits the serialized analysis request and preserves evidence from the end of long articles", async () => {
  const text = "开头" + "示例😀".repeat(2000) + "中间" + "示例😀".repeat(2000) + "最终结论";
  const send = vi.fn(async (_url: string, _init: RequestInit) => Response.json({
    choices: [{ finish_reason: "stop", message: { content: '{"description":"QA","tags":[]}' } }],
  }));
  vi.stubGlobal("fetch", send);
  const analyze = async (context?: number, existingTags: string[] = []) => {
    const provider = new OpenAiCompatibleProvider({ ...target, limits: { context }, apiKey: "" });
    await provider.analyze({ title: "QA", kind: "article", url: "https://example.org", pageText: text, pageExcerpt: "", currentDescription: "", existingTags });
    const request = JSON.parse(String(send.mock.calls.at(-1)![1].body));
    return JSON.parse(request.messages[1].content).pageText as string;
  };
  expect(await analyze(1050000)).toBe(text);
  const small = await analyze(4096);
  for (const result of [small, await analyze()]) {
    expect(result.startsWith("开头")).toBe(true);
    expect(result).toContain("中间");
    expect(result.endsWith("最终结论")).toBe(true);
    expect(result.split("[…]")).toHaveLength(3);
    expect(result).not.toMatch(/[\ud800-\udfff]/u);
  }
  expect((await analyze(4096, Array(30).fill("响应式设计"))).length).toBeLessThan(small.length);
  await expect(analyze(100)).rejects.toThrow("上下文");
  expect(send).toHaveBeenCalledTimes(4);
});
