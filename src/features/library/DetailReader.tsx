import { completedTranslation, type translatedArticle } from "@/src/ai/articleLayout";
import { useAppLanguage } from "@/src/i18n/useLanguage";
import { bodyLanguage, readerLayout, readerSelection, type Language } from "@/src/lib/readerPreferences";
import { useReaderFonts } from "@/src/lib/readerFonts";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { useLayoutEffect, useRef, useState } from "react";
import type { LibraryItem } from "@/src/domain/inspiration";
import { ReadingTools } from "./ReadingTools";
import { onOriginalLink, useGeneralPreferences } from "@/src/lib/generalPreferences";
import { normalizeUrl } from "@/src/capture/normalizeUrl";
import { inspirationRepository } from "@/src/db/repository";
import { t, tf } from "@/src/i18n/ui";
import { SnapshotReader } from "./SnapshotReader";

export type ReadingPosition = { top: number; index: number; id?: string; offset: number };

type Snapshot = Awaited<ReturnType<typeof inspirationRepository.getSnapshot>>;
export function DetailReader({
  item,
  snapshot,
  translated, progress, article, visibleBlock,
  positions,
}: {
  item: LibraryItem;
  snapshot: Snapshot | null | false;
  translated: boolean;
  progress: string;
  article: ReturnType<typeof translatedArticle>;
  visibleBlock: React.RefObject<number | undefined>;
  positions: Map<string, ReadingPosition>;
}) {
  const prefs = useGeneralPreferences();
  const ref = useRef<HTMLDivElement>(null);
  const translation = translated && snapshot ? completedTranslation(snapshot) : undefined;
  const source = item.id + ":" + (snapshot && snapshot.capturedAt);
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
  const size = readerLayout(choice, prefs.readerSize).size;
  useLayoutEffect(() => {
    const node = ref.current!;
    if (!snapshot) return;
    // One anchor per snapshot for the lifetime of this dialog, including item navigation.
    const blocks = Array.from(node.querySelectorAll<HTMLElement>(".snapshot-content [data-reader-block]"));
    const old = positions.get(source);
    let index = old?.index ?? 0;
    const block = old?.id ? blocks.find(el => el.dataset.readerBlock === old.id) : undefined;
    function remember() {
      const top = node.scrollTop;
      const edge = node.getBoundingClientRect().top;
      // Walk from the last visible paragraph instead of measuring the whole article.
      index = Math.max(0, Math.min(index, blocks.length - 1));
      while (index > 0 && blocks[index - 1]!.getBoundingClientRect().bottom > edge + 16) index--;
      while (index < blocks.length && blocks[index]!.getBoundingClientRect().bottom <= edge + 16) index++;
      const current = top ? blocks[index] : undefined;
      const id = current?.dataset.readerBlock;
      visibleBlock.current = id === undefined ? undefined : Number(id);
      positions.set(source, { top, index, id, offset: current ? current.getBoundingClientRect().top - edge : 0 });
    }
    const restore = () => {
      if (block && old) node.scrollTop += block.getBoundingClientRect().top - node.getBoundingClientRect().top - old.offset;
      else node.scrollTop = old?.top ?? 0;
      remember();
    };
    restore();
    const observer = new ResizeObserver(restore);
    if (old?.top && node.firstElementChild) observer.observe(node.firstElementChild);
    const stop = () => observer.disconnect();
    const control = new AbortController();
    node.addEventListener("scroll", remember, { signal: control.signal });
    for (const event of ["wheel", "pointerdown", "keydown", "touchstart"])
      node.addEventListener(event, stop, { signal: control.signal });
    return () => {
      stop();
      control.abort();
      visibleBlock.current = undefined;
    };
  }, [source, positions, html, family, size, detected, visibleBlock, translated]);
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
        <ReadingTools activeId={activeId} language={detected} fonts={fonts} missing={missing} />
        {progress && <span className="wd-translation-progress" role="status">{progress}</span>}
      </div>
      <div className="wd-sheet" lang={detected} data-size={size}>
        <ScrollArea key={source}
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
                  status={translated && article ? !translation ? t("部分译文 · 其余为原文") : article.retained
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
