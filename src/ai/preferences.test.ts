import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultPreferences, organizationScope, permits, sample, validatePreferences, type Preferences } from "./preferences";
import { aiProviderPresets, aiRequestOptions } from "./presets";
import { OpenAiCompatibleProvider } from "./openAiCompatibleProvider";
import { validateEndpoint } from "./config";

afterEach(() => vi.unstubAllGlobals());
function provider(options: Partial<Preferences> = {}, id: keyof typeof aiProviderPresets = "openai") {
  const { endpoint, model } = aiProviderPresets[id];
  return new OpenAiCompatibleProvider({ endpoint, model, apiKey: id === "ollama" ? "" : "fake",
    preferences: { ...defaultPreferences, ...options }, ...aiRequestOptions({ provider: id, model }) });
}
function mock(tags = ["React", "UI", "Grid"]) {
  const content = JSON.stringify({ description: "Example", tags });
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ choices: [{ message: { content } }] }));
  vi.stubGlobal("fetch", fetchMock);
  return () => JSON.parse(String(fetchMock.mock.calls[0]![1].body));
}

describe("AI organization settings", () => {
  it("only offers fields that AI can actually update", () => {
    const item = { description: "Edited", descriptionSource: "user" as const, tagsEditedAt: 1 };
    expect(organizationScope(defaultPreferences, item)).toEqual({ description: false, tags: false });
    expect(organizationScope(defaultPreferences, { description: "Page" })).toEqual({ description: false, tags: true });
    expect(organizationScope({ ...defaultPreferences, tags: false }, { description: "" }))
      .toEqual({ description: true, tags: false });
  });
  it.each(["ollama", "claude", "glm", "siliconflow", "minimax", "doubao"] as const)("uses the %s preset for real analysis payloads", async (id) => {
    const body = mock();
    await provider({}, id).analyze(sample);
    expect(fetch).toHaveBeenCalledWith(aiProviderPresets[id].endpoint + "/chat/completions", expect.objectContaining({ redirect: "error" }));
    if (id === "claude") expect(body().response_format.json_schema.strict).toBe(true);
    else if (id === "minimax") expect(body()).not.toHaveProperty("response_format");
    else expect(body().response_format.type).toBe("json_object");
    if (id === "ollama") expect(fetch).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ headers: { "Content-Type": "application/json" } }));
  });
  it("does not send excluded subdomains, original URLs, or excluded types", async () => {
    mock();
    const p = { ...defaultPreferences, excluded: "Example.COM.， internal.test" };
    expect(permits(p, { ...sample, url: "https://notexample.com" })).toBe(true);
    expect(permits(p, { ...sample, url: "https://public.test", originalUrl: "https://internal.test" })).toBe(false);
    await expect(provider(p).analyze({ ...sample, url: "https://docs.example.com/a" })).rejects.toThrow("排除");
    await expect(provider({ kinds: ["article"] }).analyze(sample)).rejects.toThrow("排除");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("omits both snapshot fields and tag context, discards disabled tags", async () => {
    const body = mock();
    const result = await provider({ tags: false, body: false, language: "en-US", length: "short", instructions: "Focus on UI" }).analyze(sample);
    expect(result).toEqual({ description: "Example", tags: [] });
    expect(JSON.parse(body().messages[1].content)).toEqual({ url: sample.url, title: sample.title, kind: sample.kind, currentDescription: sample.currentDescription });
    expect(body().messages[0].content).toContain("Focus on UI");
    expect(body().messages[0].content).toContain("natural English");
    expect(body().messages[0].content).toContain("30 字");
  });
  it("accepts a single relevant tag and ignores unwanted descriptions", async () => {
    const body = mock(["One"]);
    const result = await provider({ reuse: false, description: false, language: "original" }).analyze(sample);
    expect(result).toEqual({ description: "", tags: ["One"] });
    expect(JSON.parse(body().messages[1].content)).not.toHaveProperty("existingTags");
    expect(body().messages[0].content).toContain("不凑数");
  });
  it.each([0, 12])("accepts %i supported tags without a quota", async (size) => {
    const tags = Array.from({ length: size }, (_, i) => "tag" + i);
    mock(tags);
    expect((await provider().analyze(sample)).tags).toEqual(tags);
  });
  it("refuses malformed rules and out-of-scope HTTP destinations", () => {
    expect(() => validatePreferences({ ...defaultPreferences, excluded: "https://" })).toThrow();
    expect(() => validatePreferences({ ...defaultPreferences, description: false, tags: false })).toThrow();
    for (const endpoint of ["http://localhost.example.org:11434/v1", "http://127.0.0.1:1234/v1", "http://localhost:11434/private", "https://example.org/v1"]) {
      expect(() => validateEndpoint({ provider: "ollama", endpoint })).toThrow();
    }
    expect(() => validateEndpoint({ provider: "custom", endpoint: "http://localhost:11434/v1" })).toThrow();
  });
});
