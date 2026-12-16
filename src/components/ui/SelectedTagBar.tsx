import { ChevronDownIcon } from "@/src/components/ui/icons";
import { useMemo, useState, type ReactNode } from "react";
import { Badge } from "./Badge";
import { t, tf } from "@/src/i18n/ui";

interface SelectedTagBarProps {
  tags: string[];
  onRemove: (tag: string) => void;
  actions?: ReactNode;
  visibleLimit?: number;
  getLabel?: (tag: string) => string;
}

export function SelectedTagBar({ tags, onRemove, actions, visibleLimit = 4, getLabel = (tag) => tag }: SelectedTagBarProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const visibleTags = useMemo(() => isExpanded ? tags : tags.slice(0, visibleLimit), [isExpanded, tags, visibleLimit]);
  const hiddenCount = Math.max(0, tags.length - visibleTags.length);

  return (
    <div className="selected-tag-bar">
      <div className="selected-tag-list" aria-label={t("已选标签")}>
        {visibleTags.map((tag) => (
          <Badge key={tag} variant="selected" size="sm" removable onPress={() => onRemove(tag)} aria-label={tf("移除标签 {name}", { name: getLabel(tag) })}>#{getLabel(tag)}</Badge>
        ))}
        {tags.length > visibleLimit ? (
          <button type="button" className="selected-tag-toggle" onClick={() => setIsExpanded((current) => !current)} aria-expanded={isExpanded}>
            {isExpanded ? t("收起") : `+${hiddenCount}`}<ChevronDownIcon size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {actions ? <div className="selected-tag-meta">{actions}</div> : null}
    </div>
  );
}
