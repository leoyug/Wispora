import { digestAlarm, runDigestCycle } from "@/src/ai/digestRunner";
import { digestScheduleKey } from "@/src/features/digest/digestPreferences";
import { previewDigest } from "@/src/ai/digestService";
import { normalizeUrl } from "@/src/capture/normalizeUrl";
import { endpointPermissionPattern, getAiSettings, getAiTestCredentials, hardenAiCredentialStorage } from "@/src/ai/config";
import { reconcileRemovedAccess, drainUnusedHostPermissions, hostPermissionPort, saveAiSettingsWithPermission, withHostPermissionUse } from "@/src/ai/hostPermissions";
import { isTrustedAiMessageSender } from "@/src/ai/messageSecurity";
import { loadConfiguredModels } from "@/src/ai/modelCatalog";
import { sample, defaultPreferences } from "@/src/ai/preferences";
import { getAppLanguage } from "@/src/i18n/language";
import { aiRequestOptions } from "@/src/ai/presets";
import { OpenAiCompatibleProvider } from "@/src/ai/openAiCompatibleProvider";
import { processAiQueue, retryAnalysis } from "@/src/ai/runner";
import { readRemoteMetadata } from "@/src/capture/readRemoteMetadata";
import { analyzeSiteIcon } from "@/src/capture/analyzeSiteIcon";
import type { CaptureResponse, ExtensionRequest, PageCapture } from "@/src/capture/types";
import { inspirationRepository } from "@/src/db/repository";
import { APP_LANGUAGE_KEY, normalizeLanguagePreference } from "@/src/i18n/language";

function readableError(error: unknown) {
  return error instanceof Error ? error.message : "未知采集错误";
}

function permissionPatternForUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("只支持补全 http:// 或 https:// 网页。");
  return `${url.protocol}//${url.hostname}/*`;
}

async function readLimitedHtml(response: Response, limit = 2_000_000) {
  const declaredSize = Number(response.headers.get("content-length") || 0);
  if (declaredSize > limit) throw new Error("网页内容超过 2 MB，已停止补全。");
  if (!response.body) return (await response.text()).slice(0, limit);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let html = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > limit) {
      await reader.cancel();
      throw new Error("网页内容超过 2 MB，已停止补全。");
    }
    html += decoder.decode(value, { stream: true });
  }
  return html + decoder.decode();
}

async function getActiveWebTab(candidate?: Browser.tabs.Tab) {
  const tab = candidate ?? (await browser.tabs.query({ active: true, currentWindow: true }))[0];
  if (!tab?.id || !tab.url || !/^https?:/.test(tab.url)) {
    throw new Error("当前页面不支持采集，请打开一个 http:// 或 https:// 网页。");
  }
  return tab;
}

async function readTab(tabId: number) {
  const results = await browser.scripting.executeScript({
    target: { tabId },
    files: ["/capture-page.js"],
  });
  const capture = results[0]?.result as PageCapture | undefined;
  if (!capture?.url) throw new Error("页面采集脚本未返回内容。");
  return capture;
}

async function completeCaptureWithIconAnalysis(itemId: string, capture: PageCapture, captureMethod: "active-tab" | "manual-url" | "import" = "active-tab") {
  const completed = await inspirationRepository.completeCapture(itemId, capture, captureMethod);
  const appearance = await analyzeSiteIcon(capture.favicon, capture.url);
  if (appearance && capture.favicon) {
    await inspirationRepository.setSiteIconAutoBackground(completed.itemId, capture.favicon, appearance.background).catch(() => undefined);
  }
  return completed;
}

async function captureIntoItem(itemId: string, tab: Awaited<ReturnType<typeof getActiveWebTab>>) {
  await inspirationRepository.markCaptureStarted(itemId);
  try {
    const capture = await readTab(tab.id!);
    const completed = { capture, ...(await completeCaptureWithIconAnalysis(itemId, capture)) };
    void processAiQueue();
    return completed;
  } catch (error) {
    await inspirationRepository.failCapture(itemId, readableError(error));
    throw error;
  }
}

