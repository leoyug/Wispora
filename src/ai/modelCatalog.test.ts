import { digestTarget } from "./digestAccess";
import { digestScheduleKey } from "@/src/features/digest/digestPreferences";
import { defaultDigestOptions } from "@/src/domain/digestOptions";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchModelCatalog, loadConfiguredModels, modelCatalogUrl } from "./modelCatalog";
import { reconcileRemovedAccess, drainUnusedHostPermissions, releaseUnusedHostPermissions, saveAiSettingsWithPermission, withRequestedHostPermissions, withHostPermissionUse } from "./hostPermissions";
import type { AiSettings } from "./types";

const settings: AiSettings = { enabled: false, provider: "openai", endpoint: "https://api.openai.com/v1", model: "", apiKeyStorage: "session" };
function response(data: unknown) { return new Response(JSON.stringify(data), { status: 200 }); }
function browserMock(saved = settings) {
  const origins = new Set<string>();
  const values: Record<string, unknown> = { "wanderland.ai.settings": saved };
  const session: Record<string, unknown> = { "wanderland.ai.sessionApiKey": "saved-secret" };
  const area = (data: Record<string, unknown>) => ({
    get: vi.fn(async () => ({ ...data })),
    set: vi.fn(async (next: Record<string, unknown>) => { Object.assign(data, next); }),
    remove: vi.fn(async (keys: string | string[]) => {
      for (const key of Array.isArray(keys) ? keys : [keys]) delete data[key];
    }),
  });
  const browser = {
    storage: { local: area(values), session: area(session) },
    runtime: {
      connect: vi.fn(() => ({ disconnect: vi.fn() })),
      getManifest: vi.fn(() => ({ host_permissions: ["http://localhost/*"] })),
    },
    permissions: {
      request: vi.fn(async (details: { origins: string[] }) => {
        for (const origin of details.origins) origins.add(origin);
        return true;
      }),
      contains: vi.fn(async (details: { origins: string[] }) => details.origins.every((origin) => origins.has(origin))),
      getAll: vi.fn(async () => ({ origins: ["http://localhost/*", ...origins] })),
      remove: vi.fn(async (details: { origins: string[] }) => {
        for (const origin of details.origins) origins.delete(origin);
        return true;
      }),
    },
  };
  vi.stubGlobal("browser", browser);
  return browser;
}
function listModels(input: AiSettings & { apiKey?: string }) {
  const origin = `https://${new URL(input.endpoint).hostname}/*`;
  return withRequestedHostPermissions([origin], () => loadConfiguredModels(input));
}

afterEach(() => vi.unstubAllGlobals());

