import { useEffect, useLayoutEffect, useId, useRef, useState } from "react";
import { Button } from "@/src/components/ui/Button";
import { CheckIcon, RefreshIcon, SettingsIcon } from "@/src/components/ui/icons";
import { useToast } from "@/src/components/ui/Toast";
import { saveGeneral, useGeneralPreferences } from "@/src/lib/generalPreferences";
import { initialReader, presets, type Language, type ReaderChoice } from "@/src/lib/readerPreferences";
import { useFontFamily, type ReaderFont } from "@/src/lib/readerFonts";
import { SlidingHighlight } from "@/src/components/ui/SlidingHighlight";
import { t } from "@/src/i18n/ui";

type Panel = "font" | "preset";

function FontLabel({ font }: { font: ReaderFont }) {
  const family = useFontFamily(font);
  return <span style={{ fontFamily: family }}>{font.name}</span>;
}

export function ReadingTools({
  language,
  fonts,
  missing,
  viewport,
  activeId,
}: {
  activeId: string;
  language: Language;
  fonts: ReaderFont[];
  missing: boolean;
  viewport: React.RefObject<HTMLDivElement | null>;
}) {
  const prefs = useGeneralPreferences();
  const { showToast } = useToast();
  const [panel, setPanel] = useState<Panel>();
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const surface = useRef<HTMLDivElement>(null);
  const previous = useRef<{ height: number; panel: Panel; content: HTMLElement } | null>(null);
  useLayoutEffect(() => {
    const box = surface.current;
    const content = box?.querySelector<HTMLElement>(".reading-list");
    if (!box || !panel || !content) {
      previous.current = null;
      return;
    }
    const old = previous.current;
    const height = box.offsetHeight;
    previous.current = { height, panel, content: content.cloneNode(true) as HTMLElement };
    if (
      !old ||
      old.panel === panel ||
      prefs.motion === "reduce" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const ghost = old.content;
    ghost.inert = true;
    ghost.setAttribute("aria-hidden", "true");
    ghost.classList.add("reading-list-out");
    box.append(ghost);
    const resize = box.animate([{ height: old.height + "px" }, { height: height + "px" }], {
      duration: 210,
      easing: "cubic-bezier(.2,0,0,1)",
    });
    const fade = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: "forwards" });
    const enter = content.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, delay: 70, fill: "backwards" });
    fade.onfinish = () => ghost.remove();
    return () => {
      ghost.remove();
      resize.cancel();
      fade.cancel();
      enter.cancel();
    };
  }, [panel, prefs.motion]);
  useLayoutEffect(() => {
    const box = surface.current;
    if (!panel || !box) return;
    const root = document.documentElement;
    const place = () =>
      root.style.setProperty("--reader-notice-top", Math.ceil(box.getBoundingClientRect().bottom + 10) + "px");
    const observer = new ResizeObserver(place);
    observer.observe(box);
    place();
    return () => {
      observer.disconnect();
      root.style.removeProperty("--reader-notice-top");
    };
  }, [panel]);
  const choice = prefs.reading[language];
  const releaseAnchor = useRef<() => void>(() => {});
  useEffect(() => () => releaseAnchor.current(), []);
  function apply(next: Partial<ReaderChoice>) {
    const node = viewport.current;
    const top = node?.getBoundingClientRect().top ?? 0;
    const anchor = Array.from(
      node?.querySelectorAll<HTMLElement>(".snapshot-content :is(p,h2,h3,figure,pre,li)") ?? [],
    ).find((el) => el.getBoundingClientRect().bottom > top);
    const y = anchor?.getBoundingClientRect().top;
    void saveGeneral({ ...prefs, reading: { ...prefs.reading, [language]: { ...choice, ...next } } }).catch(() =>
      showToast(t("保存失败，请稍后重试。"), { tone: "danger" }),
    );
    releaseAnchor.current();
    if (node && anchor && y !== undefined) {
      const adjust = () => {
        if (anchor.isConnected) node.scrollTop += anchor.getBoundingClientRect().top - y;
      };
      const observer = new ResizeObserver(adjust);
      if (node.firstElementChild) observer.observe(node.firstElementChild);
      const control = new AbortController();
      const timer = setTimeout(stop, 2000);
      function stop() {
        clearTimeout(timer);
        control.abort();
        observer.disconnect();
      }
      for (const event of ["wheel", "pointerdown", "keydown", "touchstart"])
        node.addEventListener(event, stop, { signal: control.signal });
      releaseAnchor.current = stop;
    }
  }
  const options =
    panel === "font"
      ? [{ id: "auto", name: t("跟随预设") }, { id: "system", name: t("系统字体") }, ...fonts]
      : presets.map((id) => ({ id, name: t(id) }));
  useEffect(() => {
    if (!panel) return;
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setPanel(undefined);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      root.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();
      setPanel(undefined);
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", escape, true);
    };
  }, [panel]);

  function trigger(key: Panel, title: string, label: string) {
    return (
      <Button
        variant="ghost"
        size="sm"
        id={id + key}
        aria-label={label}
        aria-expanded={panel === key}
        aria-controls={panel === key ? id : undefined}
        onHoverStart={() => setPanel(key)}
        onPress={(event) => {
          if (panel === key && event.pointerType === "touch") {
            setPanel(undefined);
            return;
          }
          setPanel(key);
          if (event.pointerType === "keyboard")
            requestAnimationFrame(() =>
              root.current?.querySelector<HTMLElement>(".reading-list:not(.reading-list-out) :is([aria-pressed=true], input)")?.focus(),
            );
        }}
      >
        {title}
      </Button>
    );
  }

  return (
    <div
      className="wd-preview-switch wd-reader-tools"
      role="group"
      aria-label={t("阅读设置")}
      ref={root}
      data-panel={panel}
      onKeyDown={(event) => {
        if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        const horizontal = ["ArrowLeft", "ArrowRight"].includes(event.key);
        const items = Array.from(
          root.current!.querySelectorAll<HTMLButtonElement>(
            horizontal ? ":scope > button" : ".reading-list:not(.reading-list-out) button",
          ),
        );
        if (!items.length) {
          const trigger = document.activeElement;
          if (trigger?.hasAttribute("aria-expanded")) {
            setPanel(trigger.id === id + "font" ? "font" : "preset");
            requestAnimationFrame(() =>
              root.current?.querySelector<HTMLButtonElement>(".reading-list:not(.reading-list-out) [aria-pressed=true]")?.focus(),
            );
          }
          return;
        }
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        const step = ["ArrowDown", "ArrowRight"].includes(event.key) ? 1 : -1;
        const next = (i + step + items.length) % items.length;
        items[next]?.focus();
        if (horizontal) setPanel(next === 0 ? "font" : next === 1 ? "preset" : undefined);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse" && !event.buttons && !root.current?.querySelector(":focus-visible"))
          setPanel(undefined);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPanel(undefined);
      }}
    >
      {panel && <SlidingHighlight selector="button[aria-expanded]" selectedId={id + panel} />}
      {trigger("font", t("字体", "reader"), t("阅读字体"))}
      {trigger("preset", t("预设"), t("预设"))}
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("重置排版")}
        onHoverStart={() => setPanel(undefined)}
        onPress={() => {
          setPanel(undefined);
          apply({ ...initialReader, resetSize: true });
        }}
      >
        <RefreshIcon size={16} aria-hidden="true" focusable="false" />
      </Button>
      {panel && (
        <div className="wd-reading-options" id={id}>
          <div className="popover-surface" ref={surface}>
            <div className="reading-list">
              <SlidingHighlight selector=".button" />
              {options.map((option) => {
                const { id, name } = option;
                return (
                  <Button
                    key={id}
                    variant="ghost"
                    size="sm"
                    aria-pressed={(panel === "font" ? activeId : choice.preset) === id}
                    onPress={() =>
                      apply(panel === "font" ? { font: id } : { preset: id as ReaderChoice["preset"], resetSize: true })
                    }
                  >
                    {"family" in option ? <FontLabel font={option} /> : <span>{name}</span>}
                    {(panel === "font" ? activeId : choice.preset) === id && <CheckIcon size={15} />}
                  </Button>
                );
              })}
              {panel === "font" && (
                <>
                  {missing && <span role="status">{t("字体不可用，已使用系统字体")}</span>}
                  <Button
                    variant="ghost"
                    size="sm"
                    onPress={() => window.open("dashboard.html#settings/reading-fonts", "_blank", "noopener")}
                  >
                    {t("管理字体…")}
                    <SettingsIcon size={15} />
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
