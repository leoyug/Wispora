import { RiArrowDownSLine } from "@remixicon/react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { BrandLogo } from "@/src/components/brand/BrandLogo";
import { Button } from "@/src/components/ui/Button";
import { KeyboardShortcut } from "@/src/components/ui/KeyboardShortcut";
import { CompactSearchField } from "@/src/components/ui/SearchField";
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
  const [query, setQuery] = useState("");
  const directoryRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const focusSearchOnOpen = useRef(false);
  const theme = useSyncExternalStore(subscribeThemePreference, getThemePreferenceSnapshot);
  const modifier = primaryModifier();
  const searchTerm = query.trim().toLocaleLowerCase();
  const visibleGroups = searchTerm ? groups.flatMap((group) => {
    const chapters = group.chapters.filter(({ id, title }) =>
      [t(title), title, id].some((value) => value.toLocaleLowerCase().includes(searchTerm)));
    return chapters.length ? [{ ...group, chapters }] : [];
  }) : groups;

  useLayoutEffect(() => {
    if (open && focusSearchOnOpen.current) {
      focusSearchOnOpen.current = false;
      searchRef.current?.focus({ preventScroll: true });
    }
    const nav = navRef.current;
    const current = nav?.querySelector('[aria-current="page"]');
    if (searchTerm || !nav || !current || !nav.clientHeight) return;
    const bounds = nav.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.top < bounds.top) nav.scrollTop += item.top - bounds.top;
    else if (item.bottom > bounds.bottom) nav.scrollTop += item.bottom - bounds.bottom;
  }, [activeChapter, open, searchTerm]);

  useEffect(() => {
    function onSearchShortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
          !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      if (document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      const search = searchRef.current;
      if (search?.offsetWidth) search.focus({ preventScroll: true });
      else {
        focusSearchOnOpen.current = true;
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onSearchShortcut);
    return () => window.removeEventListener("keydown", onSearchShortcut);
  }, []);

  useEffect(() => {
    if (!open) return;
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
  }, [open]);

  function selectChapter(id: string) {
    setOpen(false);
    setQuery("");
    const hash = `#design-system/${id}`;
    if (window.location.hash !== hash) {
      window.location.hash = hash;
      return;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    document.getElementById(`design-system/${id}`)?.focus({ preventScroll: true });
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
            <RiArrowDownSLine size={16} aria-hidden="true" />
          </Button>
        </div>
        <div className="design-system-directory-search">
          <CompactSearchField
            aria-label={t("搜索章节")}
            placeholder={t("搜索章节")}
            inputRef={searchRef}
            value={query}
            onChange={(value) => {
              setQuery(value);
              if (navRef.current) navRef.current.scrollTop = 0;
            }}
            onSubmit={() => {
              const first = visibleGroups[0]?.chapters[0];
              if (searchTerm && first) selectChapter(first.id);
            }}
          />
          {!query && <KeyboardShortcut className="design-system-search-shortcut" keys={[modifier, "K"]} aria-hidden="true" />}
        </div>
      </div>
      <nav ref={navRef} className="design-system-chapter-panel" id="design-system-chapters" aria-label={t("目录")}>
        {visibleGroups.map((group) => (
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
        {visibleGroups.length === 0 && <p className="design-system-search-empty" role="status">{t("没有匹配的章节")}</p>}
      </nav>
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
    </aside>
  );
}
