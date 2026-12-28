import { getAppLanguageSnapshot } from "@/src/i18n/language";
import { paperExample } from "./paperExample";
import printCover from "./28.jpg";
import { localDateKey } from "@/src/domain/digest";
import { EditionReader } from "../EditionReader";
import {
  editionId,
  editionPeriod,
  sampleEditions,
  issue,
  photo,
  entries,
  dateLabel,
  meta,
  positionKey,
  type Edition,
  type Entry,
} from "./data";
import { t } from "@/src/i18n/ui";
function story(e: Entry) {
  return { ...e, url: "https://" + e.url, image: photo(e), related: undefined };
}
export function Reader({ edition, cover }: { edition: Edition; cover: React.ReactNode }) {
  const reader = new URLSearchParams(location.search).get("reader");
  const legacy = reader === "v1";
  const paperVersion = reader === "v2" ? "v2" : "v3";
  const print =
    !legacy &&
    !edition.daily &&
    edition.number === 28 &&
    reader === "v2";
  const editions = sampleEditions(),
    index = editions.indexOf(edition);
  const example = print ? paperExample(edition, getAppLanguageSnapshot() === "en-US") : edition;
  const existing = new Set(entries(example).map((e) => e.url));
  const others = editions
    .filter((e) => !e.daily)
    .flatMap(entries)
    .filter((e) => !existing.has(e.url));
  const stripe = others.find((e) => e.name === "Stripe");
  const related = ["Smashing Magazine", "web.dev", "Stefan Judis", "Stripe", "Paper", "Spline", "Readymag"]
    .flatMap((name) => {
      const item = others.find((e) => e.name === name);
      return item ? [story(item)] : [];
    })
    .slice(0, 3);
  return (
    <EditionReader
      legacy={legacy}
      paperVersion={paperVersion}
      periodEnd={editionPeriod(edition).periodEnd}
      cover={print ? <img src={printCover} alt="" /> : cover}
      daily={!!edition.daily}
      title={example.title}
      issue={issue(edition)}
      meta={"2026 · " + dateLabel(edition) + " · " + meta(example)}
      intro={example.intro}
      closing={example.closing}
      groups={example.groups.map((g) => ({
        ...g,
        items: g.items.map((e, i) => ({
          ...story(e),
          savedDate:
            legacy || e.level === "source"
              ? undefined
              : localDateKey(editionPeriod(edition).periodStart + (edition.daily ? 0 : (i % 7) * 86400000)),
          related:
            e.related && stripe
              ? { entry: story(stripe), reason: t("两张首页都把光影留在边缘，给标题腾出空间。") }
              : undefined,
        })),
      }))}
      related={related}
      offset={
        editions
          .slice(0, index)
          .filter((e) => !!e.daily === !!edition.daily)
          .flatMap(entries)
          .filter((e) => e.level === "feature").length
      }
      positionKey={positionKey(edition) + (legacy ? "" : "." + paperVersion)}
      neighbors={[editions[index + 1], editions[index - 1]].map(
        (e) => e && { issue: issue(e), href: "#digest/" + editionId(e), title: e.title },
      )}
    />
  );
}
