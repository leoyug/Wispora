import { ReaderFonts } from "./ReaderFonts";
import { ButtonStyleDescription } from "@/src/features/settings/ButtonStyleDescription";
import { getButtonStyle, setButtonStyle, subscribeButtonStyle, type ButtonStyle } from "@/src/lib/buttonPreference";
import { PrivacySettings } from "./PrivacySettings";
import { AiPreferences, AiTasks, OrganizationExample } from "./AiPreferences";
import { validatePreferences, defaultPreferences } from "@/src/ai/preferences";
import { appearanceChoices, saveGeneral, useGeneralPreferences } from "@/src/lib/generalPreferences";
import { GeneralSettings } from "./GeneralSettings";
import {
  ShieldIcon,
  ArchiveIcon,
  DatabaseIcon,
  HardDriveIcon,
  TagsIcon,
  NewspaperIcon,
  RecentIcon,
  ColorPaletteIcon,
  ExternalLinkIcon,
  GridIcon,
  ImportIcon,
  InfoCircleIcon,
  SparklesIcon,
  KeySquareIcon,
  LinkIcon,
  SettingsIcon,
  BookmarkIcon,
} from "@/src/components/ui/icons";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { watchAiRevocations, isLocalProvider, validateEndpoint, canReuseAiKey, endpointPermissionPattern, defaultAiSettings } from "@/src/ai/config";
import { withRequestedHostPermissions } from "@/src/ai/hostPermissions";
import { TransferSettings } from "./TransferSettings";
import type { AiSettings, AiSettingsView, ApiKeyStorage } from "@/src/ai/types";
import { AiModelSelect } from "@/src/components/ai/AiModelSelect";
import { AiProviderPicker } from "@/src/components/ai/AiProviderPicker";
import { aiProviderPresets } from "@/src/ai/presets";
import type { ExtensionRequest } from "@/src/capture/types";
import { AppShell } from "@/src/components/layout/AppShell";
import { SidebarNavItem } from "@/src/components/layout/SidebarNavItem";
import { Button, buttonStyles } from "@/src/components/ui/Button";
import { BrandLogo } from "@/src/components/brand/BrandLogo";
import { ConfirmDialog } from "@/src/components/ui/ConfirmDialog";
import { Field, Input } from "@/src/components/ui/Field";
import { BackupSettings, DataSettings } from "./BackupSettings";

import { RadioGroup } from "@/src/components/ui/RadioGroup";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { Switch } from "@/src/components/ui/Switch";
import { useToast } from "@/src/components/ui/Toast";
import { inspirationRepository, type DeletedSavedItem } from "@/src/db/repository";
import { getThemePreferenceSnapshot, setThemePreference, subscribeThemePreference, type ThemePreference } from "@/src/lib/themePreferences";
import { t, tf } from "@/src/i18n/ui";
import { formatUiDate } from "@/src/i18n/date";
import { SettingsListHeader, SettingsActions, SettingsReveal, SettingsHeader, SettingsSectionHeading, SettingsCard, SettingsRow } from "@/src/components/settings/SettingsPrimitives";
import { DigestSettings } from "@/src/features/digest/DigestSettings";

