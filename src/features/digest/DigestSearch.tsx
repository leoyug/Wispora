import { SidebarSearch } from "@/src/components/layout/AppShell";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { BookIcon } from "@/src/components/ui/icons";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/src/components/ui/Button";
import {
  CommandMenu,
  CommandMenuDescription,
  CommandMenuFooter,
  CommandMenuItem,
  CommandMenuKeyboardHints,
  CommandMenuLabel,
  CommandMenuList,
  CommandMenuSearch,
} from "@/src/components/ui/CommandMenu";
import { KeyboardShortcut } from "@/src/components/ui/KeyboardShortcut";
import { SearchTrigger } from "@/src/components/ui/SearchTrigger";
import { highlightSearchText } from "@/src/search/librarySearch";
import { filterIssues, issueName, type Issue } from "./issueArchive";
import { t, tf } from "@/src/i18n/ui";
import { primaryModifier } from "@/src/lib/platform";

function Highlight({ value, query }: { value: string; query: string }) {
  if (!query.trim()) return value;
  return highlightSearchText(value, [query.trim()]).map(({ text, match }, index) =>
    match ? <mark key={index}>{text}</mark> : text,
  );
}

export function DigestSearch({
  digests,
  search,
  onSearch,
  onOpen,
}: {
  digests: readonly Issue[] | undefined;
  search: string;
  onSearch: (search: string) => void;
  onOpen: (id: string, query: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const modifier = primaryModifier();
  const label = t("搜索往期简报");
  const placeholder = t("搜索期号、标题或日期…");
  const matches = draft === null ? [] : filterIssues(digests ?? [], draft);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "k"
      )
        return;
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable || event.target.closest("input, textarea, select"))
      )
        return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      setDraft(search);
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [search]);

  const close = () => {
    setDraft(null);
    setComposing(false);
    requestAnimationFrame(() => {
      const target = trigger.current ?? document.querySelector<HTMLButtonElement>(".issue-library .sidebar-toggle");
      target?.focus({ preventScroll: true });
    });
  };
  const submit = () => {
    if (draft === null || composing || digests === undefined) return;
    onSearch(draft.trim());
    close();
  };

  return (
    <>
      <SidebarSearch>
        <SearchTrigger
          ref={trigger}
          aria-label={search ? `${t("搜索简报")} · ${search}` : t("搜索简报")}
          query={search}
          onPress={() => setDraft(search)}
          onClear={() => {
            onSearch("");
            trigger.current?.focus();
          }}
          placeholder={t("搜索简报")}
          shortcut={[modifier, "K"]}
        />
      </SidebarSearch>
      {draft !== null ? (
        <CommandMenu
          isOpen
          isPending={digests === undefined || composing}
          aria-label={label}
          inputValue={draft}
          onInputChange={setDraft}
          onOpenChange={(open) => {
            if (!open && !composing) close();
          }}
          onKeyDownCapture={(event) => {
            if (event.nativeEvent.isComposing || composing) {
              if (["Escape", "Enter", "ArrowDown", "ArrowUp"].includes(event.key)) event.stopPropagation();
              return;
            }
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              event.stopPropagation();
              submit();
            }
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              close();
            }
          }}
        >
          <CommandMenuSearch
            label={label}
            placeholder={placeholder}
            clearLabel={t("清除搜索词")}
            inputRef={input}
            onClear={() => {
              setDraft("");
              input.current?.focus();
            }}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
          />
          <ScrollArea orientation="vertical" viewportProps={{ className: "command-menu-body" }}>
            {digests === undefined || !matches.length ? (
              <p className="command-menu-status" role="status">
                {t(digests === undefined ? "正在读取简报…" : draft.trim() ? "没有找到匹配的简报" : "还没有简报")}
              </p>
            ) : null}
            <CommandMenuList
              aria-label={label}
              items={matches.slice(0, 8)}
              dependencies={[draft]}
              focusRequest={draft}
              onAction={(id) => {
                setDraft(null);
                onOpen(String(id), draft.trim());
              }}
            >
              {(digest) => {
                const name =
                  draft.trim() &&
                  digest.names.find((name) => name.toLocaleLowerCase().includes(draft.trim().toLocaleLowerCase()));
                return (
                  <CommandMenuItem id={digest.id} textValue={digest.title}>
                    <BookIcon size={20} aria-hidden="true" />
                    <div className="command-menu-item-copy">
                      <CommandMenuLabel>
                        <Highlight value={digest.title} query={draft} />
                      </CommandMenuLabel>
                      <CommandMenuDescription>
                        <span className="command-menu-host">
                          {issueName(digest.number)} · {digest.date}
                        </span>
                        {name && (
                          <span className="command-menu-excerpt">
                            <Highlight value={name} query={draft} />
                          </span>
                        )}
                      </CommandMenuDescription>
                    </div>
                  </CommandMenuItem>
                );
              }}
            </CommandMenuList>
          </ScrollArea>
          <CommandMenuFooter>
            <CommandMenuKeyboardHints action={t("打开")} />
            <Button
              variant="contrast" raisedVariant="raisedContrast"
              size="sm"
              isDisabled={composing || digests === undefined}
              onPress={submit}
              aria-keyshortcuts="Meta+Enter Control+Enter"
            >
              {tf("查看全部 {count} 期", { count: matches.length })}
              <KeyboardShortcut keys={[modifier, modifier === "⌘" ? "↵" : "Enter"]} aria-hidden="true" />
            </Button>
          </CommandMenuFooter>
        </CommandMenu>
      ) : null}
    </>
  );
}
