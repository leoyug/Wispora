import "fake-indexeddb/auto";
import { afterEach, expect, it, vi } from "vitest";
import { defaultPreferences } from "./preferences";
import { serviceKey, sourceKey, splitArticle, type TranslationRequest } from "./translation";
import { translateNext } from "./translationRunner";
import { getProviderCredentials } from "./config";
import type { AiSettings } from "./types";

vi.mock("./config", async original => ({
  ...await original<typeof import("./config")>(), getProviderCredentials: vi.fn(),
}));
vi.mock("@/src/db/repository", async original => {
  const module = await original<typeof import("@/src/db/repository")>();
  const { WisporaDatabase } = await import("@/src/db/database");
  return { ...module, inspirationRepository: new module.InspirationRepository(new WisporaDatabase(crypto.randomUUID())) };
});
import { inspirationRepository as repo } from "@/src/db/repository";

const url = "https://example.org/article";
const response = (text: string, reason = "stop") => Response.json({
  choices: [{ finish_reason: reason, message: { content: text } }],
});
async function setup() {
  const settings: AiSettings = { model: "demo", endpoint: "https://example.org/v1", provider: "openai",
    enabled: false, apiKeyStorage: "session", preferences: { ...defaultPreferences } };
  const fetcher = vi.fn();
  const contains = vi.fn().mockResolvedValue(true);
  vi.stubGlobal("fetch", fetcher);
  vi.stubGlobal("browser", { permissions: { contains } });
  vi.mocked(getProviderCredentials).mockResolvedValue({ settings, apiKey: "mock" });
  const link = url + "/" + crypto.randomUUID();
  const { item } = await repo.createSavedItem({ kind: "article", url: link });
  await repo.completeCapture(item.id, { title: "Title", description: "Private notes", url: link, canonicalUrl: link,
    cleanHtml: "<p>" + "A".repeat(1100) + "</p><pre><code>private()</code></pre><p>" + "B".repeat(500) + "</p>", cleanText: "A".repeat(1100) + "\n" + "B".repeat(500), completeness: "complete" });
  const snapshot = (await repo.getSnapshot(item.id))!;
  const request: TranslationRequest = { type: "ai:translate", itemId: item.id, language: "ja",
    source: await sourceKey(snapshot), service: await serviceKey(settings) };
  return { fetcher, contains, settings, snapshot, request };
}
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("splits paragraphs and preserves Unicode and long unbroken runs", () => {
  const text = "中".repeat(7) + "🌿" + "文".repeat(50);
  const parts = splitArticle(text, 8);
  expect(parts.join("")).toBe(text);
  expect(parts.some(p => p.endsWith("\ud83c"))).toBe(false);
  expect(splitArticle("abcdefg\nhij", 9)).toEqual(["abcdefg", "hij"]);
  expect(() => splitArticle("test", 0)).toThrow();
});

it("persists successful chunks, rejects truncation, resumes once and preserves original fields", async () => {
  const { fetcher, request, snapshot } = await setup();
  fetcher.mockResolvedValueOnce(response('["題","first"]')).mockResolvedValueOnce(response("bad", "length"))
    .mockResolvedValueOnce(response('["second"]'));
  expect(await translateNext(request)).toEqual({ done: 1, total: 2 });
  expect(fetcher.mock.calls[0]?.[1].body).not.toContain("Private notes");
  expect(fetcher.mock.calls[0]?.[1].body).not.toContain("private()");
  await expect(translateNext(request)).rejects.toThrow();
  expect((await repo.getSnapshot(request.itemId))?.translation?.parts).toEqual(['["題","first"]']);
  expect(await translateNext(request)).toEqual({ done: 2, total: 2 });
  await translateNext(request);
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(await repo.getSnapshot(request.itemId)).toMatchObject({ ...snapshot, translation: { parts: ['["題","first"]', '["second"]'] } });
  await expect(repo.saveTranslation(snapshot, { ...request, total: 1, parts: ["stale"] })).rejects.toThrow();
});

it("blocks stale approvals, excluded sites, disabled body and revoked host access", async () => {
  const { request, settings, contains, fetcher } = await setup();
  await expect(translateNext({ ...request, service: "changed" })).rejects.toThrow();
  await expect(translateNext({ ...request, source: "changed" })).rejects.toThrow();
  settings.preferences!.body = false;
  await expect(translateNext(request)).rejects.toThrow();
  settings.preferences!.body = true;
  settings.preferences!.excluded = "example.org";
  await expect(translateNext(request)).rejects.toThrow();
  settings.preferences!.excluded = "";
  contains.mockResolvedValue(false);
  await expect(translateNext(request)).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
});

