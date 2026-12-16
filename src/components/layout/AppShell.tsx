import { sidebarCssVariables } from "@/src/design-system/sidebar";
import { RiArrowLeftLine, RiArchiveStackLine, RiArticleLine, RiBookLine, RiBookmark3Line, RiFolder3Line, RiInbox2Line, RiMenuLine, RiNewspaperLine, RiSettingsLine, RiUserFollowLine, RiWindowLine } from "@remixicon/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { isSavedItemProcessed, isUnreadArticle, type LibraryItem, type LibraryScope, type SavedItemKind } from "@/src/domain/inspiration";
import {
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
import { Tooltip } from "@/src/components/ui/Tooltip";
import { t, tf } from "@/src/i18n/ui";

export type LibraryDestination = "library" | "read-later" | "collections" | "digests";

interface AppShellProps {
  items: LibraryItem[];
  activeScope: LibraryScope;
  destination?: LibraryDestination;
  pinnedNavigation?: (compact: boolean, close?: () => void) => ReactNode;
  pinActive?: boolean;
  collectionCount?: number;
  hasNewDigest?: boolean;
  backupDue?: boolean;
  onScopeChange?: (scope: LibraryScope) => void;
  onOpenReadLater?: () => void;
  onOpenCollections?: () => void;
  onOpenDigests?: () => void;
  onOpenSettings?: () => void;
  settingsNavigation?: (compact: boolean, onNavigate?: () => void) => ReactNode;
  children: ReactNode;
}

const kindItems: Array<{ id: SavedItemKind; label: string; icon: ReactNode }> = [
  { id: "website", label: "网站", icon: <RiWindowLine size={17} aria-hidden="true" /> },
  { id: "article", label: "文章", icon: <RiArticleLine size={17} aria-hidden="true" /> },
  { id: "follow", label: "关注源", icon: <RiUserFollowLine size={17} aria-hidden="true" /> },
];
export function AppShell({ items, activeScope, destination = "library", pinnedNavigation, pinActive, collectionCount = 0, hasNewDigest, backupDue, onScopeChange, onOpenReadLater, onOpenCollections, onOpenDigests, onOpenSettings, settingsNavigation, children }: AppShellProps) {
  const [isViewportNarrow, setIsViewportNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 760px)").matches);
  const [isMobileNavigation, setIsMobileNavigation] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 520px)").matches);
  const [{ width: sidebarWidth, collapsed: isSidebarCollapsed }, setSidebarPreferences] = useState(getSidebarPreferencesSnapshot);
  const [isSidebarResizing, setIsSidebarResizing] = useState(false);
  const navigationRef = useRef<HTMLElement>(null);
  const scrollbarDragRef = useRef<{ pointerId: number; offset: number } | null>(null);
  const sidebarResizeRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
  const [sidebarScrollbar, setSidebarScrollbar] = useState({ isVisible: false, top: 0, height: 72 });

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

  const syncSidebarScrollbar = () => {
    const navigation = navigationRef.current;
    if (!navigation) return;
    const trackHeight = Math.max(0, navigation.clientHeight - 12);
    const maxScroll = navigation.scrollHeight - navigation.clientHeight;
    const isVisible = maxScroll > 1 && trackHeight > 0;
    const height = Math.min(trackHeight, Math.max(32, trackHeight * (navigation.clientHeight / navigation.scrollHeight)));
    const top = isVisible && maxScroll > 0 ? (navigation.scrollTop / maxScroll) * (trackHeight - height) : 0;
    setSidebarScrollbar((current) => current.isVisible === isVisible && current.top === top && current.height === height ? current : { isVisible, top, height });
  };

  useLayoutEffect(() => {
    const navigation = navigationRef.current;
    if (!navigation) return;
    const frame = requestAnimationFrame(syncSidebarScrollbar);
    const completionFrame = window.setTimeout(syncSidebarScrollbar, 260);
    const observer = new ResizeObserver(syncSidebarScrollbar);
    observer.observe(navigation);
    navigation.addEventListener("scroll", syncSidebarScrollbar, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(completionFrame);
      observer.disconnect();
      navigation.removeEventListener("scroll", syncSidebarScrollbar);
    };
  }, [destination, collectionCount, items.length]);

  const moveSidebarScrollbar = (clientY: number, offset: number, track: HTMLDivElement) => {
    const navigation = navigationRef.current;
    if (!navigation) return;
    const trackBounds = track.getBoundingClientRect();
    const availableDistance = Math.max(0, trackBounds.height - sidebarScrollbar.height);
    const nextTop = Math.min(availableDistance, Math.max(0, clientY - trackBounds.top - offset));
    const maxScroll = navigation.scrollHeight - navigation.clientHeight;
    navigation.scrollTop = availableDistance > 0 ? (nextTop / availableDistance) * maxScroll : 0;
  };

  const handleScrollbarPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const isThumb = event.target instanceof HTMLElement && event.target.classList.contains("sidebar-scrollbar-thumb");
    const offset = isThumb ? event.clientY - event.currentTarget.getBoundingClientRect().top - sidebarScrollbar.top : sidebarScrollbar.height / 2;
    scrollbarDragRef.current = { pointerId: event.pointerId, offset };
    event.currentTarget.setPointerCapture(event.pointerId);
    moveSidebarScrollbar(event.clientY, offset, event.currentTarget);
  };

  const handleScrollbarPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = scrollbarDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    moveSidebarScrollbar(event.clientY, drag.offset, event.currentTarget);
  };

  const stopScrollbarDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (scrollbarDragRef.current?.pointerId === event.pointerId) scrollbarDragRef.current = null;
  };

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
    applySidebarWidth(drag.startWidth + event.clientX - drag.startX);
  };

  const stopSidebarResize = (event: PointerEvent<HTMLDivElement>) => {
    const drag = sidebarResizeRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const nextWidth = applySidebarWidth(drag.startWidth + event.clientX - drag.startX, true);
    persistSidebarWidth(nextWidth);
    sidebarResizeRef.current = null;
    setIsSidebarResizing(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const handleSidebarResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 32 : 8;
    const currentWidth = isSidebarCollapsed ? SIDEBAR_WIDTH_COLLAPSED : sidebarWidth;
    let nextWidth: number | undefined;
    if (event.key === "Home") nextWidth = SIDEBAR_WIDTH_COLLAPSED;
    if (event.key === "End") nextWidth = SIDEBAR_WIDTH_MAX;
    if (event.key === "ArrowLeft") nextWidth = currentWidth === SIDEBAR_WIDTH_COLLAPSED ? SIDEBAR_WIDTH_COLLAPSED : currentWidth - step;
    if (event.key === "ArrowRight") nextWidth = currentWidth === SIDEBAR_WIDTH_COLLAPSED ? SIDEBAR_WIDTH_MIN : currentWidth + step;
    if (nextWidth === undefined) return;
    event.preventDefault();
    const resolvedWidth = applySidebarWidth(nextWidth);
    persistSidebarWidth(resolvedWidth);
  };

  const isCompactSidebar = isSidebarCollapsed || isViewportNarrow;
  const activeItems = items.filter((item) => !item.archivedAt);
  const countForScope = (scope: LibraryScope) => scope === "all"
    ? activeItems.length
    : scope === "favorites"
      ? activeItems.filter((item) => item.isFavorite).length
      : scope === "unprocessed"
        ? activeItems.filter((item) => !isSavedItemProcessed(item)).length
        : activeItems.filter((item) => item.kind === scope).length;
  const readLaterCountValue = items.filter((item) => !item.archivedAt && isUnreadArticle(item)).length;
  const brandButton = <Button type="button" variant="ghost" className="brand" aria-label={`Wispora · ${t("返回首页")}`} onPress={() => { window.location.hash = ""; }}><BrandLogo className="brand-wordmark" decorative /><BrandLogo variant="mark" className="brand-mark" decorative /></Button>;

  const renderNavigation = (compact: boolean, close?: () => void) => {
    const navigate = (action?: () => void) => { close?.(); action?.(); };
    const renderScope = (scope: LibraryScope, label: string, icon: ReactNode) => <SidebarNavItem icon={icon} label={label} count={countForScope(scope)} isActive={destination === "library" && activeScope === scope} onPress={() => navigate(() => onScopeChange?.(scope))} tooltip={compact ? label : undefined} />;
    return settingsNavigation ? settingsNavigation(compact, close) : <>
      <section className="library-nav-section"><p className="nav-label">{t("收藏库")}</p><div className="nav-list">
        {renderScope("all", t("全部"), <RiInbox2Line size={17} aria-hidden="true" />)}
        {renderScope("unprocessed", t("未处理"), <RiArchiveStackLine size={17} aria-hidden="true" />)}
        {renderScope("favorites", t("星标"), <RiBookmark3Line size={17} aria-hidden="true" />)}
        <SidebarNavItem icon={<RiBookLine size={17} aria-hidden="true" />} label={t("稍后阅读")} count={readLaterCountValue} isActive={destination === "read-later"} onPress={() => navigate(onOpenReadLater)} tooltip={compact ? t("稍后阅读") : undefined} />
        <SidebarNavItem className="collections-nav-item" icon={<RiFolder3Line size={17} aria-hidden="true" />} label={t("灵感集")} count={collectionCount} isActive={destination === "collections" && !pinActive} onPress={() => navigate(onOpenCollections)} tooltip={compact ? t("灵感集") : undefined} />
        <SidebarNavItem className="digest-nav-item" icon={<RiNewspaperLine size={17} aria-hidden="true" />} label={t("内容简报")} status={hasNewDigest ? t("有新简报") : undefined} isActive={destination === "digests"} onPress={() => navigate(onOpenDigests)} tooltip={compact ? t("内容简报") : undefined} />
      </div></section>
      <section><p className="nav-label">{t("内容类型")}</p><div className="nav-list">{kindItems.map(({ id, label, icon }) => <span className="nav-entry" key={id}>{renderScope(id, t(label), icon)}</span>)}</div></section>
      {pinnedNavigation?.(compact, close)}
    </>;
  };
  const renderBottom = (compact: boolean, close?: () => void) => settingsNavigation
    ? <SidebarNavItem icon={<RiArrowLeftLine size={17} aria-hidden="true" />} label={t("返回")} onPress={() => { close?.(); window.location.hash = ""; }} tooltip={compact ? t("返回") : undefined} />
    : <SidebarNavItem icon={<RiSettingsLine size={17} aria-hidden="true" />} label={t("设置")} status={backupDue ? t("收藏库有变化，建议备份。") : undefined} onPress={() => { close?.(); onOpenSettings?.(); }} tooltip={compact ? t("设置") : undefined} />;

  return (
    <div className={`app-shell ${settingsNavigation ? "is-settings" : ""} ${isSidebarCollapsed ? "is-sidebar-collapsed" : ""} ${isSidebarResizing ? "is-sidebar-resizing" : ""}`} style={{ ...sidebarCssVariables, "--sidebar-width": `${sidebarWidth}px` } as CSSProperties}>
      <aside className="sidebar">
        <div className="sidebar-resize-handle" role="separator" tabIndex={isViewportNarrow ? -1 : 0} aria-orientation="vertical" aria-label={t("调整侧边栏宽度")} aria-valuemin={SIDEBAR_WIDTH_COLLAPSED} aria-valuemax={SIDEBAR_WIDTH_MAX} aria-valuenow={sidebarWidth} aria-valuetext={isSidebarCollapsed ? t("已最小化") : tf("{count} 像素", { count: sidebarWidth })} onPointerDown={handleSidebarResizePointerDown} onPointerMove={handleSidebarResizePointerMove} onPointerUp={stopSidebarResize} onPointerCancel={stopSidebarResize} onKeyDown={handleSidebarResizeKeyDown} />
        {isCompactSidebar && !isMobileNavigation ? <Tooltip content={t("返回首页")} placement="right" offset={10} className="sidebar-tooltip-bubble">{brandButton}</Tooltip> : brandButton}
        <div className="sidebar-navigation-wrap">
        <nav ref={navigationRef} aria-label={t(settingsNavigation ? "设置导航" : "收藏库导航")} className="sidebar-navigation">
          {renderNavigation(isCompactSidebar)}
        </nav>
        {sidebarScrollbar.isVisible ? <div className="sidebar-scrollbar" aria-hidden="true" onPointerDown={handleScrollbarPointerDown} onPointerMove={handleScrollbarPointerMove} onPointerUp={stopScrollbarDrag} onPointerCancel={stopScrollbarDrag}><div className="sidebar-scrollbar-thumb" style={{ height: sidebarScrollbar.height, transform: `translateY(${sidebarScrollbar.top}px)` }} /></div> : null}
        </div>
        <div className="sidebar-bottom">
          {renderBottom(isCompactSidebar)}
        </div>
        {isMobileNavigation ? <PopoverDialog
          label={t(settingsNavigation ? "设置导航" : "收藏库导航")}
          className="mobile-navigation-popover"
          trigger={<Button variant="ghost" className="mobile-navigation-trigger"><RiMenuLine size={18} aria-hidden="true" />{t("导航")}</Button>}
        >{(close) => <>
          <nav className="mobile-navigation-list" aria-label={t(settingsNavigation ? "设置导航" : "收藏库导航")}>{renderNavigation(false, close)}</nav>
          <div className="mobile-navigation-bottom">{renderBottom(false, close)}</div>
        </>}</PopoverDialog> : null}
      </aside>
      <main className="main-content">{children}</main>
    </div>
  );
}
