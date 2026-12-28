import { NavigationIconState } from "@/src/components/ui/icons";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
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
  const labelRef = useRef<HTMLSpanElement>(null);
  const [truncated, setTruncated] = useState(false);
  useLayoutEffect(() => {
    const text = labelRef.current;
    if (!text || tooltip) return;
    const measure = () => setTruncated(text.scrollWidth > text.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    measure();
    return () => observer.disconnect();
  }, [label, tooltip]);
  const button = (
    <Button data-kubai-trigger="" type="button" variant="ghost" onPress={onPress} className={cn("nav-item", isActive && "is-active", className)} aria-label={label} aria-current={isActive ? "page" : undefined} aria-description={status}>
      <NavigationIconState.Provider value={isActive}>{icon}</NavigationIconState.Provider>
      <span ref={labelRef} className="nav-item-label">{label}</span>
      {typeof count === "number" ? <span className="nav-count">{count}</span> : null}
      {status ? <span className="nav-status-dot" aria-hidden="true" /> : null}
    </Button>
  );
  return <Tooltip isDisabled={!tooltip && !truncated} content={tooltip ?? label} placement="right" offset={10} className="sidebar-tooltip-bubble">{button}</Tooltip>;
}