async function addCurrentPage(request: Extract<ExtensionRequest, { type: "capture:current" }>, senderTab?: Browser.tabs.Tab): Promise<CaptureResponse> {
  let itemId: string | undefined;
  try {
    const tab = await getActiveWebTab(senderTab);
    const created = await inspirationRepository.createSavedItem({
      kind: request.kind,
      url: tab.url!,
      title: tab.title,
      description: request.description,
      tags: request.tags,
      captureMethod: "active-tab",
    });
    itemId = created.item.id;
    const completed = await captureIntoItem(itemId, tab);
    return {
      ok: true,
      created: created.created && !completed.mergedDuplicate,
      itemId: completed.itemId,
      title: completed.capture.title || created.item.title,
      completeness: completed.capture.completeness,
    };
  } catch (error) {
    return { ok: false, itemId, error: readableError(error) };
  }
}

async function retryCurrentPage(request: Extract<ExtensionRequest, { type: "capture:retry" }>, senderTab?: Browser.tabs.Tab): Promise<CaptureResponse> {
  let started = false;
  try {
    const [item, tab] = await Promise.all([inspirationRepository.getSavedItem(request.itemId), getActiveWebTab(senderTab)]);
    if (!item) throw new Error("收藏项不存在。");
    const capture = await readTab(tab.id!);
    const currentCandidates = [tab.url!, capture.url, capture.canonicalUrl].filter(Boolean).map((url) => normalizeUrl(url!));
    if (!currentCandidates.includes(normalizeUrl(item.canonicalUrl))) {
      throw new Error("请先打开该收藏项的来源页面，再重试采集。");
    }
    await inspirationRepository.markCaptureStarted(item.id);
    started = true;
    const completed = await completeCaptureWithIconAnalysis(item.id, capture);
    return { ok: true, created: false, itemId: completed.itemId, title: capture.title || item.title, completeness: capture.completeness };
  } catch (error) {
    if (started) await inspirationRepository.failCapture(request.itemId, readableError(error));
    return { ok: false, itemId: request.itemId, error: readableError(error) };
  }
}

