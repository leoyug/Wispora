import { SearchIcon } from "@/src/components/ui/icons";
import { createContext, useContext, useEffect, useRef, type ComponentProps, type KeyboardEventHandler, type ReactNode, type Ref } from "react";
import { Autocomplete, AutocompleteStateContext, Collection, MenuSection, Header, Menu as AriaMenu, MenuItem as AriaMenuItem, MenuStateContext, Text, type AutocompleteProps, type MenuProps } from "react-aria-components";
import { CollectionRendererContext, DefaultCollectionRenderer, type CollectionRenderer } from "react-aria-components/CollectionBuilder";
import { Dialog, Modal, ModalOverlay } from "./Modal";
import { SearchClearButton, SearchField, SearchInput } from "./SearchField";
import { KeyboardShortcut } from "./KeyboardShortcut";
import { t } from "@/src/i18n/ui";
import { cn } from "@/src/lib/cn";

// Intent UI registry source (2026-10-27): https://intentui.com/r/command-menu.json
// Preserve Modal → Dialog → Autocomplete → SearchField/Menu, controlled state,
// virtual focus and label/description slots. External search supplies filtered items.
interface CommandMenuProps extends Pick<AutocompleteProps, "inputValue" | "onInputChange" | "disableAutoFocusFirst"> {
  children: ReactNode;
  isOpen: boolean;
  isPending?: boolean;
  heightMode?: "stable" | "content";
  onOpenChange: (open: boolean) => void;
  "aria-label": string;
  onKeyDownCapture?: KeyboardEventHandler<HTMLElement>;
}

const CommandContext = createContext({ isPending: false });

export function CommandMenu({ children, isOpen, isPending = false, heightMode = "stable", onOpenChange, "aria-label": label, onKeyDownCapture, ...props }: CommandMenuProps) {
  return (
    <CommandContext.Provider value={{ isPending }}>
      <ModalOverlay className="detail-overlay command-menu-overlay" isOpen={isOpen} onOpenChange={onOpenChange} isDismissable>
        <Modal className="command-menu-modal" data-height-mode={heightMode}>
          <Dialog className="command-menu-dialog" aria-label={label}>
            <div className="command-menu-content" onKeyDownCapture={onKeyDownCapture}><Autocomplete {...props}>{children}</Autocomplete></div>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </CommandContext.Provider>
  );
}

interface CommandMenuSearchProps {
  label: string;
  placeholder: string;
  clearLabel: string;
  onClear: () => void;
  inputRef?: Ref<HTMLInputElement>;
  onCompositionStart?: ComponentProps<typeof SearchInput>["onCompositionStart"];
  onCompositionEnd?: ComponentProps<typeof SearchInput>["onCompositionEnd"];
  actions?: ReactNode;
}

export function CommandMenuSearch({ label, placeholder, clearLabel, onClear, inputRef, onCompositionStart, onCompositionEnd, actions }: CommandMenuSearchProps) {
  const state = useContext(AutocompleteStateContext);
  return (
    <SearchField className="command-menu-search" aria-label={label} autoFocus>
      <SearchIcon size={22} aria-hidden="true" />
      <SearchInput ref={inputRef} placeholder={placeholder} autoComplete="off" spellCheck={false} onCompositionStart={onCompositionStart} onCompositionEnd={onCompositionEnd} />
      {state?.inputValue ? <SearchClearButton slot={null} aria-label={clearLabel} onPress={onClear} /> : null}
      {actions}
    </SearchField>
  );
}

interface CommandFocus {
  preferredFocusId?: string | null;
  focusRequest?: string;
  onActiveChange?: (id: string) => void;
}
const CommandFocusContext = createContext<CommandFocus>({});

