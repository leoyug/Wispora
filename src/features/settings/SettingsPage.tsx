import { AiPreferences, AiTasks } from "./AiPreferences";
import { validatePreferences, defaultPreferences } from "@/src/ai/preferences";
import { GeneralSettings } from "./GeneralSettings";
import { RiSettings3Line, RiArchiveLine, RiArrowRightUpLine, RiBookmarkLine, RiDatabase2Line, RiLayoutGridLine, RiFolderTransferLine, RiInformationLine, RiListCheck2, RiNewspaperLine, RiPaletteLine, RiPriceTag3Line, RiSparkling2Line, RiRefreshLine, RiShieldCheckLine } from "@remixicon/react";
import { rise } from "cube-motion";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { isLocalProvider, validateEndpoint, canReuseAiKey, endpointPermissionPattern, defaultAiSettings } from "@/src/ai/config";
import { withRequestedHostPermissions } from "@/src/ai/hostPermissions";
import { importSavedUrls } from "@/src/features/import/importSavedUrls";
import type { AiSettings, AiSettingsView, PageAnalysis, ApiKeyStorage } from "@/src/ai/types";
import { BookmarkImportFields } from "@/src/components/import/BookmarkImportFields";
import { useBookmarkImport } from "@/src/features/import/useBookmarkImport";
import { AiModelSelect } from "@/src/components/ai/AiModelSelect";
import { aiProviderOptions, aiProviderPresets } from "@/src/ai/presets";
import type { ExtensionRequest } from "@/src/capture/types";
import { AppShell } from "@/src/components/layout/AppShell";
import { SidebarNavItem } from "@/src/components/layout/SidebarNavItem";
import { Button } from "@/src/components/ui/Button";
import { BrandLogo } from "@/src/components/brand/BrandLogo";
import { ConfirmDialog } from "@/src/components/ui/ConfirmDialog";
import { Field, Input } from "@/src/components/ui/Field";
import { FilePickerButton } from "@/src/components/ui/FilePickerButton";
import { CompactSearchField } from "@/src/components/ui/SearchField";
import { RadioGroup } from "@/src/components/ui/RadioGroup";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { Switch } from "@/src/components/ui/Switch";
import { useToast } from "@/src/components/ui/Toast";
import { createBackup, parseBackup, restoreBackup, type Backup } from "@/src/db/backup";
import { inspirationRepository, type DeletedSavedItem } from "@/src/db/repository";
import { getThemePreferenceSnapshot, setThemePreference, subscribeThemePreference, type ThemePreference } from "@/src/lib/themePreferences";
import { setLanguagePreference, type LanguagePreference } from "@/src/i18n/language";
import { useLanguagePreference } from "@/src/i18n/useLanguage";
import { t, tf } from "@/src/i18n/ui";
import { formatUiDate } from "@/src/i18n/date";
import { SettingsHeader, SettingsSectionHeading, SettingsCard, SettingsRow } from "@/src/components/settings/SettingsPrimitives";
import { DigestSettings } from "@/src/features/digest/DigestSettings";
import type { DigestFrequency } from "@/src/features/digest/digestPreferences";
import { LegacyViewMigration } from "./LegacyViewMigration";
import { displayUpdateVersion, productVersion } from "@/src/lib/extensionVersion";
import { ChangelogSettings } from "./ChangelogSettings";

const MAX_BACKUP_BYTES = 100 * 1024 * 1024;
const UPDATE_CHECK_CACHE_MS = 15 * 60 * 1000;
let recentUpdateCheck: { installedVersion: string; status: "no_update" | "update_available"; availableVersion?: string; checkedAt: number } | null = null;
const apiKeyStorageOptions = [
  { value: "session" as const, label: "仅本次会话", description: "退出浏览器后需重新填写。" },
  { value: "local" as const, label: "保存在本地", description: "密钥不会同步到其他设备，但仍可能被本机上的程序读取。" },
];

function sendExtensionMessage<T>(request: ExtensionRequest) {
  if (typeof browser === "undefined" || !browser.runtime?.sendMessage) {
    return Promise.reject(new Error(t("AI 设置需要在已加载的浏览器扩展页面中使用。")));
  }
  return browser.runtime.sendMessage(request) as Promise<T>;
}

async function importBookmarkUrls(urls: string[], enrichMetadata: boolean) {
  const result = await importSavedUrls("website", urls, enrichMetadata);
  void sendExtensionMessage({ type: "ai:process" } satisfies ExtensionRequest).catch(() => undefined);
  return result;
}

