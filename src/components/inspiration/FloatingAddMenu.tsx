import {Menu,MenuContent,MenuItem} from "@/src/components/ui/Menu"
import {Button} from "@/src/components/ui/Button"
import { CopyIcon, GlobeIcon, FileIcon, UserCheckIcon, PlusIcon } from "@/src/components/ui/icons";
import { useEffect, useRef, useState } from "react";
import type { SavedItemKind } from "@/src/domain/inspiration";
import { cn } from "@/src/lib/cn";
import { t } from "@/src/i18n/ui";

const actions = [
  { kind: "website", label: "网站", description: "保存网页", icon: GlobeIcon },
  { kind: "article", label: "文章", description: "稍后阅读", icon: FileIcon },
  { kind: "follow", label: "关注源", description: "持续关注", icon: UserCheckIcon },
] as const;

interface FloatingAddMenuProps {
  onSelect: (kind: SavedItemKind) => void;
  placement?: "fixed" | "preview";
}

export function FloatingAddMenu({ onSelect, placement = "fixed" }: FloatingAddMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = () => { if (closeTimer.current) clearTimeout(closeTimer.current); };
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => setIsOpen(false), 160);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setIsOpen(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("keydown", onKeyDown); cancelClose(); };
  }, []);

  return (
    <div className={cn("floating-add", `floating-add-${placement}`, isOpen && "is-open")} onPointerEnter={() => { cancelClose(); setIsOpen(true); }} onPointerLeave={scheduleClose} onFocusCapture={() => setIsOpen(true)} onBlurCapture={scheduleClose}>
      <div className="floating-menu-panel" aria-hidden={!isOpen}>
        <div className="floating-menu-heading"><span>{t("选择添加类型")}</span></div>
        {actions.map(({ kind, label, description, icon: Icon }) => (
          <button type="button" className="floating-action" key={kind} tabIndex={isOpen ? 0 : -1} onClick={(event) => { event.currentTarget.blur(); onSelect(kind); setIsOpen(false); }}>
            <Icon trigger="parent" size={20} aria-hidden="true" /><span>{t(label)}</span><small>{t(description)}</small>
          </button>
        ))}
      </div>
      <button type="button" className="floating-trigger" aria-label={t("添加内容")} aria-expanded={isOpen} onClick={(event) => event.detail === 0 ? setIsOpen((open) => !open) : setIsOpen(true)}><PlusIcon strokeWidth={2} size={24} /></button>
    </div>
  );
}

export function ToolbarAddMenu({onSelect,onWindow}: Pick<FloatingAddMenuProps,"onSelect">&{onWindow?:()=>void}){
 return <Menu>
 <Button variant="primary" raisedVariant="raisedPrimary" size="icon" className="toolbar-add" aria-label={t("添加")}><PlusIcon trigger="none" size={18} strokeWidth={2} focusable="false" aria-hidden="true"/></Button>
 <MenuContent aria-label={t("选择添加类型")} placement="bottom end">
 {actions.map(({kind,label,icon:Icon})=><MenuItem key={kind} onAction={()=>onSelect(kind)}><Icon size={17}/>{t(label)}</MenuItem>)}
 {onWindow && <MenuItem onAction={onWindow}><CopyIcon size={17}/>{t("当前窗口标签页")}</MenuItem>}
 </MenuContent>
 </Menu>
}
