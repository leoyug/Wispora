import { FormDialogHeader } from "@/src/components/ui/Modal";
import { Checkbox, CheckboxField } from "@/src/components/ui/Checkbox";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { useToast } from "@/src/components/ui/Toast";
import { createPortal } from "react-dom";
import { ImageNavigation } from "./ImageNavigation";
import { Tooltip } from "@/src/components/ui/Tooltip";
import {
  PlusIcon,
  CameraIcon,
  TrashIcon,
  MinusIcon,
  MaximizeIcon,
  MinimizeIcon,
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
} from "@/src/components/ui/icons";
import { useLayoutEffect, useContext, useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  SettingsCard,
  SettingsReveal,
  SettingsLoadMore,
  SettingsListHeader,
  SettingsSectionHeading,
} from "@/src/components/settings/SettingsPrimitives";
import { Button, CloseButton } from "@/src/components/ui/Button";

import { FormCheckbox } from "@/src/components/ui/FormCheckbox";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { useLocalImage } from "@/src/components/inspiration/CoverArt";
import { DetailImage } from "../library/DetailImage";
import "../library/detail.css";
import { listFiles, exportOriginals, readOriginal, removeOriginals, type ManagedFile } from "@/src/db/fileManager";
import { inspirationRepository } from "@/src/db/repository";
import { captureSavedWebsite } from "@/src/capture/detailCover";
import { formatUiDate } from "@/src/i18n/date";
import { t, tf } from "@/src/i18n/ui";

// Only scroll settings content. Scrolling the modal would hide its sticky header.
export function revealInSettings(target?: HTMLElement | null) {
  const pane = target?.closest<HTMLElement>(".main-content");
  if (!pane || !target) return;
  const top = target.getBoundingClientRect().top - pane.getBoundingClientRect().top;
  pane.scrollBy({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    top: top - parseFloat(getComputedStyle(pane).scrollPaddingTop || "0"),
  });
}

export function capacity(bytes: number) {
  if (bytes > 0 && bytes < 103) return "< 0.1 KB";
  const unit = bytes >= 1024 ** 3 ? 3 : bytes >= 1024 ** 2 ? 2 : 1;
  return Number((bytes / 1024 ** unit).toFixed(1)) + " " + ["KB", "MB", "GB"][unit - 1];
}
const types = { cover: "封面图片", pageShot: "网页截图", digestCover: "简报图片" };
const orders = { size: "从大到小", createdAt: "最近保存", lastAccess: "最近访问" };
const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label: t(label) }));

function imageDescription(file: ManagedFile, time: number) {
  const roles = [...new Set(file.links.map((link) => link.role))];
  const parts = [roles.map((role) => t(types[role])).join(t("、"))];
  if (file.links.length > roles.length) parts.push(tf("{count} 处使用", { count: file.links.length }));
  return [...parts, capacity(file.size), formatUiDate(time, true)].join(" · ");
}

function imageTitle(file: ManagedFile) {
  return file.links.find((link) => link.itemId)?.title || file.links[0]?.title || file.name;
}

