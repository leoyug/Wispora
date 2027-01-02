import { inspirationRepository } from "@/src/db/repository";
import type { Snapshot } from "@/src/domain/inspiration";
import { serviceKey, sourceKey, type Language, type TranslationRequest } from "./translation";
import { digestTarget } from "./digestAccess";
import { releaseUnusedHostPermissions, withGrantUpdate, withRequestedHostPermissions } from "./hostPermissions";
import { endpointPermissionPattern, validateEndpoint } from "./config";
import type { AiModelOption, AiSettings, AiSettingsView } from "./types";
import type { ExtensionRequest } from "@/src/capture/types";

/** UI entry point: permission requests stay directly inside the user's click gesture. */
export async function requestAiModels(settings: AiSettings & { apiKey?: string }): Promise<AiModelOption[]> {
  if (typeof browser === "undefined" || !browser.runtime?.sendMessage)
    throw new Error("AI 设置需要在已加载的浏览器扩展页面中使用。");
  validateEndpoint(settings);
  return withRequestedHostPermissions([endpointPermissionPattern(settings.endpoint)], async (granted) => {
    if (!granted) throw new Error("需要允许访问当前 Provider 域名，才能获取模型。");
    return browser.runtime.sendMessage({ type: "ai:models:list", settings } satisfies ExtensionRequest) as Promise<
      AiModelOption[]
    >;
  });
}


export async function saveDigestPermission(service: AiSettingsView | undefined, persist: () => Promise<void>) {
  if (!service) {
    await withGrantUpdate(persist);
    if (typeof browser !== "undefined" && browser.runtime?.id)
      await releaseUnusedHostPermissions().catch(() => undefined);
    return;
  }
  validateEndpoint(service);
  await withRequestedHostPermissions([endpointPermissionPattern(service.endpoint)], async (granted) => {
    if (!granted) throw new Error("Permission denied");
    await withGrantUpdate(async () => {
      const current = (await browser.runtime.sendMessage({
        type: "ai:config:get",
      } satisfies ExtensionRequest)) as AiSettingsView;
      if (digestTarget(current) !== digestTarget(service)) throw new Error("Service changed");
      await persist();
    });
  });
}

export async function requestDigestPreview(confirmation: string) {
  return browser.runtime.sendMessage({ type: "ai:digest:preview", confirmation } satisfies ExtensionRequest) as Promise<
    Awaited<ReturnType<typeof import("./digestService").previewDigest>>
  >;
}

export function syncDigests(fallback: () => Promise<void>) {
  if (typeof browser === "undefined" || !browser.runtime?.id) return fallback();
  return browser.runtime.sendMessage({type:"ai:digest:sync"} satisfies ExtensionRequest);
}

export function retryDigest(id: string) {
  return browser.runtime.sendMessage({type:"ai:digest:retry",id} satisfies ExtensionRequest);
}

export async function detailAiSettings() {
  return browser.runtime.sendMessage({ type: "ai:config:get" } satisfies ExtensionRequest) as Promise<AiSettingsView>;
}

export async function organizeDetail(itemId: string) {
  await browser.runtime.sendMessage({ type: "ai:retry", itemId } satisfies ExtensionRequest);
  const item = await inspirationRepository.getSavedItem(itemId);
  if (!item || item.aiStatus === "failed") throw new Error("Organization failed");
}

const approvalKey = "articleTranslationApproval";
export async function translationPreference(settings: AiSettingsView) {
  const value = (await browser.storage.local.get(approvalKey))[approvalKey] as {service:string; language:Language} | undefined;
  return { language:value?.language, approved:!!value && value.service === await serviceKey(settings) };
}

export function translateArticle(settings: AiSettingsView, snapshot: Snapshot, language: Language,
  signal: AbortSignal, progress: (done: number, total: number) => void, restart = false, visibleBlock?: () => number | undefined) {
  validateEndpoint(settings);
  return withRequestedHostPermissions([endpointPermissionPattern(settings.endpoint)], async granted => {
    if (!granted) throw new Error("Permission denied");
    const request: TranslationRequest = { type: "ai:translate", itemId: snapshot.itemId, language,
      source: await sourceKey(snapshot), service: await serviceKey(settings) };
    if (signal.aborted) return;
    await browser.storage.local.set({[approvalKey]:{service:request.service,language}});
    const jobId = crypto.randomUUID();
    request.jobId = jobId;
    request.restart = restart;
    let previous = 0;
    while (!signal.aborted) {
      request.visibleBlock = visibleBlock?.();
      const cancel = () => {
        void browser.runtime.sendMessage({ type: "ai:translate:cancel", jobId } satisfies ExtensionRequest).catch(() => {});
      };
      signal.addEventListener("abort", cancel, { once: true });
      const { done, total } = await browser.runtime.sendMessage(request)
        .finally(() => signal.removeEventListener("abort", cancel)) as { done: number; total: number };
      if (signal.aborted) return;
      request.restart = false;
      if (!Number.isInteger(done) || done <= previous || !Number.isInteger(total) || done > total) throw new Error("Invalid progress");
      previous = done;
      progress(done, total);
      if (done === total) return;
    }
  });
}
