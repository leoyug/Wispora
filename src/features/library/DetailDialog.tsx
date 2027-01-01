import { useWebsitePreview } from "./useWebsitePreview";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { attachDetailCaret } from "./detailCaret";
import { prefersReducedMotion } from "@/src/lib/reducedMotion";
import { contentKindIcons } from "@/src/components/inspiration/InspirationSourceIcon";
import { ReadStatusIcon } from "@/src/components/inspiration/ReadStatusButton";
import {
  ArrowLeftIcon,
  CameraIcon,
  ImageIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  ExternalLinkIcon,
  PanelRightIcon,
} from "@/src/components/ui/icons";
import { useLiveQuery } from "dexie-react-hooks";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { ShotSegments } from "./ShotSegments";
import { prefersShot, websiteImage } from "@/src/domain/websiteCover";
import { CoverArt, useLocalImage } from "@/src/components/inspiration/CoverArt";
import { Tooltip } from "@/src/components/ui/Tooltip";
import { FavoriteArt, useFavoriteFeedback } from "@/src/components/inspiration/FavoriteButton";
import { captureSavedWebsite, fetchCoverOgImage, requestVisibleCover } from "@/src/capture/detailCover";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { SiteIcon } from "@/src/components/inspiration/SiteIcon";
import { useToast } from "@/src/components/ui/Toast";
import { Button, buttonStyles, useButtonVariant } from "@/src/components/ui/Button";
import { DetailCoverMenu, type CoverChoice } from "./DetailCoverMenu";
import { Field } from "@/src/components/ui/Field";
import { ConfirmDialog } from "@/src/components/ui/ConfirmDialog";
import { Dialog, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { inspirationRepository as repo } from "@/src/db/repository";
import { sourceKey } from "@/src/ai/translation";
import { completedTranslation, translatedArticle } from "@/src/ai/articleLayout";
import { DetailAssistant } from "./DetailAssistant";
import type { LibraryItem, SavedItemKind, UpdateSavedItemInput } from "@/src/domain/inspiration";
import { onOriginalLink, useGeneralPreferences } from "@/src/lib/generalPreferences";
import { t, tf } from "@/src/i18n/ui";
import { formatUiDate } from "@/src/i18n/date";
import { DetailImage } from "./DetailImage";
import { DetailMore } from "./DetailMore";
import { FollowUpdates } from "./FollowUpdates";
import { DetailReader, type ReadingPosition } from "./DetailReader";
import { DetailRelations, type DetailCatalog } from "./DetailRelations";
import { enterDetail, openDetailMotion, closeDetailMotion, switchDetail } from "./detailMotion";
import { trackpadSwipe } from "./detailGeometry";
import "./detail.css";

interface Props {
  settingsHost?: HTMLDivElement | null;
  settingsBackLabel?: string;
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
}
type Active = Props & { item: LibraryItem };
const narrow = "(max-width: 767px)";
export function DetailDialog(props: Props) {
  if (!props.item) return null;
  if (props.settingsHost) return createPortal(
    <div className="settings-item-detail">
      <div className="wd-backdrop" aria-hidden="true" />
      <Session {...props} item={props.item} />
    </div>, props.settingsHost
  );
  return (
    <>
      {createPortal(<div className="wd-backdrop" aria-hidden="true" />, document.body)}
      <Session {...props} item={props.item} />
    </>
  );
}
function Session(props: Active) {
  const { item } = props;
  const root = useRef<HTMLDivElement>(null);
  const [small, setSmall] = useState(() => matchMedia(narrow).matches);
  const [panels, setPanels] = useState({ wide: true, narrow: small && !!props.initialEditing });
  const panel = small ? "narrow" : "wide";
  const positions = useRef(new Map<string, ReadingPosition>());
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
    if (!small && open !== panels[panel] && !prefersReducedMotion()) {
      const stage = root.current?.querySelector(".wd-stage:not(.wd-out)");
      if (stage) beforeResize.current = {
        stage: stage.getBoundingClientRect(),
        photo: stage.querySelector('.wd-web:not([inert]) .wd-photo[aria-pressed="false"]')?.getBoundingClientRect(),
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
    const photo = stage.querySelector<HTMLElement>(".wd-web:not([inert]) .wd-photo");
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
        if (props.settingsHost) node.focus({preventScroll:true});
        if (!closing.current) openDetailMotion(node, item.id, !!props.returnToSearch || !!props.settingsHost);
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
    closeDetailMotion(node, item.id, !!props.returnToSearch || !!props.settingsHost, props.onClose);
  }
  function navigate(dir: -1 | 1) {
    if (closing.current || !(dir === 1 ? props.following : props.previous)) return;
    const time = performance.now(),
      quick = motion.current.time > 0 && time - motion.current.time < 180;
    motion.current = { time, quick, direction: dir };
    switchDetail(root.current!, dir, quick);
    props.onNavigate(dir);
  }
  const content = (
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
  );
  if (props.settingsHost) {
    return <div className="wd-overlay"><div className="wd-modal"><div className="wd-dialog">{content}</div></div></div>;
  }
  return (
    <ModalOverlay isOpen isKeyboardDismissDisabled className="wd-overlay">
      <Modal className="wd-modal">
        <Dialog aria-label={t("收藏项详情")} className="wd-dialog">
          {content}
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
  positions,
  small,
  expanded,
  expand,
  siteItemCount,
  onShowSite,
  settingsHost,
  settingsBackLabel,
  returnToSearch,
}: Active & { positions: Map<string, ReadingPosition>; small: boolean; expanded: boolean; expand: (open: boolean) => void }) {
  const linkClass = buttonStyles({ variant: useButtonVariant("primary", "raisedPrimary") });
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
  const result = useLiveQuery(async () => {
    try {
      const saved = await repo.getSnapshot(item.id);
      if (!saved) return false;
      const valid = saved.translation && saved.translation.source === await sourceKey(saved);
      const preview = valid ? translatedArticle(saved, true) : undefined;
      const invalid = saved.translation && (!valid || (completedTranslation(saved) && !preview));
      return { snapshot: invalid ? { ...saved, translation: undefined } : saved, preview };
    } catch {
      return null;
    }
  }, [item.id]);
  const snapshot = result && result.snapshot;
  const previewArticle = result ? result.preview : undefined;
  const visibleBlock = useRef<number | undefined>(undefined);
  const authors = snapshot && Array.isArray(snapshot.authors) ? snapshot.authors.filter(a=>typeof a?.name==="string" && a.name.trim()) : [];
  const [reading, read] = useState(initialMode === "snapshot" && item.kind !== "article");

  const [zoomed, zoom] = useState(false);
  useEffect(() => zoom(false), [item.kind]);
  const { coverSource, detailPreview } = useGeneralPreferences();
  const shot = useRef<AbortController | null>(null);
  useEffect(() => () => shot.current?.abort(), []);
  const [screenshot, setScreenshot] = useState<"screenshot" | "default" | "preview" | null>(null);
  const [pending, preview] = useState<{ file: File; source: CoverChoice } | null>(null);
  const [confirm, ask] = useState<SavedItemKind | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const translationOptions = useRef<() => void>(null);
  const [translation, displayTranslation] = useState<number>();
  const [translationProgress, setTranslationProgress] = useState("");
  const display = (show: boolean) => displayTranslation(show && snapshot ? snapshot.capturedAt : undefined);
  const translated = !!snapshot && item.kind === "article" && snapshot.capturedAt === translation &&
    !!previewArticle;
  const [interruption, setInterruption] = useState<"paused" | "failed">();
  const completed = snapshot && completedTranslation(snapshot);
  const stopped = interruption ?? (snapshot && snapshot.translation?.layoutLimit && snapshot.translation !== completed ? "paused" : undefined);
  const feedback = translationProgress || (stopped === "failed" ? t("翻译失败")
    : stopped ? t("翻译已暂停")
    : !translated ? t(completed ? "已有译文" : "未翻译")
    : t(previewArticle?.retained ? "译文含原文" : "正在查看译文"));
  const [failed, fail] = useState(false);
  const [edit, setEdit] = useState<"title" | "description" | null>(initialEditing ? "title" : null);
  const [draft, write] = useState(item.title);
  const [savingDraft, setSavingDraft] = useState(false);
  const [error, report] = useState("");
  const [full, unfold] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const description = useRef<HTMLButtonElement>(null);
  const caret = useRef<number | null>(null);
  const keyboardEdit = useRef(true);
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
  const [previewShot, setShowPageShot] = useState<boolean>();
  const showPageShot = previewShot ?? prefersShot(item.cover, detailPreview === "screenshot");
  const coverItem = item.kind === "website" ? { ...item, cover: websiteImage(item.cover) } : item;
  const availableShot = item.localShot ?? item.pageShot;
  const wantsShot = item.kind === "website" && !!availableShot && showPageShot;
  const previewView = useWebsitePreview(wantsShot);
  const pageShot = item.kind === "website" && previewView.mountShot ? availableShot : undefined;
  const showingShot = !!pageShot && previewView.shown;
  const pageShotUrl = useLocalImage(pageShot && "blob" in pageShot ? pageShot.blob : undefined);
  const cover = !!(coverItem.cover.image || coverItem.cover.blob || coverItem.cover.fileId) && !failed;
  const blocked = !!screenshot || !!pending || !!confirm;

  const panel = useRef<HTMLElement>(null);
  const collapsedToggle = useRef<HTMLButtonElement>(null);
  const expandedToggle = useRef<HTMLButtonElement>(null);
  const restoreToggle = useRef(false);

  // The two layouts mount separate buttons. Only move focus on explicit toggles or Escape.
  function toggleDetails() {
    restoreToggle.current = true;
    expand(!expanded);
  }
  useLayoutEffect(() => {
    if (!restoreToggle.current) return;
    restoreToggle.current = false;
    (expanded ? expandedToggle : collapsedToggle).current?.focus({ preventScroll: true });
  }, [expanded]);

  useEffect(() => fail(false), [item.cover.blob, item.cover.image, item.cover.fileId]);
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
    const input = panel.current?.querySelector<HTMLTextAreaElement>(".wd-edit textarea");
    if (!edit || !input) return;
    input.focus();
    if (caret.current !== null) {
      input.setSelectionRange(caret.current, caret.current);
      input.scrollTop = 0;
      caret.current = null;
    }
    return attachDetailCaret(input);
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
      panel.current?.querySelector<HTMLTextAreaElement>(".wd-edit textarea")?.focus();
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
        } else panel.current?.querySelector<HTMLElement>(".wd-edit textarea")?.focus();
        return ok;
      })
      .finally(() => {
        saving.current = null;
        setSavingDraft(false);
      });
    saving.current = promise;
    return promise;
  }
  async function begin(field: "title" | "description", event: React.MouseEvent<HTMLButtonElement>) {
    const point = event.detail ? document.caretPositionFromPoint?.(event.clientX, event.clientY) : null;
    const offset = point && point.offsetNode === event.currentTarget.firstChild ? point.offset : null;
    if (!(await save())) return;
    keyboardEdit.current = event.detail === 0;
    caret.current = offset;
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
    if (zoomed) {
      zoom(false);
      return;
    }
    if (reading) {
      read(false);
      return;
    }
    if (small && expanded) {
      toggleDetails();
      return;
    }
    onClose();
  }
  function escape() {
    if (busy) return;
    if (screenshot) { setScreenshot(null); return; }
    if (confirm) {
      ask(null);
      return;
    }
    if (pending) {
      preview(null);
      return;
    }
    if (edit) {
      const button = panel.current?.querySelector<HTMLButtonElement>(".wd-copy:has(+ .wd-edit)");
      cancel();
      requestAnimationFrame(() => button?.focus({ preventScroll: true }));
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
        document.querySelector(".popover-surface,[role=listbox],.image-zoom-layer")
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
        (e.target as Element)?.closest?.("input,textarea,select,[contenteditable],pre,.snapshot-table-scroll,.wd-reader-tools")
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
  async function chooseCover(source: "default" | "og" | "screenshot", refresh: boolean) {
    if (blocked || busy || !(await save())) return;
    shot.current?.abort();
    if (!refresh && item.kind === "website" && (source === "default" || (source === "screenshot" && availableShot))) {
      setBusy(true);
      try {
        if (await update({ coverSource: source })) {
          setShowPageShot(undefined);
          zoom(false);
          fail(false);
        }
      } finally { setBusy(false); }
      return;
    }
    if (source === "screenshot" || (source === "default" && coverSource === "screenshot")) {
      setScreenshot(source);
      return;
    }
    setBusy(true);
    try {
      const cached = item.cover.ogImage ?? (article ? undefined : item.cover.image);
      const image = !refresh && cached ? cached : await fetchCoverOgImage(item.url);
      if (!image || image === "denied") {
        showToast(t(image ? "未获网站授权，已保留原封面" : "未找到页面 OG 图，已保留原封面"), { tone: "danger" });
        return;
      }
      const test = new Image();
      test.referrerPolicy = "no-referrer";
      test.src = image;
      const timeout = window.setTimeout(() => test.removeAttribute("src"), 12000);
      try { await test.decode(); } finally { clearTimeout(timeout); }
      if (await update({ coverSource: source, coverOgImage: image })) {
        setShowPageShot(undefined);
        zoom(false);
        fail(false);
      }
    } catch {
      showToast(t("无法读取页面 OG 图，已保留原封面"), { tone: "danger" });
    } finally {
      setBusy(false);
    }
  }
  async function startScreenshot() {
    if (!screenshot) return;
    const controller = new AbortController();
    shot.current = controller;
    setScreenshot(null);
    if (item.kind === "website") {
      setBusy(true);
      try {
        const pageShot = await captureSavedWebsite(item.url, controller.signal);
        if (controller.signal.aborted) return;
        if (!pageShot) {
          showToast(t("未获网站授权，已保留原封面"), { tone: "danger" });
        } else if (await update({ pageShot, coverSource: screenshot === "preview" ? undefined : screenshot })) {
          setShowPageShot(screenshot === "preview" ? true : undefined);
          zoom(false);
          fail(false);
          panel.current?.closest(".wd-root")?.querySelector(".wd-shot-scroll")?.scrollTo(0, 0);
        }
      } catch {
        if (!controller.signal.aborted) showToast(t("未能完成长截图，已保留原封面"), { tone: "danger" });
      } finally { setBusy(false); }
      return;
    }
    const failed = () => showToast(t("截图失败，请重新选择「网站截图」后在原网页点击 Wispora 图标"), { tone: "danger" });
    try {
      await requestVisibleCover(item.url, controller.signal, file => {
        if (file && screenshot !== "preview") preview({ file, source: screenshot });
        else failed();
      });
    } catch { failed(); }
  }
  async function addCover(file: File) {
    if (blocked || busy || !(await save())) return;
    if (!file.type.startsWith("image/")) {
      showToast(t("请选择图片文件"), { tone: "danger" });
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      bitmap.close();
      shot.current?.abort();
      preview({ file, source: "upload" });
    } catch {
      showToast(t("图片加载失败"), { tone: "danger" });
    }
  }
  async function commit() {
    if (busy) return;
    setBusy(true);
    try {
      if (pending) {
        if (await update({ coverBlob: pending.file, coverSource: pending.source })) {
          preview(null);
          setShowPageShot(undefined);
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
    if (action === "copy") onCopy(item.url);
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
        <ChevronLeftIcon size={20} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="wd-next"
        aria-label={t("下一条")}
        isDisabled={!following || zoomed}
        onPress={() => void step(1)}
      >
        <ChevronRightIcon size={20} />
      </Button>
    </>
  );
  const favorite = useFavoriteFeedback();
  const favoriteLabel = item.isFavorite ? t("取消星标") : t("添加星标");
  const togglePanel = (ref: React.Ref<HTMLButtonElement>) => (
    <Button ref={ref} size="icon" variant="ghost" className="wd-panel-toggle"
      aria-label={expanded ? t("收起信息") : t("展开信息")}
      onPress={async () => { if (await save()) toggleDetails(); }}>
      <PanelRightIcon size={20} />
    </Button>
  );
  function editableText(field: "title" | "description") {
    const title = field === "title";
    const editing = edit === field;
    return (
      <div className={title ? "wd-title" : "wd-desc"}>
        {/* Keep the reading text in flow so editing never moves the next control. */}
        <button
          ref={title ? undefined : description}
          className="wd-copy"
          data-full={title || full}
          aria-label={title ? tf("编辑标题：{title}", { title: item.title }) : t(item.description?.trim() ? "编辑描述" : "添加描述")}
          onClick={(event) => void begin(field, event)}
        >
          {item[field]?.trim() || t("添加描述")}
        </button>
        {editing && (
          <div className="wd-edit" data-keyboard={keyboardEdit.current}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node) && !document.querySelector(".wd-content .confirm-modal"))
                void save();
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229 || e.key !== "Enter") return;
              if (e.metaKey || e.ctrlKey) {
                e.preventDefault();
                const button = e.currentTarget.previousElementSibling;
                void save().then(ok => {
                  if (ok && button instanceof HTMLButtonElement) requestAnimationFrame(() => button.focus({ preventScroll: true }));
                });
              } else if (title) e.preventDefault();
            }}
          >
            <Field label={title ? t("标题") : t("描述")} hideLabel multiline rows={1}
              isReadOnly={savingDraft} value={draft}
              onChange={(value) => write(title ? value.replace(/[\r\n]+/g, " ") : value)} />
          </div>
        )}
        {editing && error && <p role="alert" className="form-error">{error}</p>}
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
        data-preview-pair={pageShot && previewView.mountCover ? "" : undefined}
        inert={blocked || (small && expanded)}
        onClick={(e) => {
          if (e.target === e.currentTarget) background();
        }}
      >
        {item.kind === "website" && !sheet && !zoomed && (
          <div className="wd-preview-switch">
            <SegmentedControl<"shot" | "cover"> label={t("临时预览")} value={wantsShot ? "shot" : "cover"}
              options={[
                { id: "shot", label: t("截图"), icon: <CameraIcon size={16} /> },
                { id: "cover", label: t("封面"), icon: <ImageIcon size={16} /> },
              ]}
              onChange={async mode => {
                if (mode === "shot" && !availableShot) {
                  if (!blocked && !busy && await save()) setScreenshot("preview");
                } else setShowPageShot(mode === "shot");
              }} />
            {previewShot !== undefined && <span className="wd-preview-caption">{t("临时预览")}</span>}
          </div>
        )}
        {!sheet && pageShot && (
          <div className="wd-web" ref={previewView.shotRef} inert={!showingShot} onClick={e => { if (e.target === e.currentTarget) background(); }}>
            <div className="wd-shot" style={{ aspectRatio: pageShot.width / pageShot.height }}>
              <ScrollArea orientation="vertical" viewportProps={{ className: "wd-shot-scroll", role: "region", "aria-label": t("网页长截图"), tabIndex: 0 }}>
                {"id" in pageShot ? (
                  <ShotSegments key={pageShot.id} shot={pageShot} label={tf("{title} 封面", { title: item.title })} unavailable={() => { if (wantsShot) setShowPageShot(false); }} />
                ) : <img src={pageShotUrl} width={pageShot.width} height={pageShot.height}
                  alt={tf("{title} 封面", { title: item.title })} onError={() => { if (wantsShot) setShowPageShot(false); }} />}
              </ScrollArea>
            </div>
          </div>
        )}
        {sheet ? (
          <DetailReader article={previewArticle} visibleBlock={visibleBlock} progress={article ? feedback : ""} translated={translated} item={item} snapshot={snapshot} positions={positions} />
        ) : follow ? (
          <div className="wd-profile">
            <div className="wd-banner">
              <CoverArt item={coverItem} eager onUnavailable={() => fail(true)} />
            </div>
            <div className="wd-bio">
              <div className="wd-avatar">
                <SiteIcon item={item} variant="avatar" />
                <span>{Array.from(item.title)[0]}</span>
              </div>
              <div className="wd-identity">
                <div><h2>{item.title}</h2><span>{item.siteHost}</span></div>
                <a className={linkClass} href={item.url} target="_blank" rel="noreferrer" onClick={onOriginalLink}>
                  {t("访问主页")}
                  <ExternalLinkIcon size={18} aria-hidden="true" focusable="false" />
                </a>
              </div>
              {item.description && <ScrollArea orientation="vertical" className="wd-profile-area" viewportProps={{ className: "wd-profile-text" }}>
                <p>{item.description}</p>
              </ScrollArea>}
            </div>
            <FollowUpdates key={item.url} url={item.url} />
          </div>
        ) : previewView.mountCover && (
          <>
            <div
              ref={previewView.coverRef}
              inert={showingShot}
              className="wd-web"
              onClick={(e) => {
                if (e.target === e.currentTarget) background();
              }}
            >
              <DetailImage zoomed={zoomed} onZoom={zoom}>
                <CoverArt item={coverItem} large fit="contain" onUnavailable={() => fail(true)} />
              </DetailImage>
            </div>
            {!zoomed && !cover && (
              <div className="wd-note" inert={showingShot}>
                <span>{item.cover.isUserSelected ? t("原封面无法加载") : t("未获取到 OG 图，此封面由 Wispora 自动生成")}</span>
              </div>
            )}
          </>
        )}
        {reading && (
          <Button className="wd-back" size="sm" onPress={() => read(false)}>
            {t("返回详情")}
          </Button>
        )}
      </div>
      <Button className="wd-close" variant="ghost" size="icon" isDisabled={blocked}
        aria-label={settingsHost ? settingsBackLabel ?? t("返回图片预览") : returnToSearch ? t("返回搜索") : t("关闭")}
        onPress={async () => { if (await save()) onClose(); }}>
        {settingsHost ? <ArrowLeftIcon size={20} aria-hidden="true" /> : <CloseIcon size={20} />}
      </Button>
      {!expanded && <div inert={blocked} className="wd-controls">{togglePanel(collapsedToggle)}</div>}
      {nav && !expanded && !blocked && !zoomed && <div className="wd-edges">{nav}</div>}
      {small && expanded && <div className="wd-shield" onClick={background} />}
      <aside hidden={!expanded} ref={panel} inert={blocked} className="wd-panel">
        <header>
          {nav}
          <DetailAssistant visibleBlock={() => visibleBlock.current} optionsRef={translationOptions} key={item.kind} item={item} snapshot={snapshot || undefined} translated={translated}
            interruption={stopped} setInterruption={setInterruption} display={display} progress={translationProgress} setProgress={setTranslationProgress} />
          <Tooltip content={favoriteLabel}>
            <Button className="wd-star" variant="ghost" size="icon" aria-label={favoriteLabel}
              aria-pressed={item.isFavorite} onPress={() => {
                favorite.play(!item.isFavorite);
                onToggleFavorite(item.id);
              }}>
              <FavoriteArt ref={favorite.art} isFavorite={item.isFavorite} />
            </Button>
          </Tooltip>
          {togglePanel(expandedToggle)}
        </header>
        <ScrollArea orientation="vertical" viewportProps={{ className: "wd-info" }}>
          <div className="wd-domain">
            <SiteIcon item={item} />
            <span>{item.siteHost}</span>
            <DetailMore translationOptions={article ? () => translationOptions.current?.() : undefined}
              item={item}
              hasSnapshot={!article && !!snapshot && !!snapshot.cleanHtml && !reading}
              action={more}
              update={update}
              showSite={siteItemCount > 1 ? onShowSite : undefined}
            />
          </div>
          {editableText("title")}
          {editableText("description")}
          {overflow && (
            <Button className="wd-expand" aria-expanded={full} size="sm" variant="ghost" onPress={() => unfold(!full)}>
              {full ? t("收起") : t("展开")}
            </Button>
          )}
          <div className="wd-actions">
            <a className={linkClass} href={item.url} target="_blank" rel="noreferrer" onClick={onOriginalLink}>
              {article ? t("打开原文") : follow ? t("访问主页") : t("打开网页")}
              <ExternalLinkIcon trigger="none" size={18} aria-hidden="true" focusable="false" />
            </a>
            {article && (
              <Button variant="ghost" size="icon" aria-label={isRead ? t("标为未读") : t("标为已读")}
                onPress={() => void toggleReading()}>
                <ReadStatusIcon isRead={isRead} />
              </Button>
            )}
          </div>
          <DetailRelations catalog={catalog} item={item} />
          <DetailRelations catalog={catalog} item={item} folders />
          <div className="wd-meta">
            <div>
              {t("内容类型")}
              <SelectMenu<SavedItemKind>
                label={t("内容类型")}
                value={item.kind}
                options={Object.entries(contentKindIcons).map(([value, [, label]]) => ({
                  value: value as SavedItemKind, label: t(label),
                }))}
                onChange={(kind) => { if (kind !== item.kind) ask(kind); }}
              />
            </div>
            <div>
              {t("素材")}
              <DetailCoverMenu website={item.kind === "website"} shot={item.kind === "website" ? availableShot : undefined} cover={item.cover} preferred={coverSource} busy={busy} choose={chooseCover} upload={addCover} />
            </div>
            {snapshot && (authors.length>0 || snapshot.byline) && <div>
              {t("作者")}
              <span>{authors.length ? authors.map(({name,url},i)=><span key={i}>
                {i>0 && " · "}{typeof url==="string" && /^https?:\/\//i.test(url) && URL.canParse(url)
                  ? <a href={url} target="_blank" rel="noopener noreferrer"><u>{name}</u></a> : name}
              </span>) : snapshot.byline}</span>
            </div>}
            <div>
              {t("收藏时间")}
              <span>{formatUiDate(item.createdAt)}</span>
            </div>
          </div>
        </ScrollArea>
      </aside>
      {screenshot && (
        <ConfirmDialog isOpen embedded variant="primary" title={item.kind === "website" ? t(availableShot ? "更新网页截图？" : "获取网页截图？") : t("网站截图")}
          description={item.kind === "website"
            ? t(availableShot ? "Wispora 将在新标签页重新截取网页，成功后替换现有截图。按 Esc 可停止并保留原图。" : "这条收藏还没有截图。Wispora 将临时访问网站，在新标签页自动滚动截图，完成后返回这里。按 Esc 可停止。")
            : t("打开原网页后，滚动到想保留的位置，在 5 分钟内点击浏览器工具栏的 Wispora 图标。只截取当前可见区域，返回详情预览后再保存。")}
          confirmLabel={item.kind === "website" ? (availableShot ? "重新截图" : "前往截图") : "打开网页"} onClose={escape} onConfirm={startScreenshot} />
      )}
      {(confirm || pending) && (
        <ConfirmDialog
          isOpen
          embedded
          variant={confirm === "delete" ? "danger" : "primary"}
          raisedVariant={pending ? "raisedPrimary" : undefined}
          title={pending ? t("预览封面") : confirm === "delete" ? t("删除收藏项") : t("切换类型")}
          description={
            pending ? (
              <CoverArt item={{ ...item, cover: { ...item.cover, image: undefined, blob: pending.file } }} fit="contain" large />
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
