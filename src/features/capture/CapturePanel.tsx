import CircleCheck from "kubai-icons-react/line/icons/circle-check";
import LoaderCircle from "kubai-icons-react/line/icons/loader-circle";
import OctagonX from "kubai-icons-react/line/icons/octagon-x";
import { NoticeIcon } from "@/src/components/ui/NoticeIcon";
import { Badge } from "@/src/components/ui/Badge";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { FileIcon, GlobeIcon, UserCheckIcon, RefreshIcon } from "@/src/components/ui/icons";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FormCheckbox } from "@/src/components/ui/FormCheckbox";
import { Field } from "@/src/components/ui/Field";
import { CloseButton, NativeButton } from "@/src/components/ui/Button";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { BrandLogo } from "@/src/components/brand/BrandLogo";
import { TagInput } from "@/src/components/ui/TagInput";
import type { CaptureContext, CaptureResponse, ExtensionRequest, PageShotStatus } from "@/src/capture/types";
import type { SavedItemKind } from "@/src/domain/inspiration";
import { t } from "@/src/i18n/ui";
import { useAppLanguage } from "@/src/i18n/useLanguage";

const shotMessages: Record<PageShotStatus, string> = {
  "saved": "已同时保存网页长截图。",
  "cancelled": "已取消长截图。",
  "hidden": "切换标签页后，截图已停止。重试时请留在此页。",
  "changed": "页面或滚动位置已变化，请等页面稳定后重试。",
  "too-long": "页面超过 32 屏，无法保存完整长截图。",
  "busy": "已有截图任务正在进行，请稍后重试。",
  "permission": "请重新点击工具栏中的 Wispora 图标，允许截取此页。",
  "failed": "未能保存长截图，请重试。",
};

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
  initial?: CaptureContext;
  page: { title: string; url: string };
  onClose: () => void;
}