function BookmarkSettings({ onImported }: { onImported?: () => void }) {
  const { showToast, showUndoToast } = useToast();
  const [result, setResult] = useState("");
  const { value, setValue, enrichMetadata, setEnrichMetadata, error, isSubmitting, submit } = useBookmarkImport({
    onImport: async (urls, enrich) => { setResult(""); return importBookmarkUrls(urls, enrich); },
    onImported: (result) => {
      setResult(tf("导入完成：新增 {added} 个收藏项，跳过 {skipped} 个已有项。", { added: result.added, skipped: result.skipped }));
      showUndoToast(tf("已添加 {count} 个收藏项", { count: result.added }), {
        onUndo: async () => {
          try {
            await inspirationRepository.deleteSavedItems(result.addedItems.map((item) => item.id));
            setResult(tf("已撤回本次导入的 {count} 个收藏项。", { count: result.added }));
            showToast(t("已撤回批量添加"), { tone: "success" });
          } catch {
            showToast(t("撤回添加失败，请稍后重试"), { tone: "danger" });
          }
        },
      });
      onImported?.();
    },
  });

  return <form className="settings-form" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
    <SettingsHeader title={t("导入书签")} description={t("从浏览器导出书签，复制 HTML 文件的全部内容并粘贴到下方。")} action={<Button type="submit" variant="primary" size="sm" isDisabled={isSubmitting}>{isSubmitting ? t("正在导入…") : t("开始导入")}</Button>} />
    <BookmarkImportFields variant="settings" value={value} onChange={setValue} enrichMetadata={enrichMetadata} onEnrichChange={setEnrichMetadata} />
    {error ? <p className="form-error" role="alert">{error}</p> : null}{result ? <p className="form-success" role="status">{result}</p> : null}
  </form>;
}

function TagsSettings() {
  const { showToast } = useToast();
  const tags = useLiveQuery(() => inspirationRepository.listTags(), []) ?? [];
  const [editingId, setEditingId] = useState<string>();
  const [name, setName] = useState("");
  const [deleteId, setDeleteId] = useState<string>();
  const [query, setQuery] = useState("");
  const deleteTag = tags.find((tag) => tag.id === deleteId);
  const normalizedQuery = query.trim().normalize("NFKC").toLocaleLowerCase();
  const visibleTags = normalizedQuery
    ? tags.filter((tag) => tag.name.toLocaleLowerCase().includes(normalizedQuery))
    : tags;
  const save = async (id: string) => { const result = await inspirationRepository.renameTag(id, name); setEditingId(undefined); showToast(t(result === "merged" ? "标签已合并" : "标签已保存"), { tone: "success" }); };
  const deleteTagItem = async (id: string) => { await inspirationRepository.deleteTag(id); showToast(t("标签已删除"), { tone: "success" }); };
  return <><div className="settings-form">
    <SettingsHeader title={t("管理标签")} description={t("重命名或删除标签后，所有使用该标签的收藏项都会同步更新。")} />
    <section className="settings-form-section">
      <div className="settings-section-heading-row">
        <SettingsSectionHeading title={t("全部标签")} description={t("改名后与其他标签同名时，两个标签会自动合并。")} />
        <div className="settings-section-heading-action">
          <CompactSearchField aria-label={t("搜索标签")} value={query} onChange={setQuery} placeholder={t("搜索标签")} clearLabel={t("清除标签搜索")} />
        </div>
      </div>
      <SettingsCard className="tag-settings-list">
        {visibleTags.length ? visibleTags.map((tag) => <div className="settings-list-row" key={tag.id}>
          {editingId === tag.id ? <Input autoFocus value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void save(tag.id); if (event.key === "Escape") setEditingId(undefined); }} aria-label={tf("重命名 {name}", { name: tag.name })} /> : <div><strong>{tag.name}</strong><span>{tag.usageCount}{t(" 个收藏项")}</span></div>}
          <div className="settings-list-actions">{editingId === tag.id ? <Button size="sm" variant="primary" onPress={() => void save(tag.id)}>{t("保存")}</Button> : <Button size="sm" variant="soft" onPress={() => { setEditingId(tag.id); setName(tag.name); setDeleteId(undefined); }}>{t("重命名")}</Button>}<Button size="sm" variant="dangerGhost" onPress={() => setDeleteId(tag.id)}>{t("删除")}</Button></div>
        </div>) : <div className="settings-empty-row">{normalizedQuery ? t("没有匹配的标签。") : t("还没有标签。可在收藏项详情中添加。")}</div>}
      </SettingsCard>
    </section>
  </div><ConfirmDialog isOpen={Boolean(deleteTag)} title={t("删除标签？")} description={deleteTag ? tf("这将从收藏项中移除“{name}”，此操作无法撤销。", { name: deleteTag.name }) : ""} onClose={() => setDeleteId(undefined)} onConfirm={() => deleteTag ? deleteTagItem(deleteTag.id) : undefined} /></>;
}

