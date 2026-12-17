import { lazy, Suspense, useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { LibraryPage } from "@/src/features/library/LibraryPage";
import { SettingsPage } from "@/src/features/settings/SettingsPage";
import { DigestHistoryPage } from "@/src/features/digest/DigestHistoryPage";
import { DigestReaderPage } from "@/src/features/digest/DigestReaderPage";
import { digestRepository } from "@/src/db/digestRepository";
import { useDigestDate } from "@/src/features/digest/useDigestDate";
import { digestSeenKey, writeDigestPreference } from "@/src/features/digest/digestPreferences";
import { useDigestPreferences } from "@/src/features/digest/useDigestPreferences";
import "@/src/features/digest/digest.css";
import { useAppLanguage } from "@/src/i18n/useLanguage";

const sampleMode = import.meta.env.DEV && new URLSearchParams(location.search).has("digestDemo");
const SampleDigest = import.meta.env.DEV ? lazy(() => import("@/src/features/digest/sample/SampleDigest")) : null;

const DesignSystemPage = import.meta.env.DEV
  ? lazy(() => import("@/src/features/design-system/DesignSystemPage").then((module) => ({ default: module.DesignSystemPage })))
  : null;

export function App() {
  useAppLanguage();
  const digestDate = useDigestDate();
  const [route, setRoute] = useState(window.location.hash);
  const preferences = useDigestPreferences();
  const { frequency, since } = preferences?.schedule ?? {};
  const latest = useLiveQuery(() => digestRepository.latest(), []);
  const lastPublished = latest?.createdAt ?? 0;
  const digestRoute = /^#(?:digests(?:\/(?:daily|weekly))?|settings\/digest\/(?:daily|weekly))$/.test(route);
  const hasNewDigest = preferences !== undefined && lastPublished > preferences.seenThrough;
  const [digestError, setDigestError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    setDigestError(false);
    if (sampleMode || !frequency || frequency === "off") return;
    let current = true;
    void digestRepository.ensureScheduledDigests(frequency, Date.now(), since)
      .catch(() => { if (current) setDigestError(true); });
    return () => { current = false; };
  }, [digestDate, frequency, since, retry]);

  useEffect(() => {
    if (!sampleMode && digestRoute && hasNewDigest) void writeDigestPreference(digestSeenKey, lastPublished).catch(() => undefined);
  }, [digestRoute, hasNewDigest, lastPublished]);

  useEffect(() => {
    const onHashChange = () => setRoute(window.location.hash);
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const openLibrary = () => { window.location.hash = ""; };

  const designSystemRoute = /^#design-system(?:\/([a-z-]+))?$/.exec(route);
  if (DesignSystemPage && designSystemRoute) {
    return <Suspense fallback={null}><DesignSystemPage onBack={openLibrary} currentChapter={designSystemRoute[1]} /></Suspense>;
  }

  if (sampleMode && SampleDigest && (digestRoute || route.startsWith("#digest/"))) {
    const page = <SampleDigest key={route} route={route} />;
    return <Suspense fallback={null}>{digestRoute ? <LibraryPage digests={page} /> : page}</Suspense>;
  }

  if (route.startsWith("#digest/")) {
    const [path] = route.slice(8).split("?");
    return <DigestReaderPage id={path ?? ""} />;
  }

  const digests = digestRoute ? <DigestHistoryPage hasError={digestError} onRetry={() => setRetry((value) => value + 1)} /> : undefined;
  if (route === "#settings" || route === "#settings/digest") return <SettingsPage key={route} initialSection={route.endsWith("/digest") ? "digest" : "appearance"} digestFrequency={frequency} />;
  return <LibraryPage digests={digests} hasNewDigest={hasNewDigest && !digestRoute} />;
}
