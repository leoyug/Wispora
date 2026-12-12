import { onOriginalLink } from "@/src/lib/generalPreferences";
import { RiArrowLeftLine, RiArrowRightLine, RiArrowRightUpLine, RiCloseLine, RiDeleteBinLine, RiEditLine, RiImageLine, RiRefreshLine, RiSparkling2Line } from "@remixicon/react";
import { reveal } from "cube-motion";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { CoverArt } from "@/src/components/inspiration/CoverArt";
import { FavoriteButton } from "@/src/components/inspiration/FavoriteButton";
import { ReadStatusButton } from "@/src/components/inspiration/ReadStatusButton";
import { SiteIcon } from "@/src/components/inspiration/SiteIcon";
import { Badge } from "@/src/components/ui/Badge";
import { useToast } from "@/src/components/ui/Toast";
import { Button } from "@/src/components/ui/Button";
import { FilePickerButton } from "@/src/components/ui/FilePickerButton";
import { Field } from "@/src/components/ui/Field";
import { Dialog, DialogTitle, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { RadioGroup } from "@/src/components/ui/RadioGroup";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { TagInput } from "@/src/components/ui/TagInput";
import { inspirationRepository } from "@/src/db/repository";
import type { ExtensionRequest } from "@/src/capture/types";
import { normalizeUrl } from "@/src/capture/normalizeUrl";
import type { LibraryItem, SavedItemKind, UpdateSavedItemInput } from "@/src/domain/inspiration";
import { cn } from "@/src/lib/cn";
import { t, tf } from "@/src/i18n/ui";
import { formatUiDate } from "@/src/i18n/date";
import { SnapshotReader } from "./SnapshotReader";

interface DetailDialogProps {
  item: LibraryItem | null;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onToggleRead: (id: string) => void;
  onNavigate: (direction: -1 | 1) => void;
  onUpdate: (input: UpdateSavedItemInput) => Promise<void>;
  onDelete: () => Promise<void>;
  siteItemCount: number;
  onShowSite?: () => void;
  returnToSearch?: boolean;
  initialMode?: DetailMode;
  initialEditing?: boolean;
  initialEditFocus?: "tags";
}

type DetailMode = "details" | "snapshot" | "image";
const kindOptions = [
  { value: "website", label: "网站" },
  { value: "article", label: "文章" },
  { value: "follow", label: "关注源" },
] as const;
const iconBackgroundOptions = [
  { value: "auto", label: "自动" },
  { value: "light", label: "浅底" },
  { value: "dark", label: "深底" },
] as const;

export function DetailDialog({ item, onClose, onToggleFavorite, onToggleRead, onNavigate, onUpdate, onDelete, siteItemCount, onShowSite, returnToSearch = false, initialMode = "details", initialEditing = false, initialEditFocus }: DetailDialogProps) {
  const snapshot = useLiveQuery(() => item ? inspirationRepository.getSnapshot(item.id) : undefined, [item?.id]);
  const tagOptions = useLiveQuery(() => inspirationRepository.listTags(), []) ?? [];
  const [mode, setMode] = useState<DetailMode>("details");
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<SavedItemKind>("website");
  const [iconBackground, setIconBackground] = useState<"auto" | "light" | "dark">("auto");
  const [tags, setTags] = useState<string[]>([]);
  const [saveError, setSaveError] = useState("");
  const [coverBlob, setCoverBlob] = useState<File>();
  const [coverPasteError, setCoverPasteError] = useState("");
  const { showToast } = useToast();
  const [aiRetrying, setAiRetrying] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const editBaseline = useRef<LibraryItem | null>(null);

  useEffect(() => {
    if (item?.id) void inspirationRepository.markOpened(item.id).catch(() => undefined);
  }, [item?.id]);

  const resetDraft = (item: LibraryItem) => {
    editBaseline.current = item;
    setTitle(item.title);
    setDescription(item.description);
    setKind(item.kind);
    setIconBackground(item.siteIconBackgroundOverride ?? "auto");
    setTags(item.tags);
    setSaveError("");
    setCoverBlob(undefined);
    setCoverPasteError("");
  };

  const initializeDetail = useEffectEvent(() => {
    if (!item) return;
    setMode(initialMode);
    setIsEditing(initialEditing);
    resetDraft(item);
    setAiRetrying(false);
  });

  useEffect(() => {
    initializeDetail();
  }, [initialEditing, initialMode, initialEditFocus, item?.id]);

  useEffect(() => {
    if (!item || mode !== "details" || isEditing) return;
    const navigate = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      onNavigate(event.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [isEditing, item, mode, onNavigate]);

  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (!item || !scroll || isEditing) return;
    const targets = scroll.querySelectorAll<HTMLElement>("[data-detail-reveal]");
    if (!targets.length) return;
    return reveal(targets, { root: scroll });
  }, [item?.id, mode, isEditing]);

  if (!item) return null;
  const sourceLinkText = item.url.replace(/^https?:\/\//i, "");
  const sourceLinkLabel = tf("在新标签页打开 {url}", { url: sourceLinkText });
  const kindLabel = { website: t("网站"), article: t("文章"), follow: t("关注源") }[item.kind];
  const snapshotLabel = item.snapshotStatus === "complete" ? t("完整") : item.snapshotStatus === "partial" ? t("部分内容") : item.snapshotStatus === "pending" ? t("等待采集") : t("采集失败");
  const aiLabel = item.aiStatus === "complete" ? t("已完成") : item.aiStatus === "failed" ? t("处理失败") : t("等待处理");
  const retryAi = async () => {
    setAiRetrying(true);
    try {
      await browser.runtime.sendMessage({ type: "ai:retry", itemId: item.id } satisfies ExtensionRequest);
    } catch (error) {
      showToast(error instanceof Error ? t(error.message) : t("重试 AI 任务失败"), { tone: "danger" });
    } finally {
      setAiRetrying(false);
    }
  };
  const save = async () => {
    const baseline = editBaseline.current;
    if (!baseline || baseline.id !== item.id) return;
    const changes: UpdateSavedItemInput = {};
    if (kind !== baseline.kind) changes.kind = kind;
    if (title.trim() !== baseline.title.trim()) changes.title = title;
    if (description.trim() !== baseline.description.trim()) changes.description = description;
    if (tags.length !== baseline.tags.length || tags.some((tag, index) => tag !== baseline.tags[index])) changes.tags = tags;
    if (coverBlob) changes.coverBlob = coverBlob;
    if (iconBackground !== (baseline.siteIconBackgroundOverride ?? "auto")) changes.siteIconBackground = iconBackground;
    try {
      if (Object.keys(changes).length) await onUpdate(changes);
      setSaveError("");
      setIsEditing(false);
    } catch (error) {
      setSaveError(error instanceof Error ? t(error.message) : t("保存失败，请稍后重试。"));
    }
  };
  const startEdit = () => {
    resetDraft(item);
    setIsEditing(true);
  };
  const pasteCover = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const image = Array.from(event.clipboardData.files).find((file) => file.type.startsWith("image/"));
    event.preventDefault();
    if (!image) {
      setCoverPasteError(t("剪贴板中没有图片。请先复制图片，再粘贴到这里。"));
      return;
    }
    setCoverBlob(image);
    setCoverPasteError("");
  };

  return (
    <ModalOverlay className="detail-overlay" isOpen onOpenChange={(open) => !open && onClose()} isDismissable>
      <Modal className="detail-modal">
        <div className="detail-surface">
        <Dialog className={cn("detail-dialog", `kind-${item.kind}`, isEditing && "is-editing")} aria-label={mode === "snapshot" ? t("正文快照") : t("收藏项详情")}>
          <header className={cn("detail-header", returnToSearch && mode === "details" && "has-search-return")}>
            {returnToSearch && mode === "details" ? <Button size="sm" variant="ghost" className="detail-return" aria-label={t("返回搜索")} onPress={onClose}><RiArrowLeftLine size={15} aria-hidden="true" /><span className="detail-return-label">{t("返回搜索")}</span></Button> : <Button size="icon" variant="ghost" aria-label={mode === "details" ? t("关闭详情") : t("返回详情")} onPress={() => mode === "details" ? onClose() : setMode("details")}><RiCloseLine size={19} /></Button>}
            {mode === "details" && !isEditing ? (
              <a className="button button-ghost button-sm detail-host" href={item.url} onClick={onOriginalLink} target="_blank" rel="noreferrer" aria-label={sourceLinkLabel} title={sourceLinkLabel}>
                <span>{sourceLinkText}</span>
                <RiArrowRightUpLine size={14} aria-hidden="true" />
              </a>
            ) : <span className="detail-host" title={item.sourceLabel}>{mode === "snapshot" ? t("本地正文快照") : item.sourceLabel}</span>}
            {mode === "details" ? isEditing ? <div className="detail-edit-controls"><Button variant="ghost" size="sm" onPress={() => setIsEditing(false)}>{t("取消")}</Button><Button variant="primary" size="sm" onPress={() => void save()}>{t("保存修改")}</Button></div> : (
              <FavoriteButton isFavorite={item.isFavorite} onToggle={() => onToggleFavorite(item.id)} showLabel />
            ) : <Button variant="primary" size="sm" onPress={() => setMode("details")}>{t("返回详情")}</Button>}
          </header>
          <div ref={scrollRef} className="detail-scroll">
            {mode === "snapshot" ? (
              <SnapshotReader
                url={snapshot?.sourceUrl ?? item.canonicalUrl}
                baseUrl={snapshot?.baseUrl ?? snapshot?.sourceUrl ?? (normalizeUrl(item.originalUrl) === normalizeUrl(item.canonicalUrl) ? item.originalUrl : item.canonicalUrl)}
                title={snapshot?.title || item.title}
                source={snapshot?.byline || item.siteHost}
                status={snapshotLabel}
                html={snapshot?.cleanHtml ?? ""}
                isArticle={item.kind === "article"}
              />
            ) : mode === "image" ? (
              <div className="image-viewer" data-detail-reveal><CoverArt item={item} large fit="contain" /><p>{item.title}</p></div>
            ) : (
              <>
                {item.kind !== "article" || item.cover.image || item.cover.blob ? <div className="detail-cover-wrap" data-detail-reveal><CoverArt item={item} large />{(item.cover.image || item.cover.blob) ? <Button variant="secondary" size="sm" className="detail-image-action" onPress={() => setMode("image")}><RiImageLine size={15} />{t("查看封面")}</Button> : null}</div> : null}
                <div className="detail-copy" data-detail-reveal>
                  {isEditing ? <form className="detail-inline-editor" onSubmit={(event) => { event.preventDefault(); void save(); }}>
                    <Field label={t("标题")} value={title} onChange={setTitle} />
                    <div className="field detail-kind-field"><label>{t("内容类型")}</label><SelectMenu<SavedItemKind> label={t("内容类型")} value={kind} options={kindOptions.map((option) => ({ ...option, label: t(option.label) }))} onChange={(nextKind) => { setKind(nextKind); setSaveError(""); }} /><small>{t("保存后会按新类型重新进行 AI 整理；人工描述和手动调整的标签保持优先。")}</small></div>
                    <Field label={t("描述")} value={description} onChange={setDescription} multiline />
                    <TagInput label={t("标签")} tags={tags} options={tagOptions} onChange={setTags} placement="bottom" revealBelowOnOpen autoFocus={initialEditFocus === "tags"} />
                    <div className="icon-appearance-editor">
                      <span className="icon-appearance-title" aria-hidden="true">{t("图标底色")}</span>
                      <div className="icon-appearance-content">
                        <div className="icon-appearance-preview"><SiteIcon item={item} variant={kind === "follow" ? "avatar" : "mark"} backgroundOverride={iconBackground} /></div>
                        <div className="icon-appearance-details"><RadioGroup label={t("图标底色")} value={iconBackground} options={iconBackgroundOptions.map((option) => ({ ...option, label: t(option.label) }))} onChange={setIconBackground} className="icon-appearance-options" orientation="horizontal" /><small>{t("自动模式仅在能够读取图像时识别浅色透明标志；浅底或深底会覆盖自动结果。")}</small></div>
                      </div>
                    </div>
                    {saveError ? <p className="form-error" role="alert">{saveError}</p> : null}
                    <div className="cover-picker"><span>{t("封面")}</span><div><FilePickerButton variant="secondary" size="sm" accept="image/*" onSelect={(file) => { setCoverBlob(file); setCoverPasteError(""); }}>{t("更换封面")}</FilePickerButton><small>{coverBlob ? tf("已选择：{name}", { name: coverBlob.name }) : t("保存后将锁定封面，不再被自动采集覆盖。")}</small></div><div className="cover-paste-target" tabIndex={0} role="textbox" aria-label={t("粘贴封面图片")} aria-multiline="false" onPaste={pasteCover}>{t("点击这里，然后按 ⌘V / Ctrl+V 粘贴图片")}</div>{coverPasteError ? <small role="alert">{coverPasteError}</small> : null}</div>
                  </form> : <>
                    <div className="detail-title-row"><div><DialogTitle>{item.title}</DialogTitle><p>{item.description || t("暂无描述")}</p></div></div>
                    <section className="detail-section"><div className="detail-taxonomy"><span className="kind-chip">{kindLabel}</span><div className="tag-list">{item.tags.map((tag) => <Badge key={tag}>{tag}</Badge>)}</div></div></section>
                  </>}
                  {siteItemCount > 1 && onShowSite ? <Button variant="ghost" size="sm" onPress={onShowSite}>{tf("查看来自 {host} 的 {count} 个收藏项", { host: item.siteHost, count: siteItemCount })}</Button> : null}
                  <div className="snapshot-row"><div><strong>{t("正文快照")}</strong><span>{tf("{status} · 添加于 {date}", { status: snapshotLabel, date: formatUiDate(item.createdAt) })}</span></div>{item.snapshotStatus === "failed" ? <a className="button button-secondary button-sm" href={item.url} onClick={onOriginalLink} target="_blank" rel="noreferrer" title={t("打开来源页面后，可通过扩展 Popup 重试采集")}>{t("打开来源重试")}</a> : <Button variant="secondary" size="sm" isDisabled={!snapshot?.cleanHtml} onPress={() => setMode("snapshot")}>{item.snapshotStatus === "pending" ? t("等待采集") : t("阅读快照")}</Button>}</div>
                  <div className="snapshot-row ai-status-row"><div><strong><RiSparkling2Line size={15} />{t("AI 整理")}</strong><span>{item.aiError ? t(item.aiError) : tf("{status}。人工描述和标签始终优先。", { status: aiLabel })}</span></div>{item.aiStatus === "failed" ? <Button variant="secondary" size="sm" isDisabled={aiRetrying} onPress={() => void retryAi()}><RiRefreshLine size={15} />{aiRetrying ? t("重试中…") : t("重试 AI")}</Button> : null}</div>
                  {!isEditing ? (
                    <div className="detail-actions">
                      <div className="detail-edit-actions">
                        <Button variant="secondary" onPress={startEdit}><RiEditLine size={16} aria-hidden="true" />{t("编辑")}</Button>
                        {item.kind === "article" && <ReadStatusButton isRead={item.isRead} onToggle={() => onToggleRead(item.id)} />}
                      </div>
                      <Button variant="danger" onPress={() => void onDelete()}><RiDeleteBinLine size={16} aria-hidden="true" />{t("删除")}</Button>
                    </div>
                  ) : null}
                </div>
              </>
            )}
          </div>
          <footer className="detail-footer">{mode === "details" && !isEditing ? <><Button size="icon" variant="ghost" aria-label={t("上一个收藏项")} onPress={() => onNavigate(-1)}><RiArrowLeftLine size={18} /></Button><span>{t("使用方向键切换")}</span><Button size="icon" variant="ghost" aria-label={t("下一个收藏项")} onPress={() => onNavigate(1)}><RiArrowRightLine size={18} /></Button></> : <span>{isEditing ? t("在当前详情中编辑，保存后立即更新") : mode === "snapshot" ? t("快照保存在本地，原网页变化不会影响此内容") : t("封面预览")}</span>}</footer>
        </Dialog>
        </div>
      </Modal>
    </ModalOverlay>
  );
}
