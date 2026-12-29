import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { useEffect, useRef, useState } from "react";
import { inspectAccess, openExtensionDetails, revokeAccess, watchAccess } from "@/src/ai/hostPermissions";
import { aiProviderPresets, inferProvider } from "@/src/ai/presets";
import { SettingsCard, SettingsHeader, SettingsRow, SettingsSectionHeading } from "@/src/components/settings/SettingsPrimitives";
import { Button, buttonStyles } from "@/src/components/ui/Button";
import { ChevronRightIcon, ExternalLinkIcon, InfoCircleIcon, WarningIcon, ShieldIcon } from "@/src/components/ui/icons";
import { ProviderMark } from "./ProviderMark";
import { Dialog, FormDialogHeader, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { useToast } from "@/src/components/ui/Toast";
import { Switch } from "@/src/components/ui/Switch";
import { getAppLanguageSnapshot } from "@/src/i18n/language";
import { t, tf } from "@/src/i18n/ui";
import { historyEnabled, observeHistory, searchHistoryRepository, setHistoryEnabled } from "@/src/search/searchHistory";
import "./privacy.css";

type Access = Awaited<ReturnType<typeof inspectAccess>>;

function SearchHistorySettings() {
  const [enabled, setEnabled] = useState<boolean>();
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () => void Promise.all([historyEnabled(), searchHistoryRepository.list()])
      .then(([value, entries]) => {
        if (active) { setEnabled(value); setCount(entries.length); }
      }).catch(() => setError(true));
    refresh();
    const stop = observeHistory(refresh);
    return () => { active = false; stop(); };
  }, []);

  async function update(value?: boolean) {
    setBusy(true);
    setError(false);
    try {
      if (value === undefined) {
        if (await searchHistoryRepository.clear()) setCount(0);
        else setError(true);
      } else {
        await setHistoryEnabled(value);
        setEnabled(value);
      }
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  return <section className="settings-form-section">
    <SettingsSectionHeading title={t("历史记录")} />
    <SettingsCard>
      <Switch className="settings-option-switch" label={t("保存搜索历史")}
        description={t("在搜索框中显示最近搜索，方便再次查找。关闭后保留已有记录。")}
        isSelected={enabled ?? false} isDisabled={busy || enabled === undefined} onChange={value => void update(value)} />
      <SettingsRow title={t("清空搜索历史")} description={tf("已保存 {count} 条搜索记录", { count })}
        control={<Button size="sm" variant="muted" isDisabled={busy || !count} onPress={() => void update()}>{t("清空")}</Button>} />
    </SettingsCard>
    {error && <p role="alert" className="form-error">{t("无法更新搜索历史，请重试。")}</p>}
  </section>;
}

function AccessDialog({ access, error, close, refresh }: {
  access?: Access; error: boolean; close: () => void; refresh: () => void;
}) {
  const { showToast } = useToast();
  const [selected, select] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [message, notify] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!busy && message) status.current?.focus({ preventScroll: true });
  }, [busy, message]);
  useEffect(() => {
    if (selected && !busy && !access?.origins.includes(selected)) {
      select(undefined);
      notify(t("授权列表已更新"));
    }
  }, [access, selected, busy]);

  async function confirm(origin: string) {
    if (busy) return;
    notify("");
    setBusy(true);
    const result = await revokeAccess(origin).catch(() => "failed");
    setBusy(false);
    if (result === "removed") {
      select(undefined);
      showToast(tf("已撤销 {domain} 的访问权限", { domain: origin.replace(/\/\*$/, "") }), { tone: "success" });
      notify(aiSelected ? aiRestore : siteRestore);
      refresh();
    } else notify(result === "busy" ? t("有任务正在使用权限，请稍后重试。") : t("撤销失败，请重试。"));
  }

  const aiSelected = selected === access?.aiOrigin && !!selected;
  const aiRestore = t("在「AI 整理」或「内容简报」中重新开启 AI 并保存。浏览器可能会直接恢复此前的授权。");
  const siteRestore = t("下次添加或导入该网站的链接时，开启信息补全。如浏览器询问，请允许访问。");
  const aiWarning = t("AI 整理和简报将停止使用此服务。密钥、设置和收藏会保留，已发送的数据无法撤回。");
  const siteWarning = t("Wispora 将停止从这个网站获取标题和封面。已有收藏不受影响。");
  const restoredHint = message === aiRestore || message === siteRestore;
  const ImpactIcon = selected ? WarningIcon : InfoCircleIcon;
  const temporaryNote = (access?.temporary ? tf("正在临时访问 {count} 个网站。", { count: access.temporary }) : "")
    + t("临时授权会在任务结束后自动释放，无需手动撤销。");

  return <ModalOverlay className="detail-overlay privacy-access-overlay" isOpen isDismissable={!busy} isKeyboardDismissDisabled={busy}
    onOpenChange={open => { if (!open && !busy) close(); }}>
    <Modal className="form-modal privacy-modal">
      <Dialog className="form-dialog">
        <FormDialogHeader title={t("服务与网站授权")} description={t("撤销后，Wispora 会停止访问对应服务或网站。已保存的收藏和标签会保留。")}
          icon="shield" onClose={close} closeLabel={t("关闭")} isDisabled={busy} />
        <ScrollArea orientation="vertical" viewportProps={{ className: "form-dialog-body privacy-access" }}>
          {error ? <Button onPress={refresh}>{t("读取授权失败，点击重试")}</Button> : !access ? <p>{t("正在读取…")}</p>
            : access.origins.length === 0 ? <div className="privacy-empty"><ShieldIcon size={32} />
              <p>{t("暂无服务或网站授权")}</p></div>
            : access.origins.map(origin => {
              const id = inferProvider(origin);
              const provider = id === "custom" ? undefined : aiProviderPresets[id];
              const ai = origin === access.aiOrigin;
              const expanded = selected === origin;
              const domain = origin.replace(/\/\*$/, "");
              return <div key={origin} className="privacy-grant">
                <ProviderMark provider={ai ? provider?.id : undefined} ai={ai} />
                <div className="settings-card-row-copy"><strong>{ai ? (provider ? t(provider.label) : t("AI 服务访问")) : t("网站访问")}</strong>
                  <span>{domain}</span></div>
                <div className="privacy-actions">
                  <Button size="sm" variant={expanded ? "quiet" : "dangerGhost"}
                    isDisabled={busy || (!!selected && !expanded)} aria-expanded={expanded}
                    aria-label={expanded ? t("取消") : tf("撤销 {domain} 的授权", { domain })}
                    onPress={() => { select(expanded ? undefined : origin); notify(""); }}>
                    {expanded ? t("取消") : t("撤销授权")}
                  </Button>
                  {expanded && <Button size="sm" variant="danger" isDisabled={busy}
                    aria-describedby="access-impact" onPress={() => void confirm(origin)}>
                    {busy ? t("正在撤销…") : t("确认撤销")}
                  </Button>}
                </div>
              </div>;
            })}
        </ScrollArea>
        <div className="privacy-impact">
          <ImpactIcon size={20} aria-hidden="true" />
          <div className="privacy-impact-copy">
            {[temporaryNote, aiWarning, siteWarning, aiRestore, siteRestore].map(note =>
              <span key={note} aria-hidden="true">{note}</span>)}
            <p id="access-impact" tabIndex={-1} ref={status} role="status">
              <strong>{restoredHint ? t("如何重新授权？") : selected
                ? (aiSelected ? t("撤销 AI 服务访问的影响") : t("撤销网站访问的影响"))
                : message ? t("授权状态") : t("临时网站访问")}</strong>
              {message || (selected ? aiSelected ? aiWarning : siteWarning : temporaryNote)}
            </p>
          </div>
        </div>
      </Dialog>
    </Modal>
  </ModalOverlay>;
}

