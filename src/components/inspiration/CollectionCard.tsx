import { MoreIcon, PencilIcon, TrashIcon } from "@/src/components/ui/icons";
import type { LibraryItem } from "@/src/domain/inspiration";
import { useRef, useState } from "react";
import { Button } from "@/src/components/ui/Button";
import { ContextMenu, type ContextMenuAction } from "@/src/components/ui/ContextMenu";
import { Menu, MenuContent, MenuItem } from "@/src/components/ui/Menu";
import { t, tf } from "@/src/i18n/ui";
import { WorkbenchCover } from "./WorkbenchCover";

interface CollectionCardProps {
  name: string;
  count: number;
  covers: Array<Pick<LibraryItem, "id" | "kind" | "title" | "cover" | "pageShot" | "localShot">>;
  onOpen: (animate: boolean) => void;
  order?: React.HTMLAttributes<HTMLElement>;
  extraActions?: ContextMenuAction[];
  onRename: () => void;
  onDelete: () => void;
}

export function CollectionCard({ name, count, covers, onOpen, onRename, onDelete, order, extraActions }: CollectionCardProps) {
  const [contextPosition, setContextPosition] = useState<{ x: number; y: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const preview = covers.slice(0, 3);
  const menuLabel = tf("管理灵感集 {name}", { name });
  const actions: ContextMenuAction[] = [
    ...extraActions ?? [],
    { id: "rename", label: t("重命名"), icon: <PencilIcon size={18} aria-hidden="true" />, onAction: onRename },
    { id: "delete", label: t("删除"), icon: <TrashIcon size={18} aria-hidden="true" />, onAction: onDelete, danger: true, separatorBefore: true },
  ];
  const closeContextMenu = () => {
    setContextPosition(null);
    requestAnimationFrame(() => {
      if (!document.querySelector('[role="dialog"], [role="alertdialog"]')) triggerRef.current?.focus({ preventScroll: true });
    });
  };
  return (
    <article
      {...order}
      className="collection-card"
      title={name}
      onContextMenu={(event) => {
        if (event.defaultPrevented) return;
        event.preventDefault();
        const bounds = triggerRef.current?.getBoundingClientRect();
        setContextPosition(event.clientX || event.clientY
          ? { x: event.clientX, y: event.clientY }
          : { x: bounds?.left ?? 0, y: bounds?.top ?? 0 });
      }}
      onKeyDown={(event) => {
        if (event.target !== triggerRef.current || !(event.key === "ContextMenu" || (event.shiftKey && event.key === "F10"))) return;
        event.preventDefault();
        const bounds = triggerRef.current.getBoundingClientRect();
        setContextPosition({ x: bounds.left + 16, y: bounds.top + 16 });
      }}
    >
      <div className="collection-preview" data-preview-count={preview.length}>
        <div className="collection-folder-back" aria-hidden="true" />
        {preview.map((item) => (
          <div className="collection-preview-sheet" key={item.id} aria-hidden="true">
            <span>{item.title}</span>
            {item.kind === "website" || item.cover.image || item.cover.blob || item.cover.fileId ? <WorkbenchCover width={240} item={item} /> : null}
          </div>
        ))}
        <div className="collection-folder-front" aria-hidden="true" />
        <div className="collection-card-copy">
          <h2>{name}</h2>
          <p>{count === 1 ? t("1 个收藏项") : tf("{count} 个收藏项", { count })}</p>
        </div>
      </div>
      <Button ref={triggerRef} variant="ghost" className="collection-open-target" aria-label={tf("打开灵感集 {name}", { name })} aria-keyshortcuts="Shift+F10" onPress={(event) => onOpen(event.pointerType !== "keyboard")} />
      <Menu>
        <Button type="button" variant="ghost" size="icon" className="collection-card-menu" aria-label={menuLabel}><MoreIcon size={18} aria-hidden="true" /></Button>
        <MenuContent placement="bottom end" aria-label={menuLabel}>
          {actions.map((action) => <MenuItem key={action.id} isDisabled={action.disabled} onAction={action.onAction} danger={action.danger} separatorBefore={action.separatorBefore}>{action.icon}{action.label}</MenuItem>)}
        </MenuContent>
      </Menu>
      {contextPosition ? <ContextMenu label={menuLabel} position={contextPosition} actions={actions} onClose={closeContextMenu} /> : null}
    </article>
  );
}
