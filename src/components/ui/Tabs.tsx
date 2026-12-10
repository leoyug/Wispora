import {
  SelectionIndicator,
  Tab as TabPrimitive,
  TabList as TabListPrimitive,
  TabPanel as TabPanelPrimitive,
  Tabs as TabsPrimitive,
  composeRenderProps,
  type TabListProps,
  type TabPanelProps,
  type TabProps,
  type TabsProps,
} from "react-aria-components";
import { cn } from "@/src/lib/cn";

// Intent UI registry: https://intentui.com/r/tabs.json
export function Tabs({ className, orientation = "horizontal", variant = "underline", ...props }: TabsProps & { variant?: "underline" | "pill" }) {
  return <TabsPrimitive {...props} orientation={orientation} data-variant={variant} className={cn("tabs", className)} />;
}

export function TabList<T extends object>({ className, ...props }: TabListProps<T>) {
  return <TabListPrimitive {...props} data-slot="tab-list" className={composeRenderProps(className, (value) => cn("tabs-list", value))} />;
}

export function Tab({ children, className, ...props }: TabProps) {
  return <TabPrimitive {...props} data-slot="tab" className={composeRenderProps(className, (value) => cn("tabs-tab", value))}>
    {composeRenderProps(children, (content) => <>{content}<SelectionIndicator data-slot="selected-indicator" className="tabs-indicator" /></>)}
  </TabPrimitive>;
}

export function TabPanel({ className, ...props }: TabPanelProps) {
  return <TabPanelPrimitive {...props} data-slot="tab-panel" className={composeRenderProps(className, (value) => cn("tabs-panel", value))} />;
}
