import { CloseIcon } from "@/src/components/ui/icons";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "@/src/lib/cn";

export const buttonStyles = cva("button", {
  variants: {
    variant: {
      primary: "button-primary",
      contrast: "button-contrast",
      secondary: "button-secondary",
      soft: "button-soft",
      quiet: "button-quiet",
      ghost: "button-ghost",
      preset: "button-preset",
      choice: "choice-chip",
      danger: "button-danger",
      dangerGhost: "button-danger-ghost",
    },
    size: { sm: "button-sm", md: "button-md", icon: "button-icon" },
  },
  defaultVariants: { variant: "secondary", size: "md" },
});

type ButtonProps = ComponentProps<typeof AriaButton> & VariantProps<typeof buttonStyles>;

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <AriaButton className={cn(buttonStyles({ variant, size }), className)} {...props} />;
}

type NativeButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonStyles>;

export function NativeButton({ className, variant, size, disabled, ...props }: NativeButtonProps) {
  return <button {...props} disabled={disabled} data-disabled={disabled || undefined} className={cn(buttonStyles({ variant, size }), "button-native", className)} />;
}

export function CloseButton({ label, onClose, disabled, autoFocus }: { label: string; onClose: () => void; disabled?: boolean; autoFocus?: boolean }) {
  return <NativeButton type="button" size="icon" variant="ghost" aria-label={label} disabled={disabled} autoFocus={autoFocus} onClick={onClose}>
    <CloseIcon size={19} aria-hidden="true" />
  </NativeButton>;
}