function AiSettings() {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<AiSettings>(defaultAiSettings);
  const [savedSettings, setSavedSettings] = useState<AiSettingsView>();
  const [draftKey, setDraftKey] = useState<(Pick<AiSettings, "provider" | "endpoint"> & { value: string })>();
  const apiKey = draftKey && canReuseAiKey(draftKey, settings) ? draftKey.value : "";
  const [state, setState] = useState<"ready" | "saving" | "saved">("ready");
  const [connectionState, setConnectionState] = useState<"idle" | "testing" | "success" | "error">("idle");
  const [connectionMessage, setConnectionMessage] = useState("");
  const [error, setError] = useState("");
  const [keyError, setKeyError] = useState(false);
  const local = isLocalProvider(settings.provider);
  const hasApiKey = savedSettings?.hasApiKey && canReuseAiKey(savedSettings, settings);

  useEffect(() => {
    void sendExtensionMessage<AiSettingsView>({ type: "ai:config:get" })
      .then((view) => { setSettings(view); setSavedSettings(view); })
      .catch((reason) => setError(reason instanceof Error ? t(reason.message) : t("无法读取 AI 设置")));
  }, []);

  useEffect(() => { if (settings !== savedSettings) setState("ready"); }, [settings, savedSettings]);
  const save = async () => {
    setState("saving");
    setError("");
    setKeyError(false);
    try {
      validateEndpoint(settings);
      if (!settings.model.trim()) throw new Error("请填写模型 ID。");
      if (settings.enabled) {
        validatePreferences(settings.preferences ?? defaultPreferences);
        if (!local && !apiKey.trim() && !hasApiKey) throw new Error("请填写 API Key。");
      }
      const view = await withRequestedHostPermissions(settings.enabled ? [endpointPermissionPattern(settings.endpoint)] : [], (granted) => {
        if (settings.enabled && !granted) throw new Error("请允许访问服务商的域名，以便发送 AI 请求。");
        return sendExtensionMessage<AiSettingsView>({ type: "ai:config:save", settings: { ...settings, apiKey: apiKey.trim() || undefined } });
      });
      setSettings(view); setSavedSettings(view); setDraftKey(undefined); setState("saved");
      showToast(t("AI 设置已保存"), { tone: "success" });
    } catch (reason) {
      if (reason instanceof Error && reason.message === "请填写 API Key。") setKeyError(true);
      else {
        const message = reason instanceof Error ? t(reason.message) : t("保存 AI 设置失败");
        setError(message);
        showToast(message, { tone: "danger" });
      }
      setState("ready");
    }
  };
  const preview = () => {
    validateEndpoint(settings);
    return withRequestedHostPermissions([endpointPermissionPattern(settings.endpoint)], (granted) => {
      if (!granted) throw new Error("请允许访问服务商的域名，以便发送 AI 请求。");
      return sendExtensionMessage<PageAnalysis>({ type: "ai:preview", settings: { ...settings, apiKey: apiKey.trim() || undefined } });
    });
  };
  const retryFailed = async (itemId?: string) => {
    setError("");
    try { await sendExtensionMessage(itemId ? { type: "ai:retry", itemId } : { type: "ai:retry-failed" }); }
    catch (reason) { showToast(reason instanceof Error ? t(reason.message) : t("重试 AI 任务失败"), { tone: "danger" }); }
  };
  const testConnection = async () => {
    setConnectionState("testing"); setConnectionMessage("");
    try {
      validateEndpoint(settings);
      await withRequestedHostPermissions([endpointPermissionPattern(settings.endpoint)], (granted) => {
        if (!granted) throw new Error("请允许访问服务商的域名，以便测试连接。");
        return sendExtensionMessage({ type: "ai:config:test", settings: { ...settings, apiKey: apiKey.trim() || undefined } });
      });
      setConnectionState("success"); setConnectionMessage(t("连接成功，模型可用。"));
    } catch (reason) { setConnectionState("error"); setConnectionMessage(reason instanceof Error ? t(reason.message) : t("连接测试失败")); }
  };
  const setProvider = (provider: AiSettings["provider"]) => {
    setConnectionState("idle"); setConnectionMessage("");
    const preset = provider === "custom" ? undefined : aiProviderPresets[provider];
    const next = { provider, endpoint: preset?.endpoint ?? (local ? "" : settings.endpoint), model: preset?.model ?? settings.model };
    if (!canReuseAiKey(settings, next)) { setDraftKey(undefined); setKeyError(false); }
    setSettings((current) => ({ ...current, ...next }));
  };
  const selectedStorageDescription = t(apiKeyStorageOptions.find((option) => option.value === settings.apiKeyStorage)?.description ?? "退出浏览器后需重新填写。");
  const title = t("AI 助手");
  const description = t("使用云端或本地模型整理收藏。修改后请保存设置。");

  if (!savedSettings) return <div className="settings-form">
    <SettingsHeader title={title} description={description} />
    {error ? <p className="form-error" role="alert">{error}</p> : <p role="status">{t("正在读取…")}</p>}
  </div>;

  return <div className="settings-form">
    <SettingsHeader title={title} description={description} action={<Button variant="primary" size="sm" isDisabled={state === "saving"} onPress={() => void save()}>{state === "saving" ? t("保存中…") : t("保存设置")}</Button>} />
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("整理收藏")} />
      <SettingsCard><Switch className="settings-option-switch" label={t("启用 AI 整理")} description={t("关闭后，已有描述和标签会保留，收藏、编辑和搜索仍可正常使用。")} isSelected={settings.enabled} onChange={(enabled) => setSettings((current) => ({ ...current, enabled }))} /></SettingsCard>
    </section>
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("服务与模型")} />
      <SettingsCard className="ai-settings-card">
        <SettingsRow title={t("服务商")} description={t("选择服务商后会自动填入默认接口地址和模型。")} control={<SelectMenu<AiSettings["provider"]> label={t("服务商")} value={settings.provider} options={aiProviderOptions.map((option) => ({ ...option, label: t(option.label) }))} onChange={setProvider} className="ai-provider-select" />} />
        <SettingsRow title={t("接口地址")} description={local ? t("请先启动 Ollama 并下载模型。本地连接无需密钥。") : t("请确认接口地址与密钥所属的服务区域一致。")} control={<Field className="field-reset-background" label={t("接口地址")} value={settings.endpoint} onChange={(endpoint) => {
          if (!canReuseAiKey(settings, { ...settings, endpoint })) setDraftKey(undefined);
          setSettings((current) => ({ ...current, endpoint }));
          setKeyError(false);
          setConnectionState("idle");
          setConnectionMessage("");
        }} placeholder="https://api.openai.com/v1" />} />
        <AiModelSelect key={settings.provider} settings={settings} apiKey={apiKey} provider={settings.provider} value={settings.model} onChange={(model) => { setConnectionState("idle"); setConnectionMessage(""); setSettings((current) => ({ ...current, model })); }} />
        {!local && <SettingsRow title={t("API 密钥")} description={hasApiKey ? t("留空可继续使用已保存的密钥。") : t("使用所选服务商提供的密钥。")} control={<Field className="field-reset-background" label={t("API 密钥")} type="password" value={apiKey} onChange={(key) => { setDraftKey({ provider: settings.provider, endpoint: settings.endpoint, value: key }); setKeyError(false); }} placeholder={hasApiKey ? t("已保存") : t("输入 API 密钥")} isInvalid={keyError && settings.enabled} aria-describedby={keyError && settings.enabled ? "ai-key-save-error" : undefined} />}>
          {keyError && settings.enabled ? <p id="ai-key-save-error" className="form-error" role="alert">{t("请输入 API 密钥。")}</p> : null}
        </SettingsRow>}
        {!local && <SettingsRow title={t("密钥保存方式")} description={selectedStorageDescription} control={<SelectMenu<ApiKeyStorage> label={t("密钥保存方式")} value={settings.apiKeyStorage} options={apiKeyStorageOptions.map((option) => ({ ...option, label: t(option.label), description: t(option.description) }))} onChange={(apiKeyStorage) => setSettings((current) => ({ ...current, apiKeyStorage }))} className="settings-select-menu" />} />}
        <SettingsRow title={t("测试连接")} description={t("发送一条测试请求，不会保存设置或密钥。")} control={<Button variant="quiet" size="sm" isDisabled={connectionState === "testing"} onPress={() => void testConnection()}><RiRefreshLine size={15} />{connectionState === "testing" ? t("正在测试…") : t("测试连接")}</Button>} >{connectionMessage ? <span className={connectionState === "success" ? "is-success" : "is-error"} role="status">{connectionMessage}</span> : null}</SettingsRow>
      </SettingsCard>
    </section>
    <AiPreferences settings={settings} change={(preferences) => setSettings((current) => ({ ...current, preferences }))} preview={preview} />
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("整理任务")} />
      <AiTasks saved={savedSettings} retry={retryFailed} />
    </section>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {state === "saved" ? <p className="form-success" role="status">{t("AI 设置已保存")}</p> : null}
  </div>;
}

