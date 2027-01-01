import { completedTranslation, translatedArticle } from "@/src/ai/articleLayout";
import { useAppLanguage } from "@/src/i18n/useLanguage";
import { bodyLanguage, readerLayout, readerSelection, type Language } from "@/src/lib/readerPreferences";
import { useReaderFonts } from "@/src/lib/readerFonts";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { useLayoutEffect, useRef, useMemo, useState } from "react";
import type { LibraryItem } from "@/src/domain/inspiration";
import { ReadingTools } from "./ReadingTools";
import { onOriginalLink, useGeneralPreferences } from "@/src/lib/generalPreferences";
import { normalizeUrl } from "@/src/capture/normalizeUrl";
import { inspirationRepository } from "@/src/db/repository";
import { t, tf } from "@/src/i18n/ui";
import { SnapshotReader } from "./SnapshotReader";

type Snapshot = Awaited<ReturnType<typeof inspirationRepository.getSnapshot>>;
export function DetailReader({
  item,
  snapshot,
  translated, progress,
  positions,
}: {
  item: LibraryItem;
  snapshot: Snapshot | null | false;
  translated: boolean;
  progress: string;
  positions: Map<string, number>;
}) {
  const prefs = useGeneralPreferences();
  const ref = useRef<HTMLDivElement>(null);
  const translation = translated && snapshot ? completedTranslation(snapshot) : undefined;
  const anchor = useRef<{source:string; index:number; offset:number} | null>(null);
  const source = item.id + ":" + (snapshot && snapshot.capturedAt);
  const key = source + (translation ? ":" + translation.language : "");
  useLayoutEffect(() => {
    const node = ref.current!;
    if (!snapshot) return;
    const top = positions.get(key) ?? 0;
    const blocks = Array.from(node.querySelectorAll(".snapshot-content :is(p,h1,h2,h3,h4,h5,h6,pre,li,figure,table,blockquote)"));
    const old = anchor.current;
    const block = old?.source === source ? blocks[old.index] : undefined;
    function remember() {
      positions.set(key,node.scrollTop);
      const edge = node.getBoundingClientRect().top;
      // Walk from the last visible paragraph to avoid scanning the whole article on every scroll.
      let index = Math.max(0, Math.min(anchor.current?.index ?? 0, blocks.length - 1));
      while (index > 0 && blocks[index-1]!.getBoundingClientRect().bottom > edge + 16) index--;
      while (index < blocks.length && blocks[index]!.getBoundingClientRect().bottom <= edge + 16) index++;
      anchor.current = node.scrollTop && index < blocks.length ?
        {source,index,offset:blocks[index]!.getBoundingClientRect().top-edge} : null;
    }
    const restore = () => {
      if (block && old) node.scrollTop += block.getBoundingClientRect().top-node.getBoundingClientRect().top-old.offset;
      else node.scrollTop = old ? 0 : top;
      remember();
    };
    restore();
    const observer = new ResizeObserver(restore);
    if ((block || top) && node.firstElementChild) observer.observe(node.firstElementChild);
    const stop = () => observer.disconnect();
    const control = new AbortController();
    node.addEventListener("scroll", remember, { signal: control.signal });
    for (const event of ["wheel", "pointerdown", "keydown", "touchstart"])
      node.addEventListener(event, stop, { signal: control.signal });
    return () => {
      stop();
      control.abort();
      if (node.isConnected) positions.set(key, node.scrollTop);
    };
  }, [key, positions, !!snapshot]);
  const article = useMemo(() => snapshot && item.kind === "article" ? translatedArticle(snapshot) : undefined, [snapshot, item.kind]);
  const html = translated && article ? article.html : snapshot && snapshot.cleanHtml?.trim();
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
      <span className="sr-only" role="status">{translated && article ? t("AI 译文") : ""}</span>
      <div className="wd-preview-switch wd-reading-bar">
        <ReadingTools activeId={activeId} language={detected} fonts={fonts} missing={missing} viewport={ref} />
        {progress && <span className="wd-translation-progress" role="status">{progress}</span>}
      </div>
      <div className="wd-sheet" lang={detected} data-size={readerLayout(choice, prefs.readerSize).size}>
        <ScrollArea key={key}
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
                  title={(translated && article?.title) || snapshot.title || item.title}
                  source={snapshot.byline || item.siteHost}
                  status={translation && article ? article.retained
                    ? tf("AI 译文 · {count} 处保留原文", { count: article.retained })
                    : t("AI 译文") : ""}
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
