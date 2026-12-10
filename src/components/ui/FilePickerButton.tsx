import { useRef, type ComponentProps } from "react";
import { Button } from "./Button";

type FilePickerButtonProps = Omit<ComponentProps<typeof Button>, "onPress" | "type"> & {
  accept: string;
  onSelect: (file: File) => void;
};

export function FilePickerButton({ accept, onSelect, isDisabled, children, ...props }: FilePickerButtonProps) {
  const input = useRef<HTMLInputElement>(null);

  return <>
    <Button {...props} type="button" isDisabled={isDisabled} onPress={() => input.current?.click()}>{children}</Button>
    <input ref={input} type="file" hidden accept={accept} disabled={isDisabled} onChange={(event) => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) onSelect(file);
    }} />
  </>;
}
