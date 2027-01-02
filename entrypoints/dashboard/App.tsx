import { ImageNavigation } from "@/src/features/settings/ImageNavigation";
import { prefersReducedMotion } from "@/src/lib/reducedMotion";
import {t} from "@/src/i18n/ui"
import {ModalOverlay,Modal,Dialog} from "@/src/components/ui/Modal"
import {CloseButton} from "@/src/components/ui/Button"
import { syncDigests } from "@/src/ai/client";
import { defaultDigestOptions } from "@/src/domain/digestOptions";
import { lazy, startTransition, Suspense, useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { LibraryPage } from "@/src/features/library/LibraryPage";
import { digestRepository } from "@/src/db/digestRepository";
import { useDigestDate } from "@/src/features/digest/useDigestDate";
import { digestSeenKey, writeDigestPreference } from "@/src/features/digest/digestPreferences";
import { useDigestPreferences } from "@/src/features/digest/useDigestPreferences";
import "@/src/features/digest/digest.css";
import "@/src/features/digest/weekly.css";
import { useAppLanguage } from "@/src/i18n/useLanguage";

const SettingsPage = lazy(() => import("@/src/features/settings/SettingsPage").then((module) => ({ default: module.SettingsPage })));
const DigestHistoryPage = lazy(() => import("@/src/features/digest/DigestHistoryPage").then((module) => ({ default: module.DigestHistoryPage })));
const DigestReaderPage = lazy(() => import("@/src/features/digest/DigestReaderPage").then((module) => ({ default: module.DigestReaderPage })));

const sampleMode = import.meta.env.DEV && new URLSearchParams(location.search).has("digestDemo");
const SampleDigest = import.meta.env.DEV ? lazy(() => import("@/src/features/digest/sample/SampleDigest")) : null;

const DesignSystemPage = import.meta.env.DEV
  ? lazy(() => import("@/src/features/design-system/DesignSystemPage").then((module) => ({ default: module.DesignSystemPage })))
  : null;

function focusDigest(node: HTMLDivElement | null) {
  node?.focus({ preventScroll: true });
}

export function App() {
  useAppLanguage();
  const digestDate = useDigestDate();
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [browsing, setBrowsing] = useState<boolean | "remove">(false);
  const [digestId, openDigest] = useState<string | null>(null);
  const [itemId, openItem] = useState<string | null>(null);
  const [settingsOpen,setSettingsOpen]=useState(false)
  const [route, setRoute] = useState(window.location.hash);
  const preferences = useDigestPreferences();
  const { frequency, since, options = defaultDigestOptions } = preferences?.schedule ?? {};
  const [latest, digestCount] = useLiveQuery(() => Promise.all([digestRepository.latest(), digestRepository.count()]), []) ?? [];
  const lastPublished = latest?.createdAt ?? 0;
  const digestRoute = /^#(?:digests(?:\/(?:daily|weekly))?|settings\/digest\/(?:daily|weekly))$/.test(route);
  const hasNewDigest = preferences !== undefined && lastPublished > preferences.seenThrough;
  const [digestError, setDigestError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    setDigestError(false);
    if (sampleMode || !frequency || frequency === "off") return;
    let current = true;
    void syncDigests(() => digestRepository.ensureScheduledDigests(frequency, Date.now(), since, options))
      .catch(() => { if (current) setDigestError(true); });
    return () => { current = false; };
  }, [digestDate, frequency, since, retry, options]);

  useEffect(() => {
    if (!sampleMode && digestRoute && hasNewDigest) void writeDigestPreference(digestSeenKey, lastPublished).catch(() => undefined);
  }, [digestRoute, hasNewDigest, lastPublished]);

  useEffect(() => {
    let opening: ViewTransition | undefined;
    const onHashChange = () => {
      opening?.skipTransition();
      const next = window.location.hash;
      if (
        !next.startsWith("#digest/") ||
        !document.querySelector(".digest-library-page") ||
        !document.startViewTransition ||
        prefersReducedMotion()
      ) {
        startTransition(() => setRoute(next));
        return;
      }

      const transition = document.startViewTransition(async () => {
        if (location.hash !== next) return;
        startTransition(() => setRoute(next));
        // Wait for both the reader chunk and its IndexedDB query before capture.
        const ready = () =>
          document.querySelector(".press-reader") ||
          (document.querySelector(".digest-reader") && !document.querySelector(".digest-reader [role=status]"));
        await new Promise<void>((resolve) => {
          const observer = new MutationObserver(() => {
            if (ready() || location.hash !== next) finish();
          });
          const timeout = window.setTimeout(finish, 180);
          function finish() {
            clearTimeout(timeout);
            observer.disconnect();
            resolve();
          }
          observer.observe(document.body, { childList: true, subtree: true });
        });
      });
      opening = transition;
      void transition.finished.finally(() => {
        if (opening === transition) opening = undefined;
      });
    };
    window.addEventListener("hashchange", onHashChange);
    return () => {
      opening?.skipTransition();
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);

  const openLibrary = () => { window.location.hash = ""; };

  const designSystemRoute = /^#design-system(?:\/([a-z-]+))?$/.exec(route);
  if (DesignSystemPage && designSystemRoute) {
    return <Suspense fallback={null}><DesignSystemPage onBack={openLibrary} currentChapter={designSystemRoute[1]} /></Suspense>;
  }

  if (sampleMode && SampleDigest && (digestRoute || route.startsWith("#digest/"))) {
    const page = <SampleDigest key={route} route={route} />;
    return <Suspense fallback={null}>{digestRoute ? <LibraryPage onOpenSettings={()=>{window.location.hash="#settings"}} digests={page} /> : page}</Suspense>;
  }

  if (route.startsWith("#digest/")) {
    const [path] = route.slice(8).split("?");
    return <DigestReaderPage key={path} id={path ?? ""} />;
  }

  const digests = digestRoute ? <DigestHistoryPage disabled={frequency === "off"} hasError={digestError} onRetry={() => setRetry((value) => value + 1)} /> : undefined;
  const routed=/^#settings(?:\/(digest|providers|ai|reading-fonts))?$/.test(route)
  const close=()=>{openDigest(null);openItem(null);setBrowsing(false);setSettingsOpen(false);if(routed)openLibrary()}
  const label=t("设置")
  return <ImageNavigation.Provider value={{host, setBrowsing, itemId, openItem, digestId, openDigest}}><LibraryPage onOpenSettings={()=>setSettingsOpen(true)} digests={digests} digestCount={digestCount} hasNewDigest={hasNewDigest && !digestRoute} />
  <Suspense fallback={null}>
  <ModalOverlay className="settings-backdrop" isDismissable={!browsing} isKeyboardDismissDisabled={!!browsing} isOpen={settingsOpen||routed} onOpenChange={v=>{if(!v)close()}}>
  <Modal className="settings-modal"><Dialog aria-label={itemId ? t("收藏项详情") : digestId ? t("内容简报") : browsing === "remove" ? t("移除图片？") : browsing ? t("图片预览") : label} className="settings-dialog">
  {digestId && <div className="settings-digest" tabIndex={-1}
    ref={focusDigest}
    onKeyDown={e=>{
      if (e.key === "Escape" && !e.defaultPrevented && e.currentTarget.contains(e.target as Node)) {
        e.stopPropagation();
        openDigest(null);
      }
    }}>
    <Suspense fallback={<p role="status">{t("正在读取简报…")}</p>}>
      <DigestReaderPage id={digestId} onBack={()=>openDigest(null)} />
    </Suspense>
  </div>}
  <div ref={setHost} className="settings-layer" />
  <div className="settings-base" inert={!!browsing}>
  <div className="settings-close"><CloseButton label={t("关闭设置")} onClose={close}/></div>
  <SettingsPage key={route} initialSection={route.endsWith("/providers") ? "providers" : route.endsWith("/ai") ? "ai" : route.endsWith("/digest") ? "digest" : "appearance"}/>
  </div>
  </Dialog></Modal></ModalOverlay></Suspense></ImageNavigation.Provider>
}