it("drops a response after permission is revoked during a request", async () => {
  const { request, contains, fetcher } = await setup();
  contains.mockResolvedValueOnce(true).mockResolvedValue(false);
  fetcher.mockResolvedValue(response('["題","forbidden"]'));
  await expect(translateNext(request)).rejects.toThrow();
  expect((await repo.getSnapshot(request.itemId))?.translation?.parts).toEqual([]);
});

it("retries only the invalid entry and leaves a usable translation after failed replacement", async () => {
  const { fetcher, request } = await setup();
  fetcher.mockResolvedValueOnce(response('["題","wrong 42"]'))
    .mockResolvedValueOnce(response('["first"]')).mockResolvedValueOnce(response('["second"]'));
  await translateNext(request);
  const retry = JSON.parse(fetcher.mock.calls[1]![1].body);
  expect(JSON.parse(retry.messages.at(-1).content)).toEqual(["A".repeat(1100)]);
  await translateNext(request);
  const old = (await repo.getSnapshot(request.itemId))!;
  fetcher.mockRejectedValueOnce(new Error("offline"));
  await expect(translateNext({...request,restart:true})).rejects.toThrow("offline");
  const saved = (await repo.getSnapshot(request.itemId))!;
  expect(saved.translation?.previous).toEqual(old.translation);
  await expect(repo.saveTranslation(old,undefined)).rejects.toThrow();
  await repo.saveTranslation(saved,undefined);
  expect((await repo.getSnapshot(request.itemId))?.translation).toBeUndefined();
});

it("prioritizes the viewport, shows partial prose offline and resumes without resending it", async () => {
  const { translatedArticle, completedTranslation } = await import("./articleLayout");
  const { fetcher, request, snapshot } = await setup();
  request.visibleBlock = 2;
  fetcher.mockResolvedValueOnce(response('["末段"]')).mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(response('["标题","首段"]'));
  expect(await translateNext(request)).toEqual({ done: 1, total: 2 });
  const first = JSON.parse(fetcher.mock.calls[0]![1].body);
  expect(JSON.parse(first.messages.at(-1).content)).toEqual(["B".repeat(500)]);
  await expect(translateNext(request)).rejects.toThrow("offline");
  const saved = (await repo.getSnapshot(request.itemId))!;
  expect(completedTranslation(saved)).toBeUndefined();
  expect(translatedArticle(saved, true)?.html).toBe(snapshot.cleanHtml.replace("B".repeat(500), "末段"));
  expect(await translateNext(request)).toEqual({ done: 2, total: 2 });
  const complete = (await repo.getSnapshot(request.itemId))!;
  expect(translatedArticle(complete)?.html).toBe("<p>首段</p><pre><code>private()</code></pre><p>末段</p>");
  expect(complete.translation?.pending).toBeUndefined();
  expect(fetcher).toHaveBeenCalledTimes(3);
});

it("aborts a pending batch without retrying or overwriting its checkpoint", async () => {
  const { fetcher, request } = await setup();
  const controller = new AbortController();
  fetcher.mockImplementationOnce((_url, init) => {
    controller.abort();
    expect(init.signal.aborted).toBe(true);
    return response("[]");
  });
  await expect(translateNext(request, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect((await repo.getSnapshot(request.itemId))?.translation?.parts).toEqual([]);
});

it("keeps the last complete translation usable during an out-of-order replacement", async () => {
  const { translatedArticle } = await import("./articleLayout");
  const { fetcher, request } = await setup();
  fetcher.mockResolvedValueOnce(response('["标题","旧首段"]')).mockResolvedValueOnce(response('["旧末段"]'))
    .mockResolvedValueOnce(response('["新末段"]')).mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(response('["新标题","新首段"]'));
  await translateNext(request);
  await translateNext(request);
  await translateNext({ ...request, visibleBlock: 2, restart: true });
  await expect(translateNext(request)).rejects.toThrow("offline");
  const preview = async () => translatedArticle((await repo.getSnapshot(request.itemId))!, true)?.html;
  expect(await preview()).toContain("旧末段");
  await translateNext(request);
  expect(await preview()).toContain("新末段");
  expect(fetcher).toHaveBeenCalledTimes(5);
});
