// Adapted from https://intentui.com/r/disclosure-group.json
import { RiArrowRightSLine } from "@remixicon/react";
import {
  Button, Disclosure as Item, DisclosureGroup as Group, DisclosurePanel as Panel,
  Heading, composeRenderProps, type ButtonProps, type DisclosureGroupProps,
  type DisclosureProps, type DisclosurePanelProps,
} from "react-aria-components";
import { cn } from "@/src/lib/cn";
import "./disclosure.css";

export function DisclosureGroup({ className, ...props }: DisclosureGroupProps) {
  return <Group {...props} className={composeRenderProps(className, value => cn("disclosure-group", value))} />;
}

export function Disclosure({ className, ...props }: DisclosureProps) {
  return <Item {...props} className={composeRenderProps(className, value => cn("disclosure", value))} />;
}

export function DisclosureTrigger({ children, className, ...props }: ButtonProps) {
  return <Heading level={3} className="disclosure-heading">
    <Button {...props} slot="trigger" className={composeRenderProps(className, value => cn("disclosure-trigger", value))}>
      {state => <>
        <RiArrowRightSLine className="disclosure-indicator" aria-hidden="true" size={20} />
        {typeof children === "function" ? children(state) : children}
      </>}
    </Button>
  </Heading>;
}

export function DisclosurePanel({ className, ...props }: DisclosurePanelProps) {
  return <Panel {...props} className={composeRenderProps(className, value => cn("disclosure-panel", value))} />;
}
