import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Label, Radio, RadioGroup as AriaRadioGroup, Text } from "react-aria-components";
import { Tooltip } from "./Tooltip";

interface RadioOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  group?: string;
}

interface RadioGroupProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<RadioOption<T>>;
  onChange: (value: T) => void;
  className?: string;
  orientation?: "vertical" | "horizontal";
  children?: ReactNode;
  showOptionTooltips?: boolean;
  renderOption?: (option: RadioOption<T>) => ReactNode;
}

// Intent UI radio-group anatomy, adapted to Wispora's semantic CSS.
// https://intentui.com/docs/components/forms/radio-group
export function RadioGroup<T extends string>({ label, value, options, onChange, className, orientation = "vertical", showOptionTooltips = false, renderOption }: RadioGroupProps<T>) {
  const tooltipAnchor = useRef<Element>(null);
  const [hoveredOption, setHoveredOption] = useState<T>();
  const tooltipLabel = showOptionTooltips ? options.find((option) => option.value === hoveredOption)?.label : undefined;

  useEffect(() => {
    if (!tooltipLabel) return;
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHoveredOption(undefined);
    };
    document.addEventListener("keydown", dismissOnEscape);
    return () => document.removeEventListener("keydown", dismissOnEscape);
  }, [tooltipLabel]);

  return (
    <AriaRadioGroup className={className} orientation={orientation} value={value} onChange={(next) => onChange(next as T)}>
      <Label>{label}</Label>
      {options.map((option, index) => (
        <Fragment key={option.value}>
          {option.group && option.group !== options[index - 1]?.group ? <span className="radio-option-group" aria-hidden="true">{option.group}</span> : null}
          <Radio
            value={option.value}
            className={renderOption ? "radio-option radio-option-custom" : "radio-option"}
            onHoverStart={showOptionTooltips ? (event) => {
              tooltipAnchor.current = event.target;
              setHoveredOption(option.value);
            } : undefined}
            onHoverEnd={showOptionTooltips ? () => setHoveredOption(undefined) : undefined}
          >
            {renderOption ? renderOption(option) : <><span className="radio-indicator" aria-hidden="true" /><span><strong>{option.label}</strong>{option.description ? <Text slot="description">{option.description}</Text> : null}</span></>}
          </Radio>
        </Fragment>
      ))}
      {showOptionTooltips && <Tooltip triggerRef={tooltipAnchor} isOpen={Boolean(tooltipLabel)} content={tooltipLabel} />}
    </AriaRadioGroup>
  );
}