function BackupSettings() {
  const { showToast } = useToast();
  const [selected, setSelected] = useState<{ name: string; backup: Backup }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const exportFile = async () => {
    setBusy(true); setError(""); setResult("");
    try {
      const backup = await createBackup();
      const file = new Blob([JSON.stringify(backup)], { type: "application/json" });
      if (file.size > MAX_BACKUP_BYTES) throw new Error(t("备份超过 100 MB，当前版本无法安全处理；未下载不可恢复的文件。"));
      const url = URL.createObjectURL(file); const link = document.createElement("a"); link.href = url; link.download = `wispora-backup-${new Date().toISOString().slice(0, 10)}.json`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setResult(tf("已准备下载：{count} 个收藏项，含标签、快照、封面和灵感集。", { count: backup.savedItems.length }));
      showToast(t("备份文件已准备下载"), { tone: "success" });
    } catch (cause) { setError(cause instanceof Error ? t(cause.message) : t("导出失败，未生成备份文件。请检查浏览器存储空间后重试。")); } finally { setBusy(false); }
  };
  const chooseFile = async (file?: File) => {
    setSelected(undefined); setError(""); setResult(""); if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) { setError(t("备份文件超过 100 MB，未读取。请先检查文件来源。")); return; }
    setBusy(true);
    try { setSelected({ name: file.name, backup: parseBackup(JSON.parse(await file.text()) as unknown) }); } catch (cause) { setError(cause instanceof Error ? t(cause.message) : t("无法读取备份文件。")); } finally { setBusy(false); }
  };
  const restore = async () => {
    if (!selected) return;
    setBusy(true); setError(""); setResult("");
    try { const outcome = await restoreBackup(selected.backup); setResult(tf("恢复完成：新增 {added} 个收藏项，跳过 {skipped} 个已有项，新增 {collections} 个灵感集。", outcome)); setSelected(undefined); showToast(tf("恢复完成：新增 {count} 个收藏项", { count: outcome.added }), { tone: "success" }); } catch (cause) { setError(cause instanceof Error ? t(cause.message) : t("恢复失败；数据库事务已回滚，原有数据未删除。")); } finally { setBusy(false); }
  };
  return <div className="settings-form">
    <SettingsHeader title={t("备份与恢复")} description={t("下载收藏库备份，或从备份中恢复内容。恢复时不会覆盖或删除现有收藏。")} />
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("收藏库备份")} />
      <SettingsCard className="backup-settings-card">
        <SettingsRow title={t("导出备份")} description={t("包含收藏项（含归档项）、标签、正文快照、封面、灵感集和待处理任务。")} control={<Button variant="soft" isDisabled={busy} onPress={() => void exportFile()}>{t("下载备份文件")}</Button>} />
        <SettingsRow title={t("从备份恢复")} description={t("类型和网址都相同的收藏项会跳过，但仍会加入备份中对应的灵感集。")} control={<FilePickerButton variant="soft" accept=".json,application/json" isDisabled={busy} onSelect={(file) => void chooseFile(file)}>{t("选择 JSON 备份")}</FilePickerButton>}>
          {selected ? <div className="settings-backup-preview"><strong>{selected.name}</strong><span>{selected.backup.savedItems.length}{t(" 个收藏项 · ")}{selected.backup.snapshots.length}{t(" 份快照 · ")}{selected.backup.tags.length}{t(" 个标签")}</span><Button variant="primary" isDisabled={busy} onPress={() => void restore()}>{t("确认恢复")}</Button></div> : null}
        </SettingsRow>
      </SettingsCard>
      {error ? <p className="form-error" role="alert">{error}</p> : null}{result ? <p className="form-success" role="status">{result}</p> : null}
    </section>
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("隐私与设备迁移")} description={t("备份包含私人收藏和网页正文，请妥善保管。")} />
      <SettingsCard><SettingsRow title={t("AI 设置")} description={t("备份不包含 AI 设置和密钥。恢复时会保留当前配置，换用新浏览器时需重新设置。")} control={<RiShieldCheckLine size={20} aria-hidden="true" />} /></SettingsCard>
    </section>
  </div>;
}


