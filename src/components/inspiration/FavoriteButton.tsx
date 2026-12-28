import { prefersReducedMotion } from "@/src/lib/reducedMotion";
import { useRef, type Ref } from "react";
import { StarIcon } from "@/src/components/ui/icons";
import { t } from "@/src/i18n/ui";
import { cn } from "@/src/lib/cn";

interface FavoriteButtonProps {
  isFavorite: boolean;
  onToggle: () => void;
  showLabel?: boolean;
}

// Run feedback only for a user action, never when mounting an already starred card.
function animateFavorite(button: HTMLElement, adding: boolean, running: Animation[]) {
  const mark = button.querySelector<SVGElement>(".favorite-button-mark");
  for (const animation of running) animation.cancel();
  running.length = 0;
  if (!mark?.animate || prefersReducedMotion()) return;

  const options = { id: "favorite-feedback", easing: "cubic-bezier(.2,.7,.3,1)" };
  running.push(mark.animate([
    { transform: "scale(.86)" },
    { transform: adding ? "scale(1.18)" : "scale(1.07)", offset: .42 },
    { transform: "scale(1)" },
  ], { ...options, duration: adding ? 280 : 200 }));
  const burst = button.querySelector(".favorite-burst");
  if (adding && burst) {
    running.push(burst.animate([
      { opacity: 0, transform: "scale(.56)" },
      { opacity: 1, transform: "scale(.89)", offset: .25 },
      { opacity: 0, transform: "scale(1.24)" },
    ], { ...options, duration: 300 }));
  }
}

export function useFavoriteFeedback() {
  const art = useRef<HTMLSpanElement>(null);
  const running = useRef<Animation[]>([]);
  function play(adding: boolean) {
    if (art.current) animateFavorite(art.current, adding, running.current);
  }
  return { art, play };
}

export function FavoriteArt({ isFavorite, ref }: { isFavorite: boolean; ref: Ref<HTMLSpanElement> }) {
  return (
    <span ref={ref} className="favorite-art" data-starred={isFavorite} aria-hidden="true">
      <StarIcon className="favorite-button-mark" size={18} />
      <span className="favorite-burst" />
    </span>
  );
}

export function FavoriteButton({ isFavorite, onToggle, showLabel = false }: FavoriteButtonProps) {
  const feedback = useFavoriteFeedback();
  const label = t("星标", "action");
  return (
    <button
      className={cn("favorite-button", isFavorite && "is-active", showLabel && "has-label")}
      type="button"
      aria-label={showLabel ? label : isFavorite ? t("取消星标") : t("添加星标")}
      aria-pressed={isFavorite}
      onClick={(event) => {
        event.stopPropagation();
        feedback.play(!isFavorite);
        onToggle();
      }}
    >
      <FavoriteArt ref={feedback.art} isFavorite={isFavorite} />
      {showLabel ? <span className="favorite-button-label" aria-hidden="true">{label}</span> : null}
    </button>
  );
}
