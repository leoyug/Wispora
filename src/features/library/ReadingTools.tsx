import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/src/components/ui/Button";
import { RefreshIcon } from "@/src/components/ui/icons";
import { useToast } from "@/src/components/ui/Toast";
import { choices, defaults, saveGeneral, useGeneralPreferences, type GeneralPreferences } from "@/src/lib/generalPreferences";
import { t } from "@/src/i18n/ui";

type Panel = "readerFont" | "readerSize";
const sizes = Object.keys(choices.readerSize) as GeneralPreferences["readerSize"][];
const fonts = Object.keys(choices.readerFont) as GeneralPreferences["readerFont"][];

export function ReadingTools() {
  const prefs = useGeneralPreferences();
  const { showToast } = useToast();
  const [panel, setPanel] = useState<Panel>();
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const size = sizes.indexOf(prefs.readerSize);
  function apply(next: Partial<Pick<GeneralPreferences, Panel>>) {
    void saveGeneral({ ...prefs, ...next }).catch(() => showToast(t("保存失败，请稍后重试。"), { tone: "danger" }));
  }

  useEffect(() => {
    if (!panel) return;
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setPanel(undefined);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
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
    return <Button variant="ghost" size="sm" aria-label={label} aria-expanded={panel === key}
      aria-controls={panel === key ? id : undefined}
      onHoverStart={() => setPanel(key)}
      onPress={event => {
        if (panel === key && event.pointerType === "touch") { setPanel(undefined); return; }
        setPanel(key);
        if (event.pointerType === "keyboard") requestAnimationFrame(() =>
          root.current?.querySelector<HTMLElement>(".wd-reading-options :is([aria-pressed=true], input)")?.focus());
      }}>{title}</Button>;
  }

  return <div className="wd-preview-switch wd-reader-tools" role="group" aria-label={t("阅读设置")} ref={root}
    onPointerLeave={event => {
      if (event.pointerType === "mouse" && !event.buttons && !root.current?.querySelector(":focus-visible")) setPanel(undefined);
    }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPanel(undefined); }}>
    {trigger("readerFont", t("字体", "reader"), t("阅读字体"))}
    {trigger("readerSize", t("字号"), t("阅读字号"))}
    <Button variant="ghost" size="icon" aria-label={t("重置排版")} onHoverStart={() => setPanel(undefined)}
      onPress={() => { setPanel(undefined); apply({ readerFont: defaults.readerFont, readerSize: defaults.readerSize }); }}>
      <RefreshIcon size={16} aria-hidden="true" focusable="false" />
    </Button>
    {panel && <div className="wd-reading-options" id={id}>
      <div className="popover-surface">
        {panel === "readerFont" ? fonts.map(font =>
          <Button key={font} variant="ghost" size="sm" aria-pressed={prefs.readerFont === font}
            onPress={() => apply({ readerFont: font })}>{t(choices.readerFont[font])}</Button>
        ) : <label>
          <span>{t("字号")}</span><span>{choices.readerSize[prefs.readerSize]}</span>
          <input type="range" aria-label={t("阅读字号")} aria-valuetext={choices.readerSize[prefs.readerSize]}
            min={0} max={sizes.length - 1} step={1} value={size}
            onChange={event => apply({ readerSize: sizes[event.currentTarget.valueAsNumber] })} />
        </label>}
      </div>
    </div>}
  </div>;
}
