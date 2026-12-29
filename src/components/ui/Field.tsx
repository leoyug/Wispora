import { useState } from "react";
import { Button } from "./Button";
import { EyeIcon, EyeOffIcon } from "./icons";
import { tf } from "@/src/i18n/ui";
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

export function PasswordField({ label, isDisabled, ...props }: Omit<FieldProps, "type" | "multiline">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOffIcon : EyeIcon;
  return (
    <div className="password-field">
      <Field {...props} label={label} isDisabled={isDisabled} type={visible ? "text" : "password"} />
      <Button type="button" size="icon" variant="ghost" isDisabled={isDisabled}
        aria-label={tf(visible ? "隐藏{label}" : "显示{label}", { label })}
        onPress={() => setVisible(!visible)}>
        <Icon size={18} aria-hidden="true" focusable="false" />
      </Button>
    </div>
  );
}