function ArchiveSettings() {
  const { showToast, showUndoToast } = useToast();
  const items = useLiveQuery(async () => (await inspirationRepository.listLibraryItems()).filter((item) => item.archivedAt).sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0)), []) ?? [];
  const restoreItem = async (id: string) => {
    const item = items.find((candidate) => candidate.id === id);
    await inspirationRepository.setArchived(id, false);
    showUndoToast(t("已取消归档"), {
      subject: item?.title,
      onUndo: async () => {
        try {
          await inspirationRepository.setArchived(id, true);
          showToast(t("已恢复归档"), { tone: "success" });
        } catch {
          showToast(t("撤回取消归档失败，请稍后重试"), { tone: "danger" });
        }
      },
    });
  };
  const restoreDeletedItem = async (deleted: DeletedSavedItem) => {
    try {
      const restored = await inspirationRepository.restoreSavedItem(deleted);
      showToast(restored ? t("已撤回删除") : t("撤回失败：收藏项已存在"), { tone: restored ? "success" : "danger" });
    } catch {
      showToast(t("撤回失败，请稍后重试"), { tone: "danger" });
    }
  };
  const deleteArchivedItem = async (id: string) => {
    const deleted = await inspirationRepository.deleteSavedItem(id);
    if (!deleted) return;
    showUndoToast(t("已删除收藏项"), { subject: deleted.item.title, onUndo: () => restoreDeletedItem(deleted) });
  };
  return <div className="settings-form">
    <SettingsHeader title={t("归档")} description={t("归档后，收藏项会从收藏库中隐藏。你可以在这里恢复或永久删除它们。")} />
    <section className="settings-form-section"><SettingsSectionHeading title={t("已归档的收藏项")} /><SettingsCard className="archive-settings-list">{items.length ? items.map((item) => <article className="settings-list-row" key={item.id}><div><strong>{item.title}</strong><span>{formatUiDate(item.archivedAt!, true)}</span></div><div className="settings-list-actions"><Button size="sm" variant="soft" onPress={() => void restoreItem(item.id)}>{t("恢复")}</Button><Button size="sm" variant="dangerGhost" onPress={() => void deleteArchivedItem(item.id)}>{t("删除")}</Button></div></article>) : <div className="settings-empty-row">{t("归档的收藏项会显示在这里。")}</div>}</SettingsCard></section>
  </div>;
}

