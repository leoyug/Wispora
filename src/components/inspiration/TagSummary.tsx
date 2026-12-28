import { useState, type KeyboardEventHandler, type MouseEventHandler } from "react";
import { Badge } from "@/src/components/ui/Badge";
import { cn } from "@/src/lib/cn";
import { t, tf } from "@/src/i18n/ui";

const TAG_PREVIEW_LIMIT = 3;

interface TagSummaryProps {
  tags: string[];
  previewLimit?: number;
  onTagClick: (tag: string) => void;
  className?: string;
}

export function TagSummary({ tags, onTagClick, className, previewLimit = TAG_PREVIEW_LIMIT }: TagSummaryProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  if (!tags.length) return null;

  const hasHiddenTags = tags.length > previewLimit;
  const visibleTags = isExpanded ? tags : tags.slice(0, previewLimit);
  const handleTagClick: MouseEventHandler<HTMLButtonElement> = (event) => {
    event.stopPropagation();
    const tag = event.currentTarget.dataset.tag;
    if (tag) onTagClick(tag);
  };
  const handleToggle: MouseEventHandler<HTMLButtonElement> = (event) => {
    event.stopPropagation();
    setIsExpanded((expanded) => !expanded);
  };
  const stopCardShortcut: KeyboardEventHandler<HTMLButtonElement> = (event) => {
    if (event.key === "Enter" || event.key === " ") event.stopPropagation();
  };

  return (
    <footer className={cn(className, "tag-summary")}>
      {visibleTags.map((tag, index) => (
        <Badge key={`${tag}-${index}`} variant="neutral" size="sm" data-tag={tag} onPress={handleTagClick} onKeyDown={stopCardShortcut}>
          {tag}
        </Badge>
      ))}
      {hasHiddenTags ? (
        <Badge
          className="tag-summary-toggle"
          variant="neutral"
          size="sm"
          onPress={handleToggle}
          onKeyDown={stopCardShortcut}
          aria-expanded={isExpanded}
          aria-label={isExpanded ? t("收起标签") : tf("展开其余 {count} 个标签", { count: tags.length - previewLimit })}
        >
          {isExpanded ? t("收起") : `+${tags.length - previewLimit}`}
        </Badge>
      ) : null}
    </footer>
  );
}
