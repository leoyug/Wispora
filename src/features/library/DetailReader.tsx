import { translatedArticle } from "@/src/ai/articleLayout";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { useLayoutEffect, useMemo, useRef } from "react";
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
  translated, display, progress,
  positions,
  open,
}: {
  item: LibraryItem;
  snapshot: Snapshot | null | false;
  translated: boolean;
  display: (show: boolean) => void;
  progress: string;
  positions: Map<string, number>;
  open: (img: HTMLImageElement) => void;
}) {
  const prefs = useGeneralPreferences();
  const ref = useRef<HTMLDivElement>(null);
  const translation = translated && snapshot ? snapshot.translation : undefined;
  const key = item.id + ":" + (snapshot && snapshot.capturedAt) + (translation ? ":" + translation.language : "");
  useLayoutEffect(() => {
    const node = ref.current!;
    if (!snapshot) return;
    const images = node.querySelectorAll("img");
    images.forEach((img) => {
      img.tabIndex = 0;
      img.setAttribute("role", "button");
      img.setAttribute("aria-label", img.alt || t("放大图片"));
    });
    const top = positions.get(key) ?? 0;
    node.scrollTop = top;
    const observer = new ResizeObserver(() => {
      if (node.scrollTop < top) node.scrollTop = top;
    });
    if (top && node.firstElementChild) observer.observe(node.firstElementChild);
    const stop = () => observer.disconnect();
    const control = new AbortController();
    node.addEventListener("scroll", () => positions.set(key, node.scrollTop), { signal: control.signal });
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
  const loading = snapshot === undefined || (!html && item.snapshotStatus === "pending" && snapshot !== null);
  const failed = snapshot === null || (!html && item.snapshotStatus === "complete");
  const partial = item.snapshotStatus === "partial";
  const original = (
    <a className="button button-secondary button-sm" href={item.url} target="_blank" rel="noreferrer" onClick={onOriginalLink}>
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
        <ReadingTools />
        {progress ? <span className="wd-translation-progress" role="status">{progress}</span> :
          article && <SegmentedControl label={t("阅读版本")} value={translated ? "translated" : "original"}
            options={[{ id: "original", label: t("原文") }, { id: "translated", label: t("译文") }]}
            onChange={v => display(v === "translated")} />}
      </div>
      <div className="wd-sheet" data-font={prefs.readerFont} data-size={prefs.readerSize}>
        <ScrollArea key={key} orientation="vertical" className="wd-reader-area" viewportProps={{
          ref, className: "wd-reader", role: "region", "aria-label": t("阅读正文"), tabIndex: 0,
          onClick: (e) => {
            if (e.target instanceof HTMLImageElement) {
              e.preventDefault();
              open(e.target);
            }
          },
          onKeyDown: (e) => {
            if (e.target instanceof HTMLImageElement && ["Enter", " "].includes(e.key)) {
              e.preventDefault();
              open(e.target);
            }
          },
          onErrorCapture: (e) => {
            if (e.target instanceof HTMLImageElement) {
              const placeholder = document.createElement("span");
              placeholder.className = "wd-alt";
              placeholder.textContent = e.target.alt || t("图片加载失败");
              e.target.replaceWith(placeholder);
            }
          },
        }}>
          <div className="wd-paper-content">
            {snapshot && html ? (
              <>
                <SnapshotReader
                  url={safeUrl(snapshot.sourceUrl)}
                  baseUrl={safeUrl(
                    snapshot.baseUrl ||
                      snapshot.sourceUrl ||
                      (normalizeUrl(item.originalUrl) === normalizeUrl(item.canonicalUrl) ? item.originalUrl : item.canonicalUrl),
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
                  {loading ? t("正在读取正文…") : failed ? t("无法读取本地快照") : t("暂未获取文章正文")}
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
