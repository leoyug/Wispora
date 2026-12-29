import type { ComponentProps, ReactNode } from "react";
import { Tooltip as AriaTooltip, TooltipTrigger } from "react-aria-components";
import { cn } from "@/src/lib/cn";

interface TooltipProps {
  children?: ReactNode;
  content: ReactNode;
  className?: string;
  placement?: ComponentProps<typeof AriaTooltip>["placement"];
  offset?: number;
  delay?: number;
  surface?: "bubble" | "panel";
  isDisabled?: boolean;
  triggerRef?: ComponentProps<typeof AriaTooltip>["triggerRef"];
  isOpen?: boolean;
}

export function Tooltip({ children, content, className, placement = "top", offset = 8, delay = 400, surface = "bubble", isDisabled = false, triggerRef, isOpen }: TooltipProps) {
  return (
    <TooltipTrigger delay={delay} closeDelay={80} isDisabled={isDisabled} isOpen={isOpen}>
      {children}
      <AriaTooltip className={cn(surface === "panel" ? "popover-surface" : "tooltip-bubble", className)} placement={placement} offset={offset} {...(triggerRef ? { triggerRef } : {})}>
        {content}
      </AriaTooltip>
    </TooltipTrigger>
  );
}
