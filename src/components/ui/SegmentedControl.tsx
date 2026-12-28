import { useId, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/src/lib/cn";

interface SegmentedControlProps<Key extends string> {
  label: string;
  options: ReadonlyArray<{ id: Key; label: string; icon?: ReactNode }>;
  value: Key;
  onChange: (value: Key) => void;
  fullWidth?: boolean;
  wide?: boolean;
}

export function SegmentedControl<Key extends string>({ label, options, value, onChange, fullWidth, wide }: SegmentedControlProps<Key>) {
  const name = useId();
  const style = {
    "--segment-count": options.length,
    "--segment-index": options.findIndex(({ id }) => id === value),
  } as CSSProperties;

  // Native radio groups preserve pointer and arrow-key behavior in the capture Shadow DOM.
  return <div role="radiogroup" aria-label={label} style={style} className={cn("segmented-control", fullWidth && "segmented-control-full", wide && "segmented-control-wide")}>
    {options.map(({ id, label, icon }) => <label key={id} className="segmented-option">
      <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} />
      {icon}<span>{label}</span>
    </label>)}
  </div>;
}
