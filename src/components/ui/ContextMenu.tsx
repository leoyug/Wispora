import type { ReactNode } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckIcon, ChevronRightIcon } from "@/src/components/ui/icons";
import { Menu, MenuContent, MenuSubMenu, SubMenuContent, MenuSurface, MenuItem } from "./Menu";

export interface ContextMenuAction {
  id: string;
  label: string;
  icon: ReactNode;
  onAction: () => void | Promise<void>;
  separatorBefore?: boolean;
  danger?: boolean;
  disabled?: boolean;
}

type AnchoredAction = ContextMenuAction | (Omit<ContextMenuAction, "onAction"> & { children: ContextMenuAction[]; selectedId?: string });

function actionRow(action: AnchoredAction, choice = false) {
  return (
    <MenuItem key={action.id} id={action.id} textValue={action.label} isDisabled={action.disabled}
      separatorBefore={action.separatorBefore} danger={action.danger}>
      {action.icon}<span>{action.label}</span>
      {choice && <CheckIcon className="select-menu-check" size={18} />}
      {"children" in action && <ChevronRightIcon size={18} aria-hidden="true" />}
    </MenuItem>
  );
}

/** Same action rows as the pointer menu, anchored to a keyboard-accessible trigger. */
export function AnchoredContextMenu({ label, trigger, actions }: {
  label: string;
  trigger: ReactNode;
  actions: AnchoredAction[];
}) {
  return (
    <Menu>
      {trigger}
      <MenuContent placement="bottom end" className="item-context-menu" aria-label={label}
        onAction={(id) => {
          const action = actions.find((entry) => entry.id === id);
          if (action && "onAction" in action) void action.onAction();
        }}>
        {actions.map((action) => "children" in action ? (
          <MenuSubMenu key={action.id} delay={150}>
            {actionRow(action)}
            <SubMenuContent className={action.selectedId ? "item-context-menu choice-menu" : "item-context-menu"} aria-label={action.label}
              selectionMode={action.selectedId ? "single" : "none"}
              selectedKeys={action.selectedId ? [action.selectedId] : undefined}
              disallowEmptySelection={!!action.selectedId}
              onAction={(id) => void action.children.find((entry) => entry.id === id)?.onAction()}>
              {action.children.map(child => actionRow(child, !!action.selectedId))}
            </SubMenuContent>
          </MenuSubMenu>
        ) : actionRow(action))}
      </MenuContent>
    </Menu>
  );
}

interface ContextMenuProps {
  label: string;
  position: { x: number; y: number };
  actions: ContextMenuAction[];
  onClose: () => void;
}

export function ContextMenu({ label, position, actions, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [resolvedPosition, setResolvedPosition] = useState<{ x: number; y: number }>();

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const resolve = () => {
      const viewport = window.visualViewport;
      const viewportLeft = viewport?.offsetLeft ?? 0;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportWidth = viewport?.width ?? window.innerWidth;
      const viewportHeight = viewport?.height ?? window.innerHeight;
      const rect = menu.getBoundingClientRect();
      const edge = 8;
      const next = {
        x: Math.max(viewportLeft + edge, Math.min(position.x, viewportLeft + viewportWidth - rect.width - edge)),
        y: Math.max(viewportTop + edge, Math.min(position.y, viewportTop + viewportHeight - rect.height - edge)),
      };
      setResolvedPosition((current) => current?.x === next.x && current.y === next.y ? current : next);
    };
    resolve();
    const observer = new ResizeObserver(resolve);
    observer.observe(menu);
    window.visualViewport?.addEventListener("resize", resolve);
    return () => {
      observer.disconnect();
      window.visualViewport?.removeEventListener("resize", resolve);
    };
  }, [actions.length, position.x, position.y]);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onClose();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("pointerdown", closeOutside);
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", onClose);
    window.addEventListener("blur", onClose);
    return () => {
      window.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("blur", onClose);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={menuRef}
      className="popover-surface item-context-popover"
      style={{
        left: resolvedPosition?.x ?? position.x,
        top: resolvedPosition?.y ?? position.y,
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <MenuSurface
        aria-label={label}
        autoFocus="first"
        className="menu-content item-context-menu"
        onAction={(key) => {
          const action = actions.find((candidate) => candidate.id === String(key));
          if (!action || action.disabled) return;
          void action.onAction();
          onClose();
        }}
      >
        {actions.map(action => actionRow(action))}
      </MenuSurface>
    </div>,
    document.body,
  );
}
