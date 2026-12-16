import { NavigationIconState } from "@/src/components/ui/icons";
import type { ReactNode } from "react";
import { Button } from "@/src/components/ui/Button";
import { Tooltip } from "@/src/components/ui/Tooltip";
import { cn } from "@/src/lib/cn";

interface SidebarNavItemProps {
  className?: string;
  icon: ReactNode;
  label: string;
  count?: number;
  status?: string;
  isActive?: boolean;
  onPress: () => void;
  tooltip?: ReactNode;
}

export function SidebarNavItem({ className, icon, label, count, status, isActive = false, onPress, tooltip }: SidebarNavItemProps) {
  const button = (
    <Button data-kubai-trigger="" type="button" variant="ghost" onPress={onPress} className={cn("nav-item", isActive && "is-active", className)} aria-label={label} aria-current={isActive ? "page" : undefined} aria-description={status}>
      <NavigationIconState.Provider value={isActive}>{icon}</NavigationIconState.Provider>
      <span className="nav-item-label">{label}</span>
      {typeof count === "number" ? <span className="nav-count">{count}</span> : null}
      {status ? <span className="nav-status-dot" aria-hidden="true" /> : null}
    </Button>
  );
  return tooltip ? <Tooltip content={tooltip} placement="right" offset={10} className="sidebar-tooltip-bubble">{button}</Tooltip> : button;
}
