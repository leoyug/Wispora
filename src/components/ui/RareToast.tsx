import { NoticeIcon } from "./NoticeIcon";
/**
 * Adapted from Rare UI Toast — https://rareui.com
 * Copyright (c) 2026 Swami Malode.
 * MIT + Commons Clause + Attribution; see docs/licenses/rare-ui.txt.
 * Wispora adaptation: semantic tokens, Kubai Line icons and accessible actions.
 */
import { CloseIcon } from "@/src/components/ui/icons";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { toastIcon } from "./toastIcons";
import { cn } from "@/src/lib/cn";
import { t } from "@/src/i18n/ui";
import { useAppLanguage } from "@/src/i18n/useLanguage";

export type RareToastType = "neutral" | "success" | "danger" | "warning" | "info" | "loading";

export interface RareToastCardProps {
  operation?: string;
  id: number;
  type: RareToastType;
  title: ReactNode;
  description?: ReactNode;
  action?: { label: string; onPress: () => void };
  shortcut?: "undo";
  onDismiss: () => void;
}

export function RareToastCard({
  operation,
  id,
  type,
  title,
  description,
  action,
  shortcut,
  onDismiss,
}: RareToastCardProps) {
  useAppLanguage();
  const cardRef = useRef<HTMLDivElement>(null);
  const { Icon, tone, name } = toastIcon(operation ?? (typeof title === "string" ? title : ""), type);
  useLayoutEffect(() => {
    const item = cardRef.current?.closest<HTMLElement>("[data-sonner-toast]");
    if (!item) return;
    const card = cardRef.current!;
    const content = card.querySelector<HTMLElement>(".toast-content");
    const measure = () => {
      if (content) content.toggleAttribute("data-scrollable", content.scrollHeight > content.clientHeight);
      const stack = item.parentElement;
      if (!stack) return;
      if (item.dataset.front === "true") {
        stack.style.setProperty("--toast-front-width", card.offsetWidth + "px");
        stack.style.setProperty("--toast-front-height", card.offsetHeight + "px");
      }
      // Sonner caches initial heights. Wrapping can change them without a new toast.
      if (item.dataset.expanded !== "true") return;
      let height = 0;
      for (const row of stack.querySelectorAll<HTMLElement>('[data-sonner-toast][data-visible="true"]:not([data-removed="true"])')) {
        row.style.setProperty("--toast-preceding-height", height + "px");
        height += row.querySelector<HTMLElement>(".toast-message")?.offsetHeight ?? 0;
      }
    };
    const size = new ResizeObserver(measure);
    size.observe(card);
    if (content) size.observe(content);
    const sync = () => {
      measure();
      const hidden =
        item.dataset.visible === "false" ||
        item.dataset.removed === "true" ||
        (item.dataset.front === "false" && item.dataset.expanded === "false");
      item.inert = hidden;
      item.tabIndex = hidden ? -1 : 0;
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(item, {
      attributes: true,
      attributeFilter: ["data-visible", "data-front", "data-expanded", "data-removed"],
    });
    return () => {
      observer.disconnect();
      size.disconnect();
    };
  }, [cardRef]);
  const isApplePlatform = /Mac|iPhone|iPad/.test(navigator.platform);
  const titleId = `toast-title-${id}`;
  const descriptionId = `toast-description-${id}`;
  return (
    <div
      className={cn("toast-message", shortcut === "undo" && "has-undo")}
      data-toast-id={id}
      data-tone={type}
      role={tone === "danger" ? "alert" : "group"}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onDismiss();
      }}
    >
      <div ref={cardRef} className="toast-card">
        <div className="toast-body">
          <span className={cn("toast-icon", "toast-icon-" + tone)}>
            <NoticeIcon key={name} icon={Icon} />
          </span>
          <div className="toast-content">
            <p className="toast-title" id={titleId}>
              {title}
            </p>
            {description ? (
              <p className="toast-description" id={descriptionId}>
                {description}
              </p>
            ) : null}
          </div>
          {action ? (
            <button
              type="button"
              className="toast-action"
              aria-keyshortcuts={shortcut === "undo" ? (isApplePlatform ? "Meta+Z" : "Control+Z") : undefined}
              onClick={action.onPress}
            >
              {action.label}
              {shortcut === "undo" ? (
                <span className="toast-undo-shortcut" aria-hidden="true">
                  {isApplePlatform ? "⌘Z" : "Ctrl+Z"}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>
      </div>
      <button type="button" className="toast-close" aria-label={t("关闭通知")} onClick={onDismiss}>
        <CloseIcon size={16} />
      </button>
    </div>
  );
}
