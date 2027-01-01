import { remoteArticle } from "@/src/capture/remoteArticle";
import { BUTTON_STYLE_KEY, initializeInstalledButtonStyle, normalizeButtonStyle } from "@/src/lib/buttonPreference";
import { captureFullPage, shotFailure } from "@/src/capture/fullPageShot";
import { readLimitedHtml } from "@/src/capture/readLimitedHtml";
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
import { translateNext } from "@/src/ai/translationRunner";
import { processAiQueue, retryAnalysis } from "@/src/ai/runner";
import { readRemoteMetadata } from "@/src/capture/readRemoteMetadata";
import { analyzeSiteIcon } from "@/src/capture/analyzeSiteIcon";
import type { CaptureResponse, ExtensionRequest, PageCapture, PageShotStatus } from "@/src/capture/types";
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
  const capture = results[0]?.result as (PageCapture & {needsFallback:boolean;loss:number}) | undefined;
  if (!capture?.url) throw new Error("页面采集脚本未返回内容。");
  if (capture.needsFallback && capture.loss>0) {
    try {
      const [result]=await browser.scripting.executeScript({target:{tabId},files:["/capture-backup.js"]});
      const alternate=result?.result as typeof capture | undefined;
      if (alternate?.url===capture.url && alternate.loss<capture.loss) {
        return {...alternate,byline:alternate.byline || capture.byline,excerpt:alternate.excerpt || capture.excerpt};
      }
    } catch { /* Keep the primary snapshot if the page navigated. */ }
  }
  return capture;
}

async function completeCaptureWithIconAnalysis(itemId: string, capture: PageCapture, captureMethod: "active-tab" | "manual-url" | "import" = "active-tab", preserveFields = false) {
  const completed = await inspirationRepository.completeCapture(itemId, capture, captureMethod, preserveFields);
  const appearance = await analyzeSiteIcon(capture.favicon, capture.url);
  if (appearance && capture.favicon) {
    await inspirationRepository.setSiteIconAutoBackground(completed.itemId, capture.favicon, appearance.background).catch(() => undefined);
  }
  return completed;
}

async function captureIntoItem(itemId: string, tab: Awaited<ReturnType<typeof getActiveWebTab>>, preserveFields: boolean) {
  await inspirationRepository.markCaptureStarted(itemId);
  try {
    const capture = await readTab(tab.id!);
    const completed = { capture, ...(await completeCaptureWithIconAnalysis(itemId, capture, "active-tab", preserveFields)) };
    void processAiQueue();
    return completed;
  } catch (error) {
    await inspirationRepository.failCapture(itemId, readableError(error));
    throw error;
  }
}

// Screenshot capture is optional and may fail independently of the saved page.
async function saveOptionalShot(requested: boolean | undefined, tab: Browser.tabs.Tab, documentId: string | undefined, id: string): Promise<PageShotStatus | undefined> {
  if (!requested) return;
  if (!documentId) return "changed";
  try {
    const shot = await captureFullPage(tab, documentId);
    await inspirationRepository.savePageShot(id, shot);
    return "saved";
  } catch (error) {
    return shotFailure(error);
  }
}

async function addCurrentPage(request: Extract<ExtensionRequest, { type: "capture:current" }>, senderTab?: Browser.tabs.Tab, documentId?: string): Promise<CaptureResponse> {
  let itemId: string | undefined;
  try {
    const tab = await getActiveWebTab(senderTab);
    if (tab.url !== request.url) throw new Error("页面已变化，请重新打开收藏面板。");
    const input = {
      kind: request.kind,
      url: tab.url!,
      title: tab.title,
      description: request.description,
      tags: request.tags,
      captureMethod: "active-tab" as const,
    };
    const created = request.itemId
      ? await inspirationRepository.updateCapturedItem(request.itemId, input)
      : await inspirationRepository.createSavedItem(input);
    itemId = created.item.id;
    const completed = await captureIntoItem(itemId, tab, !!request.itemId);
    return {
      ok: true,
      pageShotStatus: await saveOptionalShot(request.kind === "website" && request.fullPage, tab, documentId, completed.itemId),
      created: created.created && !completed.mergedDuplicate,
      itemId: completed.itemId,
      title: completed.capture.title || created.item.title,
      completeness: completed.capture.completeness,
    };
  } catch (error) {
    return { ok: false, itemId, error: readableError(error) };
  }
}

