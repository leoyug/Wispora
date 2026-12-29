import { ImageNavigation } from "../settings/ImageNavigation";
import { createPortal } from "react-dom";
import { DigestItemDetail } from "./DigestItemDetail";
import { OverlayScrollbar } from "@/src/components/ui/OverlayScrollbar";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { prefersReducedMotion } from "@/src/lib/reducedMotion";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import { BrandLogo } from "@/src/components/brand/BrandLogo";
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronRight, Moon, Sun } from "kubai-icons-react/line";
import { Button, CloseButton } from "@/src/components/ui/Button";
import { Dialog, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { useLocalImage } from "@/src/components/inspiration/CoverArt";
import { setThemePreference } from "@/src/lib/themePreferences";
import { t, tf } from "@/src/i18n/ui";
import { DigestPaper } from "./DigestPaper";
import { ReadingIndex } from "./ReadingIndex";
import { sourceNotice, type Group, type Story, type Neighbor } from "./editionView";
const backgrounds = Object.values(
  import.meta.glob<string>("./backgrounds/*.jpg", { eager: true, import: "default" }),
);
export type Overlay =
  { kind: "detail"; entry: Story } | { kind: "photo"; origin: HTMLElement; entry: Story; cover?: React.ReactNode };
const reduced = () => prefersReducedMotion();
function ThemeButton() {
  const [dark, setDark] = useState(document.documentElement.dataset.theme === "dark");
  useLayoutEffect(() => {
    const observer = new MutationObserver(() => setDark(document.documentElement.dataset.theme === "dark"));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  const Icon = dark ? Moon : Sun;
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={dark ? t("切换到浅色模式") : t("切换到深色模式")}
      onPress={() => void setThemePreference(dark ? "light" : "dark")}
    >
      <Icon trigger="none" size={18} aria-hidden="true" focusable="false" />
    </Button>
  );
}
function StoryView({
  item,
  background,
  showSource,
  onOpen,
}: {
  item: Story;
  background?: string;
  showSource: boolean;
  onOpen: (o: Overlay) => void;
}) {
  const blob = useLocalImage(item.blob);
  const [failed, setFailed] = useState(false);
  const src = item.image || blob;
  const shot = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    function track(event: PointerEvent) {
      const button = shot.current;
      if (!button?.dataset.rest || document.querySelector(".press-overlay.zoom")) return;
      const r = button.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX >= r.right || event.clientY < r.top || event.clientY >= r.bottom)
        delete button.dataset.rest;
    }
    if (background) document.addEventListener("pointermove", track);
    return () => document.removeEventListener("pointermove", track);
  }, [background]);
  return (
    <div id={"entry-" + item.id} className={"press-entry " + item.level}>
      {showSource && <small>{t("延伸阅读")}</small>}
      <div className="press-entry-heading">
        <h3>
          {item.url ? (
            <a href={item.url} target="_blank" rel="noopener noreferrer">
              {item.name}
              <ArrowUpRight size={15} aria-hidden="true" trigger="none" focusable="false" />
            </a>
          ) : (
            item.name
          )}
        </h3>
      </div>
      {item.comment && <p>{item.comment}</p>}
      {src && !failed && ["feature", "compact"].includes(item.level) && (
        <button
          className="press-shot"
          ref={shot}
          style={background ? { backgroundImage: 'url("' + background + '")' } : undefined}
          aria-label={tf("放大查看 {name}", { name: item.name })}
          onClick={(e) => {
            const origin = e.currentTarget.querySelector("img")!;
            e.currentTarget.dataset.rest = "1";
            onOpen({ kind: "photo", entry: { ...item, image: src }, origin });
          }}
        >
          <img src={src} alt={item.name} onError={() => setFailed(true)} />
        </button>
      )}
      {sourceNotice(item) && <small>{sourceNotice(item)}</small>}
      {item.related && (
        <aside className="entry-inspiration">
          <small>
            {t("关联灵感")}
            {item.related.entry.savedDate && " · " + tf("收藏于 {date}", { date: item.related.entry.savedDate })}
          </small>
          <p>
            <button onClick={() => onOpen({ kind: "detail", entry: item.related!.entry })}>
              {item.related.entry.name}
              <ChevronRight size={14} aria-hidden="true" />
            </button>{" "}
            · {item.related.reason}
          </p>
        </aside>
      )}

      <div className="entry-action">
        <Button
          variant="ghost"
          size="sm"
          aria-haspopup="dialog"
          onPress={() => onOpen({ kind: "detail", entry: item })}
        >
          {sourceNotice(item) ? t("查看简报快照") : t("查看收藏")}
          <ChevronRight size={14} />
        </Button>
      </div>
    </div>
  );
}
export type EditionProps = {
  periodEnd: number;
  legacy?: boolean;
  paperVersion?: "v2" | "v3";
  cover?: React.ReactNode;
  coverSource?: { id: string; name: string };
  onBack?: () => void;
  backLabel?: string;
  covered?: boolean;
  title: string;
  issue: string;
  intro: string;
  meta: string;
  closing?: string;
  groups: Group[];
  related: Story[];
  neighbors: (Neighbor | undefined)[];
  positionKey?: string;
  daily?: boolean;
  offset: number;
};
export function EditionReader(props: EditionProps) {
  const {
    cover,
    title,
    issue,
    intro,
    meta,
    closing,
    groups,
    related,
    neighbors,
    positionKey,
    daily,
    offset,
    onBack,
  } = props;
  const [overlay, setOverlay] = useState<Overlay>();
  const navigation = useContext(ImageNavigation);
  const host = navigation?.digestId ? navigation.host : null;
  const trigger = useRef<HTMLElement | null>(null);
  function open(value: Overlay) {
    trigger.current = document.activeElement as HTMLElement;
    setOverlay(value);
  }
  function close() {
    setOverlay(undefined);
    if (host) requestAnimationFrame(() => trigger.current?.focus({preventScroll:true}));
  }
  const viewport = useRef<HTMLElement>(null);
  // A source may be archived or deleted in another tab while its snapshot is open.
  const selected =
    overlay?.kind === "detail"
      ? (groups.flatMap((group) => group.items).find((item) => item.id === overlay.entry.id) ??
        related.find((item) => item.id === overlay.entry.id))
      : undefined;
  const lightbox = selected?.sourceState === "active" ? (
    <DigestItemDetail key={selected.id} id={selected.id} settingsHost={host} close={close} />
  ) : overlay && (
    <Lightbox
      overlay={selected ? { kind: "detail", entry: selected } : overlay}
      embedded={!!host}
      close={close}
    />
  );
  if (!import.meta.env.DEV || !props.legacy)
    return (
      <DigestPaper {...props} covered={!!host && !!overlay} viewport={viewport} open={open} theme={<ThemeButton />}>
        {host ? createPortal(lightbox, host) : lightbox}
      </DigestPaper>
    );
  let number = offset;
  return (
    <div className="scroll-area digest-reader-area">
    <main tabIndex={-1} ref={viewport} className="press-reader">
      <header className="press-top">
        <Button variant="ghost" onPress={onBack ?? (() => (location.hash = "digests"))}>
          <ArrowLeft size={18} />
          {onBack ? t("返回设置") : t("内容简报")}
        </Button>
        <ThemeButton />
      </header>
      <article>
        <header>
          <small>
            {daily ? t("当日精选") : t("一周回顾")} / {issue}
          </small>
          <h1>{title}</h1>
          <p className="press-lead">{intro}</p>
          <small>{meta}</small>
          {cover && <div className="digest-reader-cover">{cover}</div>}
        </header>
        {groups.map((group, i) => (
          <section key={i}>
            <h2 id={"group-" + i}>{group.title}</h2>
            {group.intro && <p className="press-intro">{group.intro}</p>}
            {group.showCitations && (
              <div className="digest-citations">
                {group.items.map((item, index) => (
                  <Button
                    key={item.id}
                    variant="ghost"
                    size="sm"
                    aria-label={tf("查看来源 {number}：{name}", { number: index + 1, name: item.name })}
                    aria-haspopup="dialog"
                    onPress={() => setOverlay({ kind: "detail", entry: item })}
                  >
                    {tf("来源 {number}", { number: index + 1 })}
                  </Button>
                ))}
              </div>
            )}
            {group.items.map((item, j) => (
              <StoryView
                key={item.id}
                item={item}
                background={item.level === "feature" ? backgrounds[number++ % backgrounds.length] : undefined}
                showSource={item.level === "source" && group.items[j - 1]?.level !== "source"}
                onOpen={setOverlay}
              />
            ))}
          </section>
        ))}
        {closing && (
          <div className="issue-note" id="closing">
            <h3>{t("写在最后")}</h3>
            <p className="press-closing">{closing}</p>
          </div>
        )}
        <div className="issue-signature">
          <BrandLogo />
        </div>
        <footer>
          {neighbors.map(
            (n, i) =>
              n && (
                <a key={n.href} href={n.href} className={i ? "next-issue" : undefined}>
                  <small>
                    {i ? (
                      <>
                        {t("下一期")}
                        <ArrowRight size={15} aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        <ArrowLeft size={15} aria-hidden="true" />
                        {t("上一期")}
                      </>
                    )}
                  </small>
                  {n.issue} · {n.title}
                </a>
              ),
          )}
        </footer>
        {onBack && <Button onPress={onBack}>{t("返回设置")}</Button>}
      </article>
      <ReadingIndex
        groups={groups}
        hasClosing={Boolean(closing)}
        related={related}
        openDetail={(entry) => setOverlay({ kind: "detail", entry })}
        viewport={viewport}
        positionKey={positionKey}
      />
      {lightbox}
    </main>
    <OverlayScrollbar viewport={viewport} local />
    </div>
  );
}
function Lightbox({ overlay, close, embedded }: { overlay: Overlay; close: () => void; embedded?: boolean }) {
  const image = useRef<HTMLElement | null>(null);
  const cover = overlay.kind === "photo" && overlay.cover;
  const detailShot = useRef<HTMLButtonElement>(null);
  const exiting = useRef(false);
  const [inside, setInside] = useState<HTMLImageElement>();
  const origin = overlay.kind === "photo" ? overlay.origin : inside;
  const zoom = !!origin;
  const entry = overlay.entry;
  const blob = useLocalImage(entry.blob);
  const src = entry.image || blob;
  function animate(exit: boolean) {
    if (!origin || !image.current || reduced()) return;
    const img = image.current;
    const start = origin.getBoundingClientRect();
    const current = getComputedStyle(img).transform;
    img.getAnimations().forEach((a) => a.cancel());
    const end = img.getBoundingClientRect();
    if (!end.width || !end.height) return;
    const transform =
      "translate(" +
      (start.x - end.x + (start.width - end.width) / 2) +
      "px," +
      (start.y - end.y + (start.height - end.height) / 2) +
      "px) scale(" +
      start.width / end.width +
      "," +
      start.height / end.height +
      ")";
    return img.animate(exit ? [{ transform: current }, { transform }] : [{ transform }, { transform: "none" }], {
      duration: exit ? 320 : 440,
      easing: exit ? "cubic-bezier(.35,0,.2,1)" : "cubic-bezier(.2,.85,.25,1.05)",
      fill: "both",
    });
  }
  function dismiss() {
    if (exiting.current) return;
    exiting.current = true;
    const animation = animate(true);
    const finish = () => {
      if (inside) {
        setInside(undefined);
        exiting.current = false;
        requestAnimationFrame(() => detailShot.current?.focus({ preventScroll: true }));
      } else close();
    };
    if (animation) void animation.finished.then(finish, finish);
    else finish();
  }
  useLayoutEffect(() => {
    if (!origin) return;
    origin.style.visibility = "hidden";
    if (cover) animate(false);
    return () => {
      origin.style.visibility = "";
    };
  }, [origin]);
  const content = <>
          {zoom && entry && (
            <button autoFocus onClick={dismiss} aria-label={t("关闭")}>
              {cover ? (
                <span
                  ref={(el) => {
                    image.current = el;
                  }}
                  className="paper-zoom-cover"
                >
                  {cover}
                </span>
              ) : (
                <img
                  ref={(el) => {
                    image.current = el;
                  }}
                  onLoad={() => {
                    if (!exiting.current) animate(false);
                  }}
                  src={src}
                  alt={entry.name}
                />
              )}
            </button>
          )}
          {overlay.kind !== "photo" && (
            <ScrollArea orientation="vertical" inert={zoom} viewportProps={{ className: "press-panel", inert: zoom }}>
              <CloseButton label={t("关闭")} onClose={dismiss} />
              <h2>{entry.name}</h2>
              {entry.savedDate && <small>{tf("收藏于 {date}", { date: entry.savedDate })}</small>}
              {sourceNotice(entry) && <p>{sourceNotice(entry)}</p>}
              {src && (
                <button
                  ref={detailShot}
                  className="press-shot"
                  aria-label={tf("放大查看 {name}", { name: entry.name })}
                  onClick={(event) => setInside(event.currentTarget.querySelector("img")!)}
                >
                  <img src={src} alt={entry.name} />
                </button>
              )}
              {entry && (
                <>
                  <p>{entry.description || entry.comment}</p>
                  {entry.url && (
                    <a href={entry.url} target="_blank" rel="noreferrer">
                      {entry.url}
                    </a>
                  )}
                  {entry.sourceState === "active" && (
                    <p>
                      <a href={"?item=" + encodeURIComponent(entry.id)} target="_blank" rel="noopener noreferrer">
                        {t("在收藏库中打开")}{" "}
                        <ArrowUpRight size={15} aria-hidden="true" trigger="none" focusable="false" />
                      </a>
                    </p>
                  )}
                </>
              )}{" "}
            </ScrollArea>
          )}
  </>;
  if (embedded) return (
    <div className={"press-overlay" + (zoom ? " zoom" : "")}
      tabIndex={-1} aria-label={entry.name}
      ref={node=>{if (node && !node.contains(document.activeElement)) node.focus({preventScroll:true});}}
      onClick={e=>{if (e.target === e.currentTarget) dismiss();}}
      onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();e.preventDefault();dismiss();}}}>
      {content}
    </div>
  );
  return (
    <ModalOverlay
      className={"press-overlay" + (zoom ? " zoom" : "")}
      isOpen
      isDismissable
      onOpenChange={(value) => {
        if (!value) dismiss();
      }}
    >
      <Modal>
        <Dialog aria-label={entry.name}>
          {content}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