function Viewer({ file, actions }: { file: ManagedFile; actions: React.ReactNode }) {
  const [blob, setBlob] = useState<Blob>();
  const [error, setError] = useState(false);
  const [dimensions, setDimensions] = useState("");
  const url = useLocalImage(blob);
  const [modeName, setModeName] = useState<"fit" | "width" | "actual" | "custom">("fit");
  const [percent, setPercent] = useState<number>();
  const [zoom, setZoom] = useState(false);
  const controls = useRef<(mode: "width" | "fit" | "actual" | "+" | "-") => void>(() => {});
  const frame = useRef<HTMLDivElement>(null);
  const [fullscreenError, setFullscreenError] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    let active = true;
    void readOriginal(file).then(
      (b) => {
        if (active) setBlob(b);
      },
      () => {
        if (active) setError(true);
      },
    );
    const changed = () => {
      setFullscreenError(false);
      setFull(document.fullscreenElement === frame.current);
    };
    document.addEventListener("fullscreenchange", changed);
    return () => {
      active = false;
      document.removeEventListener("fullscreenchange", changed);
    };
  }, [file.id]);
  return (
    <div className="original-view" ref={frame}>
      <SettingsCard className="image-panel">
        {!full && (
          <div className="file-actions image-info">
            <div className="image-caption">
              <SettingsSectionHeading title={imageTitle(file)} />
              <p className="backup-note">
                {[
                  dimensions,
                  blob?.type.split("/")[1]?.toUpperCase(),
                  capacity(file.size),
                  formatUiDate(file.createdAt, true),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {actions}
          </div>
        )}
        <div className="original-frame">
          {error ? (
            <p role="alert">{t("无法预览图片")}</p>
          ) : (
            url && (
              <DetailImage
                onPercent={setPercent}
                onMode={setModeName}
                controls={controls}
                zoomed={zoom}
                onZoom={setZoom}
              >
                <img
                  src={url}
                  alt={imageTitle(file)}
                  onError={() => setError(true)}
                  onLoad={({ currentTarget: i }) => setDimensions(i.naturalWidth + " × " + i.naturalHeight)}
                />
              </DetailImage>
            )
          )}
        </div>
        <div className="file-actions image-tools">
          <div className="file-actions" inert={!dimensions || error}>
            <SegmentedControl
              label={t("缩放模式")}
              value={modeName}
              options={[
                { id: "fit", label: t("适应窗口") },
                { id: "width", label: t("适应宽度") },
                { id: "actual", label: t("原始尺寸") },
              ]}
              onChange={(mode) => {
                if (mode !== "custom") controls.current(mode);
              }}
            />
          </div>
          <div className="file-actions">
            <Button
              size="icon"
              variant="ghost"
              aria-label={t("缩小")}
              isDisabled={!zoom || error}
              onPress={() => controls.current("-")}
            >
              <MinusIcon size={17} aria-hidden="true" />
            </Button>
            <span className="zoom-percent">{percent == null ? "—" : percent + "%"}</span>
            <Button
              size="icon"
              variant="ghost"
              aria-label={t("放大")}
              isDisabled={!dimensions || error}
              onPress={() => controls.current("+")}
            >
              <PlusIcon size={17} aria-hidden="true" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={t(full ? "退出全屏" : "全屏")}
              onPress={() =>
                void (full ? document.exitFullscreen() : frame.current!.requestFullscreen()).catch(() =>
                  setFullscreenError(true),
                )
              }
            >
              {full ? <MinimizeIcon size={17} aria-hidden="true" /> : <MaximizeIcon size={17} aria-hidden="true" />}
            </Button>
          </div>
        </div>
      </SettingsCard>
      {fullscreenError && <p role="alert">{t("无法切换全屏，请重试。")}</p>}
    </div>
  );
}

export function LocalFileSettings({ toTop }: { toTop: () => void }) {
  const { showToast } = useToast();
  const [packing, setPacking] = useState(false);
  const files = useLiveQuery(() => listFiles(), []);
  const [query, search] = useState("");
  const [type, filter] = useState("all");
  const [sort, order] = useState("size");
  const [limit, show] = useState(40);
  const [ids, select] = useState<string[]>([]);
  const nav = useContext(ImageNavigation)!;
  const [id, view] = useState("");
  const [sequence, setSequence] = useState<string[]>([]);
  const back = useRef<HTMLButtonElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const locationTrigger = useRef<HTMLElement | null>(null);
  const [pending, confirm] = useState<ManagedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const controller = useRef<AbortController | null>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);

  const [returningToRemove, setReturningToRemove] = useState(false);
  const previewRemove = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const current = files?.find((f) => f.id === id);
  const removing = pending.length > 0;
  const matches = (files ?? [])
    .filter(
      (f) =>
        f.links.some((l) => type === "all" || l.role === type) &&
        [f.name, ...f.links.flatMap((l) => [l.title, l.url ?? ""])].some((value) =>
          value.toLowerCase().includes(query.trim().toLowerCase()),
        ),
    )
    .sort((a, b) => b[sort as keyof typeof orders] - a[sort as keyof typeof orders]);
  // Reading a file updates lastAccess. Keep the original order until the user changes sorting.
  const rank = new Map(sequence.map((key, index) => [key, index]));
  if (rank.size && sort === "lastAccess")
    matches.sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
  const index = matches.findIndex((f) => f.id === id);
  function step(by: number) {
    const next = matches[index + by];
    if (next && !busy) view(next.id);
  }
  const selected = matches.filter((f) => ids.includes(f.id));
  const allSelected = matches.length > 0 && selected.length === matches.length;
  const totalSize = (images: ManagedFile[]) => capacity(images.reduce((sum, f) => sum + f.size, 0));
  const refs = pending.reduce((sum, f) => sum + f.links.length, 0);
  const summary =
    pending.length === 1
      ? tf("将永久移除 1 张图片，释放 {size}。受影响的位置共 {refs} 处。", { size: totalSize(pending), refs })
      : tf("将永久移除 {count} 张图片，释放 {size}。受影响的位置共 {refs} 处。", {
          count: pending.length,
          size: totalSize(pending),
          refs,
        });
  const selectAll = useRef<HTMLDivElement>(null);
  const manager = useRef<HTMLDivElement>(null);
  const removeTrigger = useRef<HTMLButtonElement>(null);
  function goBack() {
    report("");
    if (removing) {
      confirm([]);
      if (current) {
        // Restoring keyboard focus must not reopen a tooltip that consumes the next Escape.
        setReturningToRemove(true);
        locationTrigger.current = previewRemove.current;
      }
    } else if (id) view("");
  }
  useEffect(() => () => controller.current?.abort(), []);
  useLayoutEffect(() => {
    setReturningToRemove(false);
    preview.current?.scrollTo(0, 0);
  }, [id]);
  const browsing = !!current || removing;
  const setBrowsing = nav.setBrowsing;
  useLayoutEffect(() => {
    setBrowsing(removing ? "remove" : browsing);
    return () => setBrowsing(false);
  }, [browsing, removing, setBrowsing]);
  useLayoutEffect(() => {
    if (nav.itemId || nav.digestId) return;
    const trigger = locationTrigger.current;
    locationTrigger.current = null;
    if (trigger?.isConnected && current) {
      trigger.focus({ preventScroll: true });
      return;
    }
    if (removing) {
      cancel.current?.focus({ preventScroll: true });
    } else if (browsing) {
      back.current?.focus({ preventScroll: true });
    } else if (lastTrigger.current) {
      const button = lastTrigger.current;
      lastTrigger.current = null;
      requestAnimationFrame(() => {
        const target =
          button.isConnected && !button.disabled
            ? button
            : (selectAll.current?.querySelector("input") ?? manager.current?.querySelector("input"));
        target?.focus({ preventScroll: true });
      });
    }
  }, [id, browsing, removing, nav.itemId, nav.digestId]);
  useEffect(() => {
    if (id && files && !current) view("");
  }, [files, id, current]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    report("");
    try {
      await action();
    } catch {
      report(t("操作失败，请核对文件引用和可用空间后重试。"));
    } finally {
      setBusy(false);
    }
  }
  const downloadFocus = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (busy || !downloadFocus.current) return;
    const trigger = downloadFocus.current;
    downloadFocus.current = null;
    if (trigger.isConnected && document.activeElement === document.body) trigger.focus({ preventScroll: true });
  }, [busy]);
  async function download(images: ManagedFile[], trigger: Element) {
    downloadFocus.current = trigger instanceof HTMLElement ? trigger : trigger.closest("button");
    setPacking(images.length > 1);
    try {
      const now = new Date();
      const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
        .map((n) => String(n).padStart(2, "0"))
        .join("-");
      const { blob, name } = await exportOriginals(images, tf("Wispora 图片 - {date}.zip", { date }));
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = name;
      try {
        link.click();
        showToast(
          images.length === 1 ? t("已开始下载图片") : tf("已开始下载 {count} 张图片", { count: images.length }),
        );
      } finally {
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      }
    } finally {
      setPacking(false);
    }
  }
  async function remove() {
    await removeOriginals(pending);
    showToast(
      pending.length === 1
        ? tf("已移除 1 张图片，释放 {size}", { size: totalSize(pending) })
        : tf("已移除 {count} 张图片，释放 {size}", { count: pending.length, size: totalSize(pending) }),
    );
    confirm([]);
    view("");
    select([]);
  }
  async function capture(url: string, itemId: string) {
    const abort = (controller.current = new AbortController());
    let shot;
    try {
      shot = await captureSavedWebsite(url, abort.signal);
    } catch {
      if (!abort.signal.aborted) report(t("重截失败，已保留原截图。"));
      return;
    }
    if (abort.signal.aborted) return;
    if (!shot) {
      report(t("未获网站授权，已保留原截图。"));
      return;
    }
    await inspirationRepository.savePageShot(itemId, shot);
    view("");
  }
  function imageActions(file: ManagedFile) {
    const screenshots = file.links.filter((l) => !l.archived && l.role === "pageShot" && l.itemId && l.url);
    return (
      <div className="file-actions image-buttons">
        <Tooltip content={t("下载图片")}>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t("下载图片")}
            isPending={busy}
            onPress={({ target }) => void run(() => download([file], target))}
          >
            <DownloadIcon size={18} aria-hidden="true" />
          </Button>
        </Tooltip>
        {screenshots.map((link) => {
          const label = screenshots.length === 1 ? t("重新截图") : t("重新截图") + " · " + link.title;
          return (
            <Tooltip key={link.id} content={label}>
              <Button
                size="icon"
                variant="ghost"
                aria-label={label}
                isDisabled={busy}
                onPress={() => void run(() => capture(link.url!, link.itemId!))}
              >
                <CameraIcon size={18} aria-hidden="true" />
              </Button>
            </Tooltip>
          );
        })}
        <Tooltip content={t("移除图片")} isDisabled={removing || returningToRemove}>
          <Button
            size="icon"
            variant="dangerGhost"
            aria-label={t("移除图片")}
            isDisabled={busy}
            ref={previewRemove}
            onBlur={() => setReturningToRemove(false)}
            onPress={() => {
              report("");
              confirm([file]);
            }}
          >
            <TrashIcon size={18} aria-hidden="true" />
          </Button>
        </Tooltip>
      </div>
    );
  }
  function downloadButton(images: ManagedFile[], first = false) {
    return (
      <Button
        size={first ? "md" : "sm"}
        variant={first ? "ghost" : "muted"}
        isPending={busy}
        onPress={({ target }) => void run(() => download(images, target))}
      >
        <DownloadIcon size={16} aria-hidden="true" />
        {t(packing ? "正在打包…" : first ? "先下载" : "下载图片")}
      </Button>
    );
  }
  const locations = (file: ManagedFile) => (
    <SettingsCard className="file-list" key={file.id}>
      <SettingsSectionHeading title={tf("使用位置（{count}）", { count: file.links.length })} />
      {file.links.map((l) => (
        <div className="file-actions" key={l.id}>
          <small>{t(types[l.role])}</small>
          {!l.archived && (l.itemId || l.digestId) ? (
            <Button
              className="image-source"
              size="sm"
              variant="muted"
              onPress={(e) => {
                locationTrigger.current = e.target as HTMLElement;
                if (l.digestId) nav.openDigest(l.digestId);
                else nav.openItem(l.itemId!);
              }}
            >
              <span>{l.title}</span>
            </Button>
          ) : (
            <span>
              {l.title}
              {l.archived && " · " + t("归档")}
            </span>
          )}
        </div>
      ))}
    </SettingsCard>
  );
  return (
    <div
      ref={manager}
      className="settings-form file-manager"
      onKeyDown={(e) => {
        if (
          !browsing &&
          !e.defaultPrevented &&
          e.key === "Escape" &&
          !e.nativeEvent.isComposing &&
          e.currentTarget.contains(e.target as Node) &&
          !(e.target instanceof HTMLInputElement && e.target.value)
        ) {
          e.preventDefault();
          e.stopPropagation();
          toTop();
        }
      }}
    >
      {browsing &&
        nav.host &&
        createPortal(
          <div
            className="image-layer"
            inert={!!nav.itemId || !!nav.digestId}
            onKeyDownCapture={(e) => {
              if (
                nav.itemId ||
                nav.digestId ||
                e.defaultPrevented ||
                e.nativeEvent.isComposing ||
                e.altKey ||
                e.ctrlKey ||
                e.metaKey ||
                document.fullscreenElement ||
                !e.currentTarget.contains(e.target as Node)
              )
                return;
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                if (!busy) goBack();
              } else if (
                !removing &&
                !(e.target instanceof HTMLInputElement) &&
                (e.key === "ArrowLeft" || e.key === "ArrowRight")
              ) {
                e.preventDefault();
                e.stopPropagation();
                step(e.key === "ArrowLeft" ? -1 : 1);
              }
            }}
          >
            {removing && (
              <div className="confirm-overlay image-removal-overlay"
                onClick={(event) => {
                  if (event.target === event.currentTarget && !busy) goBack();
                }}
              >
                <section
                  className="image-removal form-dialog"
                  role="alertdialog"
                  aria-label={t(pending.length === 1 ? "移除这张图片？" : "移除图片？")}
                >
                  <FormDialogHeader
                    icon="trash"
                    title={t(pending.length === 1 ? "移除这张图片？" : "移除图片？")}
                    description={summary}
                    onClose={goBack}
                    closeLabel={t("关闭")}
                    isDisabled={busy}
                  />
                  <ScrollArea orientation="vertical" viewportProps={{ className: "form-dialog-body restore-body" }}>
                    <SettingsCard>
                      {pending.map((file) => (
                        <div className="removal-file" key={file.id}>
                          <strong>{imageTitle(file)}</strong>
                          <span>{capacity(file.size)}</span>
                          <small>
                            {[...new Set(file.links.map((l) => t(types[l.role])))].join(t("、"))} ·{" "}
                            {file.links.length === 1
                              ? t("1 处使用")
                              : tf("{count} 处使用", { count: file.links.length })}
                          </small>
                          {file.links.length > 1 && <small>{file.links.map((l) => l.title).join(t("、"))}</small>}
                        </div>
                      ))}
                    </SettingsCard>
                    <p className="backup-note">
                      {t("此操作无法撤销。收藏、来源、标签和笔记会保留，截图将回退为普通封面。建议先下载图片。")}
                    </p>
                  </ScrollArea>
                  {error && (
                    <p role="alert" className="form-error">
                      {error}
                    </p>
                  )}
                  <footer className="form-dialog-footer">
                    {downloadButton(pending, true)}
                    <Button ref={cancel} variant="ghost" isDisabled={busy} onPress={goBack}>
                      {t("取消")}
                    </Button>
                    <Button
                      variant="danger"
                      raisedVariant="raisedDanger"
                      isDisabled={busy}
                      onPress={() => void run(remove)}
                    >
                      {t("永久移除")}
                    </Button>
                  </footer>
                </section>
              </div>
            )}
            {current && (
              <div className="image-browser" inert={removing}>
                <header className="image-browser-header">
                  <Button
                    ref={back}
                    variant="ghost"
                    size="icon"
                    aria-label={t("返回图片列表")}
                    isDisabled={busy}
                    onPress={goBack}
                  >
                    <ArrowLeftIcon size={19} aria-hidden="true" focusable="false" />
                  </Button>
                  <h2>{t("图片预览")}</h2>
                  <div className="image-step">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t("上一张图片")}
                      isDisabled={busy || index <= 0}
                      onPress={() => step(-1)}
                    >
                      <ChevronLeftIcon size={18} aria-hidden="true" />
                    </Button>
                    <span aria-live="polite">
                      {index + 1} / {matches.length}
                    </span>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t("下一张图片")}
                      isDisabled={busy || index >= matches.length - 1}
                      onPress={() => step(1)}
                    >
                      <ChevronRightIcon size={18} aria-hidden="true" />
                    </Button>
                  </div>
                  <CloseButton label={t("关闭")} onClose={goBack} disabled={busy} />
                </header>
                <ScrollArea orientation="vertical" viewportProps={{ ref: preview, className: "image-preview-content" }}>
                  {!removing && error && <p role="alert">{error}</p>}
                  <Viewer key={"preview-" + current.id} file={current} actions={imageActions(current)} />
                  {locations(current)}
                </ScrollArea>
              </div>
            )}
          </div>,
          nav.host,
        )}
      <SettingsListHeader
        title={t("管理图片")}
        description={t("查看图片占用的空间，选择图片后可批量管理。")}
        placeholder={t("搜索图片或收藏")}
        query={query}
        onSearch={(value) => {
          view("");
          select([]);
          search(value);
        }}
      >
        <SelectMenu
          label={t("文件类型")}
          value={type}
          onChange={(value) => {
            view("");
            select([]);
            filter(value);
          }}
          options={options({ all: "全部类型", ...types })}
        />
        <SelectMenu
          label={t("排序")}
          value={sort}
          onChange={(value) => {
            setSequence([]);
            order(value);
          }}
          options={options(orders)}
        />
      </SettingsListHeader>
      {!browsing && error && <p role="alert">{error}</p>}
      <SettingsCard className="file-list image-library">
        {!!matches.length && (
          <div className="image-selection" ref={selectAll}>
            <CheckboxField
              isSelected={allSelected}
              isIndeterminate={selected.length > 0 && !allSelected}
              isDisabled={busy}
              onChange={() => select(allSelected ? [] : matches.map((f) => f.id))}
            >
              <Checkbox>{t("全选")}</Checkbox>
            </CheckboxField>
            <span aria-live="polite">
              {selected.length
                ? tf("已选 {count} 张 · {size}", { count: selected.length, size: totalSize(selected) })
                : matches.length === 1
                  ? t("共 1 张图片")
                  : tf("共 {count} 张图片", { count: matches.length })}
            </span>
            <SettingsReveal>
              {selected.length > 0 && (
                <div className="file-actions">
                  {downloadButton(selected)}
                  <Button
                    ref={removeTrigger}
                    size="sm"
                    variant="dangerGhost"
                    isDisabled={busy}
                    onPress={() => {
                      lastTrigger.current = removeTrigger.current;
                      report("");
                      confirm(selected);
                    }}
                  >
                    <TrashIcon size={16} aria-hidden="true" />
                    {t("移除图片")}
                  </Button>
                </div>
              )}
            </SettingsReveal>
          </div>
        )}
        {!matches.length ? (
          <div className="settings-empty-row">
            {t(!files ? "正在读取…" : files.length ? "没有匹配的图片" : "暂无图片")}
          </div>
        ) : (
          <>
            {matches.slice(0, limit).map((f) => (
              <div key={f.id} className="file-actions">
                <FormCheckbox
                  truncateLabel
                  label={imageTitle(f)}
                  description={imageDescription(f, sort === "lastAccess" ? f.lastAccess : f.createdAt)}
                  isSelected={ids.includes(f.id)}
                  onChange={(yes) => select(yes ? [...ids, f.id] : ids.filter((i) => i !== f.id))}
                />
                <Button
                  className="preview-toggle"
                  size="sm"
                  variant="muted"
                  onPress={(e) => {
                    lastTrigger.current = e.target as HTMLButtonElement;
                    setSequence(matches.map((row) => row.id));
                    report("");
                    view(f.id);
                  }}
                >
                  {t("预览图片")}
                </Button>
              </div>
            ))}
            {matches.length > limit && <SettingsLoadMore onLoad={() => show(limit + 40)} />}
          </>
        )}
      </SettingsCard>
    </div>
  );
}