const themeOptions: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: "system", label: "跟随系统" },
  { value: "dark", label: "深色" },
  { value: "light", label: "浅色" },
];
const languageOptions: ReadonlyArray<{ value: LanguagePreference; label: string }> = [
  { value: "system", label: "跟随系统" },
  { value: "zh-CN", label: "中文" },
  { value: "en-US", label: "English" },
];

function ThemePreviewScene({ tone, half }: { tone: "dark" | "light"; half?: "left" | "right" }) {
  return <span className={`theme-preview-scene theme-preview--${tone}${half ? ` theme-preview-scene--${half}` : ""}`}>
    <span className="theme-preview-sidebar">
      <span className="theme-preview-lights"><i /><i /><i /></span>
      <span className="theme-preview-sidebar-lines"><i /><i /><i /></span>
      <span className="theme-preview-sidebar-bottom" />
    </span>
    <span className="theme-preview-main">
      <span className="theme-preview-heading" />
      <span className="theme-preview-subtitle" />
      <span className="theme-preview-tiles"><i /><i /><i /></span>
      <span className="theme-preview-footer" />
    </span>
  </span>;
}

function AppearanceSettings() {
  const theme = useSyncExternalStore(subscribeThemePreference, getThemePreferenceSnapshot);
  const language = useLanguagePreference();
  return <div className="settings-form">
    <SettingsHeader title={t("外观与语言")} />
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("界面显示")} />
      <SettingsCard className="appearance-settings-card">
        <SettingsRow
          title={t("主题")}
          description={t("选择“跟随系统”后，主题会随系统切换深浅模式。")}
          control={
            <RadioGroup label={t("主题")} className="appearance-theme-options" showOptionTooltips orientation="horizontal" value={theme} options={themeOptions.map((option) => ({ ...option, label: t(option.label) }))} onChange={(next) => void setThemePreference(next)} renderOption={(option) => <>
              <span className={`theme-preview theme-preview--${option.value}`} aria-hidden="true">
                {option.value === "system" ? <><ThemePreviewScene tone="dark" half="left" /><ThemePreviewScene tone="light" half="right" /></> : <ThemePreviewScene tone={option.value} />}
              </span>
              <span className="sr-only">{option.label}</span>
            </>} />
          }
        />
        <SettingsRow
          title={t("界面语言")}
          description={t("AI 默认跟随界面语言，也可在 AI 助手中单独设置。已保存的内容保持不变。")}
          control={
            <SelectMenu label={t("界面语言")} value={language} options={languageOptions.map((option) => ({ ...option, label: t(option.label) }))} onChange={(next) => void setLanguagePreference(next)} />
          }
        />
      </SettingsCard>
    </section>
  </div>;
}

