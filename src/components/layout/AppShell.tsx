import { createPortal } from "react-dom";
import { SlidingHighlight } from "@/src/components/ui/SlidingHighlight";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import {Sidebar} from "kubai-icons-react/line"
import {OverlayScrollbar} from "../ui/OverlayScrollbar"
import { sidebarCssVariables } from "@/src/design-system/sidebar";
import {
  FolderIcon,
  GlobeIcon,
  ChevronRightIcon, PlusIcon,
  ArrowLeftIcon,
  BookIcon,
  FileIcon,
  LayersIcon,
  MenuIcon,
  NewspaperIcon,
  UserCheckIcon,
  SettingsIcon,
  StarIcon,
} from "@/src/components/ui/icons";
import { createContext,useContext,useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { isUnreadArticle, type LibraryItem, type LibraryScope, type SavedItemKind } from "@/src/domain/inspiration";
import {
  SIDEBAR_WIDTH_DEFAULT,
  getSidebarPreferencesSnapshot,
  saveSidebarPreferences,
  SIDEBAR_WIDTH_COLLAPSED,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  normalizeSidebarWidth,
} from "@/src/lib/sidebarPreferences";
import { SidebarNavItem } from "./SidebarNavItem";
import { Button } from "@/src/components/ui/Button";
import { PopoverDialog } from "@/src/components/ui/Menu";
import { BrandLogo } from "@/src/components/brand/BrandLogo";

import { useAppLanguage } from "@/src/i18n/useLanguage";
import { t, tf } from "@/src/i18n/ui";

export type LibraryDestination = "results" | "library" | "read-later" | "collections" | "digests";

interface AppShellProps {
  items: LibraryItem[];
  activeScope: LibraryScope;
  destination?: LibraryDestination;
  pinnedNavigation?: (compact: boolean, close?: () => void) => ReactNode;
  pinActive?: boolean;
  collectionCount?: number;
  digestCount?: number;
  hasNewDigest?: boolean;
  backupDue?: boolean;
  onScopeChange?: (scope: LibraryScope) => void;
  onOpenReadLater?: () => void;
  onOpenCollections?: () => void;
  onOpenDigests?: () => void;
  onOpenSettings?: () => void;
  settingsNavigation?: (compact: boolean, onNavigate?: () => void) => ReactNode;
  search?: ReactNode;
  onCreateCollection?: () => void;
  children: ReactNode;
}

const kindItems: Array<{ id: SavedItemKind; label: string; icon: ReactNode }> = [
  { id: "website", label: "网站", icon: <GlobeIcon size={20} aria-hidden="true" /> },
  { id: "article", label: "文章", icon: <FileIcon size={20} aria-hidden="true" /> },
  { id: "follow", label: "关注源", icon: <UserCheckIcon size={20} aria-hidden="true" /> },
];
const SidebarSearchContext = createContext<{
  host: HTMLDivElement | null;
  closeDrawer?: () => void;
}>({ host: null });

export function SidebarSearch({ children }: { children: ReactNode }) {
  const { host, closeDrawer } = useContext(SidebarSearchContext);
  return host ? createPortal(<div onClick={closeDrawer}>{children}</div>, host) : null;
}

const ToggleContext=createContext({ toggle: () => {}, collapsed: false })
export function CompactSearch({children}: {children: ReactNode}) {
  return useContext(ToggleContext).collapsed ? <div className="compact-search">{children}</div> : null;
}
export function SidebarToggle({inside = false}: {inside?:boolean}){
 const {toggle, collapsed}=useContext(ToggleContext)
 if (inside === collapsed) return null;
 return <Button variant="ghost" size="icon" className="sidebar-toggle" aria-label={t(collapsed ? "展开侧栏" : "收起侧栏")} aria-expanded={!collapsed} onPress={toggle}><Sidebar strokeWidth={1.75} aria-hidden="true" trigger="none" focusable="false" size={20}/></Button>
}
export function AppShell({ search, onCreateCollection, items, activeScope, destination = "library", pinnedNavigation, pinActive, collectionCount = 0, digestCount, hasNewDigest, backupDue, onScopeChange, onOpenReadLater, onOpenCollections, onOpenDigests, onOpenSettings, settingsNavigation, children }: AppShellProps) {
  const [isViewportNarrow, setIsViewportNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 760px)").matches);
  const [isMobileNavigation, setIsMobileNavigation] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 520px)").matches);
  const [{ width: sidebarWidth, collapsed: isSidebarCollapsed }, setSidebarPreferences] = useState(()=>settingsNavigation?{width:SIDEBAR_WIDTH_DEFAULT,collapsed:false}:getSidebarPreferencesSnapshot());
  const [isSidebarResizing, setIsSidebarResizing] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const navigationRef = useRef<HTMLElement>(null);
  const sidebarResizeRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const mobile = window.matchMedia("(max-width: 520px)");
    const sync = () => {
      setIsViewportNarrow(media.matches);
      setIsMobileNavigation(mobile.matches);
    };
    sync();
    media.addEventListener("change", sync);
    mobile.addEventListener("change", sync);
    return () => {
      media.removeEventListener("change", sync);
      mobile.removeEventListener("change", sync);
    };
  }, []);

  const [searchHost, setSearchHost] = useState<HTMLDivElement | null>(null);
  const [drawer, setDrawer] = useState(false);
  const narrow = isViewportNarrow && !settingsNavigation;
  const shellRef = useRef<HTMLDivElement>(null);
  const focusToggle = () => requestAnimationFrame(() =>
    shellRef.current?.querySelector<HTMLButtonElement>(".sidebar-toggle")?.focus({preventScroll:true}));
  useEffect(() => {
    if (!narrow) setDrawer(false);
    if (!drawer || !narrow) return;
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector('[role="dialog"],[role="menu"]')) return;
      setDrawer(false);
      focusToggle();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [drawer, narrow]);
  const lastOpen=useRef<number>(SIDEBAR_WIDTH_DEFAULT)
  function toggle(){
    if (narrow) setDrawer(!drawer);
    else {
      if (!isSidebarCollapsed) lastOpen.current = sidebarWidth;
      persistSidebarWidth(applySidebarWidth(isSidebarCollapsed ? lastOpen.current : SIDEBAR_WIDTH_COLLAPSED));
    }
    if (narrow || document.activeElement?.matches(":focus-visible")) focusToggle();
  }

  const applySidebarWidth = (width: number, snapToDefault = false) => {
    const nextWidth = normalizeSidebarWidth(width, snapToDefault);
    setSidebarPreferences({ width: nextWidth, collapsed: nextWidth === SIDEBAR_WIDTH_COLLAPSED });
    return nextWidth;
  };

  const persistSidebarWidth = (width: number) => {
    void saveSidebarPreferences({ width, collapsed: width === SIDEBAR_WIDTH_COLLAPSED });
  };

  const handleSidebarResizePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (isViewportNarrow) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    sidebarResizeRef.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: isSidebarCollapsed ? SIDEBAR_WIDTH_COLLAPSED : sidebarWidth };
    setIsSidebarResizing(true);
  };

  const handleSidebarResizePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = sidebarResizeRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    applySidebarWidth(Math.max(SIDEBAR_WIDTH_MIN, drag.startWidth + event.clientX - drag.startX));
  };

  const stopSidebarResize = (event: PointerEvent<HTMLDivElement>) => {
    const drag = sidebarResizeRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const nextWidth = applySidebarWidth(Math.max(SIDEBAR_WIDTH_MIN, drag.startWidth + event.clientX - drag.startX), true);
    persistSidebarWidth(nextWidth);
    sidebarResizeRef.current = null;
    setIsSidebarResizing(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const handleSidebarResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 32 : 8;
    const currentWidth = sidebarWidth;
    let nextWidth: number | undefined;
    if (event.key === "Home") nextWidth = SIDEBAR_WIDTH_MIN;
    if (event.key === "End") nextWidth = SIDEBAR_WIDTH_MAX;
    if (event.key === "ArrowLeft") nextWidth = Math.max(SIDEBAR_WIDTH_MIN, currentWidth - step);
    if (event.key === "ArrowRight") nextWidth = currentWidth + step;
    if (nextWidth === undefined) return;
    event.preventDefault();
    const resolvedWidth = applySidebarWidth(nextWidth);
    persistSidebarWidth(resolvedWidth);

  };

  const hidden = narrow ? !drawer : isSidebarCollapsed && !settingsNavigation;
  const expandedWidth = isSidebarCollapsed ? lastOpen.current : sidebarWidth;
  const closeDrawer = narrow ? () => {
    setDrawer(false);
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) shellRef.current?.querySelector<HTMLButtonElement>("main .sidebar-toggle")?.focus();
    });
  } : undefined;
  const isCompactSidebar = isViewportNarrow;
  const language = useAppLanguage();
  const brandButton = <Button type="button" variant="ghost" className="brand" aria-label={`Wispora · ${t("返回首页")}`} onPress={() => { closeDrawer?.(); window.location.hash = ""; onScopeChange?.("all"); }}><BrandLogo className="brand-wordmark" decorative /><BrandLogo variant="mark" className="brand-mark" decorative /></Button>;

  const renderNavigation = (compact: boolean, close?: () => void) => {
    if (settingsNavigation) return settingsNavigation(compact, close);
    return <LibraryNavigation {...{items, activeScope, destination, pinnedNavigation, pinActive, collectionCount, onScopeChange,
      onOpenReadLater, onOpenCollections, onCreateCollection, close}} />;
  };
  const renderBottom = (compact: boolean, close?: () => void) => settingsNavigation
    ? <SidebarNavItem icon={<ArrowLeftIcon size={20} aria-hidden="true" />} label={t("返回")} onPress={() => { close?.(); window.location.hash = ""; }} tooltip={compact ? t("返回") : undefined} />
    : <>
        <SidebarNavItem className="digest-nav-item" icon={<NewspaperIcon size={20} aria-hidden="true" />} label={language === "en-US" && expandedWidth < 208 ? t("简报") : t("内容简报")} count={hasNewDigest ? undefined : digestCount} status={hasNewDigest ? t("有新简报") : undefined} isActive={destination === "digests"} onPress={() => {close?.(); onOpenDigests?.();}} tooltip={compact ? t("内容简报") : undefined} />
    <SidebarNavItem icon={<SettingsIcon size={20} aria-hidden="true" />} label={t("设置")} status={backupDue ? t("收藏库有变化，建议备份。") : undefined} onPress={() => { close?.(); onOpenSettings?.(); }} tooltip={compact ? t("设置") : undefined} /></>;

  return (
    <div ref={shellRef} className={`app-shell ${settingsNavigation ? "is-settings" : "library-shell"} ${hidden ? "is-sidebar-hidden" : ""} ${isSidebarResizing ? "is-sidebar-resizing" : ""}`} style={{ ...sidebarCssVariables, "--sidebar-width": `${expandedWidth}px` } as CSSProperties}>
      {narrow && drawer && <div className="sidebar-scrim" onClick={toggle} />}
      <aside className="sidebar" inert={hidden}>
        <div className="sidebar-resize-handle" role="separator" tabIndex={isViewportNarrow ? -1 : 0} aria-orientation="vertical" aria-label={t("调整侧边栏宽度")} aria-valuemin={SIDEBAR_WIDTH_MIN} aria-valuemax={SIDEBAR_WIDTH_MAX} aria-valuenow={expandedWidth} aria-valuetext={isSidebarCollapsed ? t("已最小化") : tf("{count} 像素", { count: sidebarWidth })} onPointerDown={handleSidebarResizePointerDown} onPointerMove={handleSidebarResizePointerMove} onPointerUp={stopSidebarResize} onPointerCancel={stopSidebarResize} onKeyDown={handleSidebarResizeKeyDown} />
        {settingsNavigation ? <h2 className="settings-sidebar-title">{t("设置")}</h2> : <>
          <div className="sidebar-brand">{brandButton}<ToggleContext.Provider value={{toggle, collapsed:hidden}}><SidebarToggle inside/></ToggleContext.Provider></div>
          {destination === "digests" ? (
            <div className="sidebar-search" ref={hidden ? null : setSearchHost} />
          ) : (
            <div className="sidebar-search" onClick={closeDrawer}>{!hidden && search}</div>
          )}
        </>}
        <div className="sidebar-navigation-wrap">
        <nav ref={navigationRef} aria-label={t(settingsNavigation ? "设置导航" : "收藏库导航")} className="sidebar-navigation sliding-nav">
          <SlidingHighlight selector=".nav-item:not([data-pin] > .nav-item), [data-pin]" />
          {renderNavigation(!!settingsNavigation && isCompactSidebar,closeDrawer)}
        </nav>
        </div>
        <div className="sidebar-bottom">
          {renderBottom(!!settingsNavigation && isCompactSidebar,closeDrawer)}
        </div>
        {settingsNavigation && isMobileNavigation ? <PopoverDialog
          label={t("设置导航")}
          className="mobile-navigation-popover"
          trigger={<Button variant="ghost" className="mobile-navigation-trigger"><MenuIcon size={20} aria-hidden="true" />{t("导航")}</Button>}
        >{(close) => <>
          <ScrollArea orientation="vertical" viewportProps={{ role: "navigation", className: "mobile-navigation-list sliding-nav", "aria-label": t("设置导航") }}><SlidingHighlight selector=".nav-item:not([data-pin] > .nav-item), [data-pin]" />{renderNavigation(false, close)}</ScrollArea>
          <div className="mobile-navigation-bottom">{renderBottom(false, close)}</div>
        </>}</PopoverDialog> : null}
      </aside>
      <main inert={narrow && drawer} ref={mainRef} className="main-content"><ToggleContext.Provider value={{toggle, collapsed: hidden}}>
        <SidebarSearchContext.Provider value={{ host: searchHost, closeDrawer }}>
          {children}
        </SidebarSearchContext.Provider>
      </ToggleContext.Provider></main>
      <OverlayScrollbar viewport={navigationRef}/>
      <OverlayScrollbar viewport={mainRef} main/>
    </div>
  );
}