export function PrivacySettings() {
  const [open, setOpen] = useState(false);
  const [access, setAccess] = useState<Access>();
  const [error, setError] = useState(false);
  const [manual, setManual] = useState(false);
  const [revision, refresh] = useState(0);
  const reload = () => refresh(value => value + 1);
  useEffect(() => {
    let active = true;
    void inspectAccess().then(result => {
      if (active) { setAccess(result); setError(false); }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [revision, open]);
  useEffect(() => watchAccess(reload), []);
  useEffect(() => {
    if (!open && !access?.temporary) return;
    const timer = window.setInterval(reload, 2000);
    return () => window.clearInterval(timer);
  }, [open, access?.temporary]);

  const policy = getAppLanguageSnapshot() === "zh-CN"
    ? import.meta.env.WXT_PRIVACY_ZH || "./privacy-zh.html"
    : import.meta.env.WXT_PRIVACY_EN || "./privacy-en.html";
  return <div className="settings-form">
    <SettingsHeader title={t("隐私与权限", "settingsNav")} />
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("你的数据保存在本地")}
        description={t("收藏、标签和搜索历史保存在当前浏览器中。启用 AI 后，Wispora 会按你的设置将相关内容发送给你选择的 AI 服务。")} />
      <div><a href={policy} className={buttonStyles({ variant: "muted", size: "sm" })} target="_blank" rel="noopener noreferrer">
        <ExternalLinkIcon size={18} aria-hidden="true" />{t("了解隐私政策")}</a></div>
    </section>
    <SearchHistorySettings />
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("权限管理", "settingsSection")} />
      <SettingsCard>
        <SettingsRow title={t("服务与网站授权")} description={t("撤销后会暂停对应的 AI 服务或网站访问，已有收藏不受影响。")}
          control={<Button variant="muted" size="sm" onPress={() => setOpen(true)}>
            {error ? t("重试") : !access ? t("正在读取…") : access.origins.length ? tf("管理授权 · {count}", { count: access.origins.length }) : t("管理授权")}
            <ChevronRightIcon size={16} aria-hidden="true" /></Button>} />
        <SettingsRow title={t("临时网站访问")} description={t("补全网页信息、刷新关注源或获取长截图时按需申请，任务结束后释放临时权限。")} />
        <SettingsRow title={t("标签页与分组")} description={t("批量收藏时读取当前窗口的标签页和分组，打开灵感集时可恢复分组。操作结束后释放临时权限。")} />
        <SettingsRow title={t("浏览器权限")} description={t("在扩展详情中查看存储、定时任务等基础权限。")}
          control={<Button size="sm" variant="muted" onPress={() => void openExtensionDetails().catch(() => setManual(true))}>
            {t("查看")} <ExternalLinkIcon size={16} aria-hidden="true" /></Button>}>
          {manual && <p role="status">{t("请打开浏览器的扩展程序管理页面，选择 Wispora → 详情。")}</p>}
        </SettingsRow>
      </SettingsCard>
    </section>
    {open && <AccessDialog access={access} error={error} close={() => setOpen(false)} refresh={reload} />}
  </div>;
}
