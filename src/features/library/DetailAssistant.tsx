import { completedTranslation } from "@/src/ai/articleLayout";
import { inspirationRepository } from "@/src/db/repository";
import { type Ref, useImperativeHandle, useEffect, useRef, useState } from "react";
import { Languages } from "kubai-icons-react/line";
import { detailAiSettings, organizeDetail, translationPreference, translateArticle } from "@/src/ai/client";
import { isLocalProvider } from "@/src/ai/config";
import { aiProviderPresets } from "@/src/ai/presets";
import { defaultPreferences, permits } from "@/src/ai/preferences";
import { languages, type Language } from "@/src/ai/translation";
import type { AiSettingsView } from "@/src/ai/types";
import { Button, buttonStyles } from "@/src/components/ui/Button";
import { SparklesIcon, ExternalLinkIcon } from "@/src/components/ui/icons";
import { AnchoredPopover } from "@/src/components/ui/Menu";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { Tooltip } from "@/src/components/ui/Tooltip";
import { useToast } from "@/src/components/ui/Toast";
import type { LibraryItem, Snapshot } from "@/src/domain/inspiration";
import { getAppLanguageSnapshot } from "@/src/i18n/language";
import { t, tf } from "@/src/i18n/ui";

type Action = "organize" | "translate";
const options = Object.entries(languages).map(([value, label]) => ({ value: value as Language, label }));

function isConnected(service: AiSettingsView) {
  return Boolean(service.model && (service.hasApiKey || isLocalProvider(service.provider)));
}

