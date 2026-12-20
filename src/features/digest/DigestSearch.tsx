import { BookIcon } from "@/src/components/ui/icons";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/src/components/ui/Button";
import { CommandMenu, CommandMenuDescription, CommandMenuFooter, CommandMenuItem, CommandMenuKeyboardHints, CommandMenuLabel, CommandMenuList, CommandMenuSearch } from "@/src/components/ui/CommandMenu";
import { KeyboardShortcut } from "@/src/components/ui/KeyboardShortcut";
import { SearchTrigger } from "@/src/components/ui/SearchTrigger";
import { issueLabel } from "@/src/i18n/digestIssue";
import { digestIssueNumbers, digestRangeLabel, type ContentDigest } from "@/src/domain/digest";
import { t, tf } from "@/src/i18n/ui";
import { primaryModifier } from "@/src/lib/platform";

export function filterDigests(digests: readonly ContentDigest[], search: string) {
  const query = search.trim().toLocaleLowerCase();
  if (!query) return digests.slice();
  const numbers = digestIssueNumbers(digests);
  return digests.filter((digest) =>
    [
      issueLabel(digest.kind, numbers.get(digest.id)!),
      digest.title,
      digest.introduction,
      digestRangeLabel(digest),
      ...digest.entries.map((entry) => entry.title),
    ].some((value) => value.toLocaleLowerCase().includes(query)),
  );
}

type SearchItem = { id: string; title: string };
export function DigestSearch(props: {
  digests: readonly ContentDigest[] | undefined;
  search: string;
  onSearch: (search: string) => void;
  onOpen: (id: string) => void;
}) {
  return <EditionSearch {...props} filter={filterDigests} range={digestRangeLabel} />;
}

export function EditionSearch<T extends SearchItem>({ digests, search, onSearch, onOpen, filter, range }: {
  digests: readonly T[] | undefined;
  filter: (items: readonly T[], query: string) => T[];
  range: (item: T) => string;
  search: string;
  onSearch: (search: string) => void;
  onOpen: (id: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const modifier = primaryModifier();
  const label = t("搜索往期简报");
  const placeholder = t("搜索期号、标题或日期…");
  const matches = draft === null ? [] : filter(digests ?? [], draft);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("input, textarea, select"))) return;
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
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  };
  const submit = () => {
    if (draft === null || composing || digests === undefined) return;
    onSearch(draft.trim());
    close();
  };

  return <>
    <SearchTrigger ref={trigger} aria-label={label} query={search} onPress={() => setDraft(search)} onClear={() => { onSearch(""); trigger.current?.focus(); }} placeholder={placeholder} shortcut={[modifier, "K"]} />
    {draft !== null ? <CommandMenu isOpen isPending={digests === undefined || composing} aria-label={label} inputValue={draft} onInputChange={setDraft} onOpenChange={(open) => { if (!open && !composing) close(); }} onKeyDownCapture={(event) => {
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
    }}>
      <CommandMenuSearch label={label} placeholder={placeholder} clearLabel={t("清除搜索词")} inputRef={input} onClear={() => { setDraft(""); input.current?.focus(); }} onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)} />
      <div className="command-menu-body">
        {digests === undefined || !matches.length ? <p className="command-menu-status" role="status">{t(digests === undefined ? "正在读取简报…" : draft.trim() ? "没有找到匹配的简报" : "还没有往期简报")}</p> : null}
        <CommandMenuList aria-label={label} items={matches.slice(0, 8)} focusRequest={draft} onAction={(id) => { setDraft(null); onOpen(String(id)); }}>
          {(digest) => <CommandMenuItem id={digest.id} textValue={digest.title}>
            <BookIcon size={20} aria-hidden="true" />
            <div className="command-menu-item-copy">
              <CommandMenuLabel>{digest.title}</CommandMenuLabel>
              <CommandMenuDescription><span className="command-menu-host">{range(digest)}</span></CommandMenuDescription>
            </div>
            <span className="command-menu-kind">{t("内容简报")}</span>
          </CommandMenuItem>}
        </CommandMenuList>
      </div>
      <CommandMenuFooter>
        <CommandMenuKeyboardHints action={t("打开")} />
        <Button variant="contrast" size="sm" isDisabled={composing || digests === undefined} onPress={submit} aria-keyshortcuts="Meta+Enter Control+Enter">
          {tf("查看全部 {count} 条", { count: matches.length })}<KeyboardShortcut keys={[modifier, modifier === "⌘" ? "↵" : "Enter"]} aria-hidden="true" />
        </Button>
      </CommandMenuFooter>
    </CommandMenu> : null}
  </>;
}