async function retryShot(request: Extract<ExtensionRequest, { type: "capture:retry-shot" }>, tab?: Browser.tabs.Tab, documentId?: string) {
  if (!tab?.id || !documentId || !tab.active || tab.url !== request.url) return "changed";
  const item = await inspirationRepository.getSavedItem(request.itemId);
  if (!item || item.kind !== "website") return "changed";
  const url = normalizeUrl(request.url);
  if (![item.originalUrl, item.canonicalUrl].some(candidate => normalizeUrl(candidate) === url)) return "changed";
  return saveOptionalShot(true, tab, documentId, item.id);
}

async function retryCurrentPage(request: Extract<ExtensionRequest, { type: "capture:retry" }>, senderTab?: Browser.tabs.Tab, documentId?: string): Promise<CaptureResponse> {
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
    const pageShotStatus = await saveOptionalShot(item.kind === "website" && request.fullPage, tab, documentId, completed.itemId);
    return { ok: true, created: false, itemId: completed.itemId, title: capture.title || item.title, completeness: capture.completeness, pageShotStatus };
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
      const html=await readLimitedHtml(response);
      capture = readRemoteMetadata(html, request.url, response.url || request.url);
      if (item.kind==="article" && !request.refreshArticleCover) capture=await remoteArticle(html,capture);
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
  browser.runtime.onInstalled.addListener(({ reason }) => initializeInstalledButtonStyle(reason));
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
    void sendAppearance(port, languageRevision);
  });

  async function sendAppearance(port: Browser.runtime.Port, revision: number) {
    const stored: Record<string, unknown> = await browser.storage.local.get([APP_LANGUAGE_KEY, BUTTON_STYLE_KEY]).catch(() => ({}));
    if (captureLanguagePorts.has(port) && revision === languageRevision) {
      port.postMessage({
        language: normalizeLanguagePreference(stored[APP_LANGUAGE_KEY]),
        buttonStyle: normalizeButtonStyle(stored[BUTTON_STYLE_KEY]),
      });
    }
  }

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !(changes[APP_LANGUAGE_KEY] || changes[BUTTON_STYLE_KEY])) return;
    languageRevision += 1;
    for (const port of captureLanguagePorts) void sendAppearance(port, languageRevision);
  });

  // Only live fetch handles are transient. Translation checkpoints are stored in IndexedDB.
  const translations = new Map<string, AbortController>();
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
    if (request.type === "capture:context" && sender.tab?.url && sender.frameId === 0) {
      return inspirationRepository.captureContext(sender.tab.url);
    }
    if (request.type === "capture:current") return addCurrentPage(request, sender.tab, sender.documentId);
    if (request.type === "capture:retry-shot") return retryShot(request, sender.tab, sender.documentId);
    if (request.type === "capture:retry") return retryCurrentPage(request, sender.tab, sender.documentId);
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
    if (request.type === "ai:translate:cancel") {
      translations.get(request.jobId)?.abort();
      return Promise.resolve(true);
    }
    if (request.type === "ai:translate") {
      const id = request.jobId ?? crypto.randomUUID();
      if (translations.has(id)) return Promise.reject(new Error("Translation already running"));
      const controller = new AbortController();
      translations.set(id, controller);
      return runHostOperation(() => translateNext(request, controller.signal)).finally(() => translations.delete(id));
    }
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
    // Only a dashboard waiting for this exact tab can claim the toolbar click.
    const claimed = await browser.runtime.sendMessage({
      type: "cover:toolbar", tabId: tab.id, windowId: tab.windowId,
    }).catch(() => false);
    if (claimed === true) return;
    try {
      await browser.scripting.executeScript({ target: { tabId: tab.id }, files: ["/capture-overlay.js"] });
    } catch (error) {
      console.warn("Wispora 收藏浮层无法在当前页面打开", error);
      await browser.tabs.create({ url: browser.runtime.getURL("/dashboard.html") });
    }
  });
});