describe("model catalog", () => {
  it("normalizes base and full completion URLs without leaking query parameters", () => {
    expect(modelCatalogUrl("https://api.openai.com/v1/")).toBe("https://api.openai.com/v1/models");
    expect(modelCatalogUrl("https://example.com/v1/chat/completions?unused=1#fragment")).toBe("https://example.com/v1/models");
    expect(modelCatalogUrl("https://generativelanguage.googleapis.com/v1beta/openai")).toBe("https://generativelanguage.googleapis.com/v1beta/openai/models");
  });
  it("fetches and deduplicates newly released models, newest first, without a generation request", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ data: [{ id: "gpt-4.1-mini", created: 1 }, { id: "gpt-6.1-terra", created: 3 }, { id: "gpt-6.1-terra", created: 3 }, { id: "gpt-5.4", created: 2 }, { id: "" }, null] }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchModelCatalog(settings.endpoint, "secret")).toEqual([{ id: "gpt-6.1-terra" }, { id: "gpt-5.4" }, { id: "gpt-4.1-mini" }]);
    expect(fetchMock).toHaveBeenCalledWith(`${settings.endpoint}/models`, expect.objectContaining({ headers: { Authorization: "Bearer secret" }, redirect: "error" }));
    expect(fetchMock.mock.calls[0]![1]).not.toHaveProperty("body");
  });
  it("preserves provider display names, including updated versions behind a stable ID", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ data: [
      { id: "deepseek-flash", name: "DeepSeek-V4.1-Flash-1017" },
      { id: "deepseek-flash" },
      { id: "new-model", name: "  Provider New Model  " },
      { id: "unnamed-model", name: " " },
    ] })));
    const models = await fetchModelCatalog(settings.endpoint, "secret");
    expect(models).toEqual(expect.arrayContaining([
      { id: "deepseek-flash", name: "DeepSeek-V4.1-Flash-1017" },
      { id: "new-model", name: "Provider New Model" },
      { id: "unnamed-model" },
    ]));
    expect(models).toHaveLength(3);
  });
  it.each([{ data: [] }, { models: [{ name: "some-model" }] }, null])("rejects empty or unsupported catalogs: %j", async (body) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(body)));
    await expect(fetchModelCatalog(settings.endpoint, "secret")).rejects.toThrow(/模型/);
  });
  it("redacts keys in provider errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("invalid real-secret", { status: 401 })));
    await expect(fetchModelCatalog(settings.endpoint, "real-secret")).rejects.toThrow("获取模型失败（401）：invalid [REDACTED]");
  });
  it("times out a stalled model listing", async () => {
    vi.stubGlobal("fetch", vi.fn((_url, init: RequestInit) => new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))))));
    await expect(fetchModelCatalog(settings.endpoint, "secret", 5)).rejects.toThrow("获取模型超时");
  });
  it("uses an unsaved key and an empty model without persisting either, then revokes temporary permission", async () => {
    const browser = browserMock();
    const fetchMock = vi.fn().mockResolvedValue(response({ data: [{ id: "new-model" }] }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await listModels({ ...settings, apiKey: "temporary-secret" })).toEqual([{ id: "new-model" }]);
    expect(fetchMock.mock.calls[0]![1].headers.Authorization).toBe("Bearer temporary-secret");
    expect(browser.storage.local.set).not.toHaveBeenCalled();
    expect(browser.storage.session.set).not.toHaveBeenCalled();
    expect(browser.permissions.remove).toHaveBeenCalledWith({ origins: ["https://api.openai.com/*"] });
  });
  it("preserves the active saved provider's grant and uses its saved key", async () => {
    const browser = browserMock({ ...settings, enabled: true, model: "saved-model" });
    const fetchMock = vi.fn().mockResolvedValue(response({ data: [{ id: "new-model" }] }));
    vi.stubGlobal("fetch", fetchMock);
    await listModels(settings);
    expect(fetchMock.mock.calls[0]![1].headers.Authorization).toBe("Bearer saved-secret");
    expect(browser.permissions.remove).not.toHaveBeenCalled();
  });

  it("keeps a model catalog grant when settings are saved for the same host before cleanup", async () => {
    const browser = browserMock();
    const fetching = Promise.withResolvers<void>();
    const catalog = Promise.withResolvers<Response>();
    const committing = Promise.withResolvers<void>();
    const commit = Promise.withResolvers<void>();
    vi.stubGlobal("fetch", vi.fn(() => { fetching.resolve(); return catalog.promise; }));
    const set = browser.storage.local.set.getMockImplementation()!;
    browser.storage.local.set.mockImplementationOnce(async (values) => {
      committing.resolve();
      await commit.promise;
      await set(values);
    });
    const draft = { ...settings, endpoint: "https://other.example/v1", apiKey: "draft-key", model: "model" };
    const listing = listModels(draft);
    await fetching.promise;
    const saving = withRequestedHostPermissions(["https://other.example/*"], () => saveAiSettingsWithPermission({ ...draft, enabled: true }));
    await committing.promise;
    catalog.resolve(response({ data: [{ id: "model" }] }));
    commit.resolve();
    await Promise.all([listing, saving]);
    expect(browser.permissions.remove).not.toHaveBeenCalledWith({ origins: ["https://other.example/*"] });
  });

  it("holds a grant while a prompt or capture is pending and retains enabled AI grants", async () => {
    const origin = "https://api.openai.com/*";
    const captureOrigins = [origin, "https://example.com/*"];
    const browser = browserMock({ ...settings, enabled: true, model: "saved-model" });
    const promptOpened = Promise.withResolvers<void>();
    const promptAccepted = Promise.withResolvers<void>();
    const captureStarted = Promise.withResolvers<void>();
    const captureFinished = Promise.withResolvers<void>();
    const request = browser.permissions.request.getMockImplementation()!;
    browser.permissions.request.mockImplementationOnce(async (details) => {
      promptOpened.resolve();
      await promptAccepted.promise;
      return request(details);
    });
    const capture = withRequestedHostPermissions(captureOrigins, async () => {
      captureStarted.resolve();
      await captureFinished.promise;
    });
    await promptOpened.promise;
    await releaseUnusedHostPermissions();
    expect(browser.permissions.getAll).not.toHaveBeenCalled();

    promptAccepted.resolve();
    await captureStarted.promise;
    await withHostPermissionUse(async () => {
      expect(await browser.permissions.contains({ origins: captureOrigins })).toBe(true);
    });
    await releaseUnusedHostPermissions();
    expect(browser.permissions.remove).not.toHaveBeenCalled();

    captureFinished.resolve();
    await capture;
    expect(browser.permissions.remove).toHaveBeenCalledExactlyOnceWith({ origins: ["https://example.com/*"] });
    expect(await browser.permissions.contains({ origins: [origin] })).toBe(true);
  });

  it("retains only the independently authorized digest origin until revocation", async () => {
    const service = { ...settings, model: "saved-model", enabled: false };
    const browser = browserMock(service);
    const origins = ["https://api.openai.com/*"];
    await browser.storage.local.set({ [digestScheduleKey]: {
      frequency: "weekly", options: { ...defaultDigestOptions, ai: true }, authorization: digestTarget(service),
    } });
    await withRequestedHostPermissions(origins, async () => undefined);
    expect(await browser.permissions.contains({ origins })).toBe(true);
    await browser.storage.local.set({ [digestScheduleKey]: { frequency: "off" } });
    await releaseUnusedHostPermissions();
    expect(await browser.permissions.contains({ origins })).toBe(false);
  });

  it.each([false, true])("revokes digest and organization together (organization %s)", async enabled => {
    const { inspectAccess, revokeAccess } = await import("./hostPermissions");
    const service = { ...settings, model: "saved-model", enabled };
    const mock = browserMock(service);
    const origin = "https://api.openai.com/*";
    const authorization = digestTarget(service);
    const options = { ...defaultDigestOptions, ai: true, automatic: true, vision: true, generation: "ai" };
    await mock.storage.local.set({ [digestScheduleKey]: {
      frequency: "weekly", since: 10, options, authorization, automaticSince: 12,
      visionGrant: authorization, imageGrant: JSON.stringify([authorization, options.imageModel]),
    } });
    await withRequestedHostPermissions([origin], async () => {
      expect((await inspectAccess()).origins).toContain(origin);
    });
    expect(await revokeAccess(origin)).toBe("removed");
    await withRequestedHostPermissions([origin], async () => {
      const data = await mock.storage.local.get();
      expect(data["wanderland.ai.settings"]).toMatchObject({ enabled: false, model: service.model });
      expect(data[digestScheduleKey]).toEqual({
        frequency: "weekly", since: 10,
        options: { ...options, ai: false, automatic: false, vision: false, generation: "local" },
      });
      expect((await inspectAccess()).origins).not.toContain(origin);
    });
    expect(await mock.permissions.contains({ origins: [origin] })).toBe(false);
  });

  it.each(["session", "local"] as const)("preserves the %s credential when two views revoke access", async apiKeyStorage => {
    const { getAiCredentials, getDigestCredentials, saveAiSettings } = await import("./config");
    const { revokeAccess } = await import("./hostPermissions");
    const mock = browserMock();
    const service = { ...settings, enabled: true, model: "saved-model", apiKeyStorage };
    const origin = "https://api.openai.com/*";
    const apiKey = crypto.randomUUID();
    await mock.permissions.request({ origins: [origin] });
    await saveAiSettings({ ...service, apiKey });
    await mock.storage.local.set({ [digestScheduleKey]: {
      frequency: "weekly", options: { ...defaultDigestOptions, ai: true }, authorization: digestTarget(service),
    } });
    const before = await mock.storage[apiKeyStorage].get();
    await Promise.all([revokeAccess(origin), reconcileRemovedAccess([origin])]);
    expect(await getAiCredentials()).toBeNull();
    expect((await getDigestCredentials())?.apiKey).toBe(apiKey);
    const after = await mock.storage[apiKeyStorage].get();
    const key = Object.keys(before).find(k => k.startsWith(apiKeyStorage === "local"
      ? "wanderland.ai.apiKey" : "wanderland.ai.sessionApiKey."));
    expect(key).toBeDefined();
    expect(after[key!]).toEqual(before[key!]);
    const data = await mock.storage.local.get();
    expect(data[digestScheduleKey]).toMatchObject({ frequency: "weekly", options: { ai: false } });
    expect(data[digestScheduleKey]).not.toHaveProperty("authorization");
    expect(await mock.permissions.contains({ origins: [origin] })).toBe(false);
  });

  it("keeps the saved config unchanged if a temporary grant was already removed", async () => {
    const browser = browserMock();
    browser.permissions.contains.mockResolvedValue(false);
    await expect(saveAiSettingsWithPermission({ ...settings, enabled: true, model: "model" })).rejects.toThrow("允许访问");
    expect(browser.storage.local.set).not.toHaveBeenCalled();
  });

  it("continues cleanup if the dashboard disconnects before its permission lock is released", async () => {
    const browser = browserMock();
    const origin = "https://example.net/*";
    const entered = Promise.withResolvers<void>();
    const closeTab = Promise.withResolvers<void>();
    const dashboard = withHostPermissionUse(async () => {
      await browser.permissions.request({ origins: [origin] });
      entered.resolve();
      await closeTab.promise;
    });
    await entered.promise;
    const cleanup = drainUnusedHostPermissions();
    try {
      await vi.waitFor(() => expect(browser.permissions.getAll).toHaveBeenCalled(), { timeout: 2000 });
      expect(browser.permissions.remove).not.toHaveBeenCalled();
    } finally {
      closeTab.resolve();
      await Promise.all([dashboard, cleanup]);
    }
    expect(browser.permissions.remove).toHaveBeenCalledExactlyOnceWith({ origins: [origin] });
  });
  it("revokes temporary permission on HTTP failure", async () => {
    const browser = browserMock();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not supported", { status: 404 })));
    await expect(listModels(settings)).rejects.toThrow("404");
    expect(browser.permissions.remove).toHaveBeenCalled();
  });
  it("does not send a saved key to a changed endpoint", async () => {
    const browser = browserMock();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(listModels({ ...settings, endpoint: "https://other.example/v1" })).rejects.toThrow("API Key");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(browser.permissions.remove).toHaveBeenCalledWith({ origins: ["https://other.example/*"] });
  });
  it("does not fetch without a granted domain", async () => {
    const browser = browserMock();
    browser.permissions.contains.mockResolvedValue(false);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(listModels(settings)).rejects.toThrow("允许访问");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("privacy access", () => {
  it("excludes required and temporary grants and protects active work", async () => {
    const { inspectAccess, revokeAccess } = await import("./hostPermissions");
    browserMock();
    const site = "https://example.org/*";
    await withRequestedHostPermissions([site], async () => {
      expect(await inspectAccess()).toMatchObject({ origins: [], temporary: 1 });
      expect(await revokeAccess(site)).toBe("busy");
    });
    expect(await inspectAccess()).toMatchObject({ origins: [], temporary: 0 });
  });

  it("checks removal, retains credentials and pauses the configured service", async () => {
    const { inspectAccess, revokeAccess } = await import("./hostPermissions");
    const { getAiSettings, getAiCredentials } = await import("./config");
    const mock = browserMock({ ...settings, enabled: true });
    const origin = "https://api.openai.com/*";
    await mock.permissions.request({ origins: [origin] });
    mock.permissions.remove.mockResolvedValueOnce(false);
    expect(await revokeAccess(origin)).toBe("failed");
    expect((await inspectAccess()).origins).toEqual([origin]);
    expect(await revokeAccess(origin)).toBe("removed");
    expect(await getAiSettings()).toMatchObject({ enabled: false, hasApiKey: true });
    await mock.permissions.request({ origins: [origin] });
    expect(await getAiCredentials()).toBeNull();
    await saveAiSettingsWithPermission({ ...settings, model: "test", enabled: true });
    expect(await getAiCredentials()).not.toBeNull();
  });
});

it("drops AI access even when a concurrent import reacquires the revoked origin", async () => {
  const browser = browserMock({ ...settings, enabled: true, model: "test" });
  const origins = ["https://api.openai.com/*"];
  await browser.permissions.request({ origins });
  await withHostPermissionUse(async () => {
    await browser.permissions.remove({ origins });
    const revoked = reconcileRemovedAccess(origins);
    await withRequestedHostPermissions(origins, async granted => {
      expect(granted).toBe(true);
      await revoked;
      expect(await browser.permissions.contains({ origins })).toBe(true);
      expect((await browser.storage.local.get())["wanderland.ai.settings"]).toMatchObject({ enabled: false });
    });
  });
  await releaseUnusedHostPermissions();
  expect(await browser.permissions.contains({ origins })).toBe(false);
});
