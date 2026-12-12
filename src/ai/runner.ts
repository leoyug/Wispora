import { endpointPermissionPattern, getAiCredentials } from "./config";
import { releaseUnusedHostPermissions, withHostPermissionUse } from "./hostPermissions";
import { AiProviderError, OpenAiCompatibleProvider } from "./openAiCompatibleProvider";
import { inspirationRepository } from "@/src/db/repository";
import { getAppLanguage } from "@/src/i18n/language";

import { defaultPreferences, permits } from "./preferences";
import { notifyTaskUpdate } from "./taskUpdates";
import { aiRequestOptions } from "./presets";

let activeRun: Promise<void> | undefined;
let rerunRequested = false;

export async function retryAnalysis(itemId?: string) {
  const credentials = await getAiCredentials();
  if (!credentials) throw new Error("请先启用 AI 整理。");
  const prefs = credentials.settings.preferences ?? defaultPreferences;
  if (itemId) {
    const item = await inspirationRepository.getSavedItem(itemId);
    if (!item) throw new Error("收藏项不存在");
    if (!permits(prefs, { ...item, url: item.canonicalUrl })) throw new Error("此网站或内容类型已排除。");
    await inspirationRepository.retryAiTask(itemId);
  } else {
    const rows = await inspirationRepository.listAiTaskDetails();
    await Promise.all(rows.filter((row) => row.status === "failed" && permits(prefs, row))
      .map((row) => inspirationRepository.retryAiTask(row.itemId)));
  }
  await processAiQueue();
  return inspirationRepository.getAiTaskSummary();
}

async function runQueue() {
  if (!(await getAiCredentials())) return;
  const tasks = await inspirationRepository.listRunnableAiTasks();
  for (const task of tasks) {
    const canContinue = await withHostPermissionUse(async () => {
      if (!(await inspirationRepository.isAiTaskReady(task.itemId))) return true;
      const input = await inspirationRepository.getAiAnalysisInput(task.itemId);
      if (!input) return true;
      const credentials = await getAiCredentials();
      if (!credentials || !(await browser.permissions.contains({ origins: [endpointPermissionPattern(credentials.settings.endpoint)] }))) return false;
      if (!permits(credentials.settings.preferences ?? defaultPreferences, input)) return true;
      const outputLanguage = await getAppLanguage();
      if (!(await inspirationRepository.markAiStarted(task.id))) return true;
      try {
        notifyTaskUpdate();
        const provider = new OpenAiCompatibleProvider({
          endpoint: credentials.settings.endpoint,
          model: credentials.settings.model,
          apiKey: credentials.apiKey,
          outputLanguage,
          preferences: credentials.settings.preferences,
          ...aiRequestOptions(credentials.settings),
        });
        const analysis = await provider.analyze(input);
        await inspirationRepository.completeAiTask(task.id, analysis);
      } catch (error) {
        const retryable = error instanceof AiProviderError ? error.retryable : true;
        const reason = error instanceof Error ? error.message : "AI 处理失败";
        await inspirationRepository.failAiTask(task.id, reason, retryable);
      } finally { notifyTaskUpdate(); }
      return true;
    }).finally(() => releaseUnusedHostPermissions().catch(() => undefined));
    if (!canContinue) break;
  }
}

export function processAiQueue() {
  if (activeRun) {
    rerunRequested = true;
    return activeRun;
  }
  activeRun = (async () => {
    do {
      rerunRequested = false;
      await runQueue();
    } while (rerunRequested);
  })().finally(() => { activeRun = undefined; });
  return activeRun;
}