function AboutSettings({ onChangelog }: { onChangelog: () => void }) {
  const { showToast } = useToast();
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const version = productVersion;
  const showUpdateResult = (result: { status: "no_update" | "update_available"; availableVersion?: string }) => {
    if (result.status === "no_update") {
      showToast(t("已经是最新版本"), { tone: "success" });
    } else {
      showToast(result.availableVersion
        ? tf("发现新版本 v{version}，请关闭扩展页面等待浏览器更新。", { version: result.availableVersion })
        : t("发现新版本，请关闭扩展页面等待浏览器更新。"), { tone: "info" });
    }
  };
  const checkForUpdates = async () => {
    if (typeof browser === "undefined" || !browser.runtime?.requestUpdateCheck) {
      showToast(t("请在已安装的浏览器扩展中检查更新。"), { tone: "info" });
      return;
    }
    if (recentUpdateCheck && recentUpdateCheck.installedVersion === version && Date.now() - recentUpdateCheck.checkedAt < UPDATE_CHECK_CACHE_MS) {
      showUpdateResult(recentUpdateCheck);
      return;
    }
    setIsCheckingUpdate(true);
    try {
      const result = await browser.runtime.requestUpdateCheck();
      if (result.status === "throttled") {
        showToast(t("暂时无法确认是否有更新，请稍后再试。"), { tone: "warning" });
        return;
      }
      recentUpdateCheck = { installedVersion: version, status: result.status, availableVersion: displayUpdateVersion(result.version), checkedAt: Date.now() };
      showUpdateResult(recentUpdateCheck);
    } catch {
      showToast(t("检查更新失败，请稍后重试。"), { tone: "danger" });
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  return <div className="settings-form about-settings">
    <SettingsHeader title={t("关于 Wispora")} />
    <div className="about-product">
      <BrandLogo variant="mark" className="about-product-mark" decorative />
      <h2><BrandLogo variant="wordmark" className="about-product-wordmark" /></h2>
      <p>{t("在浏览器中收藏、整理和回顾网站、文章与关注源。")}</p>
    </div>
    <SettingsCard className="about-details">
      <SettingsRow title={t("开发者")} description="Leo" control={<a className="button button-soft" href="https://github.com/leoyug" target="_blank" rel="noopener noreferrer">{t("访问 GitHub 主页")} <RiArrowRightUpLine size={16} aria-hidden="true" /></a>} />
      <SettingsRow title={t("当前版本")} description={tf("Wispora v{version} · 收藏库保存在当前浏览器中。", { version })} control={<Button variant="soft" isDisabled={isCheckingUpdate} onPress={() => void checkForUpdates()}>{isCheckingUpdate ? t("正在检查…") : t("检查更新")}</Button>} />
      <SettingsRow title={t("更新与反馈")} control={<div className="about-support-links">
        <Button variant="ghost" size="sm" onPress={onChangelog}>{t("查看更新日志")}</Button>
        <a href="https://github.com/leoyug/Wispora" target="_blank" rel="noopener noreferrer">GitHub <RiArrowRightUpLine size={16} aria-hidden="true" /></a>
        <a href="https://github.com/leoyug/Wispora/issues" target="_blank" rel="noopener noreferrer">{t("反馈问题")} <RiArrowRightUpLine size={16} aria-hidden="true" /></a>
      </div>} />
    </SettingsCard>
  </div>;
}

const settingsGroups = [
  { title: "个人偏好", items: [
    { id: "general", icon: RiSettings3Line, label: "通用" },
    { id: "appearance", icon: RiPaletteLine, label: "外观与语言" },
  ] },
  { title: "收藏管理", items: [
    { id: "tags", icon: RiPriceTag3Line, label: "管理标签" },
    { id: "archive", icon: RiArchiveLine, label: "归档" },
    { id: "bookmarks", icon: RiBookmarkLine, label: "导入书签" },
    { id: "legacy-views", icon: RiFolderTransferLine, label: "迁移快捷视图" },
  ] },
  { title: "智能功能", items: [
    { id: "ai", icon: RiSparkling2Line, label: "AI 助手" },
    { id: "digest", icon: RiNewspaperLine, label: "内容简报" },
  ] },
  { title: "数据与隐私", items: [
    { id: "backup", icon: RiDatabase2Line, label: "备份与恢复" },
  ] },
  { title: "其他", items: [
    { id: "changelog", icon: RiListCheck2, label: "更新日志" },
    { id: "about", icon: RiInformationLine, label: "关于 Wispora" },
  ] },
] as const;
type SettingsSection = (typeof settingsGroups)[number]["items"][number]["id"];

export function SettingsPage({ initialSection = "appearance", digestFrequency }: { initialSection?: SettingsSection; digestFrequency?: DigestFrequency }) {
  const [section, setSection] = useState(initialSection);
  const contentRef = useRef<HTMLDivElement>(null);
  const previousSection = useRef(section);
  const items = useLiveQuery(() => inspirationRepository.listLibraryItems(), []) ?? [];
  const views = useLiveQuery(() => inspirationRepository.listLibrarySavedViews(), []);
  const legacyViews = (views ?? []).filter((view) => !view.isSystem);
  const availableSections = settingsGroups.map(({ title, items }) => ({
    title, items: items.filter(({ id }) => id !== "legacy-views" || legacyViews.length > 0),
  }));
  const selectedSection = availableSections.some((group) => group.items.some(({ id }) => id === section)) ? section : "appearance";

  useLayoutEffect(() => {
    if (previousSection.current === selectedSection) return;
    previousSection.current = selectedSection;
    const animations = contentRef.current ? rise(contentRef.current) : [];
    return () => animations.forEach((animation) => animation.cancel());
  }, [selectedSection]);

  const sectionContent = selectedSection === "general" ? <GeneralSettings /> : selectedSection === "digest" ? <DigestSettings frequency={digestFrequency} /> : selectedSection === "bookmarks" ? <BookmarkSettings /> : selectedSection === "tags" ? <TagsSettings /> : selectedSection === "ai" ? <AiSettings /> : selectedSection === "backup" ? <BackupSettings /> : selectedSection === "archive" ? <ArchiveSettings /> : selectedSection === "legacy-views" ? <LegacyViewMigration views={legacyViews} items={items} /> : selectedSection === "changelog" ? <ChangelogSettings /> : selectedSection === "about" ? <AboutSettings onChangelog={() => setSection("changelog")} /> : <AppearanceSettings />;

  return <AppShell
    items={items}
    activeScope="all"
    settingsNavigation={(compact, onNavigate) => <>
      {availableSections.map(({ title, items }) => <section key={title}>
      {!compact && <p className="nav-label">{t(title)}</p>}
      <div className="nav-list">
      {items.map(({ id, label, icon: Icon }) => <SidebarNavItem
        key={id}
        icon={<Icon size={17} aria-hidden="true" />}
        label={t(label)}
        isActive={selectedSection === id}
        onPress={() => { onNavigate?.(); setSection(id); }}
        tooltip={compact ? t(label) : undefined}
      />)}
      {title === "其他" && import.meta.env.DEV ? <SidebarNavItem
        icon={<RiLayoutGridLine size={17} aria-hidden="true" />}
        label={t("设计系统")}
        onPress={() => { onNavigate?.(); window.location.hash = "#design-system"; }}
        tooltip={compact ? t("设计系统") : undefined}
      /> : null}
      </div></section>)}
    </>}
  >
    <div className="settings-page">
      <div ref={contentRef} className="settings-page-content">{sectionContent}</div>
    </div>
  </AppShell>;
}