import { LegacyViewMigration } from "./LegacyViewMigration";
import { displayUpdateVersion, productVersion } from "@/src/lib/extensionVersion";
import { ChangelogSettings } from "./ChangelogSettings";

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
    <SettingsHeader title={t("管理标签", "settingsNav")} />
    <section className="settings-form-section">
      <SettingsListHeader title={t("全部标签")} description={t("改名后与其他标签同名时，两个标签会自动合并。")} query={query} onSearch={setQuery} placeholder={t("搜索标签")}/>
      <SettingsCard className="tag-settings-list">
        {visibleTags.length ? visibleTags.map((tag) => <div className="settings-list-row" key={tag.id}>
          {editingId === tag.id ? <Input autoFocus value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void save(tag.id); if (event.key === "Escape") setEditingId(undefined); }} aria-label={tf("重命名 {name}", { name: tag.name })} /> : <div><strong>{tag.name}</strong><span>{tag.usageCount}{t(" 个收藏项")}</span></div>}
          <div className="settings-list-actions">{editingId === tag.id ? <Button size="sm" variant="primary" onPress={() => void save(tag.id)}>{t("保存")}</Button> : <Button size="sm" variant="muted" onPress={() => { setEditingId(tag.id); setName(tag.name); setDeleteId(undefined); }}>{t("重命名")}</Button>}<Button size="sm" variant="dangerGhost" onPress={() => setDeleteId(tag.id)}>{t("删除")}</Button></div>
        </div>) : <div className="settings-empty-row">{normalizedQuery ? t("没有匹配的标签。") : t("还没有标签。可在收藏项详情中添加。")}</div>}
      </SettingsCard>
    </section>
  </div><ConfirmDialog isOpen={Boolean(deleteTag)} title={t("删除标签？")} description={deleteTag ? tf("这将从收藏项中移除“{name}”，此操作无法撤销。", { name: deleteTag.name }) : ""} onClose={() => setDeleteId(undefined)} onConfirm={() => deleteTag ? deleteTagItem(deleteTag.id) : undefined} /></>;
}