// Keep focus restoration in the registry's collection renderer, rather than in
// collection items, whose render lifecycles can restart during keyboard navigation.
const renderer: CollectionRenderer = {
  CollectionRoot(props) {
    const state = useContext(MenuStateContext);
    const { isPending } = useContext(CommandContext);
    const { preferredFocusId, focusRequest = "initial", onActiveChange } = useContext(CommandFocusContext);
    const restored = useRef<string | null>(null);
    const lastPointer = useRef<{ x: number; y: number } | null>(null);
    useEffect(() => {
      const list = props.scrollRef?.current;
      if (!list || !state || isPending) return;
      const keys = new Map([...state.collection.getKeys()].map((key) => [String(key), key]));
      // Use actual movement, including inside an already hovered row. A stationary
      // pointer must not compete with keyboard navigation or automatic scrolling.
      const focusPointerItem = (event: PointerEvent) => {
        if (event.pointerType === "touch" || !(event.target instanceof Element)) return;
        const previous = lastPointer.current;
        lastPointer.current = { x: event.clientX, y: event.clientY };
        if (previous?.x === event.clientX && previous.y === event.clientY) return;
        const row = event.target.closest<HTMLElement>("[data-command-key]");
        const key = row && list.contains(row) ? keys.get(row.dataset.commandKey ?? "") : undefined;
        if (key == null || state.selectionManager.isDisabled(key)) return;
        state.selectionManager.setFocused(true);
        state.selectionManager.setFocusedKey(key ?? null);
      };
      list.addEventListener("pointermove", focusPointerItem);
      return () => list.removeEventListener("pointermove", focusPointerItem);
    }, [state, isPending, props.scrollRef]);
    useEffect(() => {
      const input = props.scrollRef?.current?.closest(".command-menu-content")?.querySelector<HTMLInputElement>(".command-menu-search input");
      if (!input || !state || isPending) return;
      const restoreOnInputFocus = () => queueMicrotask(() => {
        if (document.activeElement !== input || !state.collection.size) return;
        const key = preferredFocusId && state.collection.getItem(preferredFocusId) ? preferredFocusId : [...state.collection.getKeys()].find((key) => state.collection.getItem(key)?.type === "item");
        state.selectionManager.setFocused(true);
        state.selectionManager.setFocusedKey(key ?? null);
      });
      input.addEventListener("focus", restoreOnInputFocus);
      return () => input.removeEventListener("focus", restoreOnInputFocus);
    }, [state, isPending, preferredFocusId, props.scrollRef]);
    useEffect(() => {
      if (state && !isPending && restored.current !== focusRequest && state.collection.size) {
        const input = props.scrollRef?.current?.closest(".command-menu-content")?.querySelector(".command-menu-search input");
        // Updating results while the user edits a radio or a tag popover must
        // not pull virtual focus back to the list or scroll its parent away.
        if (input && input !== document.activeElement) return;
        const key = preferredFocusId && state.collection.getItem(preferredFocusId) ? preferredFocusId : [...state.collection.getKeys()].find((key) => state.collection.getItem(key)?.type === "item");
        // Wait for Autocomplete to attach its virtual-focus listener to the list.
        const frame = requestAnimationFrame(() => {
          restored.current = focusRequest;
          state.selectionManager.setFocused(true);
          state.selectionManager.setFocusedKey(key ?? null);
        });
        return () => cancelAnimationFrame(frame);
      }
    }, [state, isPending, preferredFocusId, focusRequest, props.scrollRef]);
    const focusedKey = state?.selectionManager.focusedKey;
    useEffect(() => {
      if (focusedKey == null) return;
      const list = props.scrollRef?.current;
      const key = String(focusedKey);
      // Keep the last virtual selection visible while the app is inactive.
      list?.querySelector("[data-last-active]")?.removeAttribute("data-last-active");
      list?.querySelector(`[data-command-key="${CSS.escape(key)}"]`)?.setAttribute("data-last-active", "");
      onActiveChange?.(key);
    }, [focusedKey, onActiveChange, props.scrollRef]);
    return <DefaultCollectionRenderer.CollectionRoot {...props} />;
  },
  CollectionBranch: DefaultCollectionRenderer.CollectionBranch,
};

export function CommandMenuList<T extends object>({ className, preferredFocusId, focusRequest, onActiveChange, ...props }: MenuProps<T> & CommandFocus & { ref?: Ref<HTMLDivElement> }) {
  return <CommandFocusContext.Provider value={{ preferredFocusId, focusRequest, onActiveChange }}><CollectionRendererContext.Provider value={renderer}><AriaMenu className={cn("command-menu-list", typeof className === "string" && className)} shouldCloseOnSelect={false} {...props} /></CollectionRendererContext.Provider></CommandFocusContext.Provider>;
}

export function CommandMenuItem({ className, ...props }: ComponentProps<typeof AriaMenuItem>) {
  const { isPending } = useContext(CommandContext);
  return <AriaMenuItem {...props} data-command-key={props.id} isDisabled={isPending || props.isDisabled} className={cn("command-menu-item", typeof className === "string" && className)} />;
}

export function CommandMenuLabel(props: ComponentProps<typeof Text>) {
  return <Text {...props} slot="label" className={cn("command-menu-label", props.className)} />;
}

export function CommandMenuDescription(props: ComponentProps<typeof Text>) {
  return <Text {...props} slot="description" className={cn("command-menu-description", props.className)} />;
}

export function CommandMenuFooter(props: ComponentProps<"footer">) {
  return <footer {...props} className={cn("command-menu-footer", props.className)} />;
}

export function CommandMenuKeyboardHints({ action }: { action: string }) {
  return <div className="command-menu-hints">
    <span className="command-menu-navigation-hint" aria-hidden="true">
      <KeyboardShortcut keys={["↑"]} /><KeyboardShortcut keys={["↓"]} /><span>{t("选择")}</span>
    </span>
    <span className="command-menu-navigation-hint" aria-hidden="true">
      <KeyboardShortcut keys={["↵"]} /><span>{action}</span>
    </span>
    <span className="command-menu-close-hint">
      <KeyboardShortcut keys={["Esc"]} /><span className="command-menu-close-label">{t("关闭")}</span>
    </span>
  </div>;
}

export function CommandMenuSection<T extends object>({ label, items, children }: {
  label?: string;
  items: Iterable<T>;
  children: (item: T) => ReactNode;
}) {
  return <MenuSection aria-label={label}>
    {label ? <Header className="search-recent-heading">{label}</Header> : null}
    <Collection items={items}>{children}</Collection>
  </MenuSection>;
}
