import type { HTMLAttributes } from "react";
import { t } from "@/src/i18n/ui";

export function moveBeforeOrAfter(ids: string[], from: string, to: string) {
  const start = ids.indexOf(from);
  const end = ids.indexOf(to);
  if (start < 0 || end < 0 || start === end) return ids;
  const result = [...ids];
  result.splice(start, 1);
  result.splice(end, 0, from);
  return result;
}

export function orderControls(scope: string, ids: string[], save: (ids: string[]) => void) {
  const type = "application/x-wispora-" + scope.toLowerCase();
  return (id: string): HTMLAttributes<HTMLElement> => ({
    draggable: true,
    "aria-keyshortcuts": "Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight",
    "aria-description": t("拖动或按 Alt 加方向键调整顺序"),
    onDragStart(event) {
      event.dataTransfer.clearData();
      event.dataTransfer.setData(type, id);
      event.dataTransfer.effectAllowed = "move";
    },
    onDragOver(event) {
      if (!event.dataTransfer.types.includes(type)) return;
      event.preventDefault();
      event.currentTarget.dataset.drop = "true";
    },
    onDragLeave(event) {
      delete event.currentTarget.dataset.drop;
    },
    onDrop(event) {
      delete event.currentTarget.dataset.drop;
      const from = event.dataTransfer.getData(type);
      if (!from) return;
      event.preventDefault();
      const next = moveBeforeOrAfter(ids, from, id);
      if (next !== ids) save(next);
    },
    onKeyDownCapture(event) {
      if (!event.altKey || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      const target = ids[ids.indexOf(id) + (["ArrowUp", "ArrowLeft"].includes(event.key) ? -1 : 1)];
      if (target) save(moveBeforeOrAfter(ids, id, target));
    },
  });
}
