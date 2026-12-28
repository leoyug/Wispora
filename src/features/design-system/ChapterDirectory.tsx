import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { OverlayScrollbar } from "@/src/components/ui/OverlayScrollbar";
import { ArrowRightIcon, ChevronDownIcon } from "@/src/components/ui/icons";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { BrandLogo } from "@/src/components/brand/BrandLogo";
import { Button } from "@/src/components/ui/Button";
import { CommandMenu, CommandMenuFooter, CommandMenuItem, CommandMenuKeyboardHints, CommandMenuLabel, CommandMenuList, CommandMenuSearch, CommandMenuSection } from "@/src/components/ui/CommandMenu";
import { SearchTrigger } from "@/src/components/ui/SearchTrigger";
import { ToggleGroup, ToggleGroupItem } from "@/src/components/ui/ToggleGroup";
import { t } from "@/src/i18n/ui";
import { primaryModifier } from "@/src/lib/platform";
import { getThemePreferenceSnapshot, setThemePreference, subscribeThemePreference } from "@/src/lib/themePreferences";

interface ChapterGroup {
  title: string;
  chapters: ReadonlyArray<{ id: string; title: string }>;
}

export function ChapterDirectory({ groups, activeChapter, onBack }: {
  groups: ReadonlyArray<ChapterGroup>;
  activeChapter: string;
  onBack: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const directoryRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const activeResultId = useRef<string>(null);
  const theme = useSyncExternalStore(subscribeThemePreference, getThemePreferenceSnapshot);
  const modifier = primaryModifier();
  const searchTerm = query.trim().toLocaleLowerCase();
  const visibleGroups = searchTerm ? groups.flatMap((group) => {
    const chapters = group.chapters.filter(({ id, title }) =>
      [t(title), title, id].some((value) => value.toLocaleLowerCase().includes(searchTerm)));
    return chapters.length ? [{ ...group, chapters }] : [];
  }) : groups;

  useLayoutEffect(() => {
    const nav = navRef.current;
    const current = nav?.querySelector('[aria-current="page"]');
    if (!nav || !current || !nav.clientHeight) return;
    const bounds = nav.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.top < bounds.top) nav.scrollTop += item.top - bounds.top;
    else if (item.bottom > bounds.bottom) nav.scrollTop += item.bottom - bounds.bottom;
  }, [activeChapter, open]);

  useEffect(() => {
    function onSearchShortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
          !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      if (document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      setSearchOpen(true);
    }
    window.addEventListener("keydown", onSearchShortcut);
    return () => window.removeEventListener("keydown", onSearchShortcut);
  }, []);

  useEffect(() => {
    if (!open || searchOpen) return;
    function onOutsidePress(event: PointerEvent) {
      if (event.target instanceof Node && !directoryRef.current?.contains(event.target)) setOpen(false);
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (directoryRef.current?.contains(document.activeElement)) triggerRef.current?.focus({ preventScroll: true });
      setOpen(false);
    }
    document.addEventListener("pointerdown", onOutsidePress);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onOutsidePress);
      document.removeEventListener("keydown", onEscape);
    };
  }, [open, searchOpen]);

  function closeSearch() {
    setSearchOpen(false);
    activeResultId.current = null;
    setQuery("");
    requestAnimationFrame(() => searchTriggerRef.current?.focus({ preventScroll: true }));
  }

  function selectChapter(id: string) {
    setOpen(false);
    setSearchOpen(false);
    setQuery("");
    const hash = `#design-system/${id}`;
    if (window.location.hash !== hash) {
      window.location.hash = hash;
      return;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() => document.getElementById(`design-system/${id}`)?.focus({ preventScroll: true }));
  }

  function navigate(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    selectChapter(id);
  }

  return (
    <aside className="design-system-directory" ref={directoryRef} data-open={open || undefined}>
      <div className="design-system-directory-top">
        <div className="design-system-directory-toolbar">
          <h1 className="design-system-brand-title">
            <a className="design-system-brand-link" href="#design-system/brand" onClick={(event) => navigate(event, "brand")}>
              <BrandLogo className="brand-wordmark" />
              <span>{t("设计系统")}</span>
            </a>
          </h1>
          <Button ref={triggerRef} variant="secondary" className="design-system-directory-trigger"
            aria-expanded={open} aria-controls="design-system-chapters" onPress={() => setOpen((value) => !value)}>
            {t("目录")}
            <ChevronDownIcon size={16} aria-hidden="true" />
          </Button>
        </div>
        <div className="design-system-directory-search">
          <SearchTrigger ref={searchTriggerRef} query="" placeholder={t("搜索章节")} aria-label={t("搜索章节")}
            shortcut={[modifier, "K"]} onPress={() => setSearchOpen(true)} />
        </div>
      </div>
      <nav ref={navRef} className="design-system-chapter-panel" id="design-system-chapters" aria-label={t("目录")}>
        {groups.map((group) => (
          <div className="design-system-chapter-group" key={group.title}>
            <p className="nav-label">{t(group.title)}</p>
            <ul>
              {group.chapters.map(({ id, title }) => (
                <li key={id}>
                  <a href={`#design-system/${id}`} aria-current={activeChapter === id ? "page" : undefined}
                    onClick={(event) => navigate(event, id)}>
                    {t(title)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <OverlayScrollbar viewport={navRef} />
      <div className="design-system-directory-footer">
        <div className="design-system-theme">
          <ToggleGroup label={t("主题")} selectionMode="single" disallowEmptySelection selectedKeys={[theme]}
            onSelectionChange={(keys) => {
              const next = [...keys][0];
              if (next === "system" || next === "light" || next === "dark") void setThemePreference(next);
            }}>
            <ToggleGroupItem id="system">{t("系统")}</ToggleGroupItem>
            <ToggleGroupItem id="light">{t("浅色")}</ToggleGroupItem>
            <ToggleGroupItem id="dark">{t("深色")}</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <Button variant="secondary" className="design-system-open" onPress={onBack}>{t("打开 Wispora")}</Button>
      </div>
      {searchOpen ? <CommandMenu isOpen inputValue={query} onInputChange={(value) => {
        activeResultId.current = null;
        setQuery(value);
      }} onKeyDownCapture={(event) => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closeSearch();
          return;
        }
        if (event.key !== "Enter" || event.target !== searchRef.current) return;
        const chapters = visibleGroups.flatMap((group) => group.chapters);
        const chapter = chapters.find(({ id }) => id === activeResultId.current) ?? chapters[0];
        event.preventDefault();
        event.stopPropagation();
        if (chapter) selectChapter(chapter.id);
      }}
        aria-label={t("搜索章节")} onOpenChange={(isOpen) => { if (!isOpen) closeSearch(); }}>
        <CommandMenuSearch inputRef={searchRef} label={t("搜索章节")} placeholder={t("搜索章节…")}
          clearLabel={t("清除搜索词")} onClear={() => { activeResultId.current = null; setQuery(""); searchRef.current?.focus(); }} />
        <ScrollArea orientation="vertical" viewportProps={{ className: "command-menu-body design-system-command-body" }}>
          {visibleGroups.length ? (
            <CommandMenuList className="design-system-command-list" aria-label={t("目录")} focusRequest={searchTerm} onActiveChange={(id) => { activeResultId.current = id; }} onAction={(key) => selectChapter(String(key))}>
              {visibleGroups.map((group) => (
                <CommandMenuSection key={group.title} label={t(group.title)} items={group.chapters}>
                  {({ id, title }) => <CommandMenuItem id={id} textValue={t(title)}>
                    <ArrowRightIcon size={18} aria-hidden="true" />
                    <CommandMenuLabel>{t(title)}</CommandMenuLabel>
                  </CommandMenuItem>}
                </CommandMenuSection>
              ))}
            </CommandMenuList>
          ) : <div className="command-menu-empty" role="status"><p>{t("没有匹配的章节")}</p></div>}
        </ScrollArea>
        <CommandMenuFooter className="design-system-command-footer">
          <CommandMenuKeyboardHints action={t("打开")} />
          <BrandLogo className="design-system-command-brand" />
        </CommandMenuFooter>
      </CommandMenu> : null}
    </aside>
  );
}
