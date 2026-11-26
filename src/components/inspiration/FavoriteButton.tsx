import { RiBookmarkFill, RiBookmarkLine } from "@remixicon/react";
import type { CSSProperties } from "react";
import { t } from "@/src/i18n/ui";
import { cn } from "@/src/lib/cn";

interface FavoriteButtonProps {
  isFavorite: boolean;
  onToggle: () => void;
  showLabel?: boolean;
}

/**
 * A compact, self-contained favorite control shared by every library layout.
 * The bookmark artwork stays unchanged; a short pop and particle burst
 * acknowledge starring, matching the supplied like-button reference.
 */
export function FavoriteButton({ isFavorite, onToggle, showLabel = false }: FavoriteButtonProps) {
  const label = t("星标", "action");
  return (
    <button
      className={cn("favorite-button", isFavorite && "is-active", showLabel && "has-label")}
      type="button"
      aria-label={showLabel ? label : isFavorite ? t("取消星标") : t("添加星标")}
      aria-pressed={isFavorite}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
    >
      <span className="favorite-button-mark-wrap" aria-hidden="true">
        {isFavorite
          ? <RiBookmarkFill className="favorite-button-mark" size={16} />
          : <RiBookmarkLine className="favorite-button-mark" size={16} />}
        <span className="favorite-spark" style={{ "--spark-x": "-9px", "--spark-y": "-7px" } as CSSProperties} />
        <span className="favorite-spark" style={{ "--spark-x": "0px", "--spark-y": "-11px" } as CSSProperties} />
        <span className="favorite-spark" style={{ "--spark-x": "9px", "--spark-y": "-7px" } as CSSProperties} />
        <span className="favorite-spark" style={{ "--spark-x": "-10px", "--spark-y": "3px" } as CSSProperties} />
        <span className="favorite-spark" style={{ "--spark-x": "10px", "--spark-y": "3px" } as CSSProperties} />
        <span className="favorite-spark" style={{ "--spark-x": "0px", "--spark-y": "11px" } as CSSProperties} />
      </span>
      {showLabel ? <span className="favorite-button-label" aria-hidden="true">{label}</span> : null}
    </button>
  );
}