function AiSettings({ providers }: { providers: boolean }) {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<AiSettings>(defaultAiSettings);
  const [savedSettings, setSavedSettings] = useState<AiSettingsView>();
  const [draftKey, setDraftKey] = useState<(Pick<AiSettings, "provider" | "endpoint"> & { value: string })>();
  const apiKey = draftKey && canReuseAiKey(draftKey, settings) ? draftKey.value : "";
  const [saving, setSaving] = useState(false);
  const [connectionState, setConnectionState] = useState<"idle" | "testing" | "success" | "error">("idle");
  const [connectionMessage, setConnectionMessage] = useState("");
  const [error, setError] = useState("");
  const [endpointError, setEndpointError] = useState("");
  const [keyError, setKeyError] = useState(false);
  const local = isLocalProvider(settings.provider);
  const hasApiKey = savedSettings?.hasApiKey && canReuseAiKey(savedSettings, settings);

  useEffect(() => {
    void sendExtensionMessage<AiSettingsView>({ type: "ai:config:get" })
      .then((view) => { setSettings(view); setSavedSettings(view); })
      .catch((reason) => setError(reason instanceof Error ? t(reason.message) : t("无法读取 AI 设置")));
  }, []);

  useEffect(() => watchAiRevocations(feature => {
    if (feature !== "organization") return;
    setSettings(current => ({ ...current, enabled: false }));
    setSavedSettings(current => current && { ...current, enabled: false });
  }), []);

  function checkEndpoint() {
    setEndpointError("");
    try {
      validateEndpoint(settings);
      return true;
    } catch (reason) {
      const message = reason instanceof Error && !(reason instanceof TypeError)
        ? t(reason.message) : t("请输入有效的接口地址。");
      if (providers) setEndpointError(message);
      else showToast(message, { tone: "danger" });
      return false;
    }
  }
  const save = async () => {
    if (!checkEndpoint()) return;
    setSaving(true);
    setError("");
    setKeyError(false);
    try {
      if (!settings.model.trim()) throw new Error("请填写模型 ID。");
      if (settings.enabled) {
        validatePreferences(settings.preferences ?? defaultPreferences);
        if (!local && !apiKey.trim() && !hasApiKey) throw new Error("请填写 API Key。");
      }
      const view = await withRequestedHostPermissions(settings.enabled ? [endpointPermissionPattern(settings.endpoint)] : [], (granted) => {
        if (settings.enabled && !granted) {
          if (!savedSettings?.enabled) {
            setSettings(current => ({ ...current, enabled: false }));
            throw new Error("未获得服务访问权限，自动整理未开启。");
          }
          throw new Error("请允许访问服务商的域名，以便发送 AI 请求。");
        }
        return sendExtensionMessage<AiSettingsView>({ type: "ai:config:save", settings: { ...settings, apiKey: apiKey.trim() || undefined } });
      });
      setSettings(view); setSavedSettings(view); setDraftKey(undefined);
      showToast(t("AI 设置已保存"), { tone: "success" });
    } catch (reason) {
      if (providers && reason instanceof Error && reason.message === "请填写 API Key。") setKeyError(true);
      else {
        const message = reason instanceof Error ? t(reason.message) : t("保存 AI 设置失败");
        showToast(message, { tone: "danger" });
      }
    } finally {
      setSaving(false);
    }
  };
  const [example,setExample]=useState(false)
  const retryFailed = async (itemId?: string) => {
    setError("");
    try { await sendExtensionMessage(itemId ? { type: "ai:retry", itemId } : { type: "ai:retry-failed" }); }
    catch (reason) { showToast(reason instanceof Error ? t(reason.message) : t("重试 AI 任务失败"), { tone: "danger" }); }
  };
  const testConnection = async () => {
    if (!checkEndpoint()) return;
    setConnectionState("testing"); setConnectionMessage("");
    try {
      await withRequestedHostPermissions([endpointPermissionPattern(settings.endpoint)], (granted) => {
        if (!granted) throw new Error("请允许访问服务商的域名，以便测试连接。");
        return sendExtensionMessage({ type: "ai:config:test", settings: { ...settings, apiKey: apiKey.trim() || undefined } });
      });
      setConnectionState("success"); setConnectionMessage(t("连接成功，模型可用。"));
    } catch (reason) { setConnectionState("error"); setConnectionMessage(reason instanceof Error ? t(reason.message) : t("连接测试失败")); }
  };
  const setProvider = (provider: AiSettings["provider"]) => {
    setConnectionState("idle"); setConnectionMessage("");
    setEndpointError("");
    const preset = provider === "custom" ? undefined : aiProviderPresets[provider];
    const next = { provider, endpoint: preset?.endpoint ?? (local ? "" : settings.endpoint), model: preset?.model ?? settings.model };
    if (!canReuseAiKey(settings, next)) { setDraftKey(undefined); setKeyError(false); }
    setSettings((current) => ({ ...current, ...next }));
  };
  const selectedStorageDescription = t(apiKeyStorageOptions.find((option) => option.value === settings.apiKeyStorage)?.description ?? "退出浏览器后需重新填写。");
  const title = providers ? t("提供商", "settingsNav") : t("AI 整理", "settingsNav");
  const description = providers ? t("连接云端或本地模型，供 AI 整理和内容简报使用。") : t("请先在「提供商」中配置模型。");

  if (!savedSettings) return <div className="settings-form">
    <SettingsHeader title={title} />
    {error ? <p className="form-error" role="alert">{error}</p> : <p role="status">{t("正在读取…")}</p>}
  </div>;

  const saveButton = (
    <Button variant="primary" raisedVariant="raisedPrimary" size="sm" isDisabled={saving} onPress={() => void save()}>
      {saving ? t("保存中…") : t("保存设置")}
    </Button>
  );
  return <div className="settings-form">
    <SettingsHeader title={title} action={providers ? saveButton : (
      <SettingsActions onPreview={() => setExample(true)}>{saveButton}</SettingsActions>
    )} />
    {example && <OrganizationExample settings={settings} close={() => setExample(false)} />}
    {providers ? (
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("服务与模型", "settingsSection")} description={description} />
      <SettingsCard className="ai-settings-card">
        <SettingsRow title={t("服务商")} description={t("选择服务商后会自动填入默认接口地址和模型。")} control={<AiProviderPicker value={settings.provider} onChange={setProvider} />} />
        <SettingsRow title={t("接口地址")} description={local ? t("请先启动 Ollama 并下载模型。本地连接无需密钥。") : t("请确认接口地址与密钥所属的服务区域一致。")} control={<Field className="field-reset-background" label={t("接口地址")} value={settings.endpoint} onChange={(endpoint) => {
          if (!canReuseAiKey(settings, { ...settings, endpoint })) setDraftKey(undefined);
          setEndpointError("");
          setSettings((current) => ({ ...current, endpoint }));
          setKeyError(false);
          setConnectionState("idle");
          setConnectionMessage("");
        }} placeholder="https://api.openai.com/v1" isInvalid={!!endpointError} aria-describedby={endpointError ? "ai-endpoint-error" : undefined} />}>
          {endpointError && <p id="ai-endpoint-error" className="form-error" role="alert">{endpointError}</p>}
        </SettingsRow>
        <AiModelSelect onCatalog={media => setSettings(current => ({ ...current, media }))} key={settings.provider} settings={settings} apiKey={apiKey} provider={settings.provider} value={settings.model} onChange={(model) => { setConnectionState("idle"); setConnectionMessage(""); setSettings((current) => ({ ...current, model })); }} />
        {!local && <SettingsRow title={t("API 密钥")} description={hasApiKey ? t("留空可继续使用已保存的密钥。") : t("使用所选服务商提供的密钥。")} control={<Field className="field-reset-background" label={t("API 密钥")} type="password" value={apiKey} onChange={(key) => { setDraftKey({ provider: settings.provider, endpoint: settings.endpoint, value: key }); setKeyError(false); }} placeholder={hasApiKey ? t("已保存") : t("输入 API 密钥")} isInvalid={keyError && settings.enabled} aria-describedby={keyError && settings.enabled ? "ai-key-save-error" : undefined} />}>
          {keyError && settings.enabled ? <p id="ai-key-save-error" className="form-error" role="alert">{t("请输入 API 密钥。")}</p> : null}
        </SettingsRow>}
        {!local && <SettingsRow title={t("密钥保存方式")} description={selectedStorageDescription} control={<SelectMenu<ApiKeyStorage> label={t("密钥保存方式")} value={settings.apiKeyStorage} options={apiKeyStorageOptions.map((option) => ({ ...option, label: t(option.label), description: t(option.description) }))} onChange={(apiKeyStorage) => setSettings((current) => ({ ...current, apiKeyStorage }))} className="settings-select-menu" />} />}
        <SettingsRow title={t("测试连接")} description={t("发送一条测试请求，不会保存设置或密钥。")} control={<div className="ai-connection-test">{connectionMessage ? <span className={connectionState === "success" ? "is-success" : "is-error"} role="status">{connectionMessage}</span> : null}<Button variant="muted" size="sm" isDisabled={connectionState === "testing"} onPress={() => void testConnection()}><LinkIcon size={18} aria-hidden="true" />{connectionState === "testing" ? t("正在测试…") : t("测试连接")}</Button></div>} />
      </SettingsCard>
    </section>
    ) : <>
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("启用 AI 整理")} description={!local&&!hasApiKey?description:undefined} />
      <SettingsCard><Switch className="settings-option-switch" label={t("启用自动整理")} description={t("关闭后，已有描述和标签会保留，收藏、编辑和搜索仍可正常使用。")} isSelected={settings.enabled} onChange={(enabled) => setSettings((current) => ({ ...current, enabled }))} /></SettingsCard>
    </section>
    <SettingsReveal>{settings.enabled&&<AiPreferences settings={settings} change={(preferences)=>setSettings(current=>({...current,preferences}))}/>}</SettingsReveal>
    <AiTasks saved={savedSettings} retry={retryFailed}/>
    </>}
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
    <SettingsHeader title={t("归档", "settingsNav")} />
    <section className="settings-form-section"><SettingsSectionHeading title={t("已归档的收藏项")} description={t("归档后，收藏项会从收藏库中隐藏。你可以在这里恢复或永久删除它们。")} /><SettingsCard className="archive-settings-list">{items.length ? items.map((item) => <article className="settings-list-row" key={item.id}><div><strong>{item.title}</strong><span>{formatUiDate(item.archivedAt!, true)}</span></div><div className="settings-list-actions"><Button size="sm" variant="muted" onPress={() => void restoreItem(item.id)}>{t("恢复")}</Button><Button size="sm" variant="dangerGhost" onPress={() => void deleteArchivedItem(item.id)}>{t("删除")}</Button></div></article>) : <div className="settings-empty-row">{t("归档的收藏项会显示在这里。")}</div>}</SettingsCard></section>
  </div>;
}