async function captureRemotePage(
  request: Extract<ExtensionRequest, { type: "capture:remote" }>,
  captureMethod: "manual-url" | "import" = "manual-url",
): Promise<CaptureResponse> {
  let started = false;
  const expectedPermission = permissionPatternForUrl(request.url);
  try {
    if (request.permissionPattern !== expectedPermission) throw new Error("补全权限范围与目标网站不一致。");
    if (!await browser.permissions.contains({ origins: [expectedPermission] })) throw new Error("未获得该网站的临时访问权限。");
    const item = await inspirationRepository.getSavedItem(request.itemId);
    if (!item || normalizeUrl(request.url) !== normalizeUrl(item.canonicalUrl)) throw new Error("收藏项与补全网址不一致。");

    if (!request.refreshArticleCover) {
      await inspirationRepository.markCaptureStarted(item.id, captureMethod);
      started = true;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    let capture: PageCapture;
    try {
      const response = await fetch(request.url, { credentials: "omit", cache: "no-store", redirect: "follow", referrerPolicy: "no-referrer", signal: controller.signal });
      if (!response.ok) throw new Error(`网站返回 HTTP ${response.status}，无法补全。`);
      const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
      if (contentType && !contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) throw new Error("目标地址没有返回网页内容。");
      capture = readRemoteMetadata(await readLimitedHtml(response), request.url, response.url || request.url);
    } finally {
      clearTimeout(timeout);
    }
    if (request.refreshArticleCover) {
      const coverUpdated = capture.articleCover
        ? await inspirationRepository.refreshArticleCover(item.id, item.canonicalUrl, capture.articleCover)
        : false;
      return { ok: true, created: false, itemId: item.id, title: item.title, completeness: item.snapshotStatus === "pending" ? "partial" : item.snapshotStatus, coverUpdated };
    }
    const completed = await completeCaptureWithIconAnalysis(item.id, capture, captureMethod);
    void processAiQueue();
    return { ok: true, created: false, itemId: completed.itemId, title: capture.title, completeness: capture.completeness, joinedCollectionIds: completed.joinedCollectionIds };
  } catch (error) {
    if (started) await inspirationRepository.failCapture(request.itemId, readableError(error));
    return { ok: false, itemId: request.itemId, error: readableError(error) };
  }
}

async function captureRemoteBatch(request: Extract<ExtensionRequest, { type: "capture:remote-batch" }>) {
  const results: CaptureResponse[] = [];
  for (const item of request.items) {
    results.push(await captureRemotePage({ type: "capture:remote", ...item }, "import"));
  }
  return results;
}

export default defineBackground(() => {
  const initialized = inspirationRepository.initialize();
  void Promise.all([
    hardenAiCredentialStorage(),
    initialized,
    inspirationRepository.recoverInterruptedCaptureTasks(),
    inspirationRepository.recoverInterruptedAiTasks(),
  ]).then(() => processAiQueue()).catch((error) => console.error("Wispora 初始化失败", error));

  const cleanHostPermissions = () => { void drainUnusedHostPermissions().catch(() => undefined); };
  const runHostOperation = <T>(operation: () => Promise<T>) => withHostPermissionUse(operation).finally(cleanHostPermissions);
  let queue = Promise.resolve();
  const retries = new Set<string>();
  function syncDigests(id?: string) {
    if (id && retries.has(id)) return Promise.resolve(false);
    if (id) retries.add(id);
    const task = queue.then(() => initialized).then(() => runHostOperation(() => runDigestCycle(id)));
    queue = task.catch(() => undefined);
    return task.then(() => true).finally(() => { if (id) retries.delete(id); });
  }
  const wakeDigests = () => { void syncDigests().catch(() => undefined); };
  browser.runtime.onStartup.addListener(wakeDigests);
  browser.runtime.onInstalled.addListener(wakeDigests);
  browser.alarms.onAlarm.addListener(alarm => { if (alarm.name === digestAlarm) wakeDigests(); });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && digestScheduleKey in changes) wakeDigests();
  });
  browser.runtime.onStartup.addListener(cleanHostPermissions);
  browser.runtime.onInstalled.addListener(cleanHostPermissions);
  browser.permissions.onAdded.addListener(cleanHostPermissions);
  browser.permissions.onRemoved.addListener(({ origins }) => {
    void reconcileRemovedAccess(origins ?? []).catch(() => console.error("Wispora 授权状态同步失败"));
  });

  const captureLanguagePorts = new Set<Browser.runtime.Port>();
  let languageRevision = 0;
  browser.runtime.onConnect.addListener((port) => {
    if (port.name === hostPermissionPort && port.sender && isTrustedAiMessageSender(port.sender, browser.runtime.id, browser.runtime.getURL("/dashboard.html"))) {
      port.onDisconnect.addListener(cleanHostPermissions);
      return;
    }
    if (port.name !== "capture-language" || port.sender?.id !== browser.runtime.id || !port.sender.tab?.id) return;
    captureLanguagePorts.add(port);
    port.onDisconnect.addListener(() => captureLanguagePorts.delete(port));
    const connectedRevision = languageRevision;
    void browser.storage.local.get(APP_LANGUAGE_KEY).then((stored) => {
      if (captureLanguagePorts.has(port) && connectedRevision === languageRevision) {
        port.postMessage(normalizeLanguagePreference(stored[APP_LANGUAGE_KEY]));
      }
    }).catch(() => {
      if (captureLanguagePorts.has(port) && connectedRevision === languageRevision) port.postMessage("zh-CN");
    });
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[APP_LANGUAGE_KEY]) return;
    languageRevision += 1;
    const preference = normalizeLanguagePreference(changes[APP_LANGUAGE_KEY].newValue);
    for (const port of captureLanguagePorts) port.postMessage(preference);
  });

  browser.runtime.onMessage.addListener((request: ExtensionRequest, sender) => {
    if (request.type.startsWith("ai:") && !isTrustedAiMessageSender(
      sender,
      browser.runtime.id,
      browser.runtime.getURL("/dashboard.html"),
    )) {
      return Promise.reject(new Error("已拒绝来自非可信扩展页面的 AI 请求。"));
    }
    if ((request.type === "capture:remote" || request.type === "capture:remote-batch") && !isTrustedAiMessageSender(
      sender,
      browser.runtime.id,
      browser.runtime.getURL("/dashboard.html"),
    )) {
      return Promise.reject(new Error("已拒绝来自非可信扩展页面的远程补全请求。"));
    }
    if (request.type === "dashboard:open") {
      const url = new URL(browser.runtime.getURL("/dashboard.html"));
      if (request.itemId) url.searchParams.set("item", request.itemId);
      return browser.tabs.create({ url: url.href });
    }
    if (request.type === "tags:list") return inspirationRepository.listTags();
    if (request.type === "capture:current") return addCurrentPage(request, sender.tab);
    if (request.type === "capture:retry") return retryCurrentPage(request, sender.tab);
    if (request.type === "capture:remote") return runHostOperation(() => captureRemotePage(request));
    if (request.type === "capture:remote-batch") return runHostOperation(() => captureRemoteBatch(request));
    if (request.type === "ai:digest:sync") return syncDigests();
    if (request.type === "ai:digest:retry" && typeof request.id === "string") return syncDigests(request.id);
    if (request.type === "ai:digest:preview") return runHostOperation(() => previewDigest(request.confirmation, () => inspirationRepository.listLibraryItems())).catch(() => null);
    if (request.type === "ai:config:get") return getAiSettings();
    if (request.type === "ai:config:save") {
      return runHostOperation(() => saveAiSettingsWithPermission(request.settings)).then((settings) => {
        if (settings.enabled) void processAiQueue();
        return settings;
      });
    }
    if (request.type === "ai:models:list") return runHostOperation(() => loadConfiguredModels(request.settings));
    if (request.type === "ai:config:test" || request.type === "ai:preview") {
      const origin = endpointPermissionPattern(request.settings.endpoint);
      return runHostOperation(async () => {
        if (!(await browser.permissions.contains({ origins: [origin] }))) throw new Error("需要允许访问当前 Provider 域名，才能测试连接。");
        const { settings, apiKey } = await getAiTestCredentials(request.settings);
        const provider = new OpenAiCompatibleProvider({
          outputLanguage: await getAppLanguage(),
          preferences: settings.preferences,
          endpoint: settings.endpoint,
          model: settings.model,
          apiKey,
          timeoutMs: 15_000,
          ...aiRequestOptions(settings),
        });
        if (request.type === "ai:preview") {
          const kinds = settings.preferences?.kinds ?? defaultPreferences.kinds;
          return provider.analyze({ ...sample, kind: kinds[0] ?? "website" });
        }
        await provider.testConnection();
        return { ok: true as const };
      });
    }
    if (request.type === "ai:process") return processAiQueue().then(() => inspirationRepository.getAiTaskSummary());
    if (request.type === "ai:retry") {
      return retryAnalysis(request.itemId);
    }
    if (request.type === "ai:retry-failed") {
      return retryAnalysis();
    }
    if (request.type === "ai:tasks:summary") return inspirationRepository.getAiTaskSummary();
  });

  browser.action.onClicked.addListener(async (tab) => {
    if (!tab.id) {
      await browser.tabs.create({ url: browser.runtime.getURL("/dashboard.html") });
      return;
    }
    try {
      await browser.scripting.executeScript({ target: { tabId: tab.id }, files: ["/capture-overlay.js"] });
    } catch (error) {
      console.warn("Wispora 收藏浮层无法在当前页面打开", error);
      await browser.tabs.create({ url: browser.runtime.getURL("/dashboard.html") });
    }
  });
});