export function LibraryNavigation({
  items, activeScope, destination = "library", pinnedNavigation, pinActive, collectionCount = 0,
  onScopeChange, onOpenReadLater, onOpenCollections, onCreateCollection, close,
}: Omit<AppShellProps, "children"> & { close?: () => void }) {
  const pins = pinnedNavigation?.(false, close);
  const overview = destination === "collections" && !pinActive;
  const [folded, setFolded] = useState(false);
  const activeItems = items.filter((item) => !item.archivedAt);
  const countForScope = (scope: LibraryScope) => scope === "all"
    ? activeItems.length
    : scope === "favorites"
      ? activeItems.filter((item) => item.isFavorite).length
      : activeItems.filter((item) => item.kind === scope).length;
  const readLaterCountValue = items.filter((item) => !item.archivedAt && isUnreadArticle(item)).length;
    const navigate = (action?: () => void) => { close?.(); action?.(); };
    const renderScope = (scope: LibraryScope, label: string, icon: ReactNode) => <SidebarNavItem icon={icon} label={label} count={countForScope(scope)} isActive={destination === "library" && activeScope === scope} onPress={() => navigate(() => onScopeChange?.(scope))} />;
    return <>
      <section><div className="nav-list">
        {renderScope("all", t("全部"), <LayersIcon size={20} aria-hidden="true" />)}
        {renderScope("favorites", t("星标"), <StarIcon size={20} aria-hidden="true" />)}
        <SidebarNavItem icon={<BookIcon size={20} aria-hidden="true" />} label={t("稍后阅读")} count={readLaterCountValue} isActive={destination === "read-later"} onPress={() => navigate(onOpenReadLater)} />
        <SidebarNavItem className="collections-nav-item" icon={<FolderIcon size={20} aria-hidden="true" />} label={t("灵感集")} count={collectionCount} isActive={overview} onPress={() => navigate(onOpenCollections)} />
      </div></section>
      <section><p className="nav-label">{t("内容类型")}</p><div className="nav-list">
        {kindItems.map(({ id, label, icon }) => <span className="nav-entry" key={id}>{renderScope(id, t(label), icon)}</span>)}
      </div></section>
      {pins && <section>
        <div className="nav-label collection-heading">
          <Button variant="ghost" className="rail-fold" aria-expanded={!folded} aria-controls="sidebar-pins" onPress={()=>setFolded(!folded)}>
            {t("已固定")}<ChevronRightIcon size={14} aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" className="rail-add" aria-label={t("新建灵感集")} onPress={()=>{setFolded(false);navigate(onCreateCollection);}}>
            <PlusIcon size={16} aria-hidden="true" />
          </Button>
        </div>
        <div id="sidebar-pins" inert={folded}><div>{pins}</div></div>
      </section>}
    </>;
}
