import { DigestCollage } from "@/src/components/inspiration/DigestCollage";
import { DigestEditionLayout } from "@/src/components/inspiration/DigestEditionCard";
import { Fragment, useLayoutEffect, useState } from "react";
import { EditionSearch } from "../DigestSearch";
import { t, tf } from "@/src/i18n/ui";
import {
  editionId,
  editionRange,
  sampleEditions,
  entries,
  issue,
  editionPeriod,
  photo,
  meta,
  positionKey,
} from "./data";
import { normalizeDigestSchedule, readDigestPreference } from "../digestPreferences";
import { Reader } from "./Reader";

const topics: Record<number, string> = {
  29: "DRAW",
  28: "PRINT",
  27: "CODE",
  26: "FIELD",
  25: "TYPE",
  24: "SPACE",
  23: "COLOR",
  22: "READ",
};

function sampleCover(edition: ReturnType<typeof sampleEditions>[number], art: boolean) {
  return (
    <DigestCollage
      kind={edition.daily ? "daily" : "weekly"}
      {...editionPeriod(edition)}
      number={edition.number}
      art={art}
      topic={edition.daily?.topic ?? topics[edition.number] ?? "WEEKLY"}
      photos={entries(edition).slice(0, 2).map((entry) => ({ image: photo(entry) }))}
    />
  );
}

let historyState = { query: "", scroll: 0, selected: "" };
export default function SampleDigest({ route }: { route: string }) {
  const [art, setArt] = useState(false);
  useLayoutEffect(() => {
    let active = true;
    void readDigestPreference("digestDemo.schedule").then((value) => {
      if (active) setArt(normalizeDigestSchedule(value).options?.style === "art");
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  const editions = sampleEditions();
  const edition = editions.find((e) => route.split("?")[0] === "#digest/" + editionId(e));
  useLayoutEffect(() => {
    if (edition && localStorage.getItem(positionKey(edition)) === null) {
      localStorage.setItem(positionKey(edition), "0");
    }
  }, [edition]);
  return edition ? <Reader key={editionId(edition)} edition={edition} cover={sampleCover(edition, art)} /> : <History art={art} />;
}

function History({ art }: { art: boolean }) {
  const [query, setQuery] = useState(historyState.query);
  const editions = sampleEditions();
  const searchable = editions.map((e) => ({ ...e, id: editionId(e) }));
  const filter = (items: readonly (typeof searchable)[number][], text: string) =>
    items.filter((e) =>
      [issue(e), e.title, e.intro, editionRange(e), e.date, "2026", ...entries(e).map((x) => x.name)]
        .join(" ")
        .toLowerCase()
        .includes(text.trim().toLowerCase()),
    );
  const matches = filter(searchable, query);
  useLayoutEffect(() => {
    window.scrollTo(0, historyState.scroll);
    document
      .querySelector<HTMLAnchorElement>('a[href="#digest/' + historyState.selected + '"]')
      ?.focus({ preventScroll: true });
    return () => {
      historyState.scroll = window.scrollY;
    };
  }, []);
  return (
    <div className="library-page digest-library-page press-list">
      <header className="library-intro">
        <EditionSearch
          digests={searchable}
          filter={filter}
          range={editionRange}
          search={query}
          onSearch={(q) => {
            setQuery(q);
            historyState.query = q;
          }}
          onOpen={(id) => {
            historyState.selected = id;
            location.hash = "digest/" + id;
          }}
        />
      </header>
      <div className="collection-toolbar">
        <div className="digest-list-heading">
          <h1 className="breadcrumb-title">{t("内容简报")}</h1>
          <span className="breadcrumb-count" role="status">
            {matches.length === 1 ? t("1 期") : tf("{count} 期", { count: matches.length })}
          </span>
        </div>
      </div>
      {!matches.length && <p role="status">{t("没有找到匹配的简报")}</p>}
      <div className="digest-edition-grid press-grid">
        {matches.map((e, index) => {
          const hero = index === 0 && !query.trim();
          const pos = localStorage.getItem(positionKey(e));
          const unread = pos === null && (e.daily ? e.number >= 3 : e.number >= 27);
          return (
            <Fragment key={e.id}>
              {index === 1 && !query.trim() && <h2>{t("往期简报")}</h2>}
              <div className={hero ? "latest" : undefined}>
                <DigestEditionLayout
                  kind={e.daily ? "daily" : "weekly"}
                  number={e.number}
                  featured={hero}
                  href={"#digest/" + editionId(e)}
                  onOpen={() => (historyState.selected = e.id)}
                  title={e.title}
                  date={editionRange(e)}
                  unread={unread}
                  cover={sampleCover(e, art)}
                  introduction={e.intro}
                  metadata={meta(e)}
                />
              </div>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
