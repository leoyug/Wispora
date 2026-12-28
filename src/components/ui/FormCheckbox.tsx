import { useId } from "react";
import { CheckboxIndicator } from "./CheckboxIndicator";

// Keep native label and keyboard behavior in both the dashboard and the capture shadow root.
export function FormCheckbox({ label, description, isSelected, onChange }: {
  label: string;
  description?: string;
  isSelected: boolean;
  onChange: (selected: boolean) => void;
}) {
  const hint = useId();
  return <div className="form-checkbox">
    <label className="checkbox-choice">
      <input className="sr-only" type="checkbox" checked={isSelected} aria-describedby={description ? hint : undefined} onChange={event => onChange(event.target.checked)} />
      <CheckboxIndicator isSelected={isSelected} />
      {label}
    </label>
    {description && <small id={hint}>{description}</small>}
  </div>;
}
