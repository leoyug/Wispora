import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, BookOpenText, ChevronDown, ChevronUp, Image } from "kubai-icons-react/line";
import { Button, CloseButton } from "@/src/components/ui/Button";
import { Dialog, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { Tooltip } from "@/src/components/ui/Tooltip";
import { t, tf } from "@/src/i18n/ui";
import dimensions from "./dimensions.json";
import { dateLabel, editions, entries, issue, cover, meta, photo, positionKey, type Edition, type Entry } from "./data";

type Overlay =
  { kind: "detail"; entry: Entry } | { kind: "photo"; origin: HTMLImageElement; entry: Entry } | { kind: "cover" };
const stripe = entries(editions.find((e) => e.number === 23)!).find((item) => item.id === "a8")!;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Reader({ edition }: { edition: Edition }) {
  const [overlay, setOverlay] = useState<Overlay>();
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const [active, setActive] = useState(0);
  const viewport = useRef<HTMLElement>(null);
  const dock = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const progress = useRef<HTMLProgressElement>(null);
  const pinned = useRef<number | null>(null);
  const items = entries(edition);
  const index = editions.indexOf(edition);
  function dismiss() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  function jump(i: number, group = false) {
    dismiss();
    pinned.current = i;
    setActive(i);
    const target = document.getElementById("entry-" + items[i]!.id);
    (group ? target?.closest("section") : target)?.scrollIntoView({ behavior: reduced() ? "instant" : "smooth" });
  }
  useLayoutEffect(() => {
    const reader = viewport.current!;
    const key = positionKey(edition);
    const nodes = entries(edition).map((item) => document.getElementById("entry-" + item.id)!);
    const track = () => {
      setStarted(reader.scrollTop > 120);
      const max = reader.scrollHeight - reader.clientHeight;
      if (progress.current) progress.current.value = reader.scrollTop / Math.max(1, max);
      if (pinned.current === null) {
        const next = nodes.findIndex((node) => node.getBoundingClientRect().top > reader.clientHeight * 0.32);
        setActive(reader.scrollTop >= max - 1 || next < 0 ? nodes.length - 1 : Math.max(0, next - 1));
      }
    };
    const reset = () => {
      pinned.current = null;
    };
    const onKey = (e: KeyboardEvent) => {
      if (["PageDown", "PageUp", "Home", "End", "ArrowUp", "ArrowDown", " "].includes(e.key) && !e.defaultPrevented)
        reset();
    };
    reader.focus({ preventScroll: true });
    reader.scrollTo({ top: Number(localStorage.getItem(key)), behavior: "instant" });
    const save = () => localStorage.setItem(key, String(reader.scrollTop));
    track();
    save();
    reader.addEventListener("scroll", track);
    reader.addEventListener("scrollend", save);
    window.addEventListener("pagehide", save);
    window.addEventListener("resize", track);
    window.addEventListener("wheel", reset);
    window.addEventListener("touchstart", reset);
    window.addEventListener("keydown", onKey);
    return () => {
      save();
      reader.removeEventListener("scroll", track);
      reader.removeEventListener("scrollend", save);
      window.removeEventListener("pagehide", save);
      window.removeEventListener("resize", track);
      window.removeEventListener("wheel", reset);
      window.removeEventListener("touchstart", reset);
      window.removeEventListener("keydown", onKey);
    };
  }, [edition]);
  useEffect(() => {
    if (!open) return;
    const current = dock.current?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    current?.focus({ preventScroll: true });
    current?.scrollIntoView({ block: "nearest" });
    const outside = (event: PointerEvent) => {
      if (!dock.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <main tabIndex={-1} ref={viewport} className="press-reader">
      <header className="press-top">
        <Button variant="ghost" onPress={() => (location.hash = "digests")}>
          <ArrowLeft size={18} />
          {t("内容简报")}
        </Button>
        <span> /　{issue(edition)}</span>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t("查看本期封面")}
          onPress={() => setOverlay({ kind: "cover" })}
        >
          <Image size={20} />
        </Button>
        <progress ref={progress} max={1} aria-label={t("阅读进度")} />
      </header>
      <article>
        <header>
          <small>
            {t("一周简报")}　/　{issue(edition)}
          </small>
          <h1>{edition.title}</h1>
          <small>
            2026 · {dateLabel(edition)}　·　{meta(edition)}
          </small>
        </header>
        <p className="press-lead">{edition.intro}</p>
        {edition.groups.map((group) => (
          <section key={group.title}>
            <h2>
              {group.title}
              <small>{tf("{count} 条", { count: group.items.length })}</small>
            </h2>
            {group.intro && <p className="press-intro">{group.intro}</p>}
            {group.items.map((item, n) => (
              <div key={item.id} className={"press-entry " + item.level} id={"entry-" + item.id}>
                {item.level === "source" && group.items[n - 1]?.level !== "source" && <small>{t("延伸阅读")}</small>}
                <div>
                  <h3>
                    <a href={"https://" + item.url} target="_blank" rel="noopener noreferrer">
                      {item.name}
                    </a>
                    <Tooltip content={t("收藏详情")}>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={tf("查看 {name} 收藏详情", { name: item.name })}
                        onPress={() => setOverlay({ kind: "detail", entry: item })}
                      >
                        <BookOpenText size={19} />
                      </Button>
                    </Tooltip>
                  </h3>
                  {item.comment && <p>{item.comment}</p>}
                </div>
                {photo(item) && (
                  <button
                    className="press-shot"
                    aria-label={tf("放大查看 {name}", { name: item.name })}
                    onClick={(event) =>
                      setOverlay({
                        kind: "photo",
                        entry: item,
                        origin: event.currentTarget.querySelector("img:last-child")!,
                      })
                    }
                  >
                    {item.level === "feature" && <img className="press-blur" src={photo(item)} alt="" />}
                    <img {...dimensions[item.image as keyof typeof dimensions]} src={photo(item)} alt={item.name} />
                  </button>
                )}
                {item.related && (
                  <aside>
                    <small>
                      {t("关联灵感")}　·　{issue(editions[6]!)}
                    </small>
                    <p>
                      <button onClick={() => setOverlay({ kind: "detail", entry: stripe })}>Stripe</button>{" "}
                      {t("把渐变留在右侧，Framer 把蓝光留在底部。两处都给标题腾出了空间。")}
                    </p>
                  </aside>
                )}
              </div>
            ))}
          </section>
        ))}
        <p className="press-closing">{edition.closing}</p>
        <footer>
          {[index + 1, index - 1].map(
            (i) =>
              editions[i] && (
                <a key={i} href={"#digest/" + editions[i]!.number}>
                  <small>{i > index ? t("← 上一期") : t("下一期 →")}</small>
                  {editions[i]!.title}
                </a>
              ),
          )}
        </footer>
        <Button onPress={() => (location.hash = "digests")}>{t("返回简报列表")}</Button>
      </article>
      <nav
        className="press-dock"
        ref={dock}
        aria-label={t("本期目录")}
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            dismiss();
            return;
          }
          if (!open) return;
          const buttons = Array.from(dock.current!.querySelectorAll<HTMLButtonElement>(".press-toc button"));
          const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
          const next: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: buttons.length - 1 };
          if (next[e.key] !== undefined) {
            e.preventDefault();
            buttons[Math.max(0, Math.min(buttons.length - 1, next[e.key]!))]?.focus();
          }
        }}
      >
        {open && (
          <div className="press-toc">
            <strong>
              {t("本期目录")} · {items.length}
            </strong>
            {edition.groups.map((group) => (
              <div key={group.title}>
                <button className="press-group" onClick={() => jump(items.indexOf(group.items[0]!), true)}>
                  {group.title}
                </button>
                {group.items.map((item) => (
                  <button key={item.id} aria-current={items[active] === item} onClick={() => jump(items.indexOf(item))}>
                    {item.name}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
        <button
          ref={trigger}
          className="press-toggle"
          aria-label={t("本期目录")}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <img src="/assets/logo.svg" alt="" width="26" height="26" />
          <span>{started ? items[active]?.name : t("本期目录")}</span>
          <ChevronUp size={16} />
        </button>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t("上一条")}
          isDisabled={!active}
          onPress={() => jump(active - 1)}
        >
          <ChevronUp size={19} />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t("下一条")}
          isDisabled={active === items.length - 1}
          onPress={() => jump(active + 1)}
        >
          <ChevronDown size={19} />
        </Button>
      </nav>
      {overlay && <Lightbox overlay={overlay} edition={edition} close={() => setOverlay(undefined)} />}
    </main>
  );
}

function Lightbox({ overlay, edition, close }: { overlay: Overlay; edition: Edition; close: () => void }) {
  const image = useRef<HTMLImageElement>(null);
  const detailShot = useRef<HTMLButtonElement>(null);
  const exiting = useRef(false);
  const [inside, setInside] = useState<HTMLImageElement>();
  const origin = overlay.kind === "photo" ? overlay.origin : inside;
  const zoom = !!origin;
  const entry = overlay.kind === "cover" ? null : overlay.entry;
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
    return () => {
      origin.style.visibility = "";
    };
  }, [origin]);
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
        <Dialog aria-label={entry?.name ?? issue(edition)}>
          {zoom && entry && (
            <button autoFocus onClick={dismiss} aria-label={t("关闭")}>
              <img
                ref={image}
                onLoad={() => {
                  if (!exiting.current) animate(false);
                }}
                src={photo(entry)}
                alt={entry.name}
              />
            </button>
          )}
          {overlay.kind !== "photo" && (
            <div className="press-panel" inert={zoom}>
              <CloseButton label={t("关闭")} onClose={dismiss} />
              <h2>{entry?.name ?? issue(edition)}</h2>
              {!entry ? (
                <img src={cover(edition.number)} alt={t("本期封面")} />
              ) : (
                photo(entry) && (
                  <button
                    ref={detailShot}
                    className="press-shot"
                    aria-label={tf("放大查看 {name}", { name: entry.name })}
                    onClick={(event) => setInside(event.currentTarget.querySelector("img")!)}
                  >
                    <img src={photo(entry)} alt={entry.name} />
                  </button>
                )
              )}
              {entry ? (
                <>
                  <p>{entry.comment}</p>
                  <a href={"https://" + entry.url} target="_blank" rel="noreferrer">
                    {entry.url}
                  </a>
                </>
              ) : (
                <p>{edition.title}</p>
              )}
            </div>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
