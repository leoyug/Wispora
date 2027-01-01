import { useAppLanguage } from "@/src/i18n/useLanguage";
import { bodyLanguage, readerSelection, type Language } from "@/src/lib/readerPreferences";
import { useReaderFonts } from "@/src/lib/readerFonts";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { useLayoutEffect, useRef, useState } from "react";
import type { LibraryItem } from "@/src/domain/inspiration";
import { ReadingTools } from "./ReadingTools";
import { onOriginalLink, useGeneralPreferences } from "@/src/lib/generalPreferences";
import { normalizeUrl } from "@/src/capture/normalizeUrl";
import { inspirationRepository } from "@/src/db/repository";
import { t } from "@/src/i18n/ui";
import { SnapshotReader } from "./SnapshotReader";

type Snapshot = Awaited<ReturnType<typeof inspirationRepository.getSnapshot>>;
export function DetailReader({
  item,
  snapshot,
  positions,
}: {
  item: LibraryItem;
  snapshot: Snapshot | null | false;
  positions: Map<string, number>;
}) {
  const prefs = useGeneralPreferences();
  const ref = useRef<HTMLDivElement>(null);
  const key = item.id;
  useLayoutEffect(() => {
    const node = ref.current!;
    if (!snapshot) return;
    const top = positions.get(key) ?? 0;
    node.scrollTop = top;
    const observer = new ResizeObserver(() => {
      if (node.scrollTop < top) node.scrollTop = top;
    });
    if (top && node.firstElementChild) observer.observe(node.firstElementChild);
    const stop = () => observer.disconnect();
    const control = new AbortController();
    for (const event of ["wheel", "pointerdown", "keydown", "touchstart"])
      node.addEventListener(event, stop, { signal: control.signal });
    return () => {
      stop();
      control.abort();
      positions.set(key, node.scrollTop);
    };
  }, [key, positions, !!snapshot]);
  const html = snapshot && snapshot.cleanHtml?.trim();
  const fallback = useAppLanguage() === "zh-CN" ? "zh" : "en";
  const [detected, detect] = useState<Language>(fallback);
  useLayoutEffect(() => {
    const content = ref.current?.querySelector(".snapshot-content")?.cloneNode(true) as HTMLElement | undefined;
    content?.querySelectorAll("pre,code,.snapshot-code-block").forEach((node) => node.remove());
    detect(bodyLanguage(content?.textContent ?? "", fallback));
  }, [html, fallback]);
  const choice = prefs.reading[detected];
  const { fonts, family, missing, activeId } = useReaderFonts(detected, readerSelection(choice, detected).font);
  const loading = snapshot === undefined || (!html && item.snapshotStatus === "pending" && snapshot !== null);
  const failed = snapshot === null || (!html && item.snapshotStatus === "complete");
  const partial = item.snapshotStatus === "partial";
  const original = (
    <a
      className="button button-secondary button-sm"
      href={item.url}
      target="_blank"
      rel="noreferrer"
      onClick={onOriginalLink}
    >
      {t("打开原文")}
    </a>
  );
  function safeUrl(raw?: string) {
    try {
      return new URL(raw || item.url).href;
    } catch {
      return item.canonicalUrl;
    }
  }
  return (
    <>
      <ReadingTools activeId={activeId} language={detected} fonts={fonts} missing={missing} viewport={ref} />
      <div className="wd-sheet" lang={detected} data-size={choice.resetSize ? "normal" : prefs.readerSize}>
        <ScrollArea
          orientation="vertical"
          className="wd-reader-area"
          viewportProps={{
            ref,
            className: "wd-reader",
            role: "region",
            "aria-label": t("阅读正文"),
            tabIndex: 0,
            onErrorCapture: (e) => {
              if (e.target instanceof HTMLImageElement) {
                const placeholder = document.createElement("span");
                placeholder.className = "wd-alt";
                placeholder.textContent = e.target.alt || t("图片加载失败");
                e.target.replaceWith(placeholder);
              }
            },
          }}
        >
          <div className="wd-paper-content" style={{ fontFamily: family }}>
            {snapshot && html ? (
              <>
                <SnapshotReader
                  url={safeUrl(snapshot.sourceUrl)}
                  baseUrl={safeUrl(
                    snapshot.baseUrl ||
                      snapshot.sourceUrl ||
                      (normalizeUrl(item.originalUrl) === normalizeUrl(item.canonicalUrl)
                        ? item.originalUrl
                        : item.canonicalUrl),
                  )}
                  title={snapshot.title || item.title}
                  source={snapshot.byline || item.siteHost}
                  status=""
                  html={html}
                  isArticle={item.kind === "article"}
                />
                {partial && (
                  <footer>
                    {t("仅保存了部分正文")}
                    {original}
                  </footer>
                )}
              </>
            ) : (
              <>
                <h2>{item.title}</h2>
                {item.siteHost}
                <div className="wd-empty" role="status">
                  {loading ? t("正在读取正文…") : failed ? t("无法读取本地快照") : t("未获取正文，请打开原文并重新收藏。")}
                  {!loading && original}
                </div>
              </>
            )}
          </div>
        </ScrollArea>
      </div>
    </>
  );
}