const themeOptions: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: "system", label: "跟随系统" },
  { value: "dark", label: "深色" },
  { value: "light", label: "浅色" },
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
  const prefs = useGeneralPreferences();
  const { showToast } = useToast();
  function preference(name: keyof typeof appearanceChoices, label: string, description?: string) {
    const options = Object.entries(appearanceChoices[name]).map(([value, text]) => ({ value, label: t(text) }));
    return <SettingsRow title={label} description={description} control={
      <SelectMenu className="settings-select-menu" label={label} value={prefs[name]} options={options}
        onChange={(value) => void saveGeneral({ ...prefs, [name]: value }).catch(() =>
          showToast(t("保存失败，请稍后重试。"), { tone: "danger" }))} />
    } />;
  }
  const style = useSyncExternalStore(subscribeButtonStyle, getButtonStyle);
  const theme = useSyncExternalStore(subscribeThemePreference, getThemePreferenceSnapshot);
  return <div className="settings-form">
    <SettingsHeader title={t("外观", "settingsNav")} />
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
          title={t("按钮样式")}
          description={<ButtonStyleDescription />}
          control={
            <RadioGroup<ButtonStyle> label={t("按钮样式")} className="appearance-theme-options button-style-options"
              orientation="horizontal" value={style}
              options={[{ value: "flat", label: t("简约") }, { value: "raised", label: t("立体") }]}
              onChange={next => void setButtonStyle(next).catch(() => showToast(t("未能保存按钮样式，请重试。"), { tone: "danger" }))}
              renderOption={option => <span className="theme-preview button-style-preview">
                <span className={buttonStyles({ size: "sm", variant: option.value === "flat" ? "primary" : "raisedPrimary" })}>{option.label}</span>
              </span>}
            />
          }
        />
        {preference("interfaceDensity", t("界面密度"))}
        {preference("motion", t("减少动态效果"))}
      </SettingsCard>
    </section>
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("卡片与预览")} />
      <SettingsCard className="appearance-settings-card">
        {preference("cardRadius", t("卡片圆角"))}
        {preference("coverSource", t("工作台卡片封面"), t("缺少所选图片时自动生成封面。"))}
        {preference("coverRatio", t("封面比例"), t("原始比例会完整显示图片，网格中可能留白。"))}
        {preference("detailPreview", t("网站详情默认预览"), t("没有截图时先显示封面，可在详情顶部切换。"))}
      </SettingsCard>
    </section>
    <ReaderFonts />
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
    <SettingsHeader title={t("关于", "settingsNav")} />
    <div className="about-product">
      <BrandLogo variant="mark" className="about-product-mark" decorative />
      <h2><BrandLogo variant="wordmark" className="about-product-wordmark" /></h2>
      <p>{t("在浏览器中收藏、整理和回顾网站、文章与关注源。")}</p>
    </div>
    <SettingsCard className="about-details">
      <SettingsRow title={t("当前版本")} description={`Wispora v${version}`} control={<div className="about-support-links">
        <Button variant="muted" size="sm" onPress={onChangelog}>{t("查看更新日志")}</Button>
        <Button variant="muted" size="sm" isDisabled={isCheckingUpdate} onPress={() => void checkForUpdates()}>{isCheckingUpdate ? t("正在检查…") : t("检查更新")}</Button>
      </div>} />
      <SettingsRow title={t("开发者")} description="Leo" control={<a className={buttonStyles({ variant: "muted", size: "sm" })} href="https://github.com/leoyug" target="_blank" rel="noopener noreferrer">{t("访问 GitHub 主页")} <ExternalLinkIcon size={18} aria-hidden="true" /></a>} />
      <SettingsRow title={t("项目与反馈")} control={<div className="about-support-links">
        <a className={buttonStyles({ variant: "muted", size: "sm" })} href="https://github.com/leoyug/Wispora" target="_blank" rel="noopener noreferrer">GitHub <ExternalLinkIcon size={18} aria-hidden="true" /></a>
        <a className={buttonStyles({ variant: "muted", size: "sm" })} href="https://github.com/leoyug/Wispora/issues" target="_blank" rel="noopener noreferrer">{t("反馈问题")} <ExternalLinkIcon size={18} aria-hidden="true" /></a>
      </div>} />
    </SettingsCard>
  </div>;
}

