import {
  SwitchButton,
  SwitchField as SwitchFieldPrimitive,
  type SwitchFieldProps,
} from "react-aria-components/Switch";
import { useId, useState } from "react";
import { cn } from "@/src/lib/cn";

// Adapted from Intent UI's registry component for Wispora's semantic tokens.
// https://intentui.com/docs/components/controls/switch
export function SwitchField({ className, ...props }: SwitchFieldProps) {
  return <SwitchFieldPrimitive data-slot="control" className={cn("switch-field", className)} {...props} />;
}

type SwitchProps = Omit<SwitchFieldProps, "children" | "className"> & {
  className?: string;
  label: string;
  description?: string;
  controlOnly?: boolean;
};

export function Switch({ label, description, className, controlOnly = false, ...props }: SwitchProps) {
  const id = useId();
  const [hasInteracted, setHasInteracted] = useState(false);
  const [uncontrolledSelected, setUncontrolledSelected] = useState(Boolean(props.defaultSelected));
  const selected = props.isSelected ?? uncontrolledSelected;
  const onChange = props.onChange;
  const copy = <span className="switch-copy" data-slot="control-label"><strong id={controlOnly ? id : undefined}>{label}</strong>{description ? <small id={controlOnly ? `${id}-description` : undefined} slot="description">{description}</small> : null}</span>;

  return (
    <SwitchFieldPrimitive
      className={cn("switch-field", controlOnly && "switch-field-control-only")}
      {...props}
      aria-labelledby={props["aria-labelledby"] ?? (controlOnly && !props["aria-label"] ? id : undefined)}
      aria-describedby={props["aria-describedby"] ?? (controlOnly && description ? `${id}-description` : undefined)}
      onChange={(nextSelected) => {
        setHasInteracted(true);
        if (props.isSelected === undefined) setUncontrolledSelected(nextSelected);
        onChange?.(nextSelected);
      }}
    >
      {controlOnly ? copy : null}
      <SwitchButton className={cn("switch", className)}>
        {controlOnly ? null : copy}
        <span className={cn("switch-control t-toggle", hasInteracted && "is-init")} data-on={selected ? "true" : "false"} data-slot="indicator" aria-hidden="true"><span className="switch-thumb t-toggle-thumb" /></span>
      </SwitchButton>
    </SwitchFieldPrimitive>
  );
}
