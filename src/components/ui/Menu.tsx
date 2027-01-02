import { useContext, useEffect, type ComponentProps, type ReactNode } from "react";
import { Dialog, DialogTrigger, Menu as AriaMenu, MenuItem as AriaMenuItem, MenuTrigger as AriaMenuTrigger, Popover, SubmenuTrigger, OverlayTriggerStateContext, PopoverContext } from "react-aria-components";
import { MenuHighlight } from "./MenuHighlight";
import { cn } from "@/src/lib/cn";

// Intent UI menu anatomy. Both anchored and pointer menus share items and states.
export const Menu = AriaMenuTrigger;
export const MenuSubMenu = SubmenuTrigger;

export function MenuSurface({ className, ...props }: ComponentProps<typeof AriaMenu>) {
  return <MenuHighlight><AriaMenu className={typeof className === "function" ? (state) => cn("menu-content", className(state)) : cn("menu-content", className)} {...props} /></MenuHighlight>;
}

export function MenuContent({ children, placement = "top start", className, ...props }: Omit<ComponentProps<typeof AriaMenu>, "children"> & { children: ReactNode; placement?: ComponentProps<typeof Popover>["placement"] }) {
  return <Popover className="popover-surface menu-popover" placement={placement} offset={placement === "right top" ? 6 : 8}><MenuSurface className={className} {...props}>{children}</MenuSurface></Popover>;
}

// React Aria closes the entire menu tree on Escape by default. Keep the
// parent menu active when dismissing only its open child.
export function SubMenuContent(props: ComponentProps<typeof MenuContent>) {
  const state = useContext(OverlayTriggerStateContext);
  const popover = useContext(PopoverContext);
  useEffect(() => {
    if (!state?.isOpen) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      state?.close();
      const trigger = popover && "triggerRef" in popover && popover.triggerRef?.current;
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    }
    window.addEventListener("keydown", dismiss, true);
    return () => window.removeEventListener("keydown", dismiss, true);
  }, [state, popover]);
  return <MenuContent placement="right top" {...props} />;
}

export function MenuItem({ className, danger, separatorBefore, ...props }: ComponentProps<typeof AriaMenuItem> & { danger?: boolean; separatorBefore?: boolean }) {
  const classes = (value?: string) => cn("menu-item", danger && "is-danger", separatorBefore && "menu-item-separated", value);
  return <AriaMenuItem className={typeof className === "function" ? (state) => classes(className(state)) : classes(className)} {...props} />;
}

export function AnchoredPopover({ className, ...props }: ComponentProps<typeof Popover> & { className?: string }) {
  return <Popover className={cn("popover-surface", className)} offset={8} {...props} />;
}

export function PopoverDialog({ trigger, label, className, dialogClassName, children, placement = "bottom end" }: {
  trigger: ReactNode;
  label: string;
  className?: string;
  dialogClassName?: string;
  children: (close: () => void) => ReactNode;
  placement?: ComponentProps<typeof Popover>["placement"];
}) {
  return <DialogTrigger>
    {trigger}
    <Popover className={cn("popover-surface", className)} placement={placement} offset={8}>
      <Dialog className={dialogClassName} aria-label={label}>{({ close }) => children(close)}</Dialog>
    </Popover>
  </DialogTrigger>;
}
