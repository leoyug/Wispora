import { FileIcon, GlobeIcon, UserCheckIcon, RefreshIcon } from "@/src/components/ui/icons";
import { useEffect, useState } from "react";
import { Field } from "@/src/components/ui/Field";
import { CloseButton, NativeButton } from "@/src/components/ui/Button";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { BrandLogo } from "@/src/components/brand/BrandLogo";
import { TagInput } from "@/src/components/ui/TagInput";
import type { CaptureResponse, ExtensionRequest } from "@/src/capture/types";
import type { SavedItemKind, Tag } from "@/src/domain/inspiration";
import { t } from "@/src/i18n/ui";
import { useAppLanguage } from "@/src/i18n/useLanguage";

const kindOptions = [
  { id: "website", label: "网站", icon: GlobeIcon },
  { id: "article", label: "文章", icon: FileIcon },
  { id: "follow", label: "关注源", icon: UserCheckIcon },
] as const;

type SubmitState = "ready" | "saving" | "success" | "error";

const messageError = (error: unknown): CaptureResponse => ({
  ok: false,
  error: error instanceof Error ? t(error.message) : t("扩展通信失败，请刷新当前页面后重试。"),
});

interface CapturePanelProps {
  page: { title: string; url: string };
  onClose: () => void;
}

export function CapturePanel({ page, onClose }: CapturePanelProps) {
  useAppLanguage();
  const [kind, setKind] = useState<SavedItemKind>("website");
  const [description, setDescription] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);
  const [state, setState] = useState<SubmitState>("ready");
  const [result, setResult] = useState<CaptureResponse>();

  useEffect(() => {
    void browser.runtime.sendMessage({ type: "tags:list" } satisfies ExtensionRequest)
      .then((tags) => setAvailableTags(tags as Tag[]))
      .catch(() => setAvailableTags([]));
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const submit = async () => {
    if (state === "saving") return;
    setState("saving");
    let response: CaptureResponse;
    try {
      response = await browser.runtime.sendMessage({
        type: "capture:current",
        kind,
        description,
        tags: selectedTags,
      } satisfies ExtensionRequest) as CaptureResponse;
    } catch (error) {
      response = messageError(error);
    }
    setResult(response);
    setState(response.ok ? "success" : "error");
  };

  const retry = async () => {
    if (!result || result.ok || !result.itemId) return;
    setState("saving");
    let response: CaptureResponse;
    try {
      response = await browser.runtime.sendMessage({
        type: "capture:retry",
        itemId: result.itemId,
      } satisfies ExtensionRequest) as CaptureResponse;
    } catch (error) {
      response = messageError(error);
    }
    setResult(response);
    setState(response.ok ? "success" : "error");
  };

  const openDashboard = async () => {
    await browser.runtime.sendMessage({
      type: "dashboard:open",
      itemId: result?.ok ? result.itemId : undefined,
    } satisfies ExtensionRequest);
    onClose();
  };

  const statusText = result?.ok
    ? result.created ? t("收藏项已保存") : t("收藏项已存在，快照已更新")
    : result?.error ? t(result.error) : undefined;
  const resultTitle = state === "saving" ? t("正在保存收藏项") : statusText;
  const resultDescription = state === "saving"
    ? t("正在保存标题、描述与正文快照。")
    : result?.ok && result.completeness === "complete"
      ? t("标题、描述与正文快照已保存。")
      : t("页面基本信息已保存，快照可能不完整。");

  return (
    <section className={`capture-panel${state === "success" ? " is-success" : ""}`} role="dialog" aria-modal="false" aria-label={t("收藏当前页面")} onKeyDown={(event) => {
      if (event.key === "Escape" && !event.nativeEvent.isComposing) onClose();
    }}>
      <header className="capture-header">
        <div className="capture-brand">
          <BrandLogo assetBaseUrl={browser.runtime.getURL("/")} />
        </div>
        <div className="capture-header-actions">
          <NativeButton type="button" variant="ghost" className="capture-library-link" onClick={() => void openDashboard()}>{t("打开收藏库")}</NativeButton>
          <CloseButton label={t("关闭收藏面板")} onClose={onClose} autoFocus />
        </div>
      </header>

      <section className="capture-page">
        <span>{t("当前页面")}</span>
        <strong>{page.title || t("当前页面")}</strong>
        <small title={page.url}>{page.url}</small>
      </section>

      {state === "saving" || state === "success" ? (
        <section className="capture-result" aria-live="polite" aria-busy={state === "saving"}>
          <div className="capture-result-icon">
            <span className="t-spinner-check" data-state={state === "success" ? "done" : "spinning"} aria-hidden="true">
              <span className="t-spinner-check-track" />
              <span className="t-spinner-check-arc" />
              <span className="t-spinner-check-fill" />
              <span className="t-spinner-check-mark"><svg viewBox="0 0 24 24"><path d="M6.7 12.2L10.5 16L17.6 8.5" pathLength="1" /></svg></span>
            </span>
          </div>
          <div><strong>{resultTitle}</strong><p>{resultDescription}</p></div>
        </section>
      ) : (
        <>
          <SegmentedControl label={t("内容类型")} value={kind} onChange={setKind} fullWidth
            options={kindOptions.map(({ id, label, icon: Icon }) => ({ id, label: t(label), icon: <Icon trigger="parent" variant={kind === id ? "fill" : "outline"} size={20} aria-hidden="true" /> }))} />
          <Field className="capture-description" label={t("描述（可选）")} value={description} onChange={setDescription} placeholder={t("不填写时，优先使用网页描述")} multiline rows={3} />
          <TagInput label={t("标签（可选）")} tags={selectedTags} options={availableTags} onChange={setSelectedTags} placement="bottom" />
          {state === "error" ? <div className="capture-error" role="alert"><p>{statusText}</p>{result && !result.ok && result.itemId ? <NativeButton type="button" size="sm" onClick={() => void retry()}><RefreshIcon size={18} aria-hidden="true" />{t("重试采集")}</NativeButton> : null}</div> : null}
        </>
      )}

      <footer className="capture-footer">
        {state === "success"
          ? <NativeButton type="button" variant="primary" onClick={() => void openDashboard()}>{t("查看收藏项")}</NativeButton>
          : <NativeButton type="button" variant="primary" disabled={state === "saving"} onClick={() => void submit()}>{state === "saving" ? t("正在保存与采集…") : t("添加当前页")}</NativeButton>}
      </footer>
    </section>
  );
}
