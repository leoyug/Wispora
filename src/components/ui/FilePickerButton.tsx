import { useRef, type ComponentProps } from "react";
import { Button } from "./Button";

type FilePickerButtonProps = Omit<ComponentProps<typeof Button>, "onPress" | "type"> & {
  accept: string;
  onSelect: (file: File, files: File[]) => void;
  multiple?: boolean;
};

export function FilePickerButton({
  accept,
  multiple,
  onSelect,
  isDisabled,
  children,
  ...props
}: FilePickerButtonProps) {
  const input = useRef<HTMLInputElement>(null);

  return (
    <>
      <Button {...props} type="button" isDisabled={isDisabled} onPress={() => input.current?.click()}>
        {children}
      </Button>
      <input
        ref={input}
        type="file"
        multiple={multiple}
        hidden
        accept={accept}
        disabled={isDisabled}
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          const file = files[0];
          event.currentTarget.value = "";
          if (file) onSelect(file, files);
        }}
      />
    </>
  );
}
