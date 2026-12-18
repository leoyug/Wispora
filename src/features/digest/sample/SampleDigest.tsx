import { DigestEditionLayout } from "@/src/components/inspiration/DigestEditionCard";
import { Fragment, useRef, useLayoutEffect, useState } from "react";
import { ArrowRight, Settings } from "kubai-icons-react/line";
import { CompactSearchField } from "@/src/components/ui/SearchField";
import { Card } from "@/src/components/ui/Card";
import { Button } from "@/src/components/ui/Button";
import { t } from "@/src/i18n/ui";
import { editionRange, editions, entries, issue, cover, meta, positionKey } from "./data";
import { Reader } from "./Reader";

let historyState = { query: "", scroll: 0, selected: 0 };
export default function SampleDigest({ route }: { route: string }) {
  const edition = editions.find((e) => route === "#digest/" + e.number);
  return edition ? <Reader edition={edition} /> : <History />;
}

function History() {
  const [query, setQuery] = useState(historyState.query);
  const input = useRef<HTMLInputElement>(null);
  const matches = editions.filter((e) =>
    [issue(e), e.title, editionRange(e), e.date, "2026", ...entries(e).map((x) => x.name)]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  useLayoutEffect(() => {
    window.scrollTo(0, historyState.scroll);
    document
      .querySelector<HTMLAnchorElement>('a[href="#digest/' + historyState.selected + '"]')
      ?.focus({ preventScroll: true });
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !document.querySelector('[role="dialog"]')
      ) {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => {
      historyState.scroll = window.scrollY;
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  return (
    <div className="library-page digest-library-page press-list">
      <header className="press-heading">
        <h1 className="breadcrumb-title">{t("内容简报")}</h1>
        <span className="breadcrumb-count">
          {editions.length} {t("期")}
        </span>
        <CompactSearchField
          inputRef={input}
          aria-label={t("搜索标题、收藏或日期")}
          value={query}
          onChange={(q) => {
            setQuery(q);
            historyState.query = q;
          }}
          placeholder={t("搜索标题、收藏或日期")}
        />
        <Button
          size="icon"
          variant="ghost"
          aria-label={t("简报设置")}
          onPress={() => (location.hash = "settings/digest")}
        >
          <Settings size={19} />
        </Button>
      </header>
      {!matches.length && <p role="status">{t("没有找到匹配的简报")}</p>}
      <div className="digest-edition-grid press-grid">
        {matches.map((e, index) => {
          const hero = index === 0;
          const pos = localStorage.getItem(positionKey(e));
          const unread = pos === null && e.number >= 27;
          return (
            <Fragment key={e.number}>
              {index === 1 && <h2>{t("往期简报")}</h2>}
              {hero ? (
                <Card interactive className="press-frame lead">
                  <a
                    className="press-card press-hero"
                    href={"#digest/" + e.number}
                    id={"sample-" + e.number}
                    onClick={() => (historyState.selected = e.number)}
                  >
                    <img src={cover(e.number)} alt="" />
                    <div className="digest-edition-copy">
                      <div className="digest-edition-date">
                        <span>
                          {e.number === 29 && t("最新一期") + " · "}
                          {issue(e)}　{editionRange(e)}
                        </span>
                        {unread && <span className="digest-unread-dot" aria-label={t("未读")} />}
                      </div>
                      <h2>{e.title}</h2>
                      <p>{e.intro}</p>
                      <span className="digest-edition-meta">{meta(e)}</span>
                      <span className="press-read button button-contrast button-md">
                        {Number(pos) > 150 ? t("继续阅读") : unread ? t("开始阅读") : t("再次阅读")}
                        <ArrowRight size={17} />
                      </span>
                    </div>
                  </a>
                </Card>
              ) : (
                <div>
                  <DigestEditionLayout
                    href={"#digest/" + e.number}
                    onOpen={() => (historyState.selected = e.number)}
                    title={e.title}
                    date={editionRange(e)}
                    unread={unread}
                    cover={
                      <div className="digest-cover">
                        <img src={cover(e.number)} alt="" />
                      </div>
                    }
                    introduction={e.intro}
                    metadata={issue(e) + " · " + meta(e)}
                  />
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