export function DetailAssistant({ optionsRef, item, snapshot, translated, display, progress, setProgress }: {
  optionsRef: Ref<() => void>;
  item: LibraryItem;
  snapshot?: Snapshot;
  translated: boolean;
  progress: string;
  setProgress: (value: string) => void;
  display: (translated: boolean) => void;
}) {
  const { showToast } = useToast();
  const organize = useRef<HTMLButtonElement>(null);
  const translate = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const job = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [action, open] = useState<Action>();
  const [settings, configure] = useState<AiSettingsView>();
  const [language, select] = useState<Language>(getAppLanguageSnapshot);
  const cache = snapshot?.translation?.layoutLimit ? snapshot.translation : undefined;
  const ready = snapshot && completedTranslation(snapshot);
  useImperativeHandle(optionsRef, () => () => void activate("translate",true));
  const prefs = settings?.preferences ?? defaultPreferences;
  const connected = settings && isConnected(settings);
  const anchor = action === "translate" ? translate : organize;
  const epoch = useRef(0);

  useEffect(() => () => { epoch.current++; job.current?.abort(); }, [item.id, item.kind, snapshot?.capturedAt]);
  useEffect(() => {
    if (!action) return;
    panel.current?.focus({ preventScroll: true });
    function outside(e: PointerEvent) {
      const target = e.target as Element;
      if (!panel.current?.contains(target) && !organize.current?.contains(target) &&
          !translate.current?.contains(target) && !target.closest("[role=listbox],.popover-surface")) open(undefined);
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== "Escape" || panel.current?.querySelector('[aria-expanded="true"]')) return;
      e.preventDefault();
      e.stopPropagation();
      open(undefined);
      anchor.current?.focus({ preventScroll: true });
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape, true);
    };
  }, [action, anchor]);

  async function activate(next: Action, optionsOnly = false) {
    const ticket = ++epoch.current;
    open(undefined);
    if (!optionsOnly && next === action) return;
    if (next === "translate" && !optionsOnly) {
      if (progress) { open(next); return; }
      if (ready) { display(!translated); return; }
    }
    try {
      const service = await detailAiSettings();
      if (ticket !== epoch.current) return;
      configure(service);
      if (next === "organize" && service.enabled && isConnected(service) &&
          permits(service.preferences ?? defaultPreferences, item)) {
        setBusy(true);
        try {
          await organizeDetail(item.id);
          showToast(t("已提交 AI 整理"), { tone: "success" });
        } finally { setBusy(false); }
      } else {
        if (next === "translate") {
          const preference = await translationPreference(service);
          if (ticket !== epoch.current) return;
          const target = cache?.language ?? preference.language ?? getAppLanguageSnapshot();
          const selected = Object.hasOwn(languages,target) ? target as Language : getAppLanguageSnapshot();
          select(selected);
          const permissions = service.preferences ?? defaultPreferences;
          if (!optionsOnly && preference.approved && preference.language === selected && isConnected(service) &&
              permissions.body && permits(permissions,item) && snapshot?.cleanText.trim() && snapshot.completeness !== "failed") {
            await start(service,selected);
            return;
          }
        }
        open(next);
      }
    } catch {
      showToast(t("无法执行 AI 操作，请检查服务设置。"), { tone: "danger" });
    }
  }

  async function start(config = settings, target = language) {
    if (!config || !snapshot || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    open(undefined);
    setProgress(t("正在翻译…"));
    try {
      await translateArticle(config, snapshot, target, controller.signal, (done, total) => {
        if (!controller.signal.aborted) setProgress(tf("正在翻译 {done}/{total}", { done, total }));
      }, !!ready && cache === ready);
      if (!controller.signal.aborted) {
        display(true);
        open(undefined);
      }
    } catch {
      if (!controller.signal.aborted) showToast(t("翻译失败，请检查权限或服务后重试。"), { tone: "danger" });
    } finally {
      job.current = null;
      setProgress("");
    }
  }

  function guidance(text: string, provider = false) {
    return <>
      <p>{text}</p>
      <a className={buttonStyles({ size: "sm", variant: "primary" })} target="_blank" rel="noopener noreferrer"
        href={provider ? "#settings/providers" : "#settings/ai"} onClick={() => setTimeout(() => open(undefined), 0)}>
        {provider ? t("连接 AI 服务") : t("前往 AI 整理设置")}<ExternalLinkIcon size={16} />
      </a>
    </>;
  }
  function content() {
    if (action === "translate" && progress) return <>
      <p role="status">{progress}</p>
      <Button size="sm" variant="secondary" onPress={() => { job.current?.abort(); open(undefined); }}>
        {t("暂停翻译")}
      </Button>
    </>;
    if (action === "translate" && (!snapshot?.cleanText.trim() || snapshot.completeness === "failed"))
      return <p>{t("暂未获取文章正文")}</p>;
    if (!connected) return guidance(action === "translate" ? t("连接后即可翻译已保存的文章正文。") : t("连接后即可生成描述和标签。"), true);
    if (action === "organize" && !settings?.enabled) return guidance(t("请先启用 AI 整理。"));
    if (!permits(prefs, item)) return guidance(t("此网站或内容类型已排除。"));
    if (!prefs.body) return guidance(t("翻译需要允许发送网页正文。"));
    if (!settings) return null;
    const provider = settings.provider === "custom" ? new URL(settings.endpoint).hostname : aiProviderPresets[settings.provider].label;
    return <>
      <SelectMenu className="wd-target-language" label={t("目标语言")} value={language} options={options} onChange={select} />
      <div className="wd-model">{provider} · {settings.model}</div>
      <p>{t("仅发送标题和正文文字，保留图片与代码。服务商可能收费。")}</p>
      {snapshot?.completeness === "partial" && <p>{t("仅保存了部分正文")}</p>}
      <Button size="sm" variant="primary" onPress={() => void start()}>{cache?.language === language && cache !== ready ? t("继续翻译") : ready ? t("重新翻译") : t("发送并翻译")}</Button>
    </>;
  }
  const aiLabel = t("智能整理");
  const label = progress || (translated ? t("查看原文") : ready ? t("查看译文") : cache ? t("继续翻译") : t("翻译"));
  async function remove() {
    if (!snapshot || job.current) return;
    try {
      await inspirationRepository.saveTranslation(snapshot,undefined);
      display(false);
      open(undefined);
      showToast(t("已删除译文"),{tone:"success"});
    } catch { showToast(t("删除译文失败"),{tone:"danger"}); }
  }
  return <>
    <Tooltip content={aiLabel} isDisabled={!!action}>
      <Button ref={organize} variant="ghost" size="icon" aria-label={aiLabel} aria-expanded={action === "organize"}
        isDisabled={busy} onPress={() => void activate("organize")}><SparklesIcon size={18} /></Button>
    </Tooltip>
    {item.kind === "article" && <Tooltip content={label} isDisabled={!!action}>
      <Button className="wd-translate" ref={translate} variant="ghost" size="icon" aria-label={label} aria-expanded={action === "translate"}
        aria-pressed={translated} onPress={() => void activate("translate")}>
        <Languages size={18} trigger="none" focusable="false" aria-hidden="true" />
      </Button>
    </Tooltip>}
    {action && <AnchoredPopover key={action} isOpen isNonModal triggerRef={anchor} placement="bottom start"
      onOpenChange={v => { if (!v) open(undefined); }}>
      <section ref={panel} className="wd-assistant" tabIndex={-1} aria-label={action === "translate" ? label : aiLabel}>
        <strong>{!connected && !(action === "translate" && ready) ? t("尚未连接 AI 服务") : action === "translate" ? t("翻译选项") : aiLabel}</strong>
        {action === "translate" && ready && !progress && <>
          <p>{[languages[ready.language as Language],ready.model,ready.completedAt && new Date(ready.completedAt).toLocaleString()].filter(Boolean).join(" · ")}</p>
        </>}
        {content()}
        {action === "translate" && cache && !progress &&
          <Button variant="ghost" size="sm" onPress={() => void remove()}>{t("删除译文")}</Button>}
      </section>
    </AnchoredPopover>}
  </>;
}
