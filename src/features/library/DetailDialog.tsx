import {
  RiAddLine,
  RiBookLine,
  RiBookOpenLine,
  RiImageLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiArrowRightUpLine,
  RiCloseLine,
  RiFileCopyLine,
  RiSideBarLine,
} from "@remixicon/react";
import { useLiveQuery } from "dexie-react-hooks";
import { createPortal } from "react-dom";
import { useDeferredValue, useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { CoverArt } from "@/src/components/inspiration/CoverArt";
import { FavoriteButton } from "@/src/components/inspiration/FavoriteButton";
import { Tooltip } from "@/src/components/ui/Tooltip";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { SiteIcon } from "@/src/components/inspiration/SiteIcon";
import { useToast } from "@/src/components/ui/Toast";
import { Button } from "@/src/components/ui/Button";
import { FilePickerButton } from "@/src/components/ui/FilePickerButton";
import { Field } from "@/src/components/ui/Field";
import { ConfirmDialog } from "@/src/components/ui/ConfirmDialog";
import { Dialog, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { inspirationRepository as repo } from "@/src/db/repository";
import type { ExtensionRequest } from "@/src/capture/types";
import type { LibraryItem, SavedItemKind, UpdateSavedItemInput } from "@/src/domain/inspiration";
import { onOriginalLink } from "@/src/lib/generalPreferences";
import { t, tf } from "@/src/i18n/ui";
import { formatUiDate } from "@/src/i18n/date";
import { DetailImage } from "./DetailImage";
import { DetailMore } from "./DetailMore";
import { DetailReader } from "./DetailReader";
import { DetailRelations, type DetailCatalog } from "./DetailRelations";
import { enterDetail, openDetailMotion, closeDetailMotion, switchDetail } from "./detailMotion";
import { trackpadSwipe } from "./detailGeometry";
import "./detail.css";

interface Props {
  catalog: DetailCatalog;
  item: LibraryItem | null;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onToggleRead: (id: string) => Promise<boolean>;
  onNavigate: (direction: -1 | 1) => void;
  onUpdate: (input: UpdateSavedItemInput) => Promise<void>;
  onRemove: (archive: boolean) => Promise<void>;
  previous: boolean;
  following: boolean;
  onCopy: (url: string) => void;
  siteItemCount: number;
  onShowSite?: () => void;
  returnToSearch?: boolean;
  initialMode?: "details" | "snapshot";
  initialEditing?: boolean;
  initialEditFocus?: "tags";
}
type Active = Props & { item: LibraryItem };
const narrow = "(max-width: 767px)";
export function DetailDialog(props: Props) {
  // Commit the backdrop on the input frame. Defer only the initial mount
  // of the focus scope, never the selected item during navigation.
  const ready = useDeferredValue(!!props.item);
  if (!props.item) return null;
  return (
    <>
      {createPortal(<div className="wd-backdrop" aria-hidden="true" />, document.body)}
      {ready && <Session {...props} item={props.item} />}
    </>
  );
}
function Session(props: Active) {
  const { item } = props;
  const root = useRef<HTMLDivElement>(null);
  const [small, setSmall] = useState(() => matchMedia(narrow).matches);
  const [panels, setPanels] = useState({ wide: true, narrow: small && !!props.initialEditing });
  const panel = small ? "narrow" : "wide";
  const positions = useRef(new Map<string, number>());
  const motion = useRef({ direction: 0, time: 0, quick: false });
  const closing = useRef(false);
  const [swipe] = useState(trackpadSwipe);
  const visits = useRef(new Map<string, number>());
  const flushVisits = useCallback(() => {
    const batch = visits.current;
    visits.current = new Map();
    void repo.recordDetailVisits(batch).catch(() => undefined);
  }, []);
  useEffect(() => {
    window.addEventListener("pagehide", flushVisits);
    return () => {
      window.removeEventListener("pagehide", flushVisits);
      // Strict Mode replays effects while the dialog is still mounted.
      queueMicrotask(() => { if (!root.current) flushVisits(); });
    };
  }, [flushVisits]);
  useEffect(() => {
    visits.current.set(item.id, Date.now());
    const idle = window.setTimeout(flushVisits, 520);
    return () => clearTimeout(idle);
  }, [item.id, flushVisits]);
  const beforeResize = useRef<{ stage: DOMRect; photo?: DOMRect } | null>(null);
  function expand(open: boolean) {
    root.current?.setAttribute("data-toggled", "");
    if (!small && open !== panels[panel] && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const stage = root.current?.querySelector(".wd-stage:not(.wd-out)");
      if (stage) beforeResize.current = {
        stage: stage.getBoundingClientRect(),
        photo: stage.querySelector('.wd-photo[aria-pressed="false"]')?.getBoundingClientRect(),
      };
    }
    setPanels((last) => ({ ...last, [panel]: open }));
  }
  useLayoutEffect(() => {
    const before = beforeResize.current;
    beforeResize.current = null;
    const stage = root.current?.querySelector<HTMLElement>(".wd-stage:not(.wd-out)");
    if (!before || !stage) return;
    const after = stage.getBoundingClientRect();
    const dx = before.stage.left + before.stage.width / 2 - after.left - after.width / 2;
    const timing = { duration: 280, easing: "cubic-bezier(.2,.75,.22,1)" };
    const photo = stage.querySelector<HTMLElement>(".wd-photo");
    const width = photo?.offsetWidth;
    const scale = before.photo && width ? before.photo.width / width : 1;
    const slide = stage.animate([{ translate: dx + "px 0" }, { translate: "0 0" }], timing);
    const resize = scale !== 1 ? photo?.animate([{ scale: String(scale) }, { scale: "1" }], timing) : undefined;
    return () => { slide.cancel(); resize?.cancel(); };
  }, [panels, item.id]);
  useLayoutEffect(() => {
    const media = matchMedia(narrow);
    function resize() {
      if (root.current?.querySelector(".wd-edit")) setPanels((last) => ({ ...last, [media.matches ? "narrow" : "wide"]: true }));
      setSmall(media.matches);
    }
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  useLayoutEffect(() => {
    const node = root.current!;
    const { direction, quick } = motion.current;
    if (direction) {
      node.removeAttribute("data-toggled");
      enterDetail(node, direction, quick);
      // A browsing shortcut moves the document, not the toolbar selection.
      node.focus({ preventScroll: true });
    } else {
      // Measure only once, after the overlay has locked scrolling and mounted
      // its focus scope. Strict Mode cancels the first scheduled pass.
      node.style.opacity = "0";
      const frame = requestAnimationFrame(() => {
        node.style.removeProperty("opacity");
        if (!closing.current) openDetailMotion(node, item.id, !!props.returnToSearch);
      });
      return () => {
        cancelAnimationFrame(frame);
        node.style.removeProperty("opacity");
      };
    }
  }, [item.id]);
  function close() {
    if (closing.current) return;
    closing.current = true;
    const node = root.current!;
    closeDetailMotion(node, item.id, !!props.returnToSearch, props.onClose);
  }
  function navigate(dir: -1 | 1) {
    if (closing.current || !(dir === 1 ? props.following : props.previous)) return;
    const time = performance.now(),
      quick = motion.current.time > 0 && time - motion.current.time < 180;
    motion.current = { time, quick, direction: dir };
    switchDetail(root.current!, dir, quick);
    props.onNavigate(dir);
  }
  return (
    <ModalOverlay isOpen isKeyboardDismissDisabled className="wd-overlay">
      <Modal className="wd-modal">
        <Dialog aria-label={t("收藏项详情")} className="wd-dialog">
          <div
            className="wd-root"
            tabIndex={-1}
            ref={root}
            data-panel={panels[panel]}
            onWheel={(e) => {
              const target = e.target as Element;
              if (
                e.ctrlKey ||
                e.metaKey ||
                e.shiftKey ||
                e.deltaMode !== 0 ||
                e.defaultPrevented ||
                !target.closest(".wd-stage:not([inert])") ||
                target.closest("pre,.snapshot-table-scroll,table,input,textarea") ||
                root.current?.querySelector('.wd-edit,.wd-photo[aria-pressed="true"],.wd-lightbox,.confirm-modal')
              )
                return;
              const direction = swipe(e.deltaX, e.deltaY, e.timeStamp);
              if (direction) navigate(direction);
            }}
          >
            <Detail
              key={item.id}
              {...props}
              small={small}
              expanded={panels[panel]}
              expand={expand}
              positions={positions.current}
              onClose={close}
              onNavigate={navigate}
            />
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
function Detail({
  catalog,
  item: record,
  onClose,
  onToggleFavorite,
  onToggleRead,
  onUpdate,
  onRemove,
  onNavigate,
  onCopy,
  previous,
  following,
  initialMode,
  initialEditing,
  initialEditFocus,
  positions,
  small,
  expanded,
  expand,
  siteItemCount,
  onShowSite,
  returnToSearch,
}: Active & { positions: Map<string, number>; small: boolean; expanded: boolean; expand: (open: boolean) => void }) {
  // Bridge the interval between a committed edit and the library live query.
  const [saved, setSaved] = useState<Partial<Pick<LibraryItem, "title" | "description">>>({});
  useEffect(() => {
    if (saved.title === undefined && saved.description === undefined) return;
    setSaved((pending) => {
      const next = { ...pending };
      if (next.title === record.title) delete next.title;
      if (next.description === record.description) delete next.description;
      if (next.title === pending.title && next.description === pending.description) return pending;
      return next;
    });
  }, [record.title, record.description, saved.title, saved.description]);
  const item = saved.title !== undefined || saved.description !== undefined ? { ...record, ...saved } : record;
  const snapshot = useLiveQuery(async () => {
    try {
      return (await repo.getSnapshot(item.id)) ?? false;
    } catch {
      return null;
    }
  }, [item.id]);
  const [reading, read] = useState(initialMode === "snapshot" && item.kind !== "article");
  const [image, show] = useState<HTMLImageElement | null>(null);
  const [zoomed, zoom] = useState(false);
  useEffect(() => zoom(false), [item.kind]);
  const [pending, preview] = useState<File | null>(null);
  const [confirm, ask] = useState<SavedItemKind | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [failed, fail] = useState(false);
  const [edit, setEdit] = useState<"title" | "description" | null>(initialEditing && !initialEditFocus ? "title" : null);
  const [draft, write] = useState(item.title);
  const [savingDraft, setSavingDraft] = useState(false);
  const [error, report] = useState("");
  const [full, unfold] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const description = useRef<HTMLButtonElement>(null);
  const saving = useRef<Promise<boolean> | null>(null);
  const start = useRef<{ x: number; y: number; touch: boolean; time: number } | null>(null);
  const blockClick = useRef(false);
  const { showToast } = useToast();
  const [pendingRead, setPendingRead] = useState<boolean>();
  const readPending = useRef(false);
  const isRead = pendingRead ?? !!item.isRead;
  useEffect(() => {
    if (pendingRead === undefined || pendingRead !== !!item.isRead) return;
    readPending.current = false;
    setPendingRead(undefined);
  }, [item.isRead, pendingRead]);
  async function toggleReading() {
    if (readPending.current) return;
    readPending.current = true;
    setPendingRead(!isRead);
    if (!(await onToggleRead(item.id))) {
      readPending.current = false;
      setPendingRead(undefined);
    }
  }
  const article = item.kind === "article";
  const follow = item.kind === "follow";
  const sheet = article || reading;
  const cover = !!(item.cover.image || item.cover.blob) && !failed;
  const blocked = !!image || !!pending || !!confirm;

  const panel = useRef<HTMLElement>(null);
  useEffect(() => fail(false), [item.cover.blob, item.cover.image]);
  useLayoutEffect(() => {
    const node = description.current;
    if (!node || full) return;
    const measure = () => setOverflow(node.scrollHeight > node.clientHeight + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [full, edit, item.description, expanded]);
  useLayoutEffect(() => {
    if (blocked) return;
    if (edit) panel.current?.querySelector<HTMLElement>(".wd-edit input,.wd-edit textarea")?.focus();
  }, [edit, blocked]);
  async function update(input: UpdateSavedItemInput) {
    try {
      await onUpdate(input);
      report("");
      return true;
    } catch (e) {
      const message = e instanceof Error ? t(e.message) : t("保存失败，请稍后重试。");
      report(message);
      if (!edit) showToast(message, { tone: "danger" });
      return false;
    }
  }
  function save(): Promise<boolean> {
    if (saving.current) return saving.current;
    if (!edit) return Promise.resolve(true);
    if (edit === "title" && !draft.trim()) {
      report(t("标题不能为空"));
      panel.current?.querySelector<HTMLInputElement>(".wd-edit input")?.focus();
      return Promise.resolve(false);
    }
    setSavingDraft(true);
    const field = edit;
    const promise = (draft.trim() === item[field].trim() ? Promise.resolve(true) : update({ [field]: draft.trim() }))
      .then((ok) => {
        if (ok) {
          if (draft.trim() !== item[field]) setSaved((prev) => ({ ...prev, [field]: draft.trim() }));
          setEdit(null);
          report("");
        } else panel.current?.querySelector<HTMLElement>(".wd-edit input,.wd-edit textarea")?.focus();
        return ok;
      })
      .finally(() => {
        saving.current = null;
        setSavingDraft(false);
      });
    saving.current = promise;
    return promise;
  }
  async function begin(field: "title" | "description") {
    if (!(await save())) return;
    write(item[field]);
    setEdit(field);
  }
  function cancel() {
    if (!saving.current) {
      setEdit(null);
      report("");
    }
  }
  function back() {
    if (image) {
      show(null);
      zoom(false);
      requestAnimationFrame(() => image.focus({ preventScroll: true }));
      return;
    }
    if (zoomed) {
      zoom(false);
      return;
    }
    if (reading) {
      read(false);
      return;
    }
    if (small && expanded) {
      expand(false);
      return;
    }
    onClose();
  }
  function escape() {
    if (busy) return;
    if (confirm) {
      ask(null);
      return;
    }
    if (pending) {
      preview(null);
      return;
    }
    if (edit) {
      cancel();
      return;
    }
    back();
  }
  function background() {
    if (blockClick.current || blocked || busy) return;
    if (edit || saving.current) {
      void save();
      return;
    }
    if (small && expanded) {
      expand(false);
      return;
    }
    back();
  }
  async function step(dir: -1 | 1) {
    if (blocked || busy || zoomed || !(dir === 1 ? following : previous)) return;
    if (await save()) onNavigate(dir);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.keyCode === 229 ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        document.querySelector(".popover-surface,[role=listbox]")
      )
        return;
      if (e.key === "Escape") {
        e.preventDefault();
        escape();
        return;
      }
      if (
        edit ||
        blocked ||
        zoomed ||
        (e.target as Element)?.closest?.("input,textarea,select,[contenteditable],pre,.snapshot-table-scroll")
      )
        return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        void step(e.key === "ArrowLeft" ? -1 : 1);
      }
    }
    function paste(e: ClipboardEvent) {
      if (edit || blocked || busy || document.querySelector(".popover-surface")) return;
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
      if (file) {
        e.preventDefault();
        addCover(file);
      }
    }
    window.addEventListener("keydown", key, true);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("paste", paste);
    };
  });
  async function addCover(file: File) {
    if (blocked || busy || !(await save())) return;
    if (!file.type.startsWith("image/")) {
      showToast(t("请选择图片文件"), { tone: "danger" });
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      bitmap.close();
      preview(file);
    } catch {
      showToast(t("图片加载失败"), { tone: "danger" });
    }
  }
  async function commit() {
    if (busy) return;
    setBusy(true);
    try {
      if (pending) {
        if (await update({ coverBlob: pending })) {
          preview(null);
          zoom(false);
          fail(false);
        }
      } else if (confirm === "delete") await onRemove(false);
      else if (confirm && (await update({ kind: confirm }))) {
        ask(null);
        read(false);
        zoom(false);
      }
    } catch {
      showToast(t("保存失败，请稍后重试。"), { tone: "danger" });
    } finally {
      setBusy(false);
    }
  }
  async function more(action: string) {
    if (busy || !(await save())) return;
    if (action === "delete") ask("delete");
    if (action === "snapshot") {
      read(true);
      zoom(false);
      if (small) expand(false);
    }
    if (action === "archive") {
      setBusy(true);
      try {
        await onRemove(true);
      } catch {
        showToast(t("保存失败，请稍后重试。"), { tone: "danger" });
      } finally {
        setBusy(false);
      }
    }
    if (action === "ai" && !aiBusy) {
      setAiBusy(true);
      try {
        await browser.runtime.sendMessage({ type: "ai:retry", itemId: item.id } satisfies ExtensionRequest);
        showToast(t("已提交 AI 整理"), { tone: "success" });
      } catch {
        showToast(t("重试 AI 任务失败"), { tone: "danger" });
      } finally {
        setAiBusy(false);
      }
    }
  }
  function down(e: PointerEvent) {
    blockClick.current = !!edit;
    if (!e.isPrimary) {
      start.current = null;
      blockClick.current = true;
      return;
    }
    const target = e.target as HTMLElement;
    start.current = {
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      touch:
        e.pointerType === "touch" &&
        !!target.closest(".wd-stage") &&
        !target.closest("pre,.snapshot-table-scroll,table,input,textarea,a") &&
        !zoomed &&
        !blocked,
    };
  }
  function up(e: PointerEvent) {
    const p = start.current;
    start.current = null;
    if (!p) return;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    if (Math.hypot(dx, dy) > 6) blockClick.current = true;
    if (p.touch && Math.abs(dx) > Math.max(64, Math.abs(dy) * 1.6) && performance.now() - p.time < 750)
      void step(dx < 0 ? 1 : -1);
  }
  const nav = (previous || following) && (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="wd-previous"
        aria-label={t("上一条")}
        isDisabled={!previous || zoomed}
        onPress={() => void step(-1)}
      >
        <RiArrowLeftSLine size={18} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="wd-next"
        aria-label={t("下一条")}
        isDisabled={!following || zoomed}
        onPress={() => void step(1)}
      >
        <RiArrowRightSLine size={18} />
      </Button>
    </>
  );
  const exit = (
    <Button
      variant="ghost"
      size="icon"
      aria-label={small && expanded ? t("收起面板") : returnToSearch ? t("返回搜索") : t("关闭")}
      onPress={async () => {
        if (await save()) {
          if (small && expanded) expand(false);
          else onClose();
        }
      }}
    >
      <RiCloseLine size={18} />
    </Button>
  );
  const picker = (
    <Tooltip content={t("点击选择图片，或在详情中按 ⌘V / Ctrl+V 粘贴图片")} placement="top">
      <FilePickerButton accept="image/*" variant="ghost" className="toolbar-trigger select-menu-trigger" onSelect={addCover}>
        <RiImageLine size={14} />{cover ? t("更换封面") : t("添加封面")}
      </FilePickerButton>
    </Tooltip>
  );
  function editor(field: "title" | "description") {
    const title = field === "title";
    return (
      <div
        className="wd-edit"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node) && !document.querySelector(".wd-content .confirm-modal"))
            void save();
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter" && (title || !e.shiftKey)) {
            e.preventDefault();
            void save();
          }
        }}
      >
        <Field
          label={title ? t("标题") : t("描述")}
          hideLabel
          isReadOnly={savingDraft}
          value={draft}
          onChange={write}
          multiline={!title}
          rows={5}
        />
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
      </div>
    );
  }
  return (
    <div
      className="wd-content"
      onPointerDownCapture={down}
      onPointerUpCapture={up}
      onPointerCancel={() => {
        start.current = null;
        blockClick.current = true;
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          void addCover(e.dataTransfer.files[0]!);
        }
      }}
    >
      <div
        className="wd-stage"
        inert={blocked || (small && expanded)}
        onClick={(e) => {
          if (e.target === e.currentTarget) background();
        }}
      >
        {sheet ? (
          <DetailReader item={item} snapshot={snapshot} positions={positions} open={show} background={background} />
        ) : follow ? (
          <div className="wd-profile">
            <div className="wd-banner">
              <CoverArt item={item} eager onUnavailable={() => fail(true)} />
            </div>
            <div className="wd-bio">
              <div className="wd-avatar">
                <SiteIcon item={item} variant="avatar" />
                <span>{Array.from(item.title)[0]}</span>
              </div>
              <h2>{item.title}</h2>
              <span>{item.siteHost}</span>
              <p>{item.description}</p>
              <a className="button button-primary" href={item.url} target="_blank" rel="noreferrer" onClick={onOriginalLink}>
                {t("访问主页")}
                <RiArrowRightUpLine size={16} />
              </a>
            </div>
          </div>
        ) : (
          <>
            <div
              className="wd-web"
              onClick={(e) => {
                if (e.target === e.currentTarget) background();
              }}
            >
              <DetailImage zoomed={zoomed} onZoom={zoom}>
                <CoverArt item={item} large fit="contain" onUnavailable={() => fail(true)} />
              </DetailImage>
            </div>
            {!zoomed && (
              <>
                <div className="wd-note" data-missing={!cover}>
                  <div className="wd-identity">
                    <div><SiteIcon item={item} /><span>{item.siteHost}</span></div>
                  </div>
                  {!cover && (
                    <div className="wd-cover-actions">
                      <span>{item.cover.isUserSelected ? t("原封面无法加载") : t("未获取到 OG 图，此封面由 Wispora 自动生成")}</span>
                      <FilePickerButton accept="image/*" size="sm" onSelect={addCover}>
                        <RiAddLine size={16} />{t("添加封面")}
                      </FilePickerButton>
                      <a className="button button-ghost button-sm" href={item.url} target="_blank" rel="noreferrer" onClick={onOriginalLink}>
                        {t("打开网页")} <RiArrowRightUpLine size={16} />
                      </a>
                    </div>
                  )}
                </div>
                <div className="wd-edges">{nav}</div>
              </>
            )}
          </>
        )}
        {reading && (
          <Button className="wd-back" size="sm" onPress={() => read(false)}>
            {t("返回详情")}
          </Button>
        )}
      </div>
      {!expanded && (
        <div inert={blocked} className="wd-controls">
          {exit}
          <Button size="icon" variant="ghost" aria-label={t("展开信息")} onPress={() => expand(true)}>
            <RiSideBarLine size={18} />
          </Button>
          {nav}
        </div>
      )}
      {small && expanded && <div className="wd-shield" onClick={background} />}
      <aside hidden={!expanded} ref={panel} inert={blocked} className="wd-panel">
        <header>
          {exit}
          {!small && (
            <Button
              size="icon"
              variant="ghost"
              aria-label={t("收起信息")}
              onPress={async () => {
                if (await save()) expand(false);
              }}
            >
              <RiSideBarLine size={18} />
            </Button>
          )}
          {nav}
        </header>
        <div className="wd-info">
          <div className="wd-domain">
            <SiteIcon item={item} />
            <span>{item.siteHost}</span>
            <DetailMore
              item={item}
              hasSnapshot={!article && !!snapshot && !!snapshot.cleanHtml && !reading}
              aiBusy={aiBusy}
              action={more}
              update={update}
              showSite={siteItemCount > 1 ? onShowSite : undefined}
            />
          </div>
          {edit === "title" ? (
            editor("title")
          ) : (
            <button
              className="wd-title"
              aria-label={tf("编辑标题：{title}", { title: item.title })}
              onClick={() => void begin("title")}
            >
              {item.title}
            </button>
          )}
          {edit === "description" ? (
            editor("description")
          ) : (
            <>
              <button
                ref={description}
                className="wd-desc"
                data-full={full}
                aria-label={t("编辑描述")}
                onClick={() => void begin("description")}
              >
                {item.description || t("暂无描述")}
              </button>
              {overflow && (
                <Button className="wd-expand" aria-expanded={full} size="sm" variant="ghost" onPress={() => unfold(!full)}>
                  {full ? t("收起") : t("展开")}
                </Button>
              )}
            </>
          )}
          <div className="wd-actions">
            <a className="button button-primary" href={item.url} target="_blank" rel="noreferrer" onClick={onOriginalLink}>
              {article ? t("打开原文") : follow ? t("访问主页") : t("打开网页")}
              <RiArrowRightUpLine size={16} />
            </a>
            <FavoriteButton isFavorite={item.isFavorite} onToggle={() => onToggleFavorite(item.id)} />
            <Button variant="ghost" size="icon" aria-label={t("复制链接")} onPress={() => onCopy(item.url)}>
              <RiFileCopyLine size={16} />
            </Button>
          </div>
          <DetailRelations catalog={catalog} item={item} open={initialEditFocus === "tags"} />
          <DetailRelations catalog={catalog} item={item} folders />
          <div className="wd-meta">
            <div>
              {t("内容类型")}
              <SelectMenu<SavedItemKind>
                label={t("内容类型")}
                value={item.kind}
                options={[
                  { value: "website", label: t("网站") },
                  { value: "article", label: t("文章") },
                  { value: "follow", label: t("关注源") },
                ]}
                onChange={(kind) => { if (kind !== item.kind) ask(kind); }}
              />
            </div>
            {article && (
              <div>
                {t("阅读状态")}
                <Button variant="ghost" className="toolbar-trigger select-menu-trigger wd-read"
                  aria-label={isRead ? t("标为未读") : t("标为已读")}
                  onPress={() => void toggleReading()}
                >
                  {isRead ? <RiBookLine size={14} /> : <RiBookOpenLine size={14} />}
                  {isRead ? t("已读") : t("未读")}
                </Button>
              </div>
            )}
            <div>
              {t("封面")}
              {picker}
            </div>
            <div>
              {t("收藏时间")}
              <span>{formatUiDate(item.createdAt)}</span>
            </div>
          </div>
        </div>
      </aside>
      {image && (
        <div
          className="wd-lightbox"
          onClick={(e) => {
            if (e.target === e.currentTarget && !blockClick.current) back();
          }}
        >
          <DetailImage zoomed={zoomed} onZoom={zoom} focus>
            <img alt={image.alt} src={image.currentSrc || image.src} />
          </DetailImage>
          <Button size="icon" aria-label={t("关闭大图")} onPress={back}>
            <RiCloseLine size={18} />
          </Button>
        </div>
      )}
      {(confirm || pending) && (
        <ConfirmDialog
          isOpen
          embedded
          variant={confirm === "delete" ? "danger" : "primary"}
          title={pending ? t("预览封面") : confirm === "delete" ? t("删除收藏项") : t("切换类型")}
          description={
            pending ? (
              <CoverArt item={{ ...item, cover: { ...item.cover, image: undefined, blob: pending } }} fit="contain" large />
            ) : confirm === "delete" ? (
              tf("确定删除「{title}」吗？", { title: item.title })
            ) : (
              t("切换内容类型后将重新进行 AI 整理，保留手动修改。")
            )
          }
          confirmLabel={confirm === "delete" ? "删除" : pending ? "保存" : "确认切换"}
          onClose={escape}
          onConfirm={commit}
        />
      )}
    </div>
  );
}
