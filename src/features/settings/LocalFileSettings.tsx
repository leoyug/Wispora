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
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
} from "@/src/components/ui/icons";
import { useLayoutEffect, useContext, useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { SettingsCard, SettingsSectionHeading } from "@/src/components/settings/SettingsPrimitives";
import { Button, CloseButton } from "@/src/components/ui/Button";
import { CompactSearchField } from "@/src/components/ui/SearchField";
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
  pane.scrollBy({ top: top - parseFloat(getComputedStyle(pane).scrollPaddingTop || "0") });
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
          <div className="file-actions">
            {(["fit", "width", "actual"] as const).map((mode, i) => (
              <Button
                key={mode}
                size="sm"
                variant={modeName === mode ? "contrast" : "ghost"}
                aria-pressed={modeName === mode}
                isDisabled={!dimensions || error}
                onPress={() => controls.current(mode)}
              >
                {t(["适应窗口", "适应宽度", "原始尺寸"][i]!)}
              </Button>
            ))}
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
  const chosen = removing ? pending : selected;
  function goBack() {
    report("");
    if (removing) confirm([]);
    else if (id) view("");
  }
  useEffect(() => () => controller.current?.abort(), []);
  const browsing = !!current || removing;
  const setBrowsing = nav.setBrowsing;
  useLayoutEffect(() => {
    setBrowsing(browsing);
    return () => setBrowsing(false);
  }, [browsing, setBrowsing]);
  useLayoutEffect(() => {
    if (nav.itemId || nav.digestId) return;
    const trigger = locationTrigger.current;
    locationTrigger.current = null;
    if (trigger?.isConnected && current) {
      trigger.focus({ preventScroll: true });
      return;
    }
    if (browsing) {
      preview.current?.scrollTo(0, 0);
      (removing ? cancel : back).current?.focus({ preventScroll: true });
    } else if (lastTrigger.current) {
      const button = lastTrigger.current;
      lastTrigger.current = null;
      requestAnimationFrame(() => button.focus({ preventScroll: true }));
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
  async function download(images: ManagedFile[]) {
    const { blob, name } = await exportOriginals(images);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    try {
      link.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }
  }
  async function remove() {
    await removeOriginals(pending);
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
            isDisabled={busy}
            onPress={() => void run(() => download([file]))}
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
        <Tooltip content={t("移除图片")}>
          <Button
            size="icon"
            variant="dangerGhost"
            aria-label={t("移除图片")}
            isDisabled={busy}
            onPress={() => confirm([file])}
          >
            <TrashIcon size={18} aria-hidden="true" />
          </Button>
        </Tooltip>
      </div>
    );
  }
  const actions = (images: ManagedFile[], confirming = false) => (
    <div className="file-actions">
      {!confirming && <span>{tf("已选 {n} / {total}", { n: images.length, total: matches.length })}</span>}
      <Button
        size="sm"
        variant="muted"
        isDisabled={!images.length || busy}
        onPress={() => void run(() => download(images))}
      >
        {t(confirming ? "先下载" : "下载图片")}
      </Button>
      <Button
        size="sm"
        variant={confirming ? "danger" : "dangerGhost"}
        isDisabled={!images.length || busy}
        onPress={() => (confirming ? void run(remove) : confirm(images))}
      >
        {t(confirming ? "永久移除" : "移除图片")}
      </Button>
    </div>
  );
  const locations = (file: ManagedFile) => (
    <SettingsCard className="file-list" key={file.id}>
      <SettingsSectionHeading
        title={tf("使用位置（{count}）", { count: file.links.length })}
        description={removing ? capacity(file.size) : undefined}
      />
      {file.links.map((l) => (
        <div className="file-actions" key={l.id}>
          <small>{t(types[l.role])}</small>
          {!removing && !l.archived && (l.itemId || l.digestId) ? (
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
            ref={preview}
            className="image-browser"
            inert={!!nav.itemId || !!nav.digestId}
            onKeyDown={(e) => {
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
              } else if (!removing && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
                e.preventDefault();
                e.stopPropagation();
                step(e.key === "ArrowLeft" ? -1 : 1);
              }
            }}
          >
            <header className="image-browser-header">
              <Button
                ref={removing ? cancel : back}
                variant="muted"
                size="sm"
                aria-label={t(removing ? "取消" : "返回图片列表")}
                isDisabled={busy}
                onPress={goBack}
              >
                <ArrowLeftIcon size={16} aria-hidden="true" />
                {t(removing ? "取消" : "返回")}
              </Button>
              <h2>{t(removing ? "移除图片？" : "图片预览")}</h2>
              {!removing && (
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
              )}
              <CloseButton label={t("关闭")} onClose={goBack} disabled={busy} />
            </header>
            {error && <p role="alert">{error}</p>}
            {removing && (
              <>
                <section className="settings-form-section">
                  <p>
                    {tf("将永久移除 {count} 张图片，释放 {size}，下列 {refs} 处将不再显示这些图片。", {
                      count: chosen.length,
                      size: capacity(chosen.reduce((s, f) => s + f.size, 0)),
                      refs: chosen.reduce((s, f) => s + f.links.length, 0),
                    })}
                  </p>
                  <p className="backup-note">
                    {t("此操作无法撤销。收藏、来源、标签和笔记会保留，截图将回退为普通封面。建议先下载图片。")}
                  </p>
                </section>
                {actions(chosen, true)}
                {chosen.map(locations)}
              </>
            )}
            {current && (
              <div className="image-preview-content" hidden={removing}>
                <Viewer key={"preview-" + current.id} file={current} actions={imageActions(current)} />
                {!removing && locations(current)}
              </div>
            )}
          </div>,
          nav.host,
        )}
      <div className="file-actions image-info">
        <SettingsSectionHeading title={t("管理图片")} />
        <Button variant="ghost" size="sm" onPress={toTop}>
          <ArrowUpIcon size={16} aria-hidden="true" />
          {t("返回顶部")}
        </Button>
      </div>
      {!browsing && error && <p role="alert">{error}</p>}
      <SettingsCard className="file-list image-library">
        <div className="file-actions">
          <CompactSearchField
            aria-label={t("搜索图片或收藏")}
            value={query}
            onChange={(value) => {
              view("");
              search(value);
            }}
            placeholder={t("搜索图片或收藏")}
          />
          <SelectMenu
            label={t("文件类型")}
            value={type}
            onChange={(value) => {
              view("");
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
        </div>
        {selected.length > 0 && actions(selected)}
        {!matches.length ? (
          <p>{t(files ? "没有匹配的图片" : "正在读取…")}</p>
        ) : (
          <>
            {matches.slice(0, limit).map((f) => (
              <div key={f.id} className="file-actions">
                <FormCheckbox
                  label={imageTitle(f)}
                  description={
                    [...new Set(f.links.map((l) => t(types[l.role])))].join(" / ") +
                    " · " +
                    capacity(f.size) +
                    " · " +
                    tf("使用位置（{count}）", { count: f.links.length }) +
                    " · " +
                    formatUiDate(sort === "lastAccess" ? f.lastAccess : f.createdAt, true)
                  }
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
            {matches.length > limit && (
              <div className="image-library-more">
                <Button variant="ghost" size="sm" onPress={(event) => {
                  const list = event.target.closest(".image-library");
                  show(limit + 40);
                  if (event.pointerType === "keyboard" || event.pointerType === "virtual") {
                    requestAnimationFrame(() => {
                      const first = list?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[limit];
                      first?.focus({ preventScroll: true });
                      first?.closest(".file-actions")?.scrollIntoView({ block: "nearest" });
                    });
                  }
                }}>
                  {t("加载更多")}
                  <ChevronDownIcon size={16} aria-hidden="true" />
                </Button>
              </div>
            )}
          </>
        )}
      </SettingsCard>
    </div>
  );
}
