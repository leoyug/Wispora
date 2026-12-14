import { onOriginalLink } from "@/src/lib/generalPreferences";
import { RiArrowRightUpLine } from "@remixicon/react";
import { useLayoutEffect, useRef, type MouseEventHandler } from "react";
import { Card } from "@/src/components/ui/Card";
import type { LibraryItem } from "@/src/domain/inspiration";
import { cn } from "@/src/lib/cn";
import { CoverArt } from "./CoverArt";
import { FavoriteButton } from "./FavoriteButton";
import { InspirationSourceIcon } from "./InspirationSourceIcon";
import { getArticleCardSummary, getInspirationPresentation } from "./getInspirationPresentation";
import { SiteIcon } from "./SiteIcon";
import { TagSummary } from "./TagSummary";

export type InspirationLayout = "cards" | "compact" | "list";

interface InspirationCardProps {
  item: LibraryItem;
  onOpen: () => void;
  onTagClick: (tag: string) => void;
  onToggleFavorite?: () => void;
  onContextMenu?: MouseEventHandler<HTMLElement>;
  layout?: InspirationLayout;
  masonry?: boolean;
}

export function InspirationCard({ item, onOpen, onTagClick, onToggleFavorite, onContextMenu, layout = "cards", masonry = false }: InspirationCardProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const presentation = getInspirationPresentation(item);

  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!shell || !masonry) return;
    // All cards receive the same layout snapshot. Reading a rect after every
    // grid write otherwise forces a fresh layout for every card.
    const observer = new ResizeObserver(([entry]) => {
      const height = entry?.borderBoxSize[0]?.blockSize;
      if (!height) return;
      const nextRowEnd = `span ${Math.ceil(height + 8)}`;
      if (shell.style.gridRowEnd !== nextRowEnd) {
        shell.style.gridRowEnd = nextRowEnd;
        shell.style.containIntrinsicBlockSize = `auto ${height}px`;
        shell.dataset.measured = "";
      }
    });
    observer.observe(shell, { box: "border-box" });
    return () => {
      delete shell.dataset.measured;
      shell.style.removeProperty("contain-intrinsic-block-size");
      observer.disconnect();
      shell.style.removeProperty("grid-row-end");
    };
  }, [masonry]);

  const description = item.kind === "article" && layout === "cards" && item.descriptionSource !== "user"
    ? getArticleCardSummary(presentation.description)
    : presentation.description;
  const body = <div className="card-body"><h2>{presentation.title}</h2>{description ? <p>{description}</p> : null}</div>;
  const cover = <div className="card-cover-wrap"><CoverArt item={item} /></div>;
  const tags = <TagSummary key={item.id} className="card-tags" tags={item.tags} onTagClick={onTagClick} />;
  const followContent = <div className="follow-profile"><SiteIcon item={item} variant="avatar" />{body}</div>;

  return (
    <Card ref={shellRef} interactive className="inspiration-card-shell">
      <article data-detail-id={item.id} className={cn("inspiration-card", `kind-${item.kind}`, layout === "compact" && "is-compact")} tabIndex={0} onClick={(event) => { if (!(event.target instanceof Element && event.target.closest("button"))) onOpen(); }} onContextMenu={onContextMenu} onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter") onOpen();
        if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          event.currentTarget.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: rect.left + 20, clientY: rect.top + 20 }));
        }
      }}>
        <header className="card-source-row">
          <div><InspirationSourceIcon item={item} /><a className="card-url-link" href={item.url} onClick={onOriginalLink} target="_blank" rel="noreferrer" title={item.sourceLabel}><span className="card-url-text">{presentation.sourceLabel}</span><RiArrowRightUpLine size={14} aria-hidden="true" /></a></div>
          <div className="source-actions">
            {onToggleFavorite && <FavoriteButton isFavorite={item.isFavorite} onToggle={onToggleFavorite} />}
          </div>
        </header>
        <div className="card-content-region">
          {layout === "cards" ? <>
            {item.kind === "website" ? <div className="card-main">{cover}{body}</div> : null}
            {item.kind === "article" ? <div className="article-content">{body}</div> : null}
            {item.kind === "follow" ? followContent : null}
          </> : <div className="compact-card-content">
            {item.kind === "website" ? <>{cover}<div className="list-card-copy">{body}</div></> : null}
            {item.kind === "article" ? <div className="list-card-copy">{body}</div> : null}
            {item.kind === "follow" ? followContent : null}
          </div>}
          {tags}
        </div>
      </article>
    </Card>
  );
}
