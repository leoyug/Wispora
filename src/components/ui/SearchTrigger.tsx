import { useEffect, useRef, type Ref } from "react";
import { SearchIcon } from "@/src/components/ui/icons";
import { t } from "@/src/i18n/ui";
import { Button } from "./Button";
import { KeyboardShortcut } from "./KeyboardShortcut";
import { SearchClearButton, SearchField, SearchInput } from "./SearchField";

interface SearchBarProps {
  query: string;
  placeholder: string;
  shortcut: readonly string[];
  "aria-label": string;
}

interface SearchTriggerProps extends SearchBarProps {
  variant?: "workbench";
  onPress: () => void;
  onClear?: () => void;
  clearLabel?: string;
  ref?: Ref<HTMLButtonElement>;
}

type InlineSearchProps = SearchBarProps & { onChange: (query: string) => void };

function InlineSearch({ query, placeholder, shortcut, onChange, "aria-label": label }: InlineSearchProps) {
  const input = useRef<HTMLInputElement>(null);
  const [shortcutKey] = shortcut.slice(-1);
  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== shortcutKey?.toLowerCase()) return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("input, textarea, select"))) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [shortcutKey]);

  return <SearchField className="search-trigger search-trigger-inline" aria-label={label} value={query} onChange={onChange}>
    <label className="search-trigger-content">
      <SearchIcon trigger="auto" size={22} aria-hidden="true" />
      <SearchInput ref={input} className="search-trigger-copy" placeholder={placeholder} />
    </label>
    {query ? <SearchClearButton className="search-trigger-clear" aria-label={t("清空搜索")} onPress={() => { onChange(""); input.current?.focus(); }} /> : null}
    <KeyboardShortcut keys={shortcut} className="search-trigger-shortcut" aria-hidden="true" />
  </SearchField>;
}

export function SearchTrigger(props: SearchTriggerProps | InlineSearchProps) {
  return <div className="library-search" data-variant={"variant" in props ? props.variant : undefined}>{"onChange" in props ? <InlineSearch {...props} /> : <SearchPanelTrigger {...props} />}</div>;
}

function SearchPanelTrigger({ variant, query, placeholder, shortcut, onPress, onClear, clearLabel, ref, "aria-label": label }: SearchTriggerProps) {
  return (
    <>
      <Button ref={ref} variant="ghost" className="search-trigger" onPress={onPress} aria-label={label} aria-haspopup="dialog">
        <span className="search-trigger-content">
          <SearchIcon trigger="none" focusable="false" size={variant === "workbench" ? 20 : 22} aria-hidden="true" />
          <span className="search-trigger-copy" data-placeholder={!query || undefined}>{query || placeholder}</span>
        </span>
        {variant === "workbench" && query.trim() && onClear ? null : <KeyboardShortcut keys={shortcut} className="search-trigger-shortcut" aria-hidden="true" />}
      </Button>
      {query.trim() && onClear ? (
        <SearchClearButton className="search-trigger-clear" onPress={onClear} aria-label={clearLabel ?? t("清除搜索词")} />
      ) : null}
    </>
  );
}
