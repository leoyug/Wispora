/**
 * Adapted from Rare UI Toast — https://rareui.com
 * Copyright (c) 2026 Swami Malode.
 * MIT + Commons Clause + Attribution; see docs/licenses/rare-ui.txt.
 * Wispora adaptation: semantic tokens, Remix icons and accessible actions.
 */
import { RiAlertLine, RiCloseLine, RiInformationLine, RiLoader4Line } from "@remixicon/react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { getSvgPath } from "figma-squircle";
import { cn } from "@/src/lib/cn";
import { t } from "@/src/i18n/ui";
import { useAppLanguage } from "@/src/i18n/useLanguage";

export type RareToastType = "neutral" | "success" | "danger" | "warning" | "info" | "loading";

// Keep the smooth corners of the original tile.
const TILE = 32;
const TILE_RADIUS = 11;
const CARD_RADIUS = 21;
const squircle = (width: number, height: number, cornerRadius: number) => getSvgPath({ width, height, cornerRadius, cornerSmoothing: 1 });
const TILE_CLIP = `path('${squircle(TILE, TILE, TILE_RADIUS)}')`;
function ToastIcon({ type }: { type: Exclude<RareToastType, "neutral"> }) {
  const Icon = type === "warning" ? RiAlertLine : type === "info" ? RiInformationLine : RiLoader4Line;
  return (
    <span aria-hidden="true" className={cn("toast-icon", `toast-icon-${type}`)}
      style={{ width: TILE, height: TILE, clipPath: TILE_CLIP }}>
      <span key={type} className={cn("toast-glyph", `toast-glyph-${type}`)}>
        {type === "success" || type === "danger" ? (
          <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            {type === "success" ? <path pathLength={1} d="m5 12 4 4L19 6" /> : (
              <><path pathLength={1} d="m6 6 12 12" /><path pathLength={1} d="M18 6 6 18" /></>
            )}
          </svg>
        ) : <Icon size={18} className={type === "loading" ? "toast-spinner" : undefined} />}
      </span>
    </span>
  );
}

// offsetWidth/Height avoid Sonner's collapsed-stack scale skewing the clip path.
function useBoxSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setSize({ width: element.offsetWidth, height: element.offsetHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

export interface RareToastCardProps {
  id: number;
  type: RareToastType;
  title: ReactNode;
  description?: ReactNode;
  action?: { label: string; onPress: () => void };
  shortcut?: "undo";
  onDismiss: () => void;
}

export function RareToastCard({ id, type, title, description, action, shortcut, onDismiss }: RareToastCardProps) {
  useAppLanguage();
  const [cardRef, { width, height }] = useBoxSize();
  useLayoutEffect(() => {
    const item = cardRef.current?.closest<HTMLElement>("[data-sonner-toast]");
    if (!item) return;
    const sync = () => {
      const hidden = item.dataset.visible === "false" || item.dataset.removed === "true" || (item.dataset.front === "false" && item.dataset.expanded === "false");
      item.inert = hidden;
      item.tabIndex = hidden ? -1 : 0;
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(item, { attributes: true, attributeFilter: ["data-visible", "data-front", "data-expanded", "data-removed"] });
    return () => observer.disconnect();
  }, [cardRef]);
  const outline = width > 0 && height > 0 ? squircle(width, height, CARD_RADIUS) : undefined;
  const isApplePlatform = /Mac|iPhone|iPad/.test(navigator.platform);
  const titleId = `toast-title-${id}`;
  const descriptionId = `toast-description-${id}`;
  return (
    <div
      className={cn("toast-message", shortcut === "undo" && "has-undo")}
      style={{ borderRadius: CARD_RADIUS }}
      data-toast-id={id}
      data-tone={type}
      role={type === "danger" ? "alert" : "group"}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onDismiss();
      }}
    >
      <div ref={cardRef} className="toast-card" style={{ borderRadius: CARD_RADIUS, clipPath: outline ? `path('${outline}')` : undefined }}>
        {outline ? <svg className="toast-outline" width={width} height={height} aria-hidden="true"><path d={outline} fill="none" /></svg> : null}
        <div className="toast-body">
          {type !== "neutral" ? <ToastIcon type={type} /> : null}
          <div className="toast-content">
            <p className="toast-title" id={titleId}>{title}</p>
            {description ? <p className="toast-description" id={descriptionId}>{description}</p> : null}
          </div>
          {action ? <button type="button" className="toast-action" aria-keyshortcuts={shortcut === "undo" ? (isApplePlatform ? "Meta+Z" : "Control+Z") : undefined} onClick={action.onPress}>
            {action.label}
            {shortcut === "undo" ? <span className="toast-undo-shortcut" aria-hidden="true">{isApplePlatform ? "⌘Z" : "Ctrl+Z"}</span> : null}
          </button> : null}
        </div>
      </div>
      <button type="button" className="toast-close" aria-label={t("关闭通知")} onClick={onDismiss}><RiCloseLine size={14} /></button>
    </div>
  );
}
