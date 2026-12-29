import { OverlayScrollbar } from "@/src/components/ui/OverlayScrollbar";
import { useState, type ReactNode, type RefObject } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronRight, ChevronsUpDown } from "kubai-icons-react/line";
import { CheckIcon, GlobeIcon } from "@/src/components/ui/icons";
import { Menu, MenuContent, MenuItem } from "@/src/components/ui/Menu";
import { Button } from "@/src/components/ui/Button";
import { useLocalImage } from "@/src/components/inspiration/CoverArt";
import { setLanguagePreference } from "@/src/i18n/language";
import { useAppLanguage } from "@/src/i18n/useLanguage";
import { t, tf } from "@/src/i18n/ui";
import { jumpToDigestAnchor } from "./readingNavigation";
import type { EditionProps, Overlay } from "./EditionReader";
import { sourceNotice, type Story } from "./editionView";
import { ReadingIndex } from "./ReadingIndex";
import { introLinks, paperDate } from "./paperLinks";
import "./paper.css";

const decor = { trigger: "none", focusable: "false", "aria-hidden": true } as const;
type Open = (value: Overlay) => void;
function Spark() {
  return <span className="paper-spark" aria-hidden="true" />;
}

function PaperStory({ item, open, source }: { item: Story; open: Open; source: boolean }) {
  const local = useLocalImage(item.blob);
  const src = item.image || local;
  const [broken, setBroken] = useState<string>();
  const lang = useAppLanguage();
  const image = src && src !== broken && ["feature", "compact"].includes(item.level);
  const notice = sourceNotice(item);
  const related = item.related;
  const saved = paperDate(item.savedDate, lang);
  const host = item.url ? URL.parse(item.url)?.hostname.replace(/^www\./, "") : undefined;
  return (
    <div className={"paper-entry " + item.level} id={"entry-" + item.id} tabIndex={-1}>
      {source && <h3 className="paper-source">{t("延伸阅读")}</h3>}
      <div className="paper-grid">
        <div className="paper-title">
          {["brief", "source"].includes(item.level) && <Spark />}
          <h3>
            {item.url ? (
              <a href={item.url} target="_blank" rel="noopener noreferrer">
                <span>{item.name}</span>
                <ArrowUpRight size={16} {...decor} />
              </a>
            ) : (
              item.name
            )}
          </h3>
        </div>
        {image && (
          <button
            className="paper-shot"
            aria-label={tf("放大查看 {name}", { name: item.name })}
            onClick={(e) =>
              open({ kind: "photo", entry: { ...item, image: src }, origin: e.currentTarget.querySelector("img")! })
            }
          >
            <img src={src} alt={item.name} onError={() => setBroken(src)} />
          </button>
        )}
        <div className="paper-copy">
          {item.comment && <p>{item.comment}</p>}
          {notice && <small>{notice}</small>}
          <div className="paper-caption">
            {host && <span>{host}</span>}
            {saved && (
              <span>
                {host && " · "}
                {tf("{date}收藏", { date: saved })}
              </span>
            )}
            <Button
              variant="ghost"
              size="sm"
              aria-label={
                notice ? t("查看简报快照") + " · " + item.name : tf("查看 {name} 收藏详情", { name: item.name })
              }
              aria-haspopup="dialog"
              onPress={() => open({ kind: "detail", entry: item })}
            >
              {notice ? t("查看简报快照") : t("查看")}
              <ChevronRight size={14} {...decor} />
            </Button>
          </div>
        </div>
      </div>
      {related && (
        <aside className="paper-note">
          <div>
            <Spark />
            {t("关联灵感")}
            {related.entry.savedDate && " · " + tf("收藏于 {date}", { date: related.entry.savedDate })}
          </div>
          <button aria-haspopup="dialog" onClick={() => open({ kind: "detail", entry: related.entry })}>
            {related.entry.name}
          </button>{" "}
          · {related.reason}
        </aside>
      )}
    </div>
  );
}

