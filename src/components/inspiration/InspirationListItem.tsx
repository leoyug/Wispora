import {tf} from "@/src/i18n/ui"
import { CheckboxIndicator } from "@/src/components/ui/CheckboxIndicator";
import type { MouseEventHandler } from "react";
import type { LibraryItem } from "@/src/domain/inspiration";
import { cn } from "@/src/lib/cn";
import { CoverArt } from "./CoverArt";
import { FavoriteButton } from "./FavoriteButton";
import { InspirationSourceIcon, InspirationSourceLink } from "./InspirationSourceIcon";
import { getInspirationPresentation } from "./getInspirationPresentation";
import { SiteIcon } from "./SiteIcon";
import { TagSummary } from "./TagSummary";

interface InspirationListItemProps {
  item: LibraryItem;
  start?:()=>void; order?: React.HTMLAttributes<HTMLElement>;
  selection?: { checked: boolean; toggle: (shift: boolean) => void };
  variant?: "detail" | "compact";
  onOpen: () => void;
  onTagClick: (tag: string) => void;
  onToggleFavorite: () => void;
  onContextMenu?: MouseEventHandler<HTMLElement>;
}

export function InspirationListItem({
  item,
  order,start,
  selection,
  onOpen,
  onTagClick,
  onToggleFavorite,
  onContextMenu,
  variant = "detail",
}: InspirationListItemProps) {
  const isCompact = variant === "compact";
  const presentation = getInspirationPresentation(item);

  return (
    <article
      {...order}
      role={selection ? "checkbox" : undefined}
      aria-checked={selection?.checked}
      aria-label={selection ? item.title : undefined}
      data-detail-id={item.id} data-update={item.updatedAt} data-date={item.createdAt}
      className={cn("inspiration-list-item", `kind-${item.kind}`, isCompact && "is-compact-list")}
      tabIndex={0}
      onClick={(event) => {
        if (selection) {
          selection.toggle(event.shiftKey);
          return;
        }
        if (!(event.target instanceof Element && event.target.closest("button"))) onOpen();
      }}
      onContextMenu={selection ? (event) => event.preventDefault() : onContextMenu}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (selection) {
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            if (!event.repeat) selection.toggle(event.shiftKey);
          }
          return;
        }
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
        if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          event.currentTarget.dispatchEvent(
            new MouseEvent("contextmenu", { bubbles: true, clientX: rect.left + 20, clientY: rect.top + 20 }),
          );
        }
      }}
    >
      {selection ? <span className="batch-pick"><CheckboxIndicator isSelected={selection.checked} /></span> : start && <button className="batch-pick" aria-label={tf('选择 {title}',{title:item.title})} onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();start?.()}}><CheckboxIndicator/></button>}
      {isCompact ? (
        <>
          <div className="compact-list-info" inert={!!selection}>
            <InspirationSourceIcon item={item} />
            <h2 className="compact-list-title" title={item.title}>
              {item.title}
            </h2>
          </div>
          <InspirationSourceLink item={item} compact inactive={!!selection} />
          {item.isFavorite && !selection && <FavoriteButton isFavorite onToggle={onToggleFavorite} />}
        </>
      ) : (
        <>
          <div className="list-item-copy" inert={!!selection}>
            <header className="list-item-source">
              <InspirationSourceLink item={item} />
            </header>
            <h2 className="list-item-title">{presentation.title}</h2>
            <TagSummary key={item.id} className="list-item-tags" tags={item.tags} onTagClick={onTagClick} />
          </div>
          {item.kind === "website" ? (
            <div className="list-item-cover">
              <CoverArt item={item} />
            </div>
          ) : null}
          {item.kind === "follow" ? <SiteIcon item={item} variant="avatar" /> : null}
          <div className="source-actions" inert={!!selection}>
            <FavoriteButton isFavorite={item.isFavorite} onToggle={onToggleFavorite} />
          </div>
        </>
      )}
    </article>
  );
}
