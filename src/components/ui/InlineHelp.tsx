import type { ReactNode } from "react";
import { Button } from "./Button";
import { Tooltip } from "./Tooltip";

/** Short, non-interactive explanations attached to a dotted text trigger. */
export function InlineHelp({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip placement="bottom start" delay={0} surface="panel" className="inline-help-panel" content={children}>
      <Button variant="ghost" size="sm" className="inline-help-trigger">{label}</Button>
    </Tooltip>
  );
}
