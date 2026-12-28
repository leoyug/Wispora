import { useRef, useState } from "react";
import { Switch } from "@/src/components/ui/Switch";
import { Button } from "@/src/components/ui/Button";
import { Check } from "kubai-icons-react/line";
import { t as tr } from "@/src/i18n/ui";
const defaults = { cols: 3, gap: 8, pad: 24, tags: true };
export type ViewConfig = { view: "m" | "g" | "l"; density: "list" | "compact-list"; cards: typeof defaults };
export const initial = (layout: string = "cards"): ViewConfig => ({
  view: layout === "cards" ? "m" : "l",
  cards: defaults,
  density: layout === "compact-list" ? "compact-list" : "list",
});
export function Prefs({ cfg, change }: { cfg: ViewConfig; change: (c: ViewConfig) => void }) {
  type Slider = "cols" | "gap" | "pad";
  const dragging = useRef<Slider | null>(null);
  const [draft, setDraft] = useState<Partial<Record<Slider, number>>>({});
  const v = cfg.view;
  const p = { ...cfg.cards, ...draft };
  const apply = (patch: Partial<typeof defaults>) => change({ ...cfg, cards: { ...cfg.cards, ...patch } });

  function finish(k: Slider, value?: number) {
    if (dragging.current !== k) return;
    dragging.current = null;
    setDraft({});
    if (value !== undefined && value !== cfg.cards[k]) apply({ [k]: value });
  }

  function range(k: Slider, title: string, min: number, max: number, step: number) {
    return (
      <label className="layout-control">
        {tr(title)}
        <span className="layout-range">
          <span
            className="layout-meter"
            data-default={p[k] === defaults[k]}
            data-past={p[k] > defaults[k]}
            style={
              { "--ratio": (p[k] - min) / (max - min), "--default": (defaults[k] - min) / (max - min) } as React.CSSProperties
            }
          >
            <i />
            <b />
            <input
              aria-valuetext={String(p[k]) + (k === "cols" ? "" : " px")}
              aria-label={tr(title)}
              type="range"
              min={min}
              max={max}
              step={step}
              value={p[k]}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return;
                dragging.current = k;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onChange={(e) => {
                const patch = { [k]: e.currentTarget.valueAsNumber };
                if (dragging.current === k) setDraft(patch);
                else apply(patch);
              }}
              onPointerUp={(e) => finish(k, e.currentTarget.valueAsNumber)}
              onPointerCancel={() => finish(k)}
              onLostPointerCapture={(e) => finish(k, e.currentTarget.valueAsNumber)}
              onBlur={(e) => finish(k, e.currentTarget.valueAsNumber)}
              onDoubleClick={() => apply({ [k]: defaults[k] })}
            />
          </span>
          <output>
            {p[k]}
            {k === "cols" ? "" : " px"}
          </output>
        </span>
      </label>
    );
  }
  return (
    <>
      <div className="display-layouts display-modes">
        {(["g", "m", "l"] as const).map((k, i) => (
          <Button variant="ghost" key={k} aria-pressed={v === k} onPress={() => change({ ...cfg, view: k })}>
            <span className="layout-sample">
              <span className={"preview-window preview-window-" + k}>
                <span className="preview-dots">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="preview-tiles">
                  {Array.from({ length: k === "l" ? 4 : 8 }, (_, j) => (
                    <i key={j}>
                      {k === "l" && (
                        <>
                          <b />
                          <b />
                          <b />
                        </>
                      )}
                    </i>
                  ))}
                </span>
              </span>
            </span>
            <span className="layout-label">{tr(["网格", "瀑布流", "列表"][i]!)}</span>
          </Button>
        ))}
      </div>
      <p className="display-section">{v === "l" ? tr("列表密度") : tr("布局设置")}</p>
      {v === "l" ? (
        (["list", "compact-list"] as const).map((d, i) => (
          <Button
            key={d}
            className="display-sort density-option"
            aria-pressed={cfg.density === d}
            variant="ghost"
            onPress={() => change({ ...cfg, density: d })}
          >
            {tr(i ? "紧凑" : "舒适")}
            {cfg.density === d && <Check size={16} />}
          </Button>
        ))
      ) : (
        <>
          <div className="layout-control">
            <Switch label={tr("显示标签")} isSelected={p.tags} onChange={(tags) => apply({ tags })} />
          </div>
          {range("cols", "每行列数", 2, 6, 1)}
          {range("gap", "卡片间距", 4, 28, 2)}
          {range("pad", "两侧留白", 16, 48, 2)}
        </>
      )}
    </>
  );
}
