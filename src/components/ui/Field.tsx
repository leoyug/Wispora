import type { ComponentProps } from "react";
import { Input as AriaInput, Label, TextArea, TextField, composeRenderProps } from "react-aria-components";
import { cn } from "@/src/lib/cn";

type FieldProps = ComponentProps<typeof TextField> & {
  label: string;
  hideLabel?: boolean;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
};

export function Field({ label, hideLabel, placeholder = " ", multiline, rows, className, ...props }: FieldProps) {
  return (
    <TextField className={cn("field", className)} {...props}>
      <Label className={hideLabel ? "sr-only" : undefined}>{label}</Label>
      {multiline ? <TextArea className="field-input" placeholder={placeholder} rows={rows} /> : <Input placeholder={placeholder} />}
    </TextField>
  );
}

export function Input({ className, placeholder = " ", ...props }: ComponentProps<typeof AriaInput>) {
  return <AriaInput {...props} placeholder={placeholder} className={composeRenderProps(className, (value) => cn("field-input", value))} />;
}