export function CapturePanel({ page, initial, onClose }: CapturePanelProps) {
  useAppLanguage();
  const [kind, setKind] = useState<SavedItemKind>(initial?.matches[0]?.kind ?? "website");
  const [fullPage, setFullPage] = useState(false);
  const existing = initial?.matches.find(item => item.kind === kind);
  const [drafts, setDrafts] = useState<Partial<Record<SavedItemKind, { description?: string; tags?: string[] }>>>({});
  const draft = drafts[kind];
  const description = draft?.description ?? existing?.description ?? "";
  const selectedTags = draft?.tags ?? existing?.tags ?? [];
  const availableTags = initial?.tags ?? [];
  const [state, setState] = useState<SubmitState>("ready");
  const [result, setResult] = useState<CaptureResponse>();
  const footer = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (state !== "success" && state !== "error") return;
    const panel = footer.current?.closest(".capture-panel");
    if (!panel) return;
    // Saving replaces or disables the submit button. Respect focus moved elsewhere.
    if (document.activeElement !== document.body) return;
    const retry = panel.querySelector<HTMLButtonElement>(".capture-error button");
    (retry ?? footer.current?.querySelector<HTMLButtonElement>("button:last-child"))?.focus();
  }, [state, result]);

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
        url: page.url,
        itemId: existing?.id,
        description: description === existing?.description ? undefined : description,
        tags: draft?.tags,
        fullPage: kind === "website" && fullPage,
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
        fullPage: kind === "website" && fullPage,
      } satisfies ExtensionRequest) as CaptureResponse;
    } catch (error) {
      response = messageError(error);
    }
    setResult(response);
    setState(response.ok ? "success" : "error");
  };

  const shotStatus = result?.ok ? result.pageShotStatus : undefined;
  const canRetry = shotStatus && shotStatus !== "saved" && shotStatus !== "permission";
  const retrying = state === "saving" && canRetry;
  const retryShot = async () => {
    if (state !== "success" || !result?.ok || !canRetry) return;
    setState("saving");
    try {
      const status: PageShotStatus = await browser.runtime.sendMessage({
        type: "capture:retry-shot",
        itemId: result.itemId,
        url: page.url,
      } satisfies ExtensionRequest);
      setResult({ ...result, pageShotStatus: status ?? "failed" });
    } catch {
      setResult({ ...result, pageShotStatus: "failed" });
    } finally {
      setState("success");
    }
  };

  const openDashboard = async (itemId?: string) => {
    await browser.runtime.sendMessage({
      type: "dashboard:open",
      itemId,
    } satisfies ExtensionRequest);
    onClose();
  };

  const statusText = result?.ok
    ? result.created ? t("收藏项已保存") : t("收藏项已更新")
    : result?.error ? t(result.error) : undefined;
  const resultTitle = retrying ? t("正在重新截图…") : state === "saving" ? t("正在保存收藏项") : statusText;
  const resultDescription = state === "saving" && kind === "website" && fullPage
    ? t("页面将自动滚动，完成前请留在此标签页。按 Esc 可停止截图。")
    : state === "success" && shotStatus
    ? t(shotMessages[shotStatus])
    : state === "saving"
    ? t("正在保存标题、描述与正文快照。")
    : result?.ok && result.completeness === "complete"
      ? t("标题、描述与正文快照已保存。")
      : t("页面基本信息已保存，快照可能不完整。");

  return (
    <ScrollArea orientation="vertical" viewportProps={{ className: "capture-scroll" }} className={`capture-panel${state === "success" ? " is-success" : ""}`} role="dialog" aria-modal="false" aria-label={t("收藏当前页面")} onKeyDown={(event) => {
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
        <span>{t("当前页面")}
          {existing && state !== "success" && state !== "saving" && <Badge className="capture-saved" size="sm">{t("已收藏")}</Badge>}
        </span>
        <strong>{page.title || t("当前页面")}</strong>
        <small title={page.url}>{page.url}</small>
      </section>

      {state === "saving" || state === "success" ? (
        <section className="capture-result" role="status" aria-atomic="true">
          <div className="capture-result-icon" data-saved={state === "success" && !retrying}>
            <NoticeIcon key={retrying ? "retry" : state} icon={state === "success" && !retrying ? CircleCheck : LoaderCircle} size={34} />
          </div>
          <div><strong>{resultTitle}</strong><p>{resultDescription}</p></div>
        </section>
      ) : (
        <>
          <SegmentedControl label={t("内容类型")} value={kind} onChange={next => { setKind(next); setState("ready"); setResult(undefined); }} fullWidth
            options={kindOptions.map(({ id, label, icon: Icon }) => ({ id, label: t(label), icon: <Icon trigger="parent" variant={kind === id ? "fill" : "outline"} size={20} aria-hidden="true" /> }))} />
          <Field className="capture-description" label={t("描述（可选）")} value={description} onChange={description => setDrafts(prev => ({ ...prev, [kind]: { ...prev[kind], description } }))} placeholder={t("不填写时，优先使用网页描述")} multiline rows={3} />
          <TagInput closeOnSelect label={t("标签（可选）")} tags={selectedTags} options={availableTags} key={kind} onChange={tags => setDrafts(prev => ({ ...prev, [kind]: { ...prev[kind], tags } }))} placement="bottom" />
          {kind === "website" && <FormCheckbox label={t("同时保存网页长截图")} isSelected={fullPage} onChange={setFullPage}
            description={fullPage ? t("页面将自动滚动，完成前请留在此标签页。按 Esc 可停止截图。") : undefined} />}
          {state === "error" ? <div className="capture-error" role="alert"><NoticeIcon icon={OctagonX} /><p>{statusText}</p>{result && !result.ok && result.itemId ? <NativeButton type="button" size="sm" onClick={() => void retry()}><RefreshIcon size={18} aria-hidden="true" />{t("重试采集")}</NativeButton> : null}</div> : null}
        </>
      )}

      <footer ref={footer} className="capture-footer">
        {result?.ok && canRetry ? <>
          <NativeButton type="button" variant="secondary" raisedVariant="raisedSecondary" disabled={retrying} onClick={() => void openDashboard(result.itemId)}>{t("查看收藏项")}</NativeButton>
          <NativeButton type="button" variant="primary" disabled={retrying} onClick={() => void retryShot()}>{retrying ? t("正在重新截图…") : t("重新截图")}</NativeButton>
        </> : state === "success" && result?.ok
          ? <NativeButton type="button" variant="primary" raisedVariant="raisedPrimary" onClick={() => void openDashboard(result.itemId)}>{t("查看收藏项")}</NativeButton>
          : existing && state !== "saving" ? <>
            <NativeButton type="button" variant="secondary" raisedVariant="raisedSecondary" onClick={() => void openDashboard(existing.id)}>{t("查看收藏项")}</NativeButton>
            <NativeButton type="button" variant="primary" raisedVariant="raisedPrimary" onClick={() => void submit()}>{t("更新收藏项")}</NativeButton>
          </>
          : <NativeButton type="button" variant="primary" raisedVariant="raisedPrimary" disabled={state === "saving"} onClick={() => void submit()}>{state === "saving" ? t("正在保存与采集…") : t("添加当前页")}</NativeButton>}
      </footer>
    </ScrollArea>
  );
}