const settingsGroups = [
  { title: "个人偏好", items: [
    { id: "general", icon: SettingsIcon, label: "通用" },
    { id: "appearance", icon: ColorPaletteIcon, label: "外观" },
  ] },
  { title: "收藏管理", items: [
    { id: "tags", icon: TagsIcon, label: "管理标签" },
    { id: "archive", icon: ArchiveIcon, label: "归档" },
    { id: "legacy-views", icon: ImportIcon, label: "迁移快捷视图" },
  ] },
  { title: "智能功能", items: [
    { id: "providers", icon: KeySquareIcon, label: "提供商" },
    { id: "ai", icon: SparklesIcon, label: "AI 整理" },
    { id: "digest", icon: NewspaperIcon, label: "内容简报" },
  ] },
  { title: "数据与隐私", items: [
    { id: "bookmarks", icon: BookmarkIcon, label: "导入与导出" },
    { id: "data", icon: HardDriveIcon, label: "数据管理" },
    { id: "backup", icon: DatabaseIcon, label: "数据备份" },
    { id: "privacy", icon: ShieldIcon, label: "隐私与权限" },
  ] },
  { title: "其他", items: [
    { id: "changelog", icon: RecentIcon, label: "更新日志" },
    { id: "about", icon: InfoCircleIcon, label: "关于" },
  ] },
] as const;
type SettingsSection = (typeof settingsGroups)[number]["items"][number]["id"];

