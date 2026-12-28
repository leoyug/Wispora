import { useSyncExternalStore } from "react";
import { getButtonStyle, subscribeButtonStyle } from "@/src/lib/buttonPreference";
import { CloseIcon } from "@/src/components/ui/icons";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "@/src/lib/cn";

export const buttonStyles = cva("button", {
  variants: {
    variant: {
      raisedPrimary: "button-raised button-raised-primary",
      raisedContrast: "button-raised button-raised-contrast",
      raisedSecondary: "button-raised button-raised-secondary",
      raisedDanger: "button-raised button-raised-danger",
      primary: "button-primary",
      contrast: "button-contrast",
      secondary: "button-secondary",
      soft: "button-soft",
      muted: "button-muted",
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

type AppearanceProps = { raisedVariant?: "raisedPrimary" | "raisedSecondary" | "raisedContrast" | "raisedDanger" };
const noSubscription = () => () => {};
const fixedStyle = () => "flat" as const;
export function useButtonVariant(variant: VariantProps<typeof buttonStyles>["variant"], raisedVariant: AppearanceProps["raisedVariant"]) {
  const snapshot = raisedVariant ? getButtonStyle : fixedStyle;
  const style = useSyncExternalStore(raisedVariant ? subscribeButtonStyle : noSubscription, snapshot, snapshot);
  return raisedVariant && style === "raised" ? raisedVariant : variant;
}

type ButtonProps = ComponentProps<typeof AriaButton> & VariantProps<typeof buttonStyles> & AppearanceProps;

export function Button({ className, variant, raisedVariant, size, ...props }: ButtonProps) {
  return <AriaButton className={cn(buttonStyles({ variant: useButtonVariant(variant, raisedVariant), size }), className)} {...props} />;
}

type NativeButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonStyles> & AppearanceProps;

export function NativeButton({ className, variant, raisedVariant, size, disabled, ...props }: NativeButtonProps) {
  return <button {...props} disabled={disabled} data-disabled={disabled || undefined} className={cn(buttonStyles({ variant: useButtonVariant(variant, raisedVariant), size }), "button-native", className)} />;
}

export function CloseButton({ label, onClose, disabled, autoFocus }: { label: string; onClose: () => void; disabled?: boolean; autoFocus?: boolean }) {
  return <NativeButton type="button" size="icon" variant="ghost" aria-label={label} disabled={disabled} autoFocus={autoFocus} onClick={onClose}>
    <CloseIcon size={19} aria-hidden="true" />
  </NativeButton>;
}