type Props = EditionProps & {
  viewport: RefObject<HTMLElement | null>;
  open: Open;
  theme: ReactNode;
  children: ReactNode;
};
export function DigestPaper({
  viewport,
  paperVersion: previewVersion,
  open,
  theme,
  children,
  periodEnd,
  cover,
  coverSource,
  title,
  issue,
  meta,
  intro,
  groups,
  closing,
  neighbors,
  onBack,
  backLabel,
  covered,
  positionKey,
  related,
}: Props) {
  const paperVersion = import.meta.env.DEV && previewVersion === "v2" ? "v2" : "v3";
  const lang = useAppLanguage();
  function changeLanguage(next: "en-US" | "zh-CN") {
    if (next === lang) return;
    const main = viewport.current;
    const nodes = main?.querySelectorAll<HTMLElement>(".paper-entry,.paper-ending,h2,figure");
    const anchor = nodes && Array.from(nodes).find((node) => node.getBoundingClientRect().bottom > 0);
    const top = anchor?.getBoundingClientRect().top;
    void setLanguagePreference(next);
    if (main && anchor && top !== undefined && main.scrollTop > 0) {
      requestAnimationFrame(() => {
        if (anchor.isConnected) main.scrollTop += anchor.getBoundingClientRect().top - top;
      });
    }
  }
  const languages = { "en-US": "English", "zh-CN": "中文" } as const;
  const end = new Date(periodEnd - 1);
  const year = String(end.getFullYear());
  const links = introLinks(
    intro,
    groups.flatMap((g) => g.items),
  );
  return (
    <div className="scroll-area digest-reader-area" inert={covered}>
      <main ref={viewport} tabIndex={-1} className="press-reader digest-paper" data-reader={paperVersion}>
        <header className="paper-bar">
          <Button
            variant="ghost"
            onPress={
              onBack ??
              (() => {
                if (history.state?.searchReturn) history.back();
                else location.hash = "digests";
              })
            }
          >
            <ArrowLeft size={18} {...decor} />
            {onBack ? backLabel ?? t("返回设置") : history.state?.searchReturn ? t("返回") : t("内容简报")}
          </Button>
          <div>
            <Menu>
              <Button variant="ghost" aria-label={t("界面语言") + " · " + languages[lang]}>
                <GlobeIcon size={16} aria-hidden="true" />
                <span>{languages[lang]}</span>
                <ChevronsUpDown size={14} {...decor} />
              </Button>
              <MenuContent
                className="paper-languages"
                aria-label={t("界面语言")}
                selectionMode="single"
                selectedKeys={[lang]}
                disallowEmptySelection
              >
                {(["en-US", "zh-CN"] as const).map((code) => (
                  <MenuItem key={code} id={code} textValue={languages[code]} onAction={() => changeLanguage(code)}>
                    <span lang={code}>{languages[code]}</span>
                    {lang === code && <CheckIcon size={18} aria-hidden="true" />}
                  </MenuItem>
                ))}
              </MenuContent>
            </Menu>
            {theme}
          </div>
        </header>
        <div className="paper-sheet" role="article" aria-labelledby="paper-title">
          <header id="paper-intro" tabIndex={-1}>
            <div className="paper-mast">
              <span>
                {String(end.getDate()).padStart(2, "0")}
                <small>{end.toLocaleString("en-US", { month: "short" }).toUpperCase()}</small>
              </span>
              <div role="img" aria-label="Wispora Digest">
                <Spark />
              </div>
              <span>
                {year.slice(0, 2)}
                <br />
                {year.slice(2)}
              </span>
            </div>
            <div className="paper-meta">
              {[issue, ...meta.split(" · ")].map((part, i) => (
                <span key={i}>
                  {i > 0 && "\u00a0·\u00a0"}
                  {part}
                </span>
              ))}
            </div>
            <h1 id="paper-title">{title}</h1>
            {intro && (
              <p className="paper-lead">
                {links.map(({ text, id }, i) =>
                  id ? (
                    <button key={i} onClick={() => jumpToDigestAnchor("entry-" + id)}>
                      {text}
                    </button>
                  ) : (
                    text
                  ),
                )}
              </p>
            )}
            {cover && (
              <figure>
                <button
                  className="paper-shot"
                  aria-label={t("查看本期封面")}
                  onClick={(e) =>
                    open({
                      kind: "photo",
                      origin: e.currentTarget,
                      cover,
                      entry: { id: "cover", level: "feature", name: title },
                    })
                  }
                >
                  {cover}
                </button>
                <figcaption>
                  <span>
                    {t("本期封面")}
                    {coverSource && (
                      <>
                        {" "}
                        ·{" "}
                        <button type="button" onClick={() => jumpToDigestAnchor("entry-" + coverSource.id)}>
                          {coverSource.name}
                        </button>
                      </>
                    )}
                  </span>
                  <span>Wispora Digest · {issue}</span>
                </figcaption>
              </figure>
            )}
          </header>
          {groups.map((group, i) => (
            <section key={i} aria-labelledby={paperVersion === "v3" ? "group-" + i : undefined}>
              <h2 id={"group-" + i} tabIndex={-1}>
                <span>{String(i + 1).padStart(2, "0")}</span>
                {group.title}
              </h2>
              {group.intro && <p className="paper-intro">{group.intro}</p>}
              {group.items.map((item, j) => (
                <PaperStory
                  key={item.id}
                  item={item}
                  open={open}
                  source={
                    item.level === "source" &&
                    (paperVersion !== "v3" || j > 0) &&
                    group.items[j - 1]?.level !== "source" &&
                    group.title !== t("延伸阅读")
                  }
                />
              ))}
            </section>
          ))}
          <div className="paper-ending" id="closing" tabIndex={-1}>
            <Spark />
            {closing && <p>{closing}</p>}
            <small>Wispora Digest　·　{issue}</small>
          </div>
          {neighbors.some(Boolean) && (
            <footer>
              {neighbors.map(
                (n, i) =>
                  n && (
                    <a key={n.href} className={i ? "newer" : "older"} href={n.href}>
                      <small>
                        {i ? (
                          <>
                            {t("下一期")}
                            <ArrowRight size={16} {...decor} />
                          </>
                        ) : (
                          <>
                            <ArrowLeft size={16} {...decor} />
                            {t("上一期")}
                          </>
                        )}
                      </small>
                      {n.issue} · {n.title}
                    </a>
                  ),
              )}
            </footer>
          )}
          {onBack && <Button onPress={onBack}>{backLabel ?? t("返回设置")}</Button>}
        </div>
        <ReadingIndex
          paper
          groups={groups}
          hasClosing
          viewport={viewport}
          positionKey={positionKey}
          related={related}
          openDetail={(entry) => open({ kind: "detail", entry })}
        />
        {children}
      </main>
      <OverlayScrollbar viewport={viewport} local />
    </div>
  );
}