export function SettingsPage({ initialSection = "appearance" }: { initialSection?: SettingsSection }) {
  const [section, setSection] = useState(initialSection);
  const contentRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{contentRef.current?.closest(".main-content")?.scrollTo(0,0)},[section]);
  const items = useLiveQuery(() => inspirationRepository.listLibraryItems(), []) ?? [];
  const views = useLiveQuery(() => inspirationRepository.listLibrarySavedViews(), []);
  const legacyViews = (views ?? []).filter((view) => !view.isSystem);
  const availableSections = settingsGroups.map(({ title, items }) => ({
    title, items: items.filter(({ id }) => id !== "legacy-views" || legacyViews.length > 0),
  }));
  const selectedSection = availableSections.some((group) => group.items.some(({ id }) => id === section)) ? section : "appearance";

  const sectionContent = selectedSection === "privacy" ? <PrivacySettings /> : selectedSection === "general" ? <GeneralSettings /> : selectedSection === "digest" ? <DigestSettings onAi={()=>setSection("providers")} loadAi={()=>sendExtensionMessage<AiSettingsView>({type:"ai:config:get"})} /> : selectedSection === "bookmarks" ? <TransferSettings items={items} /> : selectedSection === "tags" ? <TagsSettings /> : selectedSection === "ai" || selectedSection === "providers" ? <AiSettings key={selectedSection} providers={selectedSection === "providers"} /> : selectedSection === "data" ? <DataSettings /> : selectedSection === "backup" ? <BackupSettings /> : selectedSection === "archive" ? <ArchiveSettings /> : selectedSection === "legacy-views" ? <LegacyViewMigration views={legacyViews} items={items} /> : selectedSection === "changelog" ? <ChangelogSettings /> : selectedSection === "about" ? <AboutSettings onChangelog={() => setSection("changelog")} /> : <AppearanceSettings />;

  return <AppShell
    items={items}
    activeScope="all"
    settingsNavigation={(compact, onNavigate) => <>
      {availableSections.map(({ title, items }) => <section key={title}>
      {!compact && <p className="nav-label">{t(title, "settingsNav")}</p>}
      <div className="nav-list">
      {items.map(({ id, label, icon: Icon }) => <SidebarNavItem
        key={id}
        icon={<Icon size={20} aria-hidden="true" />}
        label={t(label, "settingsNav")}
        isActive={selectedSection === id}
        onPress={() => { onNavigate?.(); setSection(id); }}
        tooltip={compact ? t(label) : undefined}
      />)}
      {title === "其他" && import.meta.env.DEV ? <SidebarNavItem
        icon={<GridIcon size={20} aria-hidden="true" />}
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
