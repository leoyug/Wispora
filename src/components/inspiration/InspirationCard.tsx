import {tf} from "@/src/i18n/ui"
import { CheckboxIndicator } from "@/src/components/ui/CheckboxIndicator";
import { useLayoutEffect, useRef, type MouseEventHandler } from "react";
import { Card } from "@/src/components/ui/Card";
import type { LibraryItem } from "@/src/domain/inspiration";
import { cn } from "@/src/lib/cn";
import { WorkbenchCover } from "./WorkbenchCover";
import { FavoriteButton } from "./FavoriteButton";
import { InspirationSourceLink } from "./InspirationSourceIcon";
import { getArticleCardExcerpt, getArticleCardSummary, getInspirationPresentation } from "./getInspirationPresentation";
import { SiteIcon } from "./SiteIcon";
import { TagSummary } from "./TagSummary";

interface InspirationCardProps {
  item: LibraryItem;
  compactTags?: boolean;
  order?: React.HTMLAttributes<HTMLElement>;
  selection?: { checked: boolean; toggle: (shift: boolean) => void };
  onOpen: () => void;
  onTagClick: (tag: string) => void;
  onToggleFavorite?: () => void;
  onContextMenu?: MouseEventHandler<HTMLElement>;
  start?:()=>void; masonry?: boolean;
}

export function InspirationCard({
  item,
  compactTags,
  order,
  selection,
  onOpen,
  onTagClick,
  onToggleFavorite,
  onContextMenu,
  start,masonry = false,
}: InspirationCardProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const excerpt = item.kind === "article" ? getArticleCardExcerpt(item) : "";
  const presentation = getInspirationPresentation(item);

  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!shell || !masonry) return;
    // All cards receive the same layout snapshot. Reading a rect after every
    // grid write otherwise forces a fresh layout for every card.
    let frame = 0;
    const observer = new ResizeObserver(([entry]) => {
      const height = entry?.borderBoxSize[0]?.blockSize;
      if (!height) return;
      const nextRowEnd = `span ${Math.ceil(height + parseFloat(getComputedStyle(shell).getPropertyValue("--gap")||"8"))}`;
      cancelAnimationFrame(frame);
      if (shell.style.gridRowEnd === nextRowEnd && shell.hasAttribute("data-measured")) return;
      frame = requestAnimationFrame(() => {
        shell.style.gridRowEnd = nextRowEnd;
        shell.style.containIntrinsicBlockSize = `auto ${height}px`;
        shell.dataset.measured = "";
      });
    });
    observer.observe(shell, { box: "border-box" });
    return () => {
      cancelAnimationFrame(frame);
      delete shell.dataset.measured;
      shell.style.removeProperty("contain-intrinsic-block-size");
      observer.disconnect();
      shell.style.removeProperty("grid-row-end");
    };
  }, [masonry]);

  const description =
    item.kind === "article" && item.descriptionSource !== "user"
      ? getArticleCardSummary(presentation.description)
      : presentation.description;
  const body = (
    <div className="card-body">
      <h2>{presentation.title}</h2>
      {description ? <p>{description}</p> : null}
    </div>
  );
  const cover = (
    <div className="card-cover-wrap">
      <WorkbenchCover item={item} />
    </div>
  );
  const tags = <TagSummary previewLimit={compactTags ? 1 : undefined} key={item.id} className="card-tags" tags={item.tags} onTagClick={onTagClick} />;
  const followContent = (
    <div className="follow-profile">
      <SiteIcon item={item} variant="avatar" />
      {!item.siteIcon&&<span className="profile-initial" aria-hidden="true">{presentation.title.trim().slice(0,1).toUpperCase()}</span>}
      {body}
    </div>
  );

  return (
    <Card ref={shellRef} interactive={!selection} className="inspiration-card-shell">
      <article
        {...order}
        role={selection ? "checkbox" : undefined}
        aria-checked={selection?.checked}
        aria-label={selection ? item.title : undefined}
        data-detail-id={item.id} data-update={item.updatedAt} data-date={item.createdAt}
        className={cn("inspiration-card", `kind-${item.kind}`)}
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
          if (event.key === "Enter") onOpen();
          if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
            event.preventDefault();
            const rect = event.currentTarget.getBoundingClientRect();
            event.currentTarget.dispatchEvent(
              new MouseEvent("contextmenu", { bubbles: true, clientX: rect.left + 20, clientY: rect.top + 20 }),
            );
          }
        }}
      >
        <header className="card-source-row" inert={!!selection}>
          <div>

            <InspirationSourceLink item={item} />
          </div>
          <div className="source-actions">
            {onToggleFavorite && <FavoriteButton isFavorite={item.isFavorite} onToggle={onToggleFavorite} />}
          </div>
        </header>
        <div className="card-content-region" inert={!!selection}>
          {item.kind === "website" ? (
            <div className="card-main">
              {cover}
              {body}
            </div>
          ) : null}
          {item.kind === "article" ? <div className="article-content">{body}{excerpt && <div className="article-excerpt"><section><p>{excerpt}</p></section></div>}</div> : null}
          {item.kind === "follow" ? followContent : null}
          {tags}
        </div>
      {selection?<span className="batch-pick"><CheckboxIndicator isSelected={selection.checked}/></span>:start?<button className="batch-pick" aria-label={tf('选择 {title}',{title:item.title})} onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();start()}}><CheckboxIndicator/></button>:null}</article>
    </Card>
  );
}
